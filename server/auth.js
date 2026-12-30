import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { check, privateFields, transaction } from "./db.js";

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

// Use the managed OTP endpoints only as proof of email ownership. Never
// accept a user-supplied provider identity or return its token to the client.
async function neonOtp(email, otp) {
  const base = process.env.NEON_AUTH_URL;
  check(
    base?.startsWith("https://"),
    "Email verification is not configured.",
    503,
  );
  const path = otp ? "/sign-in/email-otp" : "/email-otp/send-verification-otp";
  const response = await fetch(base.replace(/\/$/, "") + path, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      Origin: process.env.APP_ORIGIN || new URL(base).origin,
    },
    body: JSON.stringify(otp ? { email, otp } : { email, type: "sign-in" }),
  });
  if (response.status === 429)
    check(
      false,
      "Too many codes requested. Please wait before trying again.",
      429,
    );
  if (!response.ok && response.status >= 500)
    check(false, "Verification service unavailable. Try again shortly.", 503);
  const result = await response.json();
  return (
    response.ok &&
    (otp
      ? result.user?.emailVerified === true &&
        result.user.email?.toLowerCase() === email
      : result.success === true)
  );
}

export function auth(app, pool, otp = neonOtp) {
  async function issue(res, id, db = pool) {
    const key = token();
    await db.query("DELETE FROM sessions WHERE expires<=now()");
    await db.query(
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
  async function begin(res, email, id, name, passwordHash) {
    const secret = token(),
      key = digest(secret);
    await pool.query("DELETE FROM verification_requests WHERE expires<=now()");
    const { rowCount } = await pool.query(
      `INSERT INTO verification_requests(email,digest,account,username,password_hash)
       VALUES ($1,$2,$3,$4,$5) ON CONFLICT(email) DO UPDATE SET digest=$2,account=$3,username=$4,password_hash=$5,
       attempts=0,sent_at=now(),expires=now()+interval '5 minutes'
       WHERE verification_requests.sent_at <= now()-interval '60 seconds'`,
      [email, key, id, name, passwordHash],
    );
    check(rowCount, "Wait one minute before requesting another code.", 429);
    try {
      check(
        await otp(email),
        "Could not send a verification code. Try again shortly.",
        503,
      );
    } catch (error) {
      await pool.query("DELETE FROM verification_requests WHERE digest=$1", [
        key,
      ]);
      throw error;
    }
    res.cookie("hike_verify", secret, { ...options, maxAge: 300000 });
    res.status(202).json({ verify: true, email });
  }
  app.post("/api/auth/register", async (req, res) => {
    const input = credentials.extend({ username }).parse(req.body);
    check(
      input.password.length >= 8 && !bcrypt.truncates(input.password),
      "Choose a password of at least 8 characters and at most 72 bytes.",
    );
    check(
      !(
        await pool.query("SELECT FROM accounts WHERE username=$1 OR email=$2", [
          input.username,
          input.email,
        ])
      ).rowCount,
      "Username or email is already registered.",
      409,
    );
    await begin(
      res,
      input.email,
      null,
      input.username,
      await bcrypt.hash(input.password, 12),
    );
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
    await begin(res, email, user.id, null, null);
  });
  app.post("/api/auth/resend", async (req, res) => {
    const {
      rows: [pending],
    } = await pool.query(
      "SELECT * FROM verification_requests WHERE digest=$1 AND expires>now()",
      [digest(cookie(req, "hike_verify"))],
    );
    check(pending, "Request expired. Start again.", 401);
    await begin(
      res,
      pending.email,
      pending.account,
      pending.username,
      pending.password_hash,
    );
  });
  app.post("/api/auth/verify", async (req, res) => {
    const code = z
      .string()
      .regex(/^\d{6}$/)
      .parse(req.body.code);
    const key = digest(cookie(req, "hike_verify"));
    // Count attempts before the network request, including concurrent submissions.
    const {
      rows: [pending],
    } = await pool.query(
      `UPDATE verification_requests SET attempts=attempts+1
        WHERE digest=$1 AND expires>now() AND attempts<5 RETURNING email`,
      [key],
    );
    check(
      pending,
      "Code expired or too many attempts. Request a new code.",
      401,
    );
    check(await otp(pending.email, code), "Incorrect or expired code.", 401);
    await transaction(pool, async (db) => {
      const {
        rows: [request],
      } = await db.query(
        "DELETE FROM verification_requests WHERE digest=$1 AND expires>now() RETURNING *",
        [key],
      );
      check(request, "Code already used or expired.", 401);
      const {
        rows: [user],
      } = request.account
        ? await db.query(
            "UPDATE accounts SET verified_at=now() WHERE id=$1 AND email=$2 AND NOT disabled RETURNING id",
            [request.account, request.email],
          )
        : await db.query(
            "INSERT INTO accounts(username,email,password_hash,verified_at) VALUES($1,$2,$3,now()) RETURNING id",
            [request.username, request.email, request.password_hash],
          );
      check(user, "Account unavailable.", 403);
      await issue(res, user.id, db);
    });
    res.clearCookie("hike_verify").json({ ok: true });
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
