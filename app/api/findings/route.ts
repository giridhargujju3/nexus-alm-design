import { createHash } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-store"
import { query } from "@/lib/database"

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (!token) return NextResponse.json({ error: "Sign in to view findings." }, { status: 401 })
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const account = await query<{ id: string }>(
    `SELECT a.id FROM sdlm_sessions s JOIN sdlm_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  if (!account.rows[0]) return NextResponse.json({ error: "Sign in to view findings." }, { status: 401 })
  const runId = new URL(request.url).searchParams.get("runId")
  const result = await query(
    `SELECT f.id, f.run_id AS "runId", f.snapshot_id AS "snapshotId", f.severity, f.category,
      f.title, f.detail, f.file_path AS "filePath", f.line_number AS "lineNumber", f.evidence,
      f.state, f.created_at AS "createdAt", r.full_name AS "repositoryName", r.url AS "repositoryUrl",
      r.provider, s.commit_sha AS "commitSha"
     FROM sdlm_findings f
     JOIN sdlm_verification_runs v ON v.id = f.run_id
     JOIN sdlm_repositories r ON r.id = v.repository_id
     JOIN sdlm_snapshots s ON s.id = f.snapshot_id
     WHERE f.account_id = $1 AND (
       ($2::text IS NOT NULL AND f.run_id = $2) OR
       ($2::text IS NULL AND f.run_id = (
         SELECT latest.id FROM sdlm_verification_runs latest
         WHERE latest.account_id = $1 AND latest.repository_id = v.repository_id AND latest.status = 'completed'
         ORDER BY latest.completed_at DESC LIMIT 1
       ))
     )
     ORDER BY f.created_at DESC, f.severity LIMIT 250`,
    [account.rows[0].id, runId],
  )
  return NextResponse.json({ findings: result.rows })
}
