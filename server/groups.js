import { z } from "zod";
import { check, transaction } from "./db.js";
import { envelope, publicKey } from "./keys.js";

const uuid = z.string().uuid().toLowerCase();
const members = z.array(uuid).max(31);
const name = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^\p{Cc}]+$/u);
const seq = z.string().regex(/^\d{1,18}$/);
const denied = "This group is unavailable.";
const stale = "Group membership changed. Refresh and try again.";

export async function groupsFor(pool, account) {
  const { rows } = await pool.query(
    `SELECT g.id,g.name,g.owner,g.created_at,gm.since_seq,
      last.id AS message_id,last.sender,last.sent,last.sealed,last.username AS sender_name,last.public_key,
      (SELECT count(*)::int FROM group_messages m WHERE m.room=g.id
       AND m.seq>gm.read_seq AND m.sender<>$1 AND m.copies ? ($1::uuid::text)) unread,
      (SELECT json_agg(json_build_object('id',a.id,'username',a.username,
        'avatar_version',a.avatar_version,'public_key',k.public_key) ORDER BY a.username)
       FROM group_members other JOIN accounts a ON a.id=other.account
       JOIN chat_keys k ON k.account=a.id WHERE other.room=g.id) members
    FROM group_members gm JOIN chat_groups g ON g.id=gm.room
    LEFT JOIN LATERAL (
      SELECT m.id,m.sender,m.sent,m.copies->>($1::uuid::text) sealed,a.username,k.public_key
      FROM group_messages m JOIN accounts a ON a.id=m.sender JOIN chat_keys k ON k.account=a.id
      WHERE m.room=g.id AND m.seq>gm.since_seq AND m.copies ? ($1::uuid::text)
      ORDER BY m.seq DESC LIMIT 1
    ) last ON true WHERE gm.account=$1::uuid ORDER BY coalesce(last.sent,g.created_at) DESC`,
    [account],
  );
  return rows;
}

// All membership changes and sends serialize on the room. A send must match
// the entire current roster, including the sender's own encrypted copy.
async function roster(db, room, user) {
  const {
    rows: [group],
  } = await db.query("SELECT owner FROM chat_groups WHERE id=$1 FOR UPDATE", [
    room,
  ]);
  const { rows } = await db.query(
    `SELECT m.account,k.public_key FROM group_members m JOIN chat_keys k ON k.account=m.account
     WHERE m.room=$1 ORDER BY m.joined,m.account`,
    [room],
  );
  const ids = rows.map((m) => m.account);
  check(group && ids.includes(user), denied, 403);
  return { ids, rows, owner: group.owner };
}

async function invite(db, room, user, current, add, creating = false) {
  const ids = [...current, ...add];
  check(
    ids.length <= 32 && new Set(ids).size === ids.length,
    "Choose different friends, up to 32 members total.",
  );
  const ready = await db.query(
    `SELECT a.id FROM accounts a JOIN chat_keys k ON k.account=a.id
     WHERE a.id=ANY($1::uuid[]) AND NOT a.disabled ORDER BY a.id FOR SHARE OF a`,
    [ids],
  );
  check(
    ready.rowCount === ids.length,
    "Everyone needs to open Hike and unlock chats first.",
    409,
  );
  const friends = await db.query(
    `SELECT FROM friends WHERE (a=$1 AND b=ANY($2::uuid[])) OR (b=$1 AND a=ANY($2::uuid[])) FOR SHARE`,
    [user, add],
  );
  check(
    friends.rowCount === add.length,
    "Only your friends can be added.",
    403,
  );
  const conflict = await db.query(
    "SELECT FROM blocks WHERE sender=ANY($1::uuid[]) AND recipient=ANY($1::uuid[]) LIMIT 1",
    [ids],
  );
  check(!conflict.rowCount, "These members cannot join the same group.", 403);
  await db.query(
    `INSERT INTO group_members(room,account,since_seq,read_seq)
     SELECT $1,id,latest,latest FROM unnest($2::uuid[]) AS id CROSS JOIN
     (SELECT coalesce(max(seq),0) latest FROM group_messages WHERE room=$1) watermark`,
    [room, creating ? ids : add],
  );
  return ids;
}

