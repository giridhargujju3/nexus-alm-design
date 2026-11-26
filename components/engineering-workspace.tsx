"use client"

import { useCallback, useEffect, useState } from "react"
import { Activity, Check, ChevronRight, FileText, GitCommitHorizontal, Link2, Plus, ShieldCheck, Sparkles } from "lucide-react"

type Doc = { id: string; title: string; kind: string; currentRevision: number; updatedAt: string; contentText?: string; contentPreview?: string; filename?: string; checksum?: string }
type Requirement = { id: string; key: string; title: string; statement: string; requirementType: string; priority: string; status: string; version: number; documentId: string | null; documentRevision: number | null; sourceReference: string | null; documentTitle?: string; linkCount: number; testCount: number; approvedTestCount: number; designLinkCount: number; codeLinkCount: number }
type Design = { id: string; key: string; title: string; level: string; description: string; status: string }
type TestCase = { id: string; requirementId: string; requirementKey: string; title: string; steps: string[]; expectedResult: string; origin: string; status: string; version: number }
type Link = { id: string; requirementId: string; requirementKey: string; targetType: string; targetId: string; targetLabel: string; targetUrl: string | null }
type Data = { documents: Doc[]; requirements: Requirement[]; designs: Design[]; testCases: TestCase[]; links: Link[] }
const empty: Data = { documents: [], requirements: [], designs: [], testCases: [], links: [] }
function Pill({ children, tone = "gray" }: { children: React.ReactNode; tone?: string }) { return <span className={`pill ${tone}`}>{children}</span> }

