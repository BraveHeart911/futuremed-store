import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import * as argon2 from "argon2";
import { pool } from "@workspace/db";
import type { Request, Response, NextFunction } from "express";

export const SESSION_COOKIE = "__Host-fmc_admin";
export const IDLE_MS = 30 * 60_000;
export const ABSOLUTE_MS = 8 * 60 * 60_000;
export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");
export const csrfFor = (token: string) => hashToken(`futuremed-csrf:${token}`);
export function equalToken(a: string, b: string) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
export function sessionFresh(lastSeen: Date, expires: Date, now = Date.now()) {
  return lastSeen.getTime() > now - IDLE_MS && expires.getTime() > now;
}
export function sessionToken(req: Request): string | null {
  const token = req.cookies?.[SESSION_COOKIE];
  return typeof token === "string" && /^[a-f0-9]{64}$/.test(token) ? token : null;
}
export function sameOrigin(req: Request) {
  // Browsers cannot supply a forged Origin; no wildcard credentialed CORS.
  return req.get("origin") === `${req.protocol}://${req.get("host")}`;
}
export async function audit(action: string, resource: string, outcome: string, slot: number | null = null) {
  await pool.query("INSERT INTO security_audit(admin_slot,action,resource,outcome) VALUES($1,$2,$3,$4)", [slot, action, resource, outcome]);
}
let bootstrapJob: Promise<boolean> | undefined;
async function bootstrap(): Promise<boolean> {
  const emails = [process.env.ADMIN_PRIMARY_EMAIL, process.env.ADMIN_SECONDARY_EMAIL].map(e => e?.trim().toLowerCase());
  const passwords = [process.env.ADMIN_PRIMARY_PASSWORD, process.env.ADMIN_SECONDARY_PASSWORD];
  if (emails.some(e => !e || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) ||
      passwords.some(p => !p || p.length < 14 || p.length > 256) || emails[0] === emails[1] || passwords[0] === passwords[1]) return false;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(7849121)");
    const { rows } = await client.query("SELECT slot,email FROM super_admins ORDER BY slot");
    if (rows.length === 0) {
      const hashes = await Promise.all(passwords.map(p => argon2.hash(p!, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 })));
      await client.query("INSERT INTO super_admins(slot,email,password_hash) VALUES(1,$1,$2),(2,$3,$4)", [emails[0], hashes[0], emails[1], hashes[1]]);
      await client.query("INSERT INTO security_audit(action,resource,outcome) VALUES('bootstrap','super-admins','two-accounts-created')");
    } else if (rows.length !== 2 || rows.some((r, i) => r.slot !== i + 1 || r.email !== emails[i])) {
      await client.query("ROLLBACK");
      return false;
    }
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}
export async function adminsReady() {
  bootstrapJob ??= bootstrap().catch(e => { bootstrapJob = undefined; throw e; });
  return bootstrapJob;
}
export async function lookupSession(req: Request) {
  const token = sessionToken(req);
  if (!token || !await adminsReady()) return null;
  const { rows } = await pool.query(
    `SELECT s.admin_slot,s.last_seen_at,s.expires_at FROM admin_sessions s
     JOIN super_admins a ON a.slot=s.admin_slot WHERE s.token_hash=$1 AND a.active=true`, [hashToken(token)]);
  const row = rows[0];
  if (!row || !sessionFresh(row.last_seen_at, row.expires_at)) return null;
  await pool.query("UPDATE admin_sessions SET last_seen_at=now() WHERE token_hash=$1", [hashToken(token)]);
  return { token, slot: row.admin_slot as number };
}
export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  res.setHeader("Cache-Control", "no-store");
  const session = await lookupSession(req);
  if (!session) { res.status(401).json({ error: "يلزم تسجيل دخول الإدارة / Admin authentication required" }); return; }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      (!sameOrigin(req) || !equalToken(req.get("x-csrf-token") ?? "", csrfFor(session.token)))) {
    await audit("csrf-rejected", "admin", "denied", session.slot);
    res.status(403).json({ error: "طلب غير مصرح / Request rejected" }); return;
  }
  res.locals.adminSession = session;
  // Do not include arbitrary path segments, queries, or request bodies in audit.
  const section = req.path.split("/").filter(Boolean)[0] ?? "root";
  const resource = /^[a-z-]{1,40}$/.test(section) ? section : "admin";
  await audit(`${req.method.toLowerCase()}-attempt`, resource, "authorized", session.slot);
  res.on("finish", () => {
    void audit(req.method.toLowerCase(), resource, String(res.statusCode), session.slot)
      .catch(() => req.log.error("Security audit outcome could not be recorded"));
  });
  next();
}
export async function createSession(req: Request, res: Response, slot: number) {
  const token = randomBytes(32).toString("hex");
  const previous = sessionToken(req);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    if (previous) await client.query("DELETE FROM admin_sessions WHERE token_hash=$1", [hashToken(previous)]);
    await client.query("INSERT INTO admin_sessions(token_hash,admin_slot,expires_at) VALUES($1,$2,$3)", [hashToken(token), slot, new Date(Date.now() + ABSOLUTE_MS)]);
    await client.query("COMMIT");
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: ABSOLUTE_MS });
  return csrfFor(token);
}
