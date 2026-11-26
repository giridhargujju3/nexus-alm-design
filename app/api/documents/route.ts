import { createHash, randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { getAuthenticatedAccount } from "@/lib/api-auth"
import { ensureDatabase, pool, query } from "@/lib/database"

export const runtime = "nodejs"
const kinds = new Set(["operational-requirements", "system-requirements", "design", "test-plan", "other"])

export async function GET(request: NextRequest) {
  const account = await getAuthenticatedAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to view engineering documents." }, { status: 401 })
  const contentId = request.nextUrl.searchParams.get("contentId")
  const result = await query(
    `SELECT d.id, d.title, d.kind, d.current_revision AS "currentRevision", d.created_at AS "createdAt",
       d.updated_at AS "updatedAt", r.id AS "revisionId", r.filename, r.mime_type AS "mimeType",
       r.checksum, r.created_at AS "revisionCreatedAt",
       CASE WHEN $2::text IS NOT NULL THEN r.content_text ELSE left(r.content_text, 4000) END AS "contentPreview",
       CASE WHEN $2::text IS NOT NULL THEN r.content_text ELSE NULL END AS "contentText"
     FROM sdlm_documents d LEFT JOIN sdlm_document_revisions r
       ON r.document_id = d.id AND r.revision = d.current_revision
     WHERE d.account_id = $1 AND ($2::text IS NULL OR d.id = $2) ORDER BY d.updated_at DESC LIMIT 250`,
    [account.id, contentId],
  )
  return NextResponse.json({ documents: result.rows })
}

export async function POST(request: NextRequest) {
  const account = await getAuthenticatedAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to add an engineering document." }, { status: 401 })
  let body: { id?: string; title?: string; kind?: string; filename?: string; content?: string }
  try { body = await request.json() } catch { return NextResponse.json({ error: "Send document details as JSON." }, { status: 400 }) }
  const title = body.title?.trim()
  const content = body.content?.replace(/\0/g, "")
  const kind = body.kind ?? "other"
  if (!title || title.length > 200 || !content?.trim() || content.length > 1_000_000 || !kinds.has(kind)) {
    return NextResponse.json({ error: "Provide a title, a supported document type, and text content under 1 MB." }, { status: 400 })
  }
  const id = body.id?.trim() || randomUUID()
  const client = await (async () => { await ensureDatabase(); return pool.connect() })()
  try {
    await client.query("BEGIN")
    const existing = await client.query<{ current_revision: number; kind: string }>(
      "SELECT current_revision, kind FROM sdlm_documents WHERE id = $1 AND account_id = $2 FOR UPDATE", [id, account.id],
    )
    let revision = 1
    if (existing.rows[0]) {
      revision = existing.rows[0].current_revision + 1
      await client.query("UPDATE sdlm_documents SET title = $1, kind = $2, current_revision = $3, updated_at = now() WHERE id = $4 AND account_id = $5", [title, kind, revision, id, account.id])
    } else {
      await client.query("INSERT INTO sdlm_documents (id, account_id, title, kind) VALUES ($1, $2, $3, $4)", [id, account.id, title, kind])
    }
    const checksum = createHash("sha256").update(content).digest("hex")
    const revisionId = randomUUID()
    await client.query(
      `INSERT INTO sdlm_document_revisions (id, account_id, document_id, revision, filename, mime_type, content_text, checksum, created_by)
       VALUES ($1, $2, $3, $4, $5, 'text/plain', $6, $7, $8)`,
      [revisionId, account.id, id, revision, body.filename?.slice(0, 255) || null, content, checksum, account.id],
    )
    await client.query(
      `INSERT INTO sdlm_audit_events (id, account_id, actor_id, action, object_type, object_id, details)
       VALUES ($1, $2, $3, $4, 'document', $5, $6::jsonb)`,
      [randomUUID(), account.id, account.id, existing.rows[0] ? "document.revised" : "document.created", id, JSON.stringify({ revision, checksum, title })],
    )
    await client.query("COMMIT")
    const candidateLines = content.split(/\r?\n/).map((line, index) => ({ sourceReference: `line ${index + 1}`, statement: line.trim() }))
      .filter(row => row.statement.length > 15 && /\b(shall|must|should|required to)\b/i.test(row.statement))
      .slice(0, 300)
    return NextResponse.json({ id, revision, checksum, candidateLines }, { status: existing.rows[0] ? 200 : 201 })
  } catch (error) {
    await client.query("ROLLBACK")
    if ((error as { code?: string }).code === "23503") return NextResponse.json({ error: "Document not found in this workspace." }, { status: 404 })
    throw error
  } finally { client.release() }
}
