"use client"

import { useEffect, useMemo, useState } from "react"
import { Archive, BookOpen, ChevronRight, LockKeyhole, Search, Send, Sparkles } from "lucide-react"

type DocumentRecord = { id: string; title: string; kind: string; currentRevision: number; checksum: string; contentPreview: string; updatedAt: string }
type AuditRecord = { id: string; action: string; objectType: string; objectId: string; details: Record<string, unknown>; createdAt: string; actorName: string; actorEmail: string }

export default function WorkspaceIntelligence({ section }: { section: string }) {
  const [documents, setDocuments] = useState<DocumentRecord[]>([])
  const [events, setEvents] = useState<AuditRecord[]>([])
  const [filter, setFilter] = useState("")
  const [question, setQuestion] = useState("")
  const [answer, setAnswer] = useState("")
  const [sources, setSources] = useState<{ type: string; id: string; title: string; revision?: number; status?: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    let active = true
    const url = section === "Audit Logs" ? "/api/audit" : "/api/documents"
    fetch(url, { cache: "no-store" }).then(async response => {
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not load workspace data.")
      if (active) { if (section === "Audit Logs") setEvents(result.events); else setDocuments(result.documents) }
    }).catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Could not load workspace data.") }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [section])
  const filteredDocuments = useMemo(() => documents.filter(doc => `${doc.title} ${doc.kind} ${doc.contentPreview}`.toLowerCase().includes(filter.toLowerCase())), [documents, filter])
  const filteredEvents = useMemo(() => events.filter(event => `${event.actorName} ${event.action} ${event.objectType} ${event.objectId}`.toLowerCase().includes(filter.toLowerCase())), [events, filter])
  const ask = async () => {
    if (!question.trim()) return
    setBusy(true); setError(""); setAnswer(""); setSources([])
    try {
      const response = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "The assistant request failed.")
      setAnswer(result.answer); setSources(result.sources)
    } catch (cause) { setError(cause instanceof Error ? cause.message : "The assistant request failed.") }
    finally { setBusy(false) }
  }
  const isAudit = section === "Audit Logs"
  const isAssistant = section === "AI Assistant"
  return <>
    <div className="page-heading"><div><div className="eyebrow">SDLM ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> {section.toUpperCase()}</div><h1>{isAudit ? "Audit history" : isAssistant ? "On-premise engineering assistant" : "Knowledge base"}</h1><p>{isAudit ? "Persisted record changes from the authenticated workspace." : isAssistant ? "Answers use saved workspace evidence and your configured local AI service." : "Search ingested document revisions and inspect their source text."}</p></div></div>
    {error && <div className="repo-alert error" role="alert">{error}</div>}
    {isAssistant ? <div className="assistant-layout"><div className="assistant-main panel"><div className="assistant-empty"><div className="assistant-mark"><Sparkles size={21}/></div><h2>Ask about your engineering evidence</h2><p>Answers cite saved document revisions, requirements, and verification findings. AI output is advisory and must be reviewed by a qualified person.</p></div><form className="chat-input" onSubmit={event => { event.preventDefault(); void ask() }}><input value={question} onChange={event => setQuestion(event.target.value)} placeholder="Ask about a requirement, design gap, or finding…"/><button className="button primary" disabled={busy || !question.trim()}><Send size={14}/>{busy ? "Thinking…" : "Ask local AI"}</button></form>{answer && <div className="assistant-response"><strong>Advisory response</strong><p>{answer}</p><div className="source-list"><b>Workspace sources</b>{sources.map(source => <span key={`${source.type}-${source.id}`}>{source.type}: {source.id} · {source.title}{source.revision ? ` · rev ${source.revision}` : ""}</span>)}</div></div>}</div><aside className="panel assistant-context"><h3>AI service status</h3><p>SDLM sends questions only to the configured server-side local model endpoint.</p><div className="context-note"><LockKeyhole size={15}/> Configure SDLM_AI_BASE_URL and SDLM_AI_MODEL. No model is configured in this workspace unless the server environment provides both.</div></aside></div> : <><div className="toolbar panel"><label className="table-search"><Search size={15}/><input value={filter} onChange={event => setFilter(event.target.value)} placeholder={isAudit ? "Search audit events…" : "Search indexed documents…"}/></label><span className="view-label">{loading ? "Loading…" : isAudit ? `${filteredEvents.length} events` : `${filteredDocuments.length} documents`}</span></div>
      {isAudit ? <div className="panel project-list-panel"><div className="project-table-wrap"><table><thead><tr><th>ACTOR</th><th>ACTION</th><th>RECORD</th><th>DETAILS</th><th>TIMESTAMP</th></tr></thead><tbody>{filteredEvents.map(event => <tr key={event.id}><td><strong>{event.actorName}</strong><small>{event.actorEmail}</small></td><td>{event.action}</td><td><code>{event.objectType} · {event.objectId.slice(0, 12)}</code></td><td><code>{JSON.stringify(event.details)}</code></td><td>{new Date(event.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>{!loading && !filteredEvents.length && <div className="repository-empty"><Archive size={20}/>{events.length ? "No audit events match this search." : "No SDLM audit events have been recorded yet."}</div>}</div> : <div className="panel project-list-panel"><div className="panel-head"><div><h2>Indexed source documents</h2><p>Preview from each latest saved revision. Search is limited to each stored preview.</p></div><BookOpen size={18}/></div>{filteredDocuments.map(doc => <article className="evidence-row knowledge-record" key={doc.id}><span className="kpi-icon blue"><BookOpen size={15}/></span><div className="evidence-main"><strong>{doc.title}</strong><p>{doc.kind} · revision {doc.currentRevision} · checksum {doc.checksum?.slice(0, 20) ?? "unavailable"}</p><small>{doc.contentPreview.slice(0, 1000)}{doc.contentPreview.length > 1000 ? "…" : ""}</small></div><time>{new Date(doc.updatedAt).toLocaleDateString()}</time></article>)}{!loading && !filteredDocuments.length && <div className="repository-empty">{documents.length ? "No documents match this search." : "Ingest a document in Documents to build the workspace knowledge base."}</div>}</div>}</>}
  </>
}
