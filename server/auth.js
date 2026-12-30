import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { check, privateFields } from "./db.js";

const token = () => randomBytes(32).toString("hex");
const digest = (value) => createHash("sha256").update(value).digest("hex");
const cookie = (req, name) =>
  req.headers.cookie
    ?.split(/; */)
    .find((s) => s.startsWith(name + "="))
    ?.split("=")[1] || "";
const options = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
export const username = z.string().trim().min(2).max(40);
const credentials = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(1).max(1024),
});
const {
  GOOGLE_CLIENT_ID: client_id,
  GOOGLE_CLIENT_SECRET: client_secret,
  APP_ORIGIN,
} = process.env;
const google = Boolean(client_id && client_secret && APP_ORIGIN);
const redirect_uri = APP_ORIGIN + "/api/auth/google/callback";

export function auth(app, pool) {
  async function issue(res, id) {
    const key = token();
    await pool.query("DELETE FROM sessions WHERE expires<=now()");
    await pool.query(
      "INSERT INTO sessions VALUES ($1,$2,now()+interval '30 days')",
      [digest(key), id],
    );
    res.cookie("hike", key, { ...options, maxAge: 30 * 86400000 });
  }
  const dummy = bcrypt.hashSync(token(), 12);
  app.use(
    "/api/auth",
    rateLimit({
      limit: 20,
      windowMs: 15 * 60000,
      message: { error: "Too many attempts. Try again in 15 minutes." },
    }),
  );
  app.post("/api/auth/register", async (req, res) => {
    const input = credentials.extend({ username }).parse(req.body);
    check(
      input.password.length >= 8 && !bcrypt.truncates(input.password),
      "Choose a password of at least 8 characters and at most 72 bytes.",
    );
    const {
      rows: [user],
    } = await pool.query(
      "INSERT INTO accounts (username,email,password_hash) VALUES ($1,$2,$3) RETURNING id",
      [input.username, input.email, await bcrypt.hash(input.password, 12)],
    );
    await issue(res, user.id);
    res.json({ ok: true });
  });
  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = credentials.parse(req.body);
    const {
      rows: [user],
    } = await pool.query(
      "SELECT id,password_hash FROM accounts WHERE email=$1 AND NOT disabled",
      [email],
    );
    const valid = await bcrypt.compare(password, user?.password_hash || dummy);
    check(valid && user?.password_hash, "Incorrect email or password.", 401);
    await issue(res, user.id);
    res.json({ ok: true });
  });
  app.get("/api/auth/google", (req, res) => {
    check(google, "Google sign-in is unavailable.", 404);
    const state = token();
    res.cookie("oauth", state, { ...options, maxAge: 600000 });
    res.redirect(
      "https://accounts.google.com/o/oauth2/v2/auth?" +
        new URLSearchParams({
          client_id,
          redirect_uri,
          response_type: "code",
          scope: "openid email profile",
          state,
        }),
    );
  });
  app.get("/api/auth/google/callback", async (req, res) => {
    res.clearCookie("oauth", options);
    try {
      const { code, state } = req.query;
      check(
        google &&
          state &&
          state === cookie(req, "oauth") &&
          typeof code === "string",
      );
      const result = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        body: new URLSearchParams({
          code,
          client_id,
          client_secret,
          redirect_uri,
          grant_type: "authorization_code",
        }),
        signal: AbortSignal.timeout(10000),
      });
      const { access_token } = await result.json();
      check(result.ok && access_token);
      const profile = await fetch(
        "https://openidconnect.googleapis.com/v1/userinfo",
        {
          headers: { Authorization: "Bearer " + access_token },
          signal: AbortSignal.timeout(10000),
        },
      );
      const { email, email_verified, sub, name } = await profile.json();
      check(profile.ok && sub && email_verified === true);
      // Only the provider identity can reopen an existing Google account.
      const {
        rows: [user],
      } = await pool.query(
        `INSERT INTO accounts (username,email,google_id) VALUES ($1,$2,$3)
        ON CONFLICT(google_id) DO UPDATE SET google_id=excluded.google_id WHERE NOT accounts.disabled RETURNING id`,
        [
          (name || "Hiker").slice(0, 30) + "-" + token().slice(0, 6),
          email.toLowerCase(),
          sub,
        ],
      );
      await issue(res, user.id);
      res.redirect("/");
    } catch {
      res.redirect("/?auth=failed");
    }
  });
  app.use("/api", async (req, res, next) => {
    req.digest = digest(cookie(req, "hike"));
    if (cookie(req, "hike")) {
      const {
        rows: [user],
      } = await pool.query(
        `SELECT ${privateFields},s.expires FROM sessions s JOIN accounts p ON p.id=s.account
        WHERE digest=$1 AND expires>now() AND NOT disabled`,
        [req.digest],
      );
      req.user = user;
    }
    if (["GET", "HEAD"].includes(req.method) && req.path === "/session")
      return res.json({ user: req.user || null, google });
    check(req.user, "Please sign in again.", 401);
    next();
  });
}
