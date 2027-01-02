import { ECDH } from "node:crypto";
import { z } from "zod";
import { check } from "./db.js";

export const publicKey = z
  .string()
  .length(88)
  .base64()
  .refine((value) => {
    const point = Buffer.from(value, "base64");
    if (
      point.length !== 65 ||
      point[0] !== 4 ||
      point.toString("base64") !== value
    )
      return false;
    try {
      ECDH.convertKey(point, "prime256v1");
      return true;
    } catch {
      return false;
    }
  });
export const envelope = z.string().min(40).max(48000).base64();

export function registerKeys(app, pool, presence) {
  app.get("/api/keys", async (req, res) => {
    const { rows } = await pool.query(
      "SELECT public_key,wrapped FROM chat_keys WHERE account=$1",
      [req.user.id],
    );
    res.json(rows[0] || null);
  });
  // Write once. A new device must recover the original key, never replace it.
  app.post("/api/keys", async (req, res) => {
    const { public_key, wrapped } = z
      .object({ public_key: publicKey, wrapped: envelope.max(1024) })
      .strict()
      .parse(req.body);
    const id = req.user.id;
    await pool.query(
      "INSERT INTO chat_keys VALUES($1,$2,$3) ON CONFLICT DO NOTHING",
      [id, public_key, wrapped],
    );
    const {
      rows: [key],
    } = await pool.query(
      "SELECT public_key,wrapped FROM chat_keys WHERE account=$1",
      [id],
    );
    if (key.public_key === public_key) await presence(id);
    res.json(key);
  });
}

export async function checkKeys(db, ids, own, other) {
  const { rows } = await db.query(
    "SELECT account,public_key FROM chat_keys WHERE account IN ($1,$2)",
    ids,
  );
  check(
    rows.length === 2 &&
      rows.every(
        (row) => row.public_key === (row.account === ids[0] ? own : other),
      ),
    "Chat keys unavailable or changed. Refresh before sending.",
    409,
  );
}
