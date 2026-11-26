import { createHash, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-store"
import { query } from "@/lib/database"

export const runtime = "nodejs"

async function currentAccount(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (!token) return null
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const result = await query<{ id: string }>(
    `SELECT a.id FROM sdlm_sessions s JOIN sdlm_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  return result.rows[0] ?? null
}

export async function GET(request: NextRequest) {
  const account = await currentAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to view verification results." }, { status: 401 })
  const result = await query(
    `SELECT v.id, v.repository_id AS "repositoryId", r.full_name AS "repositoryName",
      r.url AS "repositoryUrl", r.provider,
      v.snapshot_id AS "snapshotId", s.commit_sha AS "commitSha", s.branch,
      v.status, v.progress, v.stage, v.summary, v.error,
      v.created_at AS "createdAt", v.completed_at AS "completedAt"
     FROM sdlm_verification_runs v
     JOIN sdlm_repositories r ON r.id = v.repository_id
     LEFT JOIN sdlm_snapshots s ON s.id = v.snapshot_id
     WHERE v.account_id = $1 ORDER BY v.created_at DESC LIMIT 30`,
    [account.id],
  )
  return NextResponse.json({ verifications: result.rows })
}

export async function POST(request: NextRequest) {
  const account = await currentAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to start verification." }, { status: 401 })
  let body: { repositoryId?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Choose a connected repository." }, { status: 400 })
  }
  const repositoryId = body.repositoryId?.trim()
  if (!repositoryId) return NextResponse.json({ error: "Choose a connected repository." }, { status: 400 })
  const repository = await query<{ id: string }>(
    "SELECT id FROM sdlm_repositories WHERE id = $1 AND account_id = $2",
    [repositoryId, account.id],
  )
  if (!repository.rows[0]) return NextResponse.json({ error: "That repository is not connected to your workspace." }, { status: 404 })

  const existing = await query<{ id: string }>(
    `SELECT id FROM sdlm_verification_runs WHERE account_id = $1 AND repository_id = $2
     AND status IN ('queued', 'running') LIMIT 1`,
    [account.id, repositoryId],
  )
  if (existing.rows[0]) return NextResponse.json({ id: existing.rows[0].id, alreadyRunning: true }, { status: 202 })

  const id = randomUUID()
  try {
    await query(
      `INSERT INTO sdlm_verification_runs (id, account_id, repository_id, status, progress, stage)
       VALUES ($1, $2, $3, 'queued', 0, 'Waiting for verification worker')`,
      [id, account.id, repositoryId],
    )
  } catch (error) {
    if ((error as { code?: string }).code !== "23505") throw error
    const active = await query<{ id: string }>(
      `SELECT id FROM sdlm_verification_runs WHERE account_id = $1 AND repository_id = $2
       AND status IN ('queued', 'running') LIMIT 1`,
      [account.id, repositoryId],
    )
    if (active.rows[0]) return NextResponse.json({ id: active.rows[0].id, alreadyRunning: true }, { status: 202 })
    throw error
  }
  return NextResponse.json({ id, status: "queued" }, { status: 202 })
}