export function registerGroups(app, pool, notify) {
  app.post("/api/groups", async (req, res) => {
    const user = req.user.id;
    const input = z
      .object({ name, members: members.min(2) })
      .strict()
      .parse(req.body);
    const id = await transaction(pool, async (db) => {
      const {
        rows: [g],
      } = await db.query(
        "INSERT INTO chat_groups(name,owner) VALUES($1,$2) RETURNING id",
        [input.name, user],
      );
      await invite(db, g.id, user, [user], input.members, true);
      return g.id;
    });
    notify(user, ...input.members);
    res.status(201).json({ id });
  });
  app.post("/api/groups/:id/members", async (req, res) => {
    const room = uuid.parse(req.params.id),
      user = req.user.id;
    const { members: add } = z
      .object({ members: members.min(1) })
      .strict()
      .parse(req.body);
    const all = await transaction(pool, async (db) => {
      const { owner, ids } = await roster(db, room, user);
      check(owner === user, "Only the group admin can add members.", 403);
      return invite(db, room, user, ids, add);
    });
    notify(...all);
    res.json({ ok: true });
  });
  app.post("/api/groups/:id/leave", async (req, res) => {
    const room = uuid.parse(req.params.id),
      user = req.user.id;
    const all = await transaction(pool, async (db) => {
      const { owner, ids } = await roster(db, room, user);
      await db.query("DELETE FROM group_members WHERE room=$1 AND account=$2", [
        room,
        user,
      ]);
      if (ids.length === 1)
        await db.query("DELETE FROM chat_groups WHERE id=$1", [room]);
      else if (owner === user)
        await db.query("UPDATE chat_groups SET owner=$2 WHERE id=$1", [
          room,
          ids.find((id) => id !== user),
        ]);
      return ids;
    });
    notify(...all);
    res.json({ ok: true });
  });
  app.get("/api/groups/:id/messages", async (req, res) => {
    const room = uuid.parse(req.params.id),
      user = req.user.id;
    const before = seq.optional().parse(req.query.before);
    const {
      rows: [result],
    } = await pool.query(
      `SELECT (SELECT json_agg(m ORDER BY m.seq::bigint) FROM (
        SELECT x.id,x.seq::text,x.sent,x.sender,x.copies->>($2::uuid::text) sealed,
        k.public_key,a.username sender_name FROM group_messages x JOIN accounts a ON a.id=x.sender
        JOIN chat_keys k ON k.account=x.sender
        WHERE x.room=gm.room AND x.seq>gm.since_seq AND x.copies ? ($2::uuid::text)
        AND ($3::bigint IS NULL OR x.seq<$3) ORDER BY x.seq DESC LIMIT 50
      ) m) history FROM group_members gm WHERE gm.room=$1 AND gm.account=$2`,
      [room, user, before || null],
    );
    check(result, denied, 403);
    res.json(result.history || []);
  });
  app.post("/api/groups/:id/read", async (req, res) => {
    const room = uuid.parse(req.params.id),
      user = req.user.id;
    const { rowCount } = await pool.query(
      `UPDATE group_members gm SET read_seq=$3 WHERE room=$1 AND account=$2 AND read_seq<$3
      AND EXISTS(SELECT FROM group_messages WHERE room=$1 AND seq=$3 AND copies ? ($2::uuid::text))`,
      [room, user, seq.parse(req.body?.seq)],
    );
    if (rowCount) notify(user);
    res.json({ ok: true });
  });
  app.post("/api/groups/:id/messages", async (req, res) => {
    const room = uuid.parse(req.params.id),
      user = req.user.id;
    const { id, copies } = z
      .object({
        id: uuid,
        copies: z
          .array(
            z
              .object({ account: uuid, point: publicKey, sealed: envelope })
              .strict(),
          )
          .min(2)
          .max(32),
      })
      .strict()
      .parse(req.body);
    const recipients = await transaction(pool, async (db) => {
      const { ids, rows } = await roster(db, room, user);
      const byId = new Map(copies.map((copy) => [copy.account, copy]));
      check(
        copies.length === ids.length &&
          rows.every((m) => byId.get(m.account)?.point === m.public_key),
        stale,
        409,
      );
      const { rows: blocked } = await db.query(
        `SELECT CASE WHEN sender=$1 THEN recipient ELSE sender END peer
        FROM blocks WHERE sender=$1 OR recipient=$1`,
        [user],
      );
      const reachable = ids.filter((id) => !blocked.some((b) => b.peer === id));
      check(reachable.length > 1, "No other members are available.", 403);
      const sealed = Object.fromEntries(
        reachable.map((id) => [id, byId.get(id).sealed]),
      );
      await db.query(
        "INSERT INTO group_messages(id,room,sender,copies) VALUES($1,$2,$3,$4)",
        [id, room, user, sealed],
      );
      return reachable;
    });
    notify(...recipients);
    res.status(201).json({ ok: true });
  });
}
