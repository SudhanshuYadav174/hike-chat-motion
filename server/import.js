// One-off, offline migration. Neither source credentials nor old URLs are used by the app.
import { database, init, imageType } from "./db.js";
import { pathToFileURL } from "node:url";

async function download(url, bucket) {
  if (!url) return null;
  const ref = process.env.SOURCE_PROJECT_REF || "rvwepyxwelddwkgoaerz";
  const parsed = new URL(url);
  if (
    !/^[a-z0-9]+$/.test(ref) ||
    parsed.origin !== "https://" + ref + ".supabase.co" ||
    !parsed.pathname.startsWith("/storage/v1/object/public/" + bucket + "/")
  )
    throw Error("Unrecognized legacy media URL. Inspect it before importing.");
  const response = await fetch(parsed, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok)
    throw Error("Storage object unavailable: HTTP " + response.status);
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > 50 * 1024 * 1024) throw Error("Legacy file exceeds 50 MiB");
    parts.push(part);
  }
  return Buffer.concat(parts);
}

export async function migrate(from, to, apply = false, media = download) {
  const counts = {
    accounts: 0,
    disabled: 0,
    friends: 0,
    blocks: 0,
    invitations: 0,
    messages: 0,
    files: 0,
  };
  await from.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  await to.query("BEGIN");
  try {
    await init(to);
    // Fail on ID, email or username collisions. Never merge identities by email.
    const users =
      await from.query(`SELECT u.id,lower(u.email) email, u.encrypted_password hash,u.email_confirmed_at,
      (u.deleted_at IS NOT NULL OR u.banned_until>now()) AS banned,u.created_at::text,
      p.username,p.avatar_url,p.bio,p.phone,p.status,
      (SELECT provider_id FROM auth.identities i WHERE i.user_id=u.id AND provider='google' LIMIT 1) google_id
      FROM auth.users u LEFT JOIN public.profiles p ON p.id=u.id`);
    for (const u of users.rows) {
      if (!u.email)
        throw Error("An account has no email. Resolve it before import.");
      if (u.hash && !/^\$2[aby]\$\d\d\$/.test(u.hash))
        throw Error(
          "Unsupported password hash. Plan a password reset before importing.",
        );
      const disabled = !!(
        u.banned ||
        !u.email_confirmed_at ||
        (!u.hash && !u.google_id)
      );
      const avatar = await media(u.avatar_url, "profiles");
      if (avatar && !imageType(avatar))
        throw Error("Unsupported avatar format.");
      await to.query(
        `INSERT INTO accounts(id,email,username,password_hash,google_id,disabled,bio,phone,status,created_at,avatar,avatar_type,avatar_version)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CASE WHEN $11::bytea IS NULL THEN NULL ELSE gen_random_uuid() END)`,
        [
          u.id,
          u.email,
          u.username || "Hiker-" + u.id.slice(0, 8),
          u.hash || null,
          u.google_id,
          disabled,
          u.bio,
          u.phone,
          u.status,
          u.created_at,
          avatar,
          imageType(avatar),
        ],
      );
      counts.accounts++;
      if (disabled) counts.disabled++;
    }
    const blocked = await from.query(
      "SELECT blocker_id,blocked_id,created_at::text FROM public.blocked_users",
    );
    for (const b of blocked.rows)
      counts.blocks += (
        await to.query("INSERT INTO blocks VALUES($1,$2,$3)", [
          b.blocker_id,
          b.blocked_id,
          b.created_at,
        ])
      ).rowCount;
    const available =
      "NOT EXISTS(SELECT FROM blocks WHERE (sender=$1 AND recipient=$2) OR (sender=$2 AND recipient=$1))";
    const pairs = "least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid)";
    const friends = await from.query(
      "SELECT user1_id,user2_id,created_at::text FROM public.friendships ORDER BY created_at",
    );
    for (const f of friends.rows)
      counts.friends += (
        await to.query(
          `INSERT INTO friends SELECT ${pairs},$3::timestamptz WHERE ${available} ON CONFLICT DO NOTHING`,
          [f.user1_id, f.user2_id, f.created_at],
        )
      ).rowCount;
    const invites = await from.query(
      "SELECT requester_id,requested_id,created_at::text FROM public.friend_requests WHERE status='pending' ORDER BY created_at",
    );
    for (const i of invites.rows)
      counts.invitations += (
        await to.query(
          `INSERT INTO invitations SELECT $1::uuid,$2::uuid,$3::timestamptz WHERE ${available}
      AND NOT EXISTS(SELECT FROM friends WHERE (a,b)=(${pairs})) ON CONFLICT DO NOTHING`,
          [i.requester_id, i.requested_id, i.created_at],
        )
      ).rowCount;
    await from.query(`DECLARE history CURSOR FOR SELECT m.*,m.created_at::text AS sent,
       ARRAY(SELECT user_id FROM public.conversation_participants cp WHERE cp.conversation_id=m.conversation_id) members
       FROM public.messages m ORDER BY m.created_at,m.id`);
    while (true) {
      const { rows } = await from.query("FETCH 250 FROM history");
      if (!rows.length) break;
      for (const m of rows) {
        const peer = m.members.find((id) => id !== m.sender_id);
        if (m.members.length !== 2 || !peer || !m.members.includes(m.sender_id))
          throw Error(
            "Cannot map conversation " +
              m.conversation_id +
              " to two participants.",
          );
        const data = m.deleted_at
          ? null
          : await media(m.file_url, "chat-files");
        if (data) counts.files++;
        const body =
          m.deleted_at || (data && m.file_name === m.content) ? "" : m.content;
        await to.query(
          `INSERT INTO chat_messages(id,sender,recipient,body,sent,removed,seen,reply,data,filename,mime,legacy_conversation)
          VALUES($1,$2,$3,$4,$5,$6,true,$7,$8,$9,$10,$11)`,
          [
            m.id,
            m.sender_id,
            peer,
            body,
            m.sent,
            m.deleted_at,
            m.deleted_at ? null : m.reply_to,
            data,
            data ? m.file_name || "attachment" : null,
            imageType(data),
            m.conversation_id,
          ],
        );
        counts.messages++;
      }
    }
    await to.query("SET CONSTRAINTS ALL IMMEDIATE");
    await to.query(apply ? "COMMIT" : "ROLLBACK");
    return counts;
  } catch (e) {
    await to.query("ROLLBACK");
    throw e;
  } finally {
    await from.query("ROLLBACK");
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { SOURCE_DATABASE_URL, DATABASE_URL } = process.env;
  if (
    !SOURCE_DATABASE_URL ||
    !DATABASE_URL ||
    SOURCE_DATABASE_URL === DATABASE_URL
  )
    throw Error("Set separate SOURCE_DATABASE_URL and DATABASE_URL values.");
  const source = database(SOURCE_DATABASE_URL),
    target = database(DATABASE_URL);
  const apply = process.argv.includes("--apply");
  try {
    const from = await source.connect();
    try {
      const to = await target.connect();
      try {
        console.log(
          apply ? "Imported" : "Dry run (rolled back)",
          await migrate(from, to, apply),
        );
      } finally {
        to.release();
      }
    } finally {
      from.release();
    }
  } catch (error) {
    console.error("Import failed:", error.code || error.message);
    process.exitCode = 1;
  } finally {
    await Promise.all([source.end(), target.end()]);
  }
}
