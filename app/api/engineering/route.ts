import { randomUUID } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { getAuthenticatedAccount } from "@/lib/api-auth"
import { query } from "@/lib/database"

export const runtime = "nodejs"

export async function GET(request: NextRequest) {
  const account = await getAuthenticatedAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to view engineering lifecycle data." }, { status: 401 })
  const [documents, requirements, designs, tests, links] = await Promise.all([
    query(`SELECT id, title, kind, current_revision AS "currentRevision", updated_at AS "updatedAt" FROM sdlm_documents WHERE account_id = $1 ORDER BY updated_at DESC`, [account.id]),
    query(`SELECT q.id, q.key, q.title, q.statement, q.requirement_type AS "requirementType", q.priority, q.status, q.version,
      q.document_id AS "documentId", q.document_revision AS "documentRevision", q.source_reference AS "sourceReference",
      q.created_at AS "createdAt", q.updated_at AS "updatedAt", d.title AS "documentTitle",
      count(DISTINCT l.id)::int AS "linkCount", count(DISTINCT t.id)::int AS "testCount",
      count(DISTINCT CASE WHEN t.status = 'approved' THEN t.id END)::int AS "approvedTestCount",
      count(DISTINCT CASE WHEN l.target_type = 'design' THEN l.id END)::int AS "designLinkCount",
      count(DISTINCT CASE WHEN l.target_type = 'code' THEN l.id END)::int AS "codeLinkCount"
      FROM sdlm_requirements q LEFT JOIN sdlm_documents d ON d.id = q.document_id
      LEFT JOIN sdlm_trace_links l ON l.requirement_id = q.id
      LEFT JOIN sdlm_test_cases t ON t.requirement_id = q.id
      WHERE q.account_id = $1 GROUP BY q.id, d.title ORDER BY q.updated_at DESC`, [account.id]),
    query(`SELECT id, key, title, level, description, status, document_id AS "documentId", document_revision AS "documentRevision", created_at AS "createdAt" FROM sdlm_design_artifacts WHERE account_id = $1 ORDER BY updated_at DESC`, [account.id]),
    query(`SELECT t.id, t.requirement_id AS "requirementId", q.key AS "requirementKey", t.title, t.steps, t.expected_result AS "expectedResult", t.origin, t.status, t.version, t.created_at AS "createdAt" FROM sdlm_test_cases t JOIN sdlm_requirements q ON q.id = t.requirement_id WHERE t.account_id = $1 ORDER BY t.created_at DESC`, [account.id]),
    query(`SELECT l.id, l.requirement_id AS "requirementId", q.key AS "requirementKey", l.target_type AS "targetType", l.target_id AS "targetId", l.target_label AS "targetLabel", l.target_url AS "targetUrl", l.created_at AS "createdAt" FROM sdlm_trace_links l JOIN sdlm_requirements q ON q.id = l.requirement_id WHERE l.account_id = $1 ORDER BY l.created_at DESC`, [account.id]),
  ])
  return NextResponse.json({ documents: documents.rows, requirements: requirements.rows, designs: designs.rows, testCases: tests.rows, links: links.rows })
}

