import { groupsFor, registerGroups } from "./groups.js";
import { calls } from "./calls.js";
import { publicKey, envelope, registerKeys, checkKeys } from "./keys.js";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { auth, username } from "./auth.js";
import { transaction, check, imageType, publicFields } from "./db.js";

const uuid = z.string().uuid().toLowerCase();
const pair =
  "least(sender,recipient)=least($1::uuid,$2::uuid) AND greatest(sender,recipient)=greatest($1::uuid,$2::uuid)";
const friends = "a=least($1::uuid,$2::uuid) AND b=greatest($1::uuid,$2::uuid)";
const ok = { ok: true };
function decode(encoded, limit, overhead = 0) {
  const data = Buffer.from(encoded, "base64");
  check(
    data.length && data.length <= limit * 1024 * 1024 + overhead,
    "Choose a file up to " + limit + " MB.",
  );
  return data;
}
async function requireFriend(db, ids) {
  check(
    (
      await db.query(
        "SELECT 1 FROM friends WHERE " + friends + " FOR SHARE",
        ids,
      )
    ).rowCount,
    "This chat is unavailable.",
    403,
  );
}

// Leave space for chat history on small hosted databases.
async function checkStorage(db) {
  const max = Number(process.env.MAX_DATABASE_MB || 350);
  if (max > 0) {
    const {
      rows: [row],
    } = await db.query("SELECT pg_database_size(current_database()) AS bytes");
    check(
      Number(row.bytes) < max * 1024 * 1024,
      "Upload storage is full.",
      507,
    );
  }
}

