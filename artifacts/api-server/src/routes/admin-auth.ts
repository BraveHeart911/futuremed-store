import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as argon2 from "argon2";
import { pool } from "@workspace/db";
import { LoginAdminBody } from "@workspace/api-zod";
import { adminsReady, audit, csrfFor, lookupSession, requireAdmin, sameOrigin, createSession, SESSION_COOKIE, hashToken } from "../lib/admin-security";
const router = Router();
// Per-origin/IP limits plus a global cap bound hashing cost even across emails.
const loginLimit = rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false,
  message: { error: "محاولات كثيرة؛ حاول لاحقًا / Too many attempts" } });
const globalLimit = rateLimit({ windowMs: 60_000, limit: 30, keyGenerator: () => "admin-login",
  message: { error: "حاول لاحقًا / Try again later" } });
router.use((_req, res, next) => { res.setHeader("Cache-Control", "no-store"); next(); });
router.get("/session", async (req, res) => {
  const ready = await adminsReady();
  const session = ready ? await lookupSession(req) : null;
  res.json({ authenticated: !!session, setupRequired: !ready, ...(session ? { csrfToken: csrfFor(session.token) } : {}) });
});
router.post("/login", globalLimit, loginLimit, async (req, res) => {
  if (!sameOrigin(req)) { res.status(403).json({ error: "طلب غير مصرح / Request rejected" }); return; }
  if (!await adminsReady()) { res.status(503).json({ error: "يلزم إعداد حسابي الإدارة / Admin setup required" }); return; }
  // Normalise the email exactly like bootstrap does (trim + lowercase) before validation.
  const body = req.body && typeof req.body.email === "string" ? { ...req.body, email: req.body.email.trim().toLowerCase() } : req.body;
  const input = LoginAdminBody.safeParse(body);
  const { rows } = input.success ? await pool.query("SELECT slot,password_hash FROM super_admins WHERE email=$1 AND active=true", [input.data.email.trim().toLowerCase()]) : { rows: [] };
  const row = rows[0];
  // Invalid usernames still perform password verification at the same cost.
  const fallback = row ? null : (await pool.query("SELECT password_hash FROM super_admins WHERE slot=1")).rows[0]?.password_hash;
  const valid = await argon2.verify(row?.password_hash ?? fallback, input.success ? input.data.password : "").catch(() => false);
  if (!input.success || !row || !valid) {
    await audit("login", "admin", "failed");
    res.status(401).json({ error: "بيانات الدخول غير صحيحة / Invalid credentials" }); return;
  }
  await audit("login", "admin", "success", row.slot);
  const csrfToken = await createSession(req, res, row.slot);
  res.json({ authenticated: true, setupRequired: false, csrfToken });
});
router.post("/logout", requireAdmin, async (req, res) => {
  const session = res.locals.adminSession;
  await pool.query("DELETE FROM admin_sessions WHERE token_hash=$1", [hashToken(session.token)]);
  await audit("logout", "admin", "success", session.slot);
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, secure: true, sameSite: "strict", path: "/" });
  res.sendStatus(204);
});
export default router;
