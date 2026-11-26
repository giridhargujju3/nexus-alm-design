import { createHash } from "node:crypto"
import type { NextRequest } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-store"
import { query } from "@/lib/database"

export type AuthenticatedAccount = { id: string; name: string; email: string; role: string }

export async function getAuthenticatedAccount(request: NextRequest): Promise<AuthenticatedAccount | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (!token) return null
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const result = await query<AuthenticatedAccount>(
    `SELECT a.id, a.name, a.email, a.role
     FROM sdlm_sessions s JOIN sdlm_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  return result.rows[0] ?? null
}
