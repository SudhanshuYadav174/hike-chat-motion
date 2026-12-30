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
          : response.text();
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
    await a(ab, { body: "no" }, 403);
    await contact(a, bob, "request");
    await contact(a, bob, "accept", 404);
    await contact(b, alice, "accept");
    await a(
      ab,
      { body: "hello", file: { data: "SGk=", name: "note.txt" } },
      201,
    );
    const [msg] = await b(ba);
    assert.equal(await b("/files/" + msg.id), "Hi");
    await c("/files/" + msg.id, null, 404);
    assert.equal((await b("/inbox")).chats[0].unread, 1);
    await b(ba + "/read", { seq: msg.seq });
    assert.equal((await a(ab))[0].seen, true);
    await contact(c, bob, "request");
    await contact(b, charlie, "accept");
    await c(ab, { body: "wrong pair", reply: msg.id }, 400);
    await b(ba, { body: "reply", reply: msg.id }, 201);
    assert.equal((await a(ab))[1].quote, "note.txt");
    await b("/delete/" + msg.id, {}, 404);
    await a("/delete/" + msg.id, {});
    assert.equal((await b(ba))[1].quote, "");
    await b("/files/" + msg.id, null, 404);
    await a(ab, { body: "", sticker: "bad-id" }, 400);
    await a(ab, { body: "", sticker: "hi" }, 201);
    const sticker = (await b(ba)).at(-1);
    assert.equal(sticker.sticker, "hi");
    const react = "/react/" + sticker.id;
    await c(react, { emoji: "👍" }, 404);
    await b(react, { emoji: "❤️" });
    assert.deepEqual((await a(ab)).at(-1).reactions, { [bob.id]: "❤️" });
    await b(react, { emoji: "👍" });
    assert.deepEqual((await a(ab)).at(-1).reactions, { [bob.id]: "👍" });
    await b(react, { emoji: "👍" });
    assert.equal((await a(ab)).at(-1).reactions, null);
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
    await b(react, { emoji: "😂" }, 403);
    await b(ba, { body: "no" }, 403);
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