export default function EngineeringWorkspace({ section }: { section: string }) {
  const [data, setData] = useState<Data>(empty)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [title, setTitle] = useState("")
  const [statement, setStatement] = useState("")
  const [selectedReq, setSelectedReq] = useState("")
  const [docId, setDocId] = useState("")
  const [docTitle, setDocTitle] = useState("")
  const [docKind, setDocKind] = useState("system-requirements")
  const [docText, setDocText] = useState("")
  const [candidates, setCandidates] = useState<{ sourceReference: string; statement: string }[]>([])
  const [designTitle, setDesignTitle] = useState("")
  const [designText, setDesignText] = useState("")
  const [linkTarget, setLinkTarget] = useState("")
  const [linkLabel, setLinkLabel] = useState("")
  const [linkUrl, setLinkUrl] = useState("")
  const [editingTestId, setEditingTestId] = useState("")
  const [testTitle, setTestTitle] = useState("")
  const [testSteps, setTestSteps] = useState("")
  const [testExpected, setTestExpected] = useState("")

  const load = useCallback(async () => {
    try {
      const [engineeringResponse, documentsResponse] = await Promise.all([fetch("/api/engineering", { cache: "no-store" }), fetch("/api/documents", { cache: "no-store" })])
      const engineering = await engineeringResponse.json()
      const documents = await documentsResponse.json()
      if (!engineeringResponse.ok || !documentsResponse.ok) throw new Error(engineering.error || documents.error || "Could not load SDLM records.")
      setData({ ...engineering, documents: documents.documents })
      setError("")
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not load SDLM records.") }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])

  const post = async (url: string, body: unknown) => {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Could not save the record.")
    return result
  }
  const patch = async (body: unknown) => {
    const response = await fetch("/api/engineering", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || "Could not update the record.")
    return result
  }
  const action = async (fn: () => Promise<void>) => {
    setError(""); setNotice("")
    try { await fn(); await load() }
    catch (cause) { setError(cause instanceof Error ? cause.message : "The operation failed.") }
  }
  const saveDocument = async () => action(async () => {
    if (!docTitle.trim() || !docText.trim()) throw new Error("Add a title and text content first.")
    const result = await post("/api/documents", { title: docTitle, kind: docKind, content: docText, id: docId || undefined })
    setDocId(result.id); setCandidates(result.candidateLines ?? []); setNotice(`Saved revision ${result.revision}. SHA-256 ${result.checksum.slice(0, 12)}…`)
  })
  const addCandidate = (candidate: { sourceReference: string; statement: string }, index: number) => action(async () => {
    const result = await post("/api/engineering", { type: "requirement", title: candidate.statement.slice(0, 120), statement: candidate.statement, requirementType: docKind === "operational-requirements" ? "operational" : "functional", priority: "medium", status: "proposed", documentId: docId, sourceReference: candidate.sourceReference })
    setCandidates(rows => rows.filter((_, rowIndex) => rowIndex !== index)); setNotice(`Created proposed requirement ${result.key}; review it before approval.`)
  })
  const createRequirement = () => action(async () => {
    const result = await post("/api/engineering", { type: "requirement", title, statement, requirementType: "functional", priority: "medium", status: "draft", documentId: docId || undefined })
    setTitle(""); setStatement(""); setNotice(`Created ${result.key}.`)
  })
  const generateTest = (requirement: Requirement) => action(async () => {
    const result = await post("/api/engineering", { type: "test-case", requirementId: requirement.id, title: `Verify: ${requirement.title}`, steps: ["Set up the system and required preconditions.", `Exercise the behavior stated by ${requirement.key}: ${requirement.statement}`, "Record the observed result and compare it with the requirement."], expectedResult: `The system behavior conforms to the approved requirement: ${requirement.statement}`, origin: "rule-template" })
    setNotice(`Created proposed test case ${result.id.slice(0, 8)} using a deterministic template. It needs review and has not been executed.`)
  })
  const createDesign = () => action(async () => {
    const result = await post("/api/engineering", { type: "design", title: designTitle, description: designText, level: "high-level" })
    setDesignTitle(""); setDesignText(""); setNotice(`Created design artifact ${result.key}.`)
  })
  const linkDesign = (design: Design) => action(async () => {
    if (!selectedReq) throw new Error("Select the requirement this design supports.")
    await post("/api/engineering", { type: "trace-link", requirementId: selectedReq, targetType: "design", targetId: design.id, targetLabel: `${design.key} · ${design.title}` })
    setNotice(`${design.key} linked to the selected requirement.`)
  })
  const createCodeLink = () => action(async () => {
    const targetUrl = linkUrl.trim()
    if (!/^https:\/\//.test(targetUrl)) throw new Error("Enter an HTTPS commit, file, or review URL as evidence.")
    await post("/api/engineering", { type: "trace-link", requirementId: selectedReq, targetType: "code", targetId: targetUrl, targetLabel: linkLabel || targetUrl, targetUrl })
    setLinkTarget(""); setLinkLabel(""); setLinkUrl(""); setNotice("Trace link saved with its source URL.")
  })
  const approve = (type: string, id: string) => action(async () => { await patch({ type, id, status: "approved" }); setNotice("Record approved and audit event saved.") })
  const saveTest = () => action(async () => {
    await patch({ type: "test-case", id: editingTestId, title: testTitle, steps: testSteps.split(/\r?\n/).map(step => step.trim()).filter(Boolean), expectedResult: testExpected })
    setEditingTestId(""); setNotice("Test case saved as a new proposed revision. Review it before approval; execution is still not recorded.")
  })
  const pageTitle = section === "Documents" ? "Engineering documents" : section === "Traceability" ? "Requirements traceability" : section === "Test Management" ? "Test case management" : section === "Architecture" ? "Design artifacts" : "Requirements management"

  return <>
    <div className="page-heading"><div><div className="eyebrow">SDLM ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> {section.toUpperCase()}</div><h1>{pageTitle}</h1><p>Versioned, account-scoped engineering records with source provenance and review history.</p></div></div>
    {error && <div className="repo-alert error" role="alert">{error}</div>}{notice && <div className="repo-alert success" role="status">{notice}</div>}
    {loading ? <div className="panel repository-empty">Loading saved engineering records…</div> : <>
      {section === "Documents" && <><div className="panel form-panel"><div className="panel-head"><div><h2>{docId ? "Add document revision" : "Ingest a document"}</h2><p>Paste searchable text. Every revision is stored with a SHA-256 checksum.</p></div><FileText size={18}/></div><label className="field-label">Document title<input value={docTitle} onChange={event => setDocTitle(event.target.value)} maxLength={200} placeholder="System Requirements Specification"/></label><label className="field-label">Document type<select value={docKind} onChange={event => setDocKind(event.target.value)}><option value="operational-requirements">Operational Requirements</option><option value="system-requirements">System Requirements Specification</option><option value="design">Software Design Document</option><option value="test-plan">Test plan</option><option value="other">Other</option></select></label><label className="field-label">Document text<textarea rows={9} value={docText} onChange={event => setDocText(event.target.value)} placeholder="Paste the document text here. Normative lines containing shall, must, should, or required to are surfaced as reviewable requirement candidates."/></label><div className="form-actions"><button className="button primary" onClick={() => void saveDocument()}><Plus size={14}/> Save document revision</button></div></div>
        {candidates.length > 0 && <div className="panel project-list-panel"><div className="panel-head"><div><h2>Requirement candidates</h2><p>Rule-based text matches only; create as proposed requirements and review before approval.</p></div><Pill>{candidates.length} candidates</Pill></div>{candidates.map((candidate, index) => <div className="evidence-row" key={`${candidate.sourceReference}-${index}`}><span className="task-id">{candidate.sourceReference}</span><div className="evidence-main"><strong>{candidate.statement}</strong></div><button className="button secondary" onClick={() => void addCandidate(candidate, index)}>Create proposed requirement</button></div>)}</div>}
        <RecordList title="Stored document revisions" empty="No documents ingested yet." rows={data.documents.map(doc => <div className="evidence-row" key={doc.id}><Pill tone="blue">{doc.kind}</Pill><div className="evidence-main"><strong>{doc.title}</strong><p>Revision {doc.currentRevision} · SHA-256 {doc.checksum?.slice(0, 16) ?? "checksum unavailable"}</p><small>Updated {new Date(doc.updatedAt).toLocaleString()}</small></div><button className="text-btn" onClick={() => void action(async () => { const response = await fetch(`/api/documents?contentId=${encodeURIComponent(doc.id)}`, { cache: "no-store" }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "Could not load document revision."); const current = result.documents[0]; setDocId(doc.id); setDocTitle(current.title); setDocKind(current.kind); setDocText(current.contentText ?? ""); setCandidates([]) })}>Add revision <ChevronRight size={14}/></button></div>)}/></>}

      {section === "Requirements" && <><div className="panel form-panel"><div className="panel-head"><div><h2>Create controlled requirement</h2><p>Keep statements atomic, testable, and attributable to a document revision.</p></div><Plus size={18}/></div><label className="field-label">Title<input value={title} onChange={event => setTitle(event.target.value)} placeholder="Requirement title"/></label><label className="field-label">Statement<textarea rows={3} value={statement} onChange={event => setStatement(event.target.value)} placeholder="The system shall…"/></label><label className="field-label">Source document<select value={docId} onChange={event => setDocId(event.target.value)}><option value="">No source document</option>{data.documents.map(doc => <option value={doc.id} key={doc.id}>{doc.title} · rev {doc.currentRevision}</option>)}</select></label><button className="button primary" onClick={() => void createRequirement()}><Plus size={14}/> Create draft requirement</button></div><div className="panel project-list-panel"><div className="panel-head"><div><h2>Requirements baseline</h2><p>{data.requirements.length} saved requirements · status changes are audited</p></div><button className="text-btn" onClick={() => window.location.assign("/api/engineering")}>Engineering data <ChevronRight size={14}/></button></div>{data.requirements.length ? data.requirements.map(requirement => <div className="evidence-row" key={requirement.id}><Pill tone={requirement.priority === "critical" || requirement.priority === "high" ? "amber" : "blue"}>{requirement.priority}</Pill><div className="evidence-main"><strong>{requirement.key} · {requirement.title}</strong><p>{requirement.statement}</p><small>{requirement.documentTitle ? `${requirement.documentTitle} rev ${requirement.documentRevision} · ${requirement.sourceReference ?? "document source"}` : "Manually entered requirement"} · {requirement.linkCount} trace links · {requirement.approvedTestCount}/{requirement.testCount} approved tests</small></div><div className="record-actions"><Pill tone={requirement.status === "approved" ? "green" : requirement.status === "rejected" ? "red" : "blue"}>{requirement.status}</Pill>{requirement.status !== "approved" && <button className="text-btn" onClick={() => void approve("requirement", requirement.id)}>Approve</button>}<button className="text-btn" onClick={() => void generateTest(requirement)}><Sparkles size={13}/> Draft test</button></div></div>) : <div className="repository-empty">Create a requirement or ingest a document to begin a controlled baseline.</div>}</div></>}

      {section === "Architecture" && <><div className="panel form-panel"><div className="panel-head"><div><h2>Capture a design artifact</h2><p>Record high-level and low-level design decisions with review status.</p></div><Activity size={18}/></div><label className="field-label">Title<input value={designTitle} onChange={event => setDesignTitle(event.target.value)} placeholder="Authentication service architecture"/></label><label className="field-label">Design description<textarea rows={5} value={designText} onChange={event => setDesignText(event.target.value)} placeholder="Describe components, interfaces, constraints, and decisions."/></label><button className="button primary" onClick={() => void createDesign()}><Plus size={14}/> Save design artifact</button></div><label className="field-label">Requirement to link<select value={selectedReq} onChange={event => setSelectedReq(event.target.value)}><option value="">Select requirement</option>{data.requirements.map(requirement => <option key={requirement.id} value={requirement.id}>{requirement.key} · {requirement.title}</option>)}</select></label><RecordList title="Design records" empty="No design artifacts saved yet." rows={data.designs.map(design => { const linkedRequirements = data.links.filter(link => link.targetType === "design" && link.targetId === design.id); const isLinked = linkedRequirements.some(link => link.requirementId === selectedReq); return <div className="evidence-row" key={design.id}><Pill tone="blue">{design.level}</Pill><div className="evidence-main"><strong>{design.key} · {design.title}</strong><p>{design.description}</p>{linkedRequirements.length > 0 ? <small className="design-link-state">Linked requirements: {linkedRequirements.map(link => link.requirementKey).join(", ")}</small> : <small className="design-link-state muted">No requirements linked yet</small>}</div><div className="record-actions"><Pill>{design.status}</Pill><button className="text-btn" disabled={!selectedReq || isLinked} onClick={() => void linkDesign(design)}>{isLinked ? "Linked" : "Link requirement"}</button>{design.status !== "approved" && <button className="text-btn" onClick={() => void approve("design", design.id)}>Approve</button>}</div></div> })}/></>}

      {section === "Test Management" && <>{editingTestId && <div className="panel form-panel"><div className="panel-head"><div><h2>Edit proposed test · revision {data.testCases.find(test => test.id === editingTestId)?.version ?? 1}</h2><p>Write concrete setup, actions, and observable outcomes. Saving creates a new proposed revision and resets approval.</p></div></div><label className="field-label">Test title<input value={testTitle} onChange={event => setTestTitle(event.target.value)}/></label><label className="field-label">Steps<textarea rows={6} value={testSteps} onChange={event => setTestSteps(event.target.value)} placeholder="One action per line"/></label><label className="field-label">Expected result<textarea rows={3} value={testExpected} onChange={event => setTestExpected(event.target.value)}/></label><div className="form-actions"><button className="button secondary" onClick={() => setEditingTestId("")}>Cancel</button><button className="button primary" onClick={() => void saveTest()}>Save proposed revision</button></div></div>}<div className="info-callout"><Sparkles size={15}/> Test drafts use a deterministic template from the selected requirement. They are proposals; SDLM has not executed or validated them.</div><RecordList title="Requirement-linked test cases" empty="Create requirements and use Draft test to propose test cases." rows={data.testCases.map(test => <div className="evidence-row" key={test.id}><Pill tone={test.status === "approved" ? "green" : "amber"}>{test.status}</Pill><div className="evidence-main"><strong>{test.requirementKey} · {test.title}</strong><p>{test.steps.join(" → ")}</p><small>Expected: {test.expectedResult}</small><code>Revision {test.version} · origin: {test.origin}; execution result: not recorded</code></div><div className="record-actions"><button className="text-btn" onClick={() => { setEditingTestId(test.id); setTestTitle(test.title); setTestSteps(test.steps.join("\n")); setTestExpected(test.expectedResult) }}>Edit draft</button>{test.status !== "approved" && <button className="text-btn" onClick={() => void approve("test-case", test.id)}>Approve draft</button>}</div></div>)}/></>}

      {section === "Traceability" && <><div className="panel form-panel"><div className="panel-head"><div><h2>Link implementation evidence</h2><p>Use a real commit or source-file URL from the connected repository for this application.</p></div><Link2 size={18}/></div><label className="field-label">Requirement<select value={selectedReq} onChange={event => setSelectedReq(event.target.value)}><option value="">Select requirement</option>{data.requirements.map(requirement => <option key={requirement.id} value={requirement.id}>{requirement.key} · {requirement.title}</option>)}</select></label><label className="field-label">Evidence label<input value={linkLabel} onChange={event => setLinkLabel(event.target.value)} placeholder="Commit SHA or source file and line"/></label><label className="field-label">HTTPS evidence URL<input value={linkUrl} onChange={event => setLinkUrl(event.target.value)} placeholder="Paste the actual GitHub/GitLab commit or file URL"/></label><small className="muted">Do not use a placeholder URL. SDLM accepts links inside a repository connected to this workspace.</small><button className="button primary" disabled={!selectedReq} onClick={() => void createCodeLink()}><Link2 size={14}/> Add code evidence</button></div><div className="coverage-row"><div className="panel coverage-score"><div className="score-ring"><strong>{data.requirements.length ? Math.round(data.requirements.filter(row => row.designLinkCount > 0 && row.approvedTestCount > 0 && row.codeLinkCount > 0).length / data.requirements.length * 100) : 0}%</strong></div><div><h3>Requirements linked across design, approved test, and code</h3><p>This measures linked artifacts only; it does not mean tests were executed or requirements were verified.</p></div></div><div className="panel coverage-metric"><strong>{data.requirements.length}</strong><span>Requirements</span></div><div className="panel coverage-metric"><strong>{data.links.length}</strong><span>Trace links</span></div><div className="panel coverage-metric"><strong>{data.requirements.filter(row => row.designLinkCount === 0 || row.approvedTestCount === 0 || row.codeLinkCount === 0).length}</strong><span>Missing artifact links</span></div></div><RecordList title="Bidirectional traceability matrix" empty="Add requirements and links to populate the matrix." rows={data.requirements.map(requirement => { const designLinks = data.links.filter(link => link.requirementId === requirement.id && link.targetType === "design"); const testLinks = data.testCases.filter(test => test.requirementId === requirement.id); const codeLinks = data.links.filter(link => link.requirementId === requirement.id && link.targetType === "code"); const traceComplete = designLinks.length > 0 && requirement.approvedTestCount > 0 && codeLinks.length > 0; const tracePartial = designLinks.length > 0 || testLinks.length > 0 || codeLinks.length > 0; return <div className="evidence-row" key={requirement.id}><Pill tone={traceComplete ? "green" : tracePartial ? "amber" : "red"}>{traceComplete ? "Artifacts linked" : tracePartial ? "Partial" : "Gap"}</Pill><div className="evidence-main"><strong>{requirement.key} · {requirement.title}</strong><p>{requirement.statement}</p><small>Design: {designLinks.map(link => link.targetLabel).join(", ") || "missing"} · Approved tests: {requirement.approvedTestCount}/{testLinks.length} · Code links: {codeLinks.length}</small>{data.links.filter(link => link.requirementId === requirement.id).map(link => <a className="finding-source-link" key={link.id} href={link.targetUrl ?? undefined} target="_blank" rel="noreferrer">{link.targetType}: {link.targetLabel}</a>)}</div><Pill tone={requirement.status === "approved" ? "green" : "amber"}>{requirement.status}</Pill></div> })}/></>}
    </>}
  </>
}

function RecordList({ title, empty, rows }: { title: string; empty: string; rows: React.ReactNode[] }) {
  return <div className="panel project-list-panel"><div className="panel-head"><div><h2>{title}</h2></div></div>{rows.length ? rows : <div className="repository-empty"><ShieldCheck size={20}/>{empty}</div>}</div>
}
