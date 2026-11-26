import { createHash, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-store"
import { query } from "@/lib/database"

export const runtime = "nodejs"

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (!token) return NextResponse.json({ error: "Sign in to update a finding." }, { status: 401 })
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const account = await query<{ id: string }>(
    `SELECT a.id FROM sdlm_sessions s JOIN sdlm_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  if (!account.rows[0]) return NextResponse.json({ error: "Sign in to update a finding." }, { status: 401 })
  let body: { state?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Choose a valid finding state." }, { status: 400 })
  }
  if (!body.state || !["Open", "Needs review", "Accepted", "Resolved"].includes(body.state)) {
    return NextResponse.json({ error: "Choose Open, Needs review, Accepted, or Resolved." }, { status: 400 })
  }
  const { id } = await context.params
  const updated = await query<{ id: string; state: string }>(
    "UPDATE sdlm_findings SET state = $3 WHERE id = $1 AND account_id = $2 RETURNING id, state",
    [id, account.rows[0].id, body.state],
  )
  if (!updated.rows[0]) return NextResponse.json({ error: "Finding not found." }, { status: 404 })
  await query(
    `INSERT INTO sdlm_audit_events (id, account_id, actor_id, action, object_type, object_id, details)
     VALUES ($1, $2, $2, 'finding.status_changed', 'finding', $3, $4::jsonb)`,
    [randomUUID(), account.rows[0].id, id, JSON.stringify({ state: body.state })],
  )
  return NextResponse.json({ finding: updated.rows[0] })
}
