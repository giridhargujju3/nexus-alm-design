import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"
import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-store"
import { query } from "@/lib/database"

export const runtime = "nodejs"

const scrypt = promisify(scryptCallback)
const SESSION_LIFETIME = 1000 * 60 * 60 * 24 * 14

type AuthAccount = { id: string; name: string; email: string; role: string; salt: string; passwordHash: string; createdAt: string }

function publicUser(account: Pick<AuthAccount, "name" | "email" | "role">) {
  return { name: account.name, email: account.email, role: account.role }
}

function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.AUTH_COOKIE_SECURE === "true" || (!process.env.AUTH_COOKIE_SECURE && process.env.NODE_ENV === "production"),
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_LIFETIME / 1000,
  })
}

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (!token) return NextResponse.json({ user: null })

  const tokenHash = createHash("sha256").update(token).digest("hex")
  const result = await query<{ name: string; email: string; role: string }>(
    `SELECT a.name, a.email, a.role
     FROM sdlm_sessions s JOIN sdlm_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  return NextResponse.json({ user: result.rows[0] ?? null })
}

export async function POST(request: NextRequest) {
  let body: { mode?: string; name?: string; email?: string; password?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }

  if (body.mode === "logout") {
    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
    if (token) {
      const tokenHash = createHash("sha256").update(token).digest("hex")
      await query("DELETE FROM sdlm_sessions WHERE token_hash = $1", [tokenHash])
    }
    const response = NextResponse.json({ ok: true })
    response.cookies.set(SESSION_COOKIE_NAME, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 })
    return response
  }

  const email = body.email?.trim().toLowerCase() ?? ""
  const password = body.password ?? ""
  if (!/^\S+@\S+\.\S+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 })
  if (password.length < 8) return NextResponse.json({ error: "Use a password with at least 8 characters." }, { status: 400 })

  let account: AuthAccount | undefined

  if (body.mode === "create") {
    const name = body.name?.trim() ?? ""
    if (name.length < 2) return NextResponse.json({ error: "Enter your full name to create an account." }, { status: 400 })
    const salt = randomBytes(16).toString("hex")
    const passwordHash = (await scrypt(password, salt, 64)) as Buffer
    account = {
      id: randomBytes(16).toString("hex"),
      name,
      email,
      role: "Workspace member",
      salt,
      passwordHash: passwordHash.toString("hex"),
      createdAt: new Date().toISOString(),
    }
    try {
      await query(
        `INSERT INTO sdlm_accounts (id, name, email, role, salt, password_hash, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [account.id, account.name, account.email, account.role, account.salt, account.passwordHash, account.createdAt],
      )
    } catch (error) {
      if ((error as { code?: string }).code === "23505") {
        return NextResponse.json({ error: "An account with this email already exists. Sign in instead." }, { status: 409 })
      }
      throw error
    }
  } else if (body.mode === "signin") {
    const result = await query<AuthAccount>(
      `SELECT id, name, email, role, salt, password_hash AS "passwordHash", created_at AS "createdAt"
       FROM sdlm_accounts WHERE lower(email) = $1 LIMIT 1`,
      [email],
    )
    account = result.rows[0]
    if (!account) return NextResponse.json({ error: "No account found for this email. Create an account first." }, { status: 401 })
    const actual = (await scrypt(password, account.salt, 64)) as Buffer
    const expected = Buffer.from(account.passwordHash, "hex")
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return NextResponse.json({ error: "The password doesn’t match this account. Try again." }, { status: 401 })
    }
  } else {
    return NextResponse.json({ error: "Choose sign in or create account." }, { status: 400 })
  }

  if (!account) return NextResponse.json({ error: "We couldn’t find that account. Please try again." }, { status: 401 })

  const token = randomBytes(32).toString("hex")
  const tokenHash = createHash("sha256").update(token).digest("hex")
  await query("DELETE FROM sdlm_sessions WHERE expires_at <= now()")
  await query("INSERT INTO sdlm_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)", [tokenHash, account.id, new Date(Date.now() + SESSION_LIFETIME)])

  const response = NextResponse.json({ user: publicUser(account) })
  setSessionCookie(response, token)
  return response
}