export async function POST(request: NextRequest) {
  const account = await getAuthenticatedAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to update engineering lifecycle data." }, { status: 401 })
  let body: Record<string, unknown>
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }) }
  const type = body.type
  const id = randomUUID()
  const audit = async (action: string, objectType: string, objectId: string, details: Record<string, unknown>) => query(
    `INSERT INTO sdlm_audit_events (id, account_id, actor_id, action, object_type, object_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [randomUUID(), account.id, account.id, action, objectType, objectId, JSON.stringify(details)],
  )
  if (type === "requirement") {
    const title = String(body.title ?? "").trim()
    const statement = String(body.statement ?? "").trim()
    const requirementType = String(body.requirementType ?? "functional")
    const priority = String(body.priority ?? "medium")
    const status = String(body.status ?? "draft")
    const documentId = body.documentId ? String(body.documentId) : null
    const sourceReference = body.sourceReference ? String(body.sourceReference).slice(0, 300) : null
    if (!title || title.length > 240 || !statement || statement.length > 10000 || !["operational", "functional", "non-functional", "interface", "safety"].includes(requirementType) || !["critical", "high", "medium", "low"].includes(priority) || !["draft", "proposed", "in-review", "approved", "rejected", "obsolete"].includes(status)) return NextResponse.json({ error: "Requirement fields are invalid." }, { status: 400 })
    if (documentId) {
      const doc = await query<{ currentRevision: number }>("SELECT current_revision AS \"currentRevision\" FROM sdlm_documents WHERE id = $1 AND account_id = $2", [documentId, account.id])
      if (!doc.rows[0]) return NextResponse.json({ error: "Source document is not in this workspace." }, { status: 404 })
      const revision = Number(body.documentRevision ?? doc.rows[0].currentRevision)
      if (!Number.isInteger(revision) || revision < 1 || revision > doc.rows[0].currentRevision) return NextResponse.json({ error: "Source document revision is invalid." }, { status: 400 })
      const key = `REQ-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`
      await query(`INSERT INTO sdlm_requirements (id, account_id, document_id, document_revision, source_reference, "key", title, statement, requirement_type, priority, status, created_by, updated_by)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$12)`, [id, account.id, documentId, revision, sourceReference, key, title, statement, requirementType, priority, status, account.id])
      await audit("requirement.created", "requirement", id, { key, status, documentId, revision })
      return NextResponse.json({ id, key }, { status: 201 })
    }
    const key = `REQ-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`
    await query(`INSERT INTO sdlm_requirements (id, account_id, source_reference, "key", title, statement, requirement_type, priority, status, created_by, updated_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10)`, [id, account.id, sourceReference, key, title, statement, requirementType, priority, status, account.id])
    await audit("requirement.created", "requirement", id, { key, status })
    return NextResponse.json({ id, key }, { status: 201 })
  }
  if (type === "design") {
    const title = String(body.title ?? "").trim(); const description = String(body.description ?? "").trim(); const level = String(body.level ?? "high-level")
    if (!title || !description || !["high-level", "low-level", "architecture"].includes(level)) return NextResponse.json({ error: "Design artifact fields are invalid." }, { status: 400 })
    const key = `DES-${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`
    await query(`INSERT INTO sdlm_design_artifacts (id, account_id, key, title, level, description, created_by) VALUES ($1,$2,$3,$4,$5,$6,$7)`, [id, account.id, key, title, level, description, account.id])
    await audit("design.created", "design", id, { key, level })
    return NextResponse.json({ id, key }, { status: 201 })
  }
  if (type === "test-case") {
    const requirementId = String(body.requirementId ?? ""); const title = String(body.title ?? "").trim(); const expectedResult = String(body.expectedResult ?? "").trim()
    const steps = Array.isArray(body.steps) ? body.steps.map(step => String(step).slice(0, 1000)).slice(0, 50) : []
    const requirement = await query<{ id: string }>("SELECT id FROM sdlm_requirements WHERE id = $1 AND account_id = $2", [requirementId, account.id])
    if (!requirement.rows[0]) return NextResponse.json({ error: "Choose a requirement from this workspace." }, { status: 404 })
    if (!title || !expectedResult || steps.length === 0) return NextResponse.json({ error: "A test case needs a title, steps, and expected result." }, { status: 400 })
    await query(`INSERT INTO sdlm_test_cases (id, account_id, requirement_id, title, steps, expected_result, origin, created_by)
      VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7,$8)`, [id, account.id, requirementId, title, JSON.stringify(steps), expectedResult, body.origin === "manual" ? "manual" : "rule-template", account.id])
    await query(`INSERT INTO sdlm_trace_links (id, account_id, requirement_id, target_type, target_id, target_label, created_by)
      VALUES ($1,$2,$3,'test-case',$4,$5,$6) ON CONFLICT DO NOTHING`, [randomUUID(), account.id, requirementId, id, title, account.id])
    await audit("test-case.proposed", "test-case", id, { requirementId, origin: body.origin === "manual" ? "manual" : "rule-template" })
    return NextResponse.json({ id, status: "proposed" }, { status: 201 })
  }
  if (type === "trace-link") {
    const requirementId = String(body.requirementId ?? ""); const targetType = String(body.targetType ?? ""); const targetId = String(body.targetId ?? ""); const targetLabel = String(body.targetLabel ?? "").trim(); const targetUrl = body.targetUrl ? String(body.targetUrl) : null
    if (!["design", "test-case", "code", "finding", "release"].includes(targetType) || !targetId || !targetLabel || targetLabel.length > 500) return NextResponse.json({ error: "Trace link details are invalid." }, { status: 400 })
    if (targetUrl) {
      try {
        const parsed = new URL(targetUrl)
        if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error("invalid")
      } catch { return NextResponse.json({ error: "Trace evidence links must be HTTPS URLs without embedded credentials." }, { status: 400 }) }
    }
    const requirement = await query<{ id: string }>("SELECT id FROM sdlm_requirements WHERE id = $1 AND account_id = $2", [requirementId, account.id])
    if (!requirement.rows[0]) return NextResponse.json({ error: "Requirement is not in this workspace." }, { status: 404 })
    if (targetType === "design") {
      const target = await query<{ id: string }>("SELECT id FROM sdlm_design_artifacts WHERE id = $1 AND account_id = $2", [targetId, account.id])
      if (!target.rows[0]) return NextResponse.json({ error: "Design artifact is not in this workspace." }, { status: 404 })
    }
    if (targetType === "test-case") {
      const target = await query<{ id: string }>("SELECT id FROM sdlm_test_cases WHERE id = $1 AND account_id = $2 AND requirement_id = $3", [targetId, account.id, requirementId])
      if (!target.rows[0]) return NextResponse.json({ error: "Test case is not linked to this requirement." }, { status: 404 })
    }
    if (targetType === "code") {
      if (!targetUrl) return NextResponse.json({ error: "Code evidence must include an HTTPS source URL." }, { status: 400 })
      const repository = await query<{ url: string }>("SELECT url FROM sdlm_repositories WHERE account_id = $1", [account.id])
      if (!repository.rows.some(row => targetUrl.startsWith(`${row.url}/`) || targetUrl === row.url)) return NextResponse.json({ error: "Code evidence must point inside a repository connected to this workspace." }, { status: 400 })
    }
    if (targetType === "finding") {
      const target = await query<{ id: string }>("SELECT id FROM sdlm_findings WHERE id = $1 AND account_id = $2", [targetId, account.id])
      if (!target.rows[0]) return NextResponse.json({ error: "Finding is not in this workspace." }, { status: 404 })
    }
    if (targetType === "release") return NextResponse.json({ error: "Release records are not implemented yet; this link type is reserved." }, { status: 501 })
    await query(`INSERT INTO sdlm_trace_links (id, account_id, requirement_id, target_type, target_id, target_label, target_url, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (requirement_id, target_type, target_id) DO NOTHING`, [id, account.id, requirementId, targetType, targetId, targetLabel, targetUrl, account.id])
    await audit("trace-link.created", "requirement", requirementId, { targetType, targetId, targetLabel })
    return NextResponse.json({ id }, { status: 201 })
  }
  return NextResponse.json({ error: "Unsupported engineering record type." }, { status: 400 })
}

export async function PATCH(request: NextRequest) {
  const account = await getAuthenticatedAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to update engineering lifecycle data." }, { status: 401 })
  let body: { type?: string; id?: string; status?: string; title?: string; expectedResult?: string; steps?: unknown }
  try { body = await request.json() } catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }) }
  const { type, id, status } = body
  if (!id) return NextResponse.json({ error: "Choose a record." }, { status: 400 })
  if (type === "test-case" && body.title !== undefined) {
    const title = body.title.trim()
    const expectedResult = body.expectedResult?.trim() ?? ""
    const steps = Array.isArray(body.steps) ? body.steps.map(step => String(step).trim()).filter(Boolean).slice(0, 50) : []
    if (!title || title.length > 240 || !expectedResult || expectedResult.length > 5000 || !steps.length || steps.some(step => step.length > 1000)) return NextResponse.json({ error: "Provide a title, expected result, and one or more steps (maximum 50)." }, { status: 400 })
    const result = await query(`UPDATE sdlm_test_cases SET title = $1, steps = $2::jsonb, expected_result = $3, status = 'proposed', version = version + 1, updated_at = now() WHERE id = $4 AND account_id = $5 RETURNING id, version`, [title, JSON.stringify(steps), expectedResult, id, account.id])
    if (!result.rows[0]) return NextResponse.json({ error: "Test case not found in this workspace." }, { status: 404 })
    await query(`INSERT INTO sdlm_audit_events (id, account_id, actor_id, action, object_type, object_id, details) VALUES ($1,$2,$3,'test-case.revised','test-case',$4,$5::jsonb)`, [randomUUID(), account.id, account.id, id, JSON.stringify({ version: result.rows[0].version, status: "proposed" })])
    return NextResponse.json({ ok: true, version: result.rows[0].version, status: "proposed" })
  }
  if (!status) return NextResponse.json({ error: "Choose a status." }, { status: 400 })
  const table = type === "requirement" ? "sdlm_requirements" : type === "design" ? "sdlm_design_artifacts" : type === "test-case" ? "sdlm_test_cases" : null
  const allowed = type === "requirement" ? ["draft", "proposed", "in-review", "approved", "rejected", "obsolete"] : type === "test-case" ? ["proposed", "in-review", "approved", "rejected"] : ["draft", "in-review", "approved", "rejected", "obsolete"]
  if (!table || !allowed.includes(status)) return NextResponse.json({ error: "Record type or status is invalid." }, { status: 400 })
  const result = await query(`UPDATE ${table} SET status = $1, updated_at = now() WHERE id = $2 AND account_id = $3 RETURNING id`, [status, id, account.id])
  if (!result.rowCount) return NextResponse.json({ error: "Record not found in this workspace." }, { status: 404 })
  await query(`INSERT INTO sdlm_audit_events (id, account_id, actor_id, action, object_type, object_id, details) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb)`, [randomUUID(), account.id, account.id, `${type}.status_changed`, type, id, JSON.stringify({ status })])
  return NextResponse.json({ ok: true })
}
