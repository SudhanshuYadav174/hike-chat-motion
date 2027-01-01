import {
  api,
  type Chat,
  type Group,
  type GroupMessage,
  type Inbox,
  type Message,
} from "./api";
import {
  type Bundle,
  type Identity,
  type Payload,
  type Channel,
  channel,
  createIdentity,
  restoreIdentity,
} from "./secure";

let database: Promise<IDBDatabase>;
function local() {
  return (database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("hike-keys", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("keys");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  }));
}
async function entry(key: string, value?: string) {
  const db = await local();
  return new Promise<string | undefined>((resolve, reject) => {
    const tx = db.transaction("keys", value ? "readwrite" : "readonly");
    const store = tx.objectStore("keys");
    const read = store.get(key);
    read.onsuccess = () => {
      if (!read.result && value) store.add(value, key);
    };
    tx.oncomplete = () => resolve(read.result || value);
    tx.onabort = () => reject(tx.error);
  });
}
const localKey = (id: string, point: string) => "recovery:" + id + ":" + point;
export async function recovery(identity: Identity) {
  return entry(localKey(identity.id, identity.point));
}
export async function unlock(id: string, code?: string) {
  let bundle = await api<Bundle | null>("/keys");
  if (!bundle) {
    const created = await createIdentity(id);
    // Commit locally before registering, including on a slow or interrupted request.
    await entry(localKey(id, created.bundle.public_key), created.code);
    bundle = await api<Bundle>("/keys", created.bundle);
  }
  const name = localKey(id, bundle.public_key);
  const saved = await entry(name);
  const secret = saved || code?.trim();
  if (!secret) return null;
  const identity = await restoreIdentity(id, bundle, secret);
  if (!saved) await entry(name, secret);
  return identity;
}

export async function conversation(
  identity: Identity,
  friend: Pick<Chat, "id" | "public_key">,
) {
  if (!friend.public_key) return null;
  const pin = await entry(
    "peer:" + identity.id + ":" + friend.id,
    friend.public_key,
  );
  if (pin !== friend.public_key)
    throw Error("Your friend’s encryption key changed. Sending is paused.");
  return channel(identity, friend.id, pin);
}

export async function inboxFor(identity: Identity) {
  const inbox = await api<Inbox>("/inbox");
  await Promise.all(
    inbox.chats.map(async (friend) => {
      if (!friend.sealed || friend.removed) return;
      try {
        const secure = await conversation(identity, friend);
        const content = await secure.read(
          friend.message_id,
          friend.sender,
          friend.sealed,
          friend.reply,
        );
        friend.body = content.body;
        friend.filename = content.filename;
      } catch {
        friend.body = "Encrypted message";
      }
    }),
  );
  await Promise.all(
    (inbox.groups || []).map(async (group) => {
      if (group.sealed)
        group.body = (
          await groupContent(
            identity,
            group.id,
            group.message_id,
            group.sender,
            group.public_key,
            group.sealed,
          )
        ).body;
    }),
  );
  return inbox;
}
export async function readMessage(
  m: Message,
  secure: Channel | null,
): Promise<Message> {
  if (m.removed) return m;
  try {
    if (m.sealed) {
      const content = await secure.read(m.id, m.sender, m.sealed, m.reply);
      Object.assign(m, content);
    }
    if (m.quote_sealed && !m.quote_removed) {
      const quoted = await secure.read(
        m.reply,
        m.quote_sender,
        m.quote_sealed,
        m.quote_reply,
      );
      m.quote = quoted.filename || quoted.body;
    }
  } catch {
    return {
      ...m,
      locked: true,
      body: "Unable to verify this message",
      filename: null,
      sticker: null,
      quote_sender: null,
      reactions: null,
    };
  }
  if (m.reactions) {
    const values: Record<string, string> = {};
    for (const [sender, text] of Object.entries(m.reactions)) {
      try {
        values[sender] = await secure.reaction(m.id, sender, text);
      } catch {
        continue;
      }
    }
    m.reactions = Object.keys(values).length ? values : null;
  }
  return m;
}
export async function historyPage(
  path: string,
  before: string,
  secure: Channel | null,
) {
  const page = await api<Message[]>(path + (before ? "?before=" + before : ""));
  return Promise.all(page.map((m) => readMessage(m, secure)));
}

async function groupContent(
  identity: Identity,
  room: string,
  id: string,
  sender: string,
  point: string,
  sealed: string,
): Promise<Payload> {
  try {
    const secure = await conversation(identity, {
      id: sender,
      public_key: point,
    });
    return await secure.readGroup(room, id, sender, sealed);
  } catch {
    return { body: "Unable to verify this message" };
  }
}

export async function groupHistory(
  identity: Identity,
  group: Group,
  before: string,
) {
  const page = await api<GroupMessage[]>(
    "/groups/" + group.id + "/messages" + (before ? "?before=" + before : ""),
  );
  return Promise.all(
    page.map(async (message) => ({
      ...message,
      ...(await groupContent(
        identity,
        group.id,
        message.id,
        message.sender,
        message.public_key,
        message.sealed,
      )),
    })),
  );
}

export async function postGroupMessage(
  identity: Identity,
  group: Group,
  content: Payload,
) {
  const id = crypto.randomUUID();
  const copies = await Promise.all(
    group.members.map(async (member) => {
      const secure = await conversation(identity, member);
      return {
        account: member.id,
        point: member.public_key,
        sealed: await secure.sendGroup(group.id, id, content),
      };
    }),
  );
  await api("/groups/" + group.id + "/messages", { id, copies });
}
