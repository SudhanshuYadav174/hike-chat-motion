import { createIdentity, restoreIdentity, channel } from "../src/lib/secure.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { database, init } from "../server/db.js";
import { createApp } from "../server/app.js";
import { migrate } from "../server/import.js";

const url = process.env.TEST_DATABASE_URL;
if (url && !["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname))
  throw Error("Tests require a disposable local database.");
test(
  "accounts, bilateral access, read receipts, replies, attachments, blocking and sessions",
  { skip: !url },
  async (t) => {
    const db = database(url);
    await init(db);
    const server = createApp(db, {
      otp: async (_email, code) => !code || code === "123456",
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(async () => {
      server.closeAllConnections();
      server.close();
      await db.end();
    });
    const origin = "http://127.0.0.1:" + server.address().port + "/api";
    function client() {
      let cookie = "";
      return async (path, body, status = 200) => {
        const response = await fetch(origin + path, {
          method: body ? "POST" : "GET",
          body: body ? JSON.stringify(body) : undefined,
          headers: {
            "content-type": "application/json",
            "x-hike": "1",
            cookie,
          },
        });
        if (response.headers.get("set-cookie"))
          cookie = response.headers.get("set-cookie").split(";")[0];
        assert.equal(
          response.status,
          status,
          path + " returned " + response.status,
        );
        return response.headers.get("content-type").includes("json")
          ? response.json()
          : response.arrayBuffer();
      };
    }
    const [a, b, c] = [client(), client(), client()];
    const people = [];
    for (const call of [a, b, c]) {
      const username = randomUUID();
      const creds = {
        username,
        email: username + "@example.com",
        password: "A long test password",
      };
      await call("/auth/register", creds, 202);
      assert.equal((await call("/session")).user, null);
      await call("/auth/resend", {}, 429);
      await call("/auth/verify", { code: "000000" }, 401);
      await call("/auth/verify", { code: "123456" });
      await call("/auth/verify", { code: "123456" }, 401);
      people.push({ ...creds, ...(await call("/session")).user });
    }
    const [alice, bob, charlie] = people;
    const ab = "/chats/" + bob.id,
      ba = "/chats/" + alice.id;
    const contact = (from, to, action, status) =>
      from("/contacts/" + to.id, { action }, status);
    assert.equal((await a("/people?q=" + bob.username))[0].email, undefined);
    const peers = await Promise.all(
      people.map(async (user, i) => {
        const { bundle, code } = await createIdentity(user.id);
        const request = [a, b, c][i];
        await request("/keys", bundle);
        const after = await request(
          "/keys",
          (await createIdentity(user.id)).bundle,
        );
        assert.deepEqual(after, bundle);
        return restoreIdentity(user.id, bundle, code);
      }),
    );
    const [aliceKey, bobKey, charlieKey] = peers;
    const abKey = await channel(aliceKey, bob.id, bobKey.point);
    const baKey = await channel(bobKey, alice.id, aliceKey.point);
    const cbKey = await channel(charlieKey, bob.id, bobKey.point);
    await a(ab, await abKey.send({ body: "no" }), 403);
    await contact(a, bob, "request");
    await contact(a, bob, "accept", 404);
    await contact(b, alice, "accept");
    await a(ab, { body: "plaintext" }, 400);
    const encrypted = await abKey.send(
      { body: "very private hello", filename: "secret-note.txt" },
      undefined,
      new TextEncoder().encode("Private note"),
    );
    await a(ab, { ...encrypted, other: charlieKey.point }, 409);
    await a(ab, encrypted, 201);
    const [msg] = await b(ba);
    const stored = (
      await db.query("SELECT * FROM chat_messages WHERE id=$1", [msg.id])
    ).rows[0];
    assert.equal(stored.body, "");
    assert.equal(stored.filename, null);
    assert.equal(stored.data.includes(Buffer.from("Private note")), false);
    assert.equal(
      JSON.stringify(await b("/inbox")).includes("very private hello"),
      false,
    );
    assert.equal(
      (await baKey.read(msg.id, msg.sender, msg.sealed)).body,
      "very private hello",
    );
    assert.equal(
      new TextDecoder().decode(
        await baKey.file(msg, await b("/files/" + msg.id)),
      ),
      "Private note",
    );
    await c("/files/" + msg.id, null, 404);
    assert.equal((await b("/inbox")).chats[0].unread, 1);
    await b(ba + "/read", { seq: msg.seq });
    assert.equal((await a(ab))[0].seen, true);
    await contact(c, bob, "request");
    await contact(b, charlie, "accept");
    await t.test(
      "private groups, per-member history, read markers and leaving",
      async () => {
        const create = {
          name: "Study circle",
          members: [alice.id, charlie.id],
        };
        await a("/groups", { ...create, members: [bob.id, charlie.id] }, 403);
        await b("/groups", { ...create, name: "  " }, 400);
        await b("/groups", { ...create, members: [alice.id, alice.id] }, 400);
        const { id: room } = await b("/groups", create, 201);
        const path = "/groups/" + room;
        const history = path + "/messages";
        const group = async (client) =>
          (await client("/inbox")).groups.find((g) => g.id === room);
        assert.equal((await group(a)).members.length, 3);
        assert.equal((await group(c)).owner, bob.id);
        await a(path + "/members", { members: [bob.id] }, 403);
        async function encrypt(text, roster = peers) {
          const id = randomUUID();
          const copies = await Promise.all(
            roster.map(async (member) => {
              const key = await channel(bobKey, member.id, member.point);
              return {
                account: member.id,
                point: member.point,
                sealed: await key.sendGroup(room, id, { body: text }),
              };
            }),
          );
          return { id, copies };
        }
        const first = await encrypt("private group message");
        await b(history, { body: "plaintext" }, 400);
        await b(history, { ...first, copies: first.copies.slice(1) }, 409);
        await b(history, first, 201);
        const [item] = await a(history);
        assert.equal(item.sealed, first.copies[0].sealed);
        assert.equal(item.copies, undefined);
        assert.equal(
          (await abKey.readGroup(room, item.id, bob.id, item.sealed)).body,
          "private group message",
        );
        assert.equal(
          (
            await cbKey.readGroup(
              room,
              item.id,
              bob.id,
              (await c(history))[0].sealed,
            )
          ).body,
          "private group message",
        );
        const self = await channel(bobKey, bob.id, bobKey.point);
        assert.equal(
          (
            await self.readGroup(
              room,
              item.id,
              bob.id,
              (await b(history))[0].sealed,
            )
          ).body,
          "private group message",
        );
        assert.equal((await group(a)).unread, 1);
        assert.equal((await group(b)).unread, 0);
        await a(path + "/read", { seq: item.seq });
        assert.equal((await group(a)).unread, 0);
        assert.equal((await group(c)).unread, 1);
        assert.equal(
          JSON.stringify(
            (
              await db.query("SELECT * FROM group_messages WHERE room=$1", [
                room,
              ])
            ).rows,
          ).includes("private group message"),
          false,
        );
        await c(path + "/leave", {});
        assert.equal(await group(c), undefined);
        await c(history, null, 403);
        await c(history, first, 403);
        await b(history, await encrypt("stale roster"), 409);
        await b(history, await encrypt("only two", peers.slice(0, 2)), 201);
        await b(path + "/members", { members: [charlie.id] });
        assert.deepEqual(await c(history), []);
        await b(history, await encrypt("welcome back"), 201);
        assert.equal((await c(history)).length, 1);
        assert.equal(
          (await a(history + "?before=" + (await c(history))[0].seq)).length,
          2,
        );
        await contact(c, bob, "block");
        await b(history, await encrypt("after a block"), 201);
        assert.equal((await c(history)).length, 1);
        assert.equal((await group(c)).unread, 1);
        assert.equal((await a(history)).length, 4);
        await contact(c, bob, "unblock");
        await contact(c, bob, "request");
        await contact(b, charlie, "accept");
        await b(path + "/leave", {});
        assert.notEqual((await group(a)).owner, bob.id);
        await b(history, null, 403);
        await a(path + "/leave", {});
        await c(path + "/leave", {});
        assert.equal(
          (await db.query("SELECT FROM group_messages WHERE room=$1", [room]))
            .rowCount,
          0,
        );
      },
    );
    await c(ab, await cbKey.send({ body: "wrong pair" }, msg.id), 400);
    await b(ba, await baKey.send({ body: "reply" }, msg.id), 201);
    assert.equal((await a(ab))[1].quote_sealed, msg.sealed);
    await b("/delete/" + msg.id, {}, 404);
    await a("/delete/" + msg.id, {});
    assert.equal((await b(ba))[1].quote, "");
    await b("/files/" + msg.id, null, 404);
    await a(ab, { body: "", sticker: "bad-id" }, 400);
    await a(
      ab,
      await abKey.send({ body: "Sticker · Chai?", sticker: "chai" }),
      201,
    );
    const sticker = (await b(ba)).at(-1);
    assert.equal(sticker.sticker, null);
    assert.equal(
      (await baKey.read(sticker.id, alice.id, sticker.sealed)).sticker,
      "chai",
    );
    const react = "/react/" + sticker.id;
    await c(react, await cbKey.react(sticker.id, "👍"), 404);
    for (const emoji of ["❤️", "👍"]) {
      await b(react, await baKey.react(sticker.id, emoji));
      const stored = (await a(ab)).at(-1).reactions[bob.id];
      assert.equal(stored.includes(emoji), false);
      assert.equal(await abKey.reaction(sticker.id, bob.id, stored), emoji);
    }
    await b(react, await baKey.react(sticker.id, null));
    assert.equal((await a(ab)).at(-1).reactions, null);
    await b("/profile", {
      name: bob.username,
      bio: "",
      phone: "",
      status: "",
      share_activity: false,
      share_reads: false,
    });
    await b(ba + "/read", { seq: sticker.seq });
    assert.equal((await a(ab)).at(-1).seen, false);
    const hidden = (await a("/inbox")).chats[0];
    assert.equal(hidden.last_seen, null);
    assert.equal(hidden.online, false);
    await a("/typing/" + bob.id, {});
    const invite = {
      id: randomUUID(),
      tab: randomUUID(),
      peer: bob.id,
      type: "invite",
      video: false,
    };
    await a("/calls", invite, 409);
    await a("/calls", { ...invite, peer: charlie.id }, 403);
    await contact(a, bob, "block");
    await a("/calls", invite, 403);
    await a("/typing/" + bob.id, {}, 403);
    await b(react, await baKey.react(sticker.id, "😂"), 403);
    await b(ba, await baKey.send({ body: "no" }), 403);
    assert.deepEqual(await b(ba), []);
    await contact(b, alice, "request", 403);
    await contact(a, bob, "unblock");
    await a("/logout", {});
    await a("/inbox", null, 401);
    await a("/auth/login", alice, 202);
    assert.equal((await a("/session")).user, null);
    await a("/auth/verify", { code: "123456" });
    assert.equal((await a("/session")).user.id, alice.id);
  },
);

test(
  "legacy import dry run, commit and conflict rollback",
  { skip: !url },
  async (t) => {
    const db = database(url);
    const from = await db.connect(),
      to = await db.connect();
    t.after(async () => {
      from.release();
      to.release();
      await db.end();
    });
    // A dedicated test database only. Never populate an existing auth schema.
    await from.query(`CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid,email text,encrypted_password text,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,created_at timestamptz);
    CREATE TABLE auth.identities(user_id uuid,provider text,provider_id text);
    CREATE TABLE public.profiles(id uuid,username text,avatar_url text,bio text,phone text,status text);
    CREATE TABLE public.friendships(user1_id uuid,user2_id uuid,created_at timestamptz default now());
    CREATE TABLE public.friend_requests(requester_id uuid,requested_id uuid,status text,created_at timestamptz default now());
    CREATE TABLE public.blocked_users(blocker_id uuid,blocked_id uuid,created_at timestamptz default now());
    CREATE TABLE public.conversation_participants(user_id uuid,conversation_id uuid);
    CREATE TABLE public.messages(id uuid,sender_id uuid,conversation_id uuid,content text,created_at timestamptz,deleted_at timestamptz,reply_to uuid,file_url text,file_name text);
    INSERT INTO auth.users SELECT gen_random_uuid(),i||'@example.com',null,now(),null,null,now() FROM generate_series(1,3) i;
    INSERT INTO auth.identities SELECT id,'google',email FROM auth.users;
    INSERT INTO public.profiles SELECT id,email FROM auth.users;
    INSERT INTO public.friendships SELECT a.id,b.id FROM auth.users a,auth.users b WHERE a.email<b.email LIMIT 1;
    INSERT INTO public.conversation_participants SELECT user1_id,'00000000-0000-0000-0000-000000000000'::uuid FROM public.friendships UNION ALL SELECT user2_id,'00000000-0000-0000-0000-000000000000'::uuid FROM public.friendships;
    INSERT INTO public.messages SELECT gen_random_uuid(),user_id,conversation_id,'hi',now(),NULL,NULL,'file','hi.txt' FROM public.conversation_participants;`);
    const mock = async (url) => (url ? Buffer.from("test") : null);
    const dry = await migrate(from, to, false, mock);
    assert.deepEqual(dry, {
      accounts: 3,
      disabled: 0,
      friends: 1,
      blocks: 0,
      invitations: 0,
      messages: 2,
      files: 2,
    });
    assert.deepEqual(await migrate(from, to, true, mock), dry);
    await assert.rejects(migrate(from, to, true, mock), { code: "23505" });
    assert.equal(
      (
        await to.query(
          "SELECT * FROM chat_messages WHERE legacy_conversation IS NOT NULL",
        )
      ).rowCount,
      2,
    );
  },
);

test("new device recovery, authenticated payloads and attachment binding", async () => {
  const a = randomUUID(),
    b = randomUUID(),
    c = randomUUID();
  const alice = await createIdentity(a),
    bob = await createIdentity(b),
    third = await createIdentity(c);
  const A = await restoreIdentity(a, alice.bundle, alice.code);
  const B = await restoreIdentity(b, bob.bundle, bob.code);
  await assert.rejects(restoreIdentity(a, alice.bundle, bob.code));
  await assert.rejects(restoreIdentity(c, alice.bundle, alice.code));
  const ab = await channel(A, b, B.point);
  const ba = await channel(B, a, A.point);
  const ca = await channel(
    await restoreIdentity(c, third.bundle, third.code),
    a,
    A.point,
  );
  assert.equal(ab.safety, ba.safety);
  assert.equal(A.key.extractable, false);
  const reply = randomUUID();
  const { id, sealed, file } = await ab.send(
    { body: "secret", filename: "photo.png" },
    reply,
    new TextEncoder().encode("file"),
  );
  const recovered = await channel(
    await restoreIdentity(a, alice.bundle, alice.code),
    b,
    B.point,
  );
  assert.equal((await recovered.read(id, a, sealed, reply)).body, "secret");
  assert.equal((await ba.read(id, a, sealed, reply)).body, "secret");
  await assert.rejects(ba.read(id, b, sealed, reply));
  await assert.rejects(ba.read(id, a, sealed, randomUUID()));
  await assert.rejects(ca.read(id, a, sealed, reply));
  const changed = Buffer.from(sealed, "base64");
  changed[15] ^= 1;
  await assert.rejects(ba.read(id, a, changed.toString("base64"), reply));
  await assert.rejects(
    ba.file(
      { id: randomUUID(), sender: a, reply },
      Buffer.from(file, "base64"),
    ),
  );
});
