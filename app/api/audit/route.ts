import { NextRequest, NextResponse } from "next/server"
import { getAuthenticatedAccount } from "@/lib/api-auth"
import { query } from "@/lib/database"

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  const account = await getAuthenticatedAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to view audit history." }, { status: 401 })
  const result = await query(
    `SELECT e.id, e.action, e.object_type AS "objectType", e.object_id AS "objectId", e.details,
       e.created_at AS "createdAt", a.name AS "actorName", a.email AS "actorEmail"
     FROM sdlm_audit_events e JOIN sdlm_accounts a ON a.id = e.actor_id
     WHERE e.account_id = $1 ORDER BY e.created_at DESC LIMIT 500`,
    [account.id],
  )
  return NextResponse.json({ events: result.rows })
}
