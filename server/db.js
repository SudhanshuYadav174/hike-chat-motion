import pg from "pg";
import { readFile } from "node:fs/promises";

export function database(connectionString) {
  if (!connectionString)
    throw Error("Set DATABASE_URL to a PostgreSQL connection string.");
  const pool = new pg.Pool({
    connectionString,
    max: 8,
    connectionTimeoutMillis: 15000,
    idleTimeoutMillis: 30000,
  });
  pool.on("error", (error) =>
    console.error("Idle database connection closed", error.code),
  );
  return pool;
}

export async function init(db) {
  await db.query(
    await readFile(new URL("./schema.sql", import.meta.url), "utf8"),
  );
}

export async function transaction(pool, work) {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const result = await work(db);
    await db.query("COMMIT");
    return result;
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}

export function check(condition, message = "Invalid input.", status = 400) {
  if (!condition) throw Object.assign(Error(message), { publicStatus: status });
}

export function imageType(bytes) {
  if (!bytes) return null;
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a")
    return "image/png";
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)))
    return "image/gif";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "image/webp";
  return null;
}

export const publicFields = "p.id,p.username,p.avatar_version,p.status,p.bio";
export const privateFields =
  publicFields + ",p.email,p.phone,p.share_activity,p.share_reads";