export function createApp(pool, { otp } = {}) {
  const app = express();
  if (process.env.RENDER) app.set("trust proxy", 1);
  app.use(
    helmet({
      strictTransportSecurity: process.env.NODE_ENV === "production",
      contentSecurityPolicy: {
        directives: {
          "img-src": ["'self'", "data:", "blob:"],
          "media-src": ["'self'", "blob:"],
          "upgrade-insecure-requests":
            process.env.NODE_ENV === "production" ? [] : null,
        },
      },
    }),
  );
  app.get("/healthz", (_req, res) => res.json(ok));
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "private, no-store");
      if (req.method !== "GET" && req.method !== "HEAD")
        check(
          req.get("x-hike") === "1" && req.is("application/json"),
          "Invalid request.",
          403,
        );
      next();
    },
    rateLimit({
      windowMs: 60000,
      limit: 300,
      message: { error: "Slow down and try again in a minute." },
    }),
    express.json({ limit: "7mb" }),
  );
  auth(app, pool, otp);

  // One web process. SSE carries invalidations and live call signaling.
  const streams = new Map();
  const callHub = calls(app, pool, streams, requireFriend);
  function notify(...ids) {
    for (const id of ids)
      for (const res of streams.get(id) || []) res.write("data: refresh\n\n");
  }
  async function presence(id) {
    const { rows } = await pool.query(
      "SELECT CASE WHEN a=$1 THEN b ELSE a END AS id FROM friends WHERE a=$1 OR b=$1",
      [id],
    );
    notify(...rows.map((p) => p.id));
  }
  registerKeys(app, pool, presence);
  registerGroups(app, pool, notify);
  app.get("/api/events", (req, res) => {
    const { id, expires } = req.user;
    res.tab = uuid.optional().parse(req.query.tab);
    res.set({
      "Content-Type": "text/event-stream",
      "X-Accel-Buffering": "no",
      "Cache-Control": "no-cache, no-transform",
    });
    res.write("retry: 3000\ndata: refresh\n\n");
    const group = streams.get(id) || new Set();
    streams.set(id, group);
    group.add(res);
    res.sessionKey = req.digest;
    async function update() {
      try {
        const result = await pool.query(
          "UPDATE accounts SET last_seen=now() WHERE id=$1 AND share_activity",
          [id],
        );
        if (result.rowCount) await presence(id);
      } catch {
        console.error("Could not update presence");
      }
    }
    if (group.size === 1) void update();
    const timer = setInterval(
      () =>
        Date.now() >= expires.getTime() ? res.end() : res.write(": ping\n\n"),
      20000,
    );
    res.on("close", () => {
      clearInterval(timer);
      group.delete(res);
      callHub.disconnect(id, res);
      if (!group.size) {
        streams.delete(id);
        update();
      }
    });
  });
  app.post("/api/typing/:id", async (req, res) => {
    const peer = uuid.parse(req.params.id);
    await requireFriend(pool, [req.user.id, peer]);
    if (!req.user.share_activity) return res.json(ok);
    for (const stream of streams.get(peer) || [])
      stream.write("event: typing\ndata: " + req.user.id + "\n\n");
    res.json(ok);
  });
  app.post("/api/logout", async (req, res) => {
    await pool.query("DELETE FROM sessions WHERE digest=$1", [req.digest]);
    for (const stream of streams.get(req.user.id) || [])
      if (stream.sessionKey === req.digest) stream.end();
    res.clearCookie("hike").json(ok);
  });
  app.post("/api/profile", async (req, res) => {
    const { name, bio, status, phone, avatar, share_activity, share_reads } = z
      .object({
        name: username,
        bio: z.string().max(300),
        status: z.string().max(80),
        phone: z.string().max(40),
        avatar: z.string().optional(),
        share_activity: z.boolean().optional(),
        share_reads: z.boolean().optional(),
      })
      .parse(req.body);
    const data = avatar ? decode(avatar, 2) : null;
    if (data) await checkStorage(pool);
    const mime = imageType(data);
    check(!data || mime, "Choose a JPG, PNG, GIF or WebP image.");
    await pool.query(
      `UPDATE accounts SET username=$2,bio=$3,status=$4,phone=$5,
      share_activity=coalesce($8,share_activity),share_reads=coalesce($9,share_reads),
      last_seen=CASE WHEN $8::boolean IS FALSE THEN NULL ELSE last_seen END,
      avatar=coalesce($6,avatar),avatar_type=coalesce($7,avatar_type),
      avatar_version=CASE WHEN $6::bytea IS NULL THEN avatar_version ELSE gen_random_uuid() END WHERE id=$1`,
      [
        req.user.id,
        name,
        bio,
        status,
        phone,
        data,
        mime,
        share_activity,
        share_reads,
      ],
    );
    await presence(req.user.id);
    res.json(ok);
  });
  app.get("/api/avatars/:id", async (req, res) => {
    const {
      rows: [row],
    } = await pool.query(
      `SELECT avatar,avatar_type FROM accounts WHERE id=$2 AND NOT EXISTS(SELECT 1 FROM blocks WHERE ${pair})`,
      [req.user.id, uuid.parse(req.params.id)],
    );
    check(row?.avatar_type, "No photo.", 404);
    res.type(row.avatar_type).send(row.avatar);
  });
  app.get("/api/people", async (req, res) => {
    const query = z.string().trim().min(1).max(40).parse(req.query.q);
    const { rows } = await pool.query(
      `SELECT ${publicFields} FROM accounts p WHERE id<>$1 AND NOT disabled
      AND strpos(lower(username),lower($2))>0
      AND NOT EXISTS(SELECT FROM blocks WHERE (sender=$1 AND recipient=p.id) OR (recipient=$1 AND sender=p.id))
      ORDER BY username LIMIT 20`,
      [req.user.id, query],
    );
    res.json(rows);
  });
  app.get("/api/inbox", async (req, res) => {
    const id = req.user.id;
    const { rows: chats } = await pool.query(
      `SELECT ${publicFields},m.id AS message_id,m.reply,m.sealed,m.body,m.filename,m.sent,m.sender,m.removed,
      k.public_key,p.share_activity,CASE WHEN p.share_activity THEN p.last_seen END AS last_seen,
      (SELECT count(*)::int FROM chat_messages WHERE sender=p.id AND recipient=$1 AND NOT seen) unread
      FROM friends f JOIN accounts p ON p.id=CASE WHEN f.a=$1 THEN f.b ELSE f.a END
      LEFT JOIN chat_keys k ON k.account=p.id
      LEFT JOIN LATERAL (SELECT * FROM chat_messages WHERE least(sender,recipient)=f.a AND greatest(sender,recipient)=f.b ORDER BY seq DESC LIMIT 1)m ON true
      WHERE f.a=$1 OR f.b=$1 ORDER BY m.sent DESC NULLS LAST,f.created_at DESC`,
      [id],
    );
    const { rows: requests } = await pool.query(
      `SELECT ${publicFields},i.sender=$1 AS outgoing FROM invitations i JOIN accounts p ON p.id=CASE WHEN sender=$1 THEN recipient ELSE sender END WHERE sender=$1 OR recipient=$1 ORDER BY i.created_at DESC`,
      [id],
    );
    const { rows: blocked } = await pool.query(
      "SELECT p.id,p.username FROM blocks JOIN accounts p ON recipient=p.id WHERE sender=$1",
      [id],
    );
    res.json({
      chats: chats.map((c) => ({
        ...c,
        online: c.share_activity && streams.has(c.id),
      })),
      requests,
      groups: await groupsFor(pool, id),
      blocked,
    });
  });
  app.post("/api/contacts/:id", async (req, res) => {
    const id = req.user.id,
      peer = uuid.parse(req.params.id);
    check(id !== peer);
    const ids = [id, peer];
    const action = z
      .enum([
        "request",
        "accept",
        "decline",
        "cancel",
        "remove",
        "block",
        "unblock",
      ])
      .parse(req.body.action);
    await transaction(pool, async (db) => {
      const run = (sql) => db.query(sql, ids);
      // Serialize competing invites and blocks for this pair in a consistent order.
      check(
        (
          await run(
            "SELECT id FROM accounts WHERE id IN ($1,$2) ORDER BY id FOR UPDATE",
          )
        ).rowCount === 2,
        "Account unavailable.",
        404,
      );
      if (action === "unblock")
        return run("DELETE FROM blocks WHERE sender=$1 AND recipient=$2");
      if (action === "block" || action === "remove") {
        if (action === "block")
          await run(
            "INSERT INTO blocks(sender,recipient) VALUES($1,$2) ON CONFLICT DO NOTHING",
          );
        await run("DELETE FROM invitations WHERE " + pair);
        return run("DELETE FROM friends WHERE " + friends);
      }
      check(
        !(await run("SELECT FROM blocks WHERE " + pair)).rowCount,
        "Account unavailable.",
        403,
      );
      if (action === "request") {
        check(
          !(await run("SELECT FROM friends WHERE " + friends)).rowCount,
          "Already friends.",
          409,
        );
        return run("INSERT INTO invitations(sender,recipient) VALUES ($1,$2)");
      }
      if (action === "cancel")
        return run("DELETE FROM invitations WHERE sender=$1 AND recipient=$2");
      check(
        (await run("DELETE FROM invitations WHERE sender=$2 AND recipient=$1"))
          .rowCount,
        "Invitation unavailable.",
        404,
      );
      if (action === "accept")
        await run(
          "INSERT INTO friends(a,b) VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid))",
        );
    });
    if (action === "block" || action === "remove") callHub.revoke(...ids);
    notify(...ids);
    res.json(ok);
  });
  app.get("/api/chats/:id", async (req, res) => {
    const ids = [req.user.id, uuid.parse(req.params.id)];
    const before = z
      .string()
      .regex(/^\d{1,18}$/)
      .optional()
      .parse(req.query.before);

    const { rows } = await pool.query(
      `SELECT m.id,m.seq,m.body,m.sent,m.sender,m.removed,m.filename,m.mime,m.receipt AS seen,m.sticker,m.sealed,m.reply,
      (SELECT json_object_agg(account::text,emoji) FROM reactions WHERE message=m.id) AS reactions,
      r.sealed AS quote_sealed,r.reply AS quote_reply,r.sender AS quote_sender,coalesce(r.filename,r.body) AS quote,r.removed AS quote_removed
      FROM chat_messages m LEFT JOIN chat_messages r ON r.id=m.reply AND
      ((r.sender=m.sender AND r.recipient=m.recipient) OR (r.sender=m.recipient AND r.recipient=m.sender))
      WHERE EXISTS(SELECT FROM friends WHERE ${friends})
      AND least(m.sender,m.recipient)=least($1::uuid,$2::uuid) AND greatest(m.sender,m.recipient)=greatest($1::uuid,$2::uuid)
      AND ($3::bigint IS NULL OR m.seq<$3)
      ORDER BY m.seq DESC LIMIT 50`,
      [...ids, before || null],
    );
    res.json(rows.reverse());
  });
  app.post("/api/chats/:id/read", async (req, res) => {
    const ids = [req.user.id, uuid.parse(req.params.id)];
    const seq = z
      .string()
      .regex(/^\d{1,18}$/)
      .parse(req.body.seq);
    const result = await pool.query(
      `UPDATE chat_messages SET seen=true,receipt=$4 WHERE recipient=$1 AND sender=$2 AND NOT seen AND seq<=$3 AND EXISTS(SELECT FROM friends WHERE ${friends})`,
      [...ids, seq, req.user.share_reads],
    );
    if (result.rowCount)
      notify(...(req.user.share_reads ? ids : [req.user.id]));
    res.json(ok);
  });
  app.post("/api/chats/:id", async (req, res) => {
    const ids = [req.user.id, uuid.parse(req.params.id)];
    const { id, sealed, reply, file, own, other } = z
      .object({
        id: uuid,
        sealed: envelope,
        reply: uuid.optional(),
        file: z.string().max(6990600).base64().optional(),
        own: publicKey,
        other: publicKey,
      })
      .strict()
      .parse(req.body);
    const data = file ? decode(file, 5, 28) : null;
    if (data) check(data.length > 28);
    await transaction(pool, async (db) => {
      await requireFriend(db, ids);
      await checkKeys(db, ids, own, other);
      if (data) await checkStorage(db);
      if (reply)
        check(
          (
            await db.query(
              "SELECT FROM chat_messages WHERE " +
                pair +
                " AND id=$3 AND removed IS NULL",
              [...ids, reply],
            )
          ).rowCount,
          "Original message unavailable.",
        );
      await db.query(
        "INSERT INTO chat_messages(sender,recipient,id,sealed,reply,data) VALUES($1,$2,$3,$4,$5,$6)",
        [...ids, id, sealed, reply, data],
      );
    });
    notify(...ids);
    res.status(201).json(ok);
  });
  app.get("/api/files/:id", async (req, res) => {
    const {
      rows: [file],
    } = await pool.query(
      `SELECT data,mime FROM chat_messages JOIN friends ON a=least(sender,recipient) AND b=greatest(sender,recipient)
      WHERE id=$2 AND $1 IN (sender,recipient) AND removed IS NULL`,
      [req.user.id, uuid.parse(req.params.id)],
    );
    check(file?.data, "File unavailable.", 404);
    if (!file.mime) res.set("Content-Disposition", "attachment");
    res.type(file.mime || "application/octet-stream").send(file.data);
  });
  app.post("/api/react/:id", async (req, res) => {
    const user = req.user.id,
      id = uuid.parse(req.params.id);
    const {
      sealed,
      own,
      other: peerKey,
    } = z
      .object({
        sealed: envelope.max(256).nullable(),
        own: publicKey,
        other: publicKey,
      })
      .strict()
      .parse(req.body);
    const peer = await transaction(pool, async (db) => {
      const {
        rows: [message],
      } = await db.query(
        "SELECT sender,recipient FROM chat_messages WHERE id=$1 AND $2 IN (sender,recipient) AND removed IS NULL FOR UPDATE",
        [id, user],
      );
      check(message, "Message unavailable.", 404);
      const other =
        message.sender === user ? message.recipient : message.sender;
      await requireFriend(db, [user, other]);
      await checkKeys(db, [user, other], own, peerKey);
      if (!sealed)
        await db.query(
          "DELETE FROM reactions WHERE message=$1 AND account=$2",
          [id, user],
        );
      else
        await db.query(
          "INSERT INTO reactions VALUES($1,$2,$3) ON CONFLICT(message,account) DO UPDATE SET emoji=$3",
          [id, user, "v1." + sealed],
        );
      return other;
    });
    notify(user, peer);
    res.json(ok);
  });
  app.post("/api/delete/:id", async (req, res) => {
    const {
      rows: [message],
    } = await pool.query(
      `WITH deleted AS (UPDATE chat_messages SET removed=now(),body='',sealed=NULL,data=NULL,filename=NULL,mime=NULL,reply=NULL,sticker=NULL
      WHERE sender=$1 AND id=$2 AND removed IS NULL RETURNING recipient,id), cleanup AS (DELETE FROM reactions WHERE message IN (SELECT id FROM deleted)) SELECT recipient FROM deleted`,
      [req.user.id, uuid.parse(req.params.id)],
    );
    check(message, "Message unavailable.", 404);
    notify(req.user.id, message.recipient);
    res.json(ok);
  });
  app.use("/api", (_req, res) =>
    res.status(404).json({ error: "Unknown endpoint." }),
  );
  app.use(express.static("dist"));
  app.use((error, _req, res, _next) => {
    if (error.publicStatus)
      return res.status(error.publicStatus).json({ error: error.message });
    if (error.code === "23505")
      return res
        .status(409)
        .json({ error: "Account or request already exists." });
    if (error instanceof z.ZodError || error.status === 400)
      return res.status(400).json({ error: "Check your input and try again." });
    if (error.status === 413)
      return res.status(413).json({ error: "That file is too large." });
    console.error("Request error", error.code || error.name);
    res.status(503).json({ error: "Service unavailable. Please retry." });
  });
  return app;
}
