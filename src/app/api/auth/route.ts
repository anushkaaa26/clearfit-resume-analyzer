import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import postgres from "postgres";
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";

const COOKIE_NAME = "resume_insight_session";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function jwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  return secret;
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  };
}

function createSession(email: string) {
  return jwt.sign({ email }, jwtSecret(), { expiresIn: "7d", issuer: "resume-insight" });
}

async function userStore() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  const sql = postgres(process.env.DATABASE_URL, { prepare: false, max: 1, idle_timeout: 5, connect_timeout: 10 });
  await sql`CREATE TABLE IF NOT EXISTS resume_insight_users (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`;
  return sql;
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return NextResponse.json({ user: null });
  try {
    const session = jwt.verify(token, jwtSecret(), { issuer: "resume-insight" }) as { email?: string };
    return NextResponse.json({ user: session.email ? { email: session.email } : null });
  } catch {
    return NextResponse.json({ user: null });
  }
}

export async function POST(request: NextRequest) {
  let body: { action?: unknown; email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (body.action === "logout") {
    const response = NextResponse.json({ ok: true });
    response.cookies.set(COOKIE_NAME, "", { ...cookieOptions(), maxAge: 0 });
    return response;
  }
  if (body.action !== "login" && body.action !== "signup") {
    return NextResponse.json({ error: "Choose login or signup." }, { status: 400 });
  }
  if (
    typeof body.email !== "string" ||
    body.email.trim().length > 254 ||
    !emailPattern.test(body.email.trim()) ||
    typeof body.password !== "string" ||
    body.password.length < 8 ||
    Buffer.byteLength(body.password, "utf8") > 72
  ) {
    return NextResponse.json({ error: "Enter a valid email and a password between 8 and 72 bytes." }, { status: 400 });
  }
  const email = body.email.trim().toLowerCase();
  let sql: ReturnType<typeof postgres> | undefined;
  try {
    sql = await userStore();
    if (body.action === "signup") {
      const passwordHash = await bcrypt.hash(body.password, 12);
      const inserted = await sql`INSERT INTO resume_insight_users (email, password_hash) VALUES (${email}, ${passwordHash}) ON CONFLICT (email) DO NOTHING RETURNING email`;
      if (!inserted.length) return NextResponse.json({ error: "An account with this email already exists. Try signing in." }, { status: 409 });
    } else {
      const [user] = await sql`SELECT password_hash FROM resume_insight_users WHERE email = ${email} LIMIT 1`;
      if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
        return NextResponse.json({ error: "Email or password is incorrect." }, { status: 401 });
      }
    }
    const response = NextResponse.json({ user: { email } });
    response.cookies.set(COOKIE_NAME, createSession(email), cookieOptions());
    return response;
  } catch (error) {
    console.error("Authentication request failed:", error);
    const message = error instanceof Error && error.message.includes("configured")
      ? error.message
      : "Authentication is temporarily unavailable. Check your database configuration and try again.";
    return NextResponse.json({ error: message }, { status: 503 });
  } finally {
    await sql?.end({ timeout: 1 });
  }
}
