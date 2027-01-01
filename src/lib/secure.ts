// Browser-only private keys. The server gets the public point and an encrypted
// PKCS#8 backup. The random backup code is independent of the login password.
import { z } from "zod";
import type { Message } from "./api";

const format = { name: "ECDH", namedCurve: "P-256" };
const utf8 = new TextEncoder();
const decode = new TextDecoder("utf-8", { fatal: true });
export type Bundle = { public_key: string; wrapped: string };
export type Identity = { id: string; point: string; key: CryptoKey };
function bytes(s: string) {
  return Uint8Array.from(atob(s), (x) => x.charCodeAt(0));
}
function base64(data: Uint8Array) {
  let text = "";
  for (let i = 0; i < data.length; i += 16384)
    text += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(text);
}
async function digest(text: string) {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", utf8.encode(text)),
  );
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}
async function encrypt(key: CryptoKey, context: string, plain: BufferSource) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: utf8.encode(context) },
    key,
    plain,
  );
  const result = new Uint8Array(12 + ciphertext.byteLength);
  result.set(iv);
  result.set(new Uint8Array(ciphertext), 12);
  return base64(result);
}
function decrypt(key: CryptoKey, context: string, packed: Uint8Array) {
  return crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv: packed.slice(0, 12),
      additionalData: utf8.encode(context),
    },
    key,
    packed.slice(12),
  );
}
function backupKey(code: string) {
  const raw = bytes(code.replace(/-/g, "+").replace(/_/g, "/"));
  if (raw.byteLength !== 32) throw Error("Invalid recovery code");
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}
const backupContext = (id: string, point: string) =>
  JSON.stringify(["hike-backup-v1", id, point]);
export async function createIdentity(id: string) {
  const pair = await crypto.subtle.generateKey(format, true, ["deriveBits"]);
  const public_key = base64(
    new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey)),
  );
  const code = base64(crypto.getRandomValues(new Uint8Array(32)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const wrapped = await encrypt(
    await backupKey(code),
    backupContext(id, public_key),
    await crypto.subtle.exportKey("pkcs8", pair.privateKey),
  );
  return { bundle: { public_key, wrapped }, code };
}
export async function restoreIdentity(
  id: string,
  bundle: Bundle,
  code: string,
): Promise<Identity> {
  const point = bundle.public_key;
  const raw = await decrypt(
    await backupKey(code),
    backupContext(id, point),
    bytes(bundle.wrapped),
  );
  const key = await crypto.subtle.importKey("pkcs8", raw, format, false, [
    "deriveBits",
  ]);
  return { id, point, key };
}

const payload = z
  .object({
    body: z.string().max(4000),
    sticker: z.string().max(64).optional(),
    filename: z.string().max(255).optional(),
    mime: z.string().max(96).optional(),
    custom: z.boolean().optional(),
  })
  .strict();
export type Payload = z.infer<typeof payload>;
export const reactions = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
export type Channel = Awaited<ReturnType<typeof channel>>;

// Separate keys for each direction, message ID and payload type. Bind the
// original reply ID as authenticated data so a quote can't be silently moved.
export async function channel(identity: Identity, peer: string, point: string) {
  const publicKey = await crypto.subtle.importKey(
    "raw",
    bytes(point),
    format,
    false,
    [],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "ECDH", public: publicKey },
    identity.key,
    256,
  );
  const secret = await crypto.subtle.importKey("raw", bits, "HKDF", false, [
    "deriveKey",
  ]);
  const endpoints = [
    [identity.id, identity.point],
    [peer, point],
  ].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const safety = await digest(JSON.stringify(["hike-v1", endpoints]));
  const keys = { own: identity.point, other: point };
  async function purpose(
    sender: string,
    id: string,
    kind: string,
    reply?: string,
  ) {
    if (sender !== identity.id && sender !== peer)
      throw Error("Invalid sender");
    const context = JSON.stringify([
      "hike-v1",
      safety,
      sender,
      id,
      kind,
      reply || null,
    ]);
    const key = await crypto.subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: utf8.encode(safety),
        info: utf8.encode(context),
      },
      secret,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    return { key, context };
  }
  async function seal(
    id: string,
    kind: string,
    body: BufferSource,
    reply?: string,
  ) {
    const { key, context } = await purpose(identity.id, id, kind, reply);
    return encrypt(key, context, body);
  }
  async function open(
    id: string,
    sender: string,
    kind: string,
    body: Uint8Array,
    reply?: string,
  ) {
    const { key, context } = await purpose(sender, id, kind, reply);
    return decrypt(key, context, body);
  }
  return {
    safety,
    // A different purpose for every group and recipient, including the sender.
    async sendGroup(room: string, id: string, content: Payload) {
      return seal(
        id,
        "group:" + room,
        utf8.encode(JSON.stringify(payload.parse(content))),
      );
    },
    async readGroup(room: string, id: string, sender: string, sealed: string) {
      const raw = await open(id, sender, "group:" + room, bytes(sealed));
      return payload.parse(JSON.parse(decode.decode(raw)));
    },
    async send(content: Payload, reply?: string, data?: ArrayBuffer) {
      const id = crypto.randomUUID();
      const sealed = await seal(
        id,
        "message",
        utf8.encode(JSON.stringify(payload.parse(content))),
        reply,
      );
      const file = data ? await seal(id, "file", data, reply) : undefined;
      return { id, sealed, reply, file, ...keys };
    },
    async read(id: string, sender: string, sealed: string, reply?: string) {
      const raw = await open(id, sender, "message", bytes(sealed), reply);
      return payload.parse(JSON.parse(decode.decode(raw)));
    },
    file(message: Pick<Message, "id" | "sender" | "reply">, data: ArrayBuffer) {
      return open(
        message.id,
        message.sender,
        "file",
        new Uint8Array(data),
        message.reply,
      );
    },
    async react(id: string, emoji: string | null) {
      return {
        ...keys,
        sealed: emoji ? await seal(id, "reaction", utf8.encode(emoji)) : null,
      };
    },
    async reaction(id: string, sender: string, stored: string) {
      const value = stored.startsWith("v1.")
        ? decode.decode(
            await open(id, sender, "reaction", bytes(stored.slice(3))),
          )
        : stored;
      if (!reactions.includes(value)) throw Error("Invalid reaction");
      return value;
    },
  };
}
