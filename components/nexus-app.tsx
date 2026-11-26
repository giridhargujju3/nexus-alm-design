"use client"

import { useEffect, useMemo, useState } from "react"
import {
  Activity, AlertTriangle, Archive, ArrowDownRight, ArrowUpRight, ArrowRight, Bell, BookOpen, Bot, Boxes, Bug, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Code2, Command, Eye, EyeOff, FileCheck2, FileCode2, FileText, Filter, GitBranch, GitCommitHorizontal, GitPullRequest, LayoutDashboard, LifeBuoy, ListChecks, LockKeyhole, LogOut, Menu, Moon, MoreHorizontal, PackageCheck, PanelLeftClose, Plus, Search, Settings2, ShieldCheck, Sparkles, Target, Users, Workflow, X, Zap,
} from "lucide-react"
import EngineeringWorkspace from "@/components/engineering-workspace"
import WorkspaceIntelligence from "@/components/workspace-intelligence"

type AppUser = { name: string; email: string; role: string }
type RepositoryProvider = "github" | "gitlab"
type RepositoryRecord = {
  id: string
  provider: RepositoryProvider
  name: string
  fullName: string
  url: string
  defaultBranch: string
  language: string | null
  description: string | null
  visibility: "private" | "public"
  stars: number
  updatedAt: string
  connectedAt: string
}
type VerificationRun = {
  id: string; repositoryId: string; repositoryName: string; repositoryUrl: string; provider: RepositoryProvider; snapshotId: string | null; commitSha: string | null; branch: string | null
  status: "queued" | "running" | "completed" | "failed"; progress: number; stage: string
  summary: { scannedFiles?: number; testFiles?: number; qualityScore?: number; findings?: Record<string, number>; inspectionMode?: string; omittedFiles?: number; treeTruncated?: boolean } | null
  error: string | null; createdAt: string; completedAt: string | null
}
type FindingRecord = {
  id: string; runId: string; snapshotId: string; severity: "Critical" | "High" | "Medium" | "Low" | "Info"
  category: string; title: string; detail: string; filePath: string | null; lineNumber: number | null; evidence: string | null
  state: "Open" | "Needs review" | "Accepted" | "Resolved"; createdAt: string; repositoryName: string; repositoryUrl: string; provider: RepositoryProvider; commitSha: string
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "U"
}

type NavItem = { label: string; icon: typeof LayoutDashboard }
const sections: { title: string; items: NavItem[] }[] = [
  { title: "WORKSPACE", items: [{ label: "Dashboard", icon: LayoutDashboard }, { label: "SDLM Overview", icon: Workflow }, { label: "Projects", icon: Boxes }, { label: "My Work", icon: ListChecks }, { label: "Notifications", icon: Bell }] },
  { title: "PLAN & DEFINE", items: [{ label: "Requirements", icon: FileCheck2 }, { label: "Backlog & Sprints", icon: Workflow }, { label: "Architecture", icon: Target }, { label: "Documents", icon: FileText }] },
  { title: "DEVELOP", items: [{ label: "Repositories", icon: GitBranch }, { label: "Code Reviews", icon: GitPullRequest }, { label: "Traceability", icon: GitCommitHorizontal }] },
  { title: "VERIFY & SHIP", items: [{ label: "Verification Center", icon: ShieldCheck }, { label: "Code Quality", icon: Activity }, { label: "Test Management", icon: Check }, { label: "Bugs & Issues", icon: Bug }, { label: "CI/CD Pipelines", icon: Zap }, { label: "Releases", icon: PackageCheck }] },
  { title: "INTELLIGENCE", items: [{ label: "AI Agent Center", icon: Bot }, { label: "AI Assistant", icon: Sparkles }, { label: "Knowledge Base", icon: BookOpen }, { label: "Reports & Analytics", icon: Activity }] },
  { title: "ADMINISTRATION", items: [{ label: "Team & Users", icon: Users }, { label: "Integrations", icon: Workflow }, { label: "Settings", icon: Settings2 }, { label: "Audit Logs", icon: Archive }] },
]

const projects = [
  { id: "PRJ-001", name: "Citizen Service Portal", key: "CSP", owner: "A. Singh", progress: 78, bugs: 6, coverage: 85, status: "On track", color: "blue" },
  { id: "PRJ-002", name: "E-Commerce Platform", key: "ECP", owner: "R. Mehta", progress: 62, bugs: 9, coverage: 76, status: "At risk", color: "amber" },
  { id: "PRJ-003", name: "HR Management System", key: "HRS", owner: "D. Kumar", progress: 90, bugs: 3, coverage: 93, status: "On track", color: "blue" },
  { id: "PRJ-004", name: "Learning Management", key: "LMS", owner: "P. Shah", progress: 48, bugs: 10, coverage: 68, status: "Delayed", color: "red" },
  { id: "PRJ-005", name: "Inventory & Asset Tracker", key: "IAT", owner: "S. Rao", progress: 71, bugs: 5, coverage: 80, status: "On track", color: "blue" },
]
const requirements = [
  { id: "REQ-001", title: "User registration and login", type: "Functional", priority: "High", status: "Approved", coverage: 100 },
  { id: "REQ-002", title: "Profile management", type: "Functional", priority: "Medium", status: "In review", coverage: 75 },
  { id: "REQ-003", title: "Service request submission", type: "Functional", priority: "High", status: "Approved", coverage: 100 },
  { id: "REQ-004", title: "Payment integration", type: "Technical", priority: "High", status: "Draft", coverage: 0 },
  { id: "REQ-005", title: "System availability ≥ 99.5%", type: "Non-functional", priority: "High", status: "Approved", coverage: 100 },
]
const tasksSeed = [
  { id: "T-341", title: "Add OTP verification", points: 5, status: "To do", owner: "AM", color: "purple" },
  { id: "T-337", title: "Implement request submission", points: 5, status: "In progress", owner: "RK", color: "blue" },
  { id: "T-338", title: "Update user profile API", points: 3, status: "In review", owner: "PS", color: "amber" },
  { id: "T-329", title: "Login UI enhancements", points: 3, status: "Done", owner: "DK", color: "green" },
  { id: "T-342", title: "Responsive UI for mobile", points: 3, status: "To do", owner: "PS", color: "purple" },
  { id: "T-331", title: "Payment flow test cases", points: 5, status: "Testing", owner: "AM", color: "amber" },
  { id: "T-329b", title: "Password reset flow", points: 3, status: "Done", owner: "RK", color: "green" },
]
const findings = [
  { id: "SEC-042", title: "Potentially unsafe redirect", file: "src/auth/callback.ts", line: 84, severity: "High", category: "Security", state: "Needs review" },
  { id: "BUG-118", title: "Unhandled null response in profile service", file: "src/services/profile.ts", line: 126, severity: "Medium", category: "Reliability", state: "Open" },
  { id: "SM-209", title: "Repeated validation logic", file: "src/forms/RequestForm.tsx", line: 38, severity: "Low", category: "Maintainability", state: "Open" },
]

function Pill({ children, tone = "gray" }: { children: React.ReactNode; tone?: string }) { return <span className={`pill ${tone}`}>{children}</span> }
function Progress({ value, tone = "blue" }: { value: number; tone?: string }) { return <div className="progress"><span className={tone} style={{ width: `${value}%` }} /></div> }

function sourceLink(finding: FindingRecord) {
  if (!finding.filePath || !finding.commitSha) return null
  const route = finding.provider === "github" ? "blob" : "-/blob"
  const filePath = finding.filePath.split("/").map(encodeURIComponent).join("/")
  return `${finding.repositoryUrl}/${route}/${finding.commitSha}/${filePath}${finding.lineNumber ? `#L${finding.lineNumber}` : ""}`
}

function SdlmMark() {
  return <span className="brand-mark"><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M27 10H17a5 5 0 0 0 0 10h7a5 5 0 0 1 0 10H13" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round"/><circle cx="28.5" cy="10" r="2" fill="#c8fff6"/><circle cx="11.5" cy="30" r="2" fill="#c8fff6"/></svg></span>
}

function Sidebar({ active, onSelect, collapsed, onCollapse, user }: { active: string; onSelect: (value: string) => void; collapsed: boolean; onCollapse: () => void; user: AppUser }) {
  return <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
    <div className="brand"><SdlmMark/>{!collapsed && <div><strong>SDLM</strong><small>SOFTWARE DELIVERY LIFECYCLE</small></div>}<button className="icon-btn sidebar-collapse" aria-label="Collapse navigation" onClick={onCollapse}><PanelLeftClose size={16}/></button></div>
    <div className="workspace-switch"><div className="workspace-icon">{initials(user.name)}</div>{!collapsed && <><div className="workspace-copy"><strong>Personal workspace</strong><small>{user.email}</small></div><ChevronDown size={14}/></>}</div>
    <nav aria-label="Main navigation" className="nav-list">{sections.map(section => <div className="nav-section" key={section.title}><div className="nav-heading">{!collapsed ? section.title : "···"}</div>{section.items.map(item => <button key={item.label} title={collapsed ? item.label : undefined} className={`nav-item ${active === item.label ? "active" : ""}`} onClick={() => onSelect(item.label)}><item.icon size={16}/>{!collapsed && <span>{item.label}</span>}</button>)}</div>)}</nav>
    <div className="sidebar-bottom"><button className="nav-item"><CircleHelp size={16}/>{!collapsed && <span>Help center</span>}</button><button className="nav-item"><Settings2 size={16}/>{!collapsed && <span>Workspace settings</span>}</button><div className="profile-mini"><div className="avatar">{initials(user.name)}</div>{!collapsed && <div><strong>{user.name}</strong><small>{user.role}</small></div>}{!collapsed && <MoreHorizontal size={16}/>}</div></div>
  </aside>
}

function Topbar({ section, onSelect, dark, setDark, onLogout }: { section: string; onSelect: (value: string) => void; dark: boolean; setDark: (value: boolean) => void; onLogout: () => void }) {
  const [query, setQuery] = useState("")
  return <header className="topbar"><div className="crumb"><span>Workspace</span><ChevronRight size={14}/><strong>{section}</strong></div><div className="top-actions"><label className="global-search"><Search size={15}/><input aria-label="Search" placeholder="Search anything..." value={query} onChange={e => setQuery(e.target.value)} /><kbd>⌘ K</kbd></label><button className="icon-btn" aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Zap size={17}/> : <Moon size={17}/>}</button><button className="icon-btn notification-btn" aria-label="Notifications" onClick={() => onSelect("Notifications")}><Bell size={17}/><i/></button><button className="button secondary sign-in-button" onClick={onLogout}><LogOut size={14}/>Log out</button></div></header>
}

function Dashboard({ onSelect, onCreate, userName }: { onSelect: (value: string) => void; onCreate: () => void; userName: string }) {
  const today = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date()).toUpperCase()
  return <><div className="page-heading"><div><div className="eyebrow">{today} <span className="live-dot"/> LIVE WORKSPACE</div><h1>Good morning, {userName.split(/\s+/)[0]} <span className="wave">—</span></h1><p>Here&apos;s what&apos;s happening across your engineering portfolio.</p></div><div className="heading-actions"><button className="button secondary"><Clock3 size={15}/> Last 30 days <ChevronDown size={14}/></button><button className="button primary" onClick={onCreate}><Plus size={16}/> Create project</button></div></div>
    <div className="kpi-grid">{[{ label: "Total projects", value: "12", change: "+2 this quarter", icon: Boxes, tone: "blue" }, { label: "Active projects", value: "8", change: "67% of portfolio", icon: Workflow, tone: "green" }, { label: "Requirements", value: "342", change: "+18 this month", icon: FileCheck2, tone: "violet" }, { label: "Open bugs", value: "28", change: "−12% vs. last month", icon: Bug, tone: "red" }, { label: "Test pass rate", value: "87.4%", change: "+4.2% this sprint", icon: Check, tone: "green" }, { label: "Quality score", value: "7.8", change: "Good · +0.6", icon: ShieldCheck, tone: "cyan" }].map((k, i) => <button className="kpi-card" key={k.label} onClick={() => onSelect(["Projects","Projects","Requirements","Bugs & Issues","Test Management","Code Quality"][i])}><div className={`kpi-icon ${k.tone}`}><k.icon size={17}/></div><span className="kpi-label">{k.label}<MoreHorizontal size={16}/></span><strong>{k.value}</strong><small className={i === 3 ? "negative" : "positive"}>{i === 3 ? <ArrowDownRight size={13}/> : <ArrowUpRight size={13}/>} {k.change}</small></button>)}</div>
    <div className="dashboard-grid"><section className="panel project-panel"><div className="panel-head"><div><h2>Project health</h2><p>Portfolio delivery and quality at a glance</p></div><button className="text-btn" onClick={() => onSelect("Projects")}>View all projects <ChevronRight size={14}/></button></div><div className="project-table-wrap"><table><thead><tr><th>PROJECT</th><th>OWNER</th><th>PROGRESS</th><th>OPEN BUGS</th><th>TEST COVERAGE</th><th>STATUS</th></tr></thead><tbody>{projects.slice(0,4).map(p => <tr key={p.id} onClick={() => onSelect("Projects")}><td><div className="project-cell"><div className={`project-symbol ${p.color}`}>{p.key.slice(0,1)}</div><div><strong>{p.name}</strong><small>{p.id}</small></div></div></td><td>{p.owner}</td><td><div className="progress-cell"><Progress value={p.progress} tone={p.color}/><span>{p.progress}%</span></div></td><td>{p.bugs}</td><td>{p.coverage}%</td><td><Pill tone={p.status === "On track" ? "green" : p.status === "At risk" ? "amber" : "red"}>{p.status}</Pill></td></tr>)}</tbody></table></div></section>
    <section className="panel chart-panel"><div className="panel-head"><div><h2>Delivery health</h2><p>Completed vs. planned work</p></div><button className="icon-btn small"><MoreHorizontal size={17}/></button></div><div className="chart-legend"><span><i className="legend-blue"/>Completed</span><span><i className="legend-gray"/>Planned</span></div><div className="chart-area"><div className="chart-y"><span>100</span><span>75</span><span>50</span><span>25</span><span>0</span></div><div className="chart-main"><div className="chart-gridlines"><i/><i/><i/><i/><i/></div><svg viewBox="0 0 480 190" preserveAspectRatio="none" aria-label="Delivery health trend chart"><defs><linearGradient id="fillBlue" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#3478f6" stopOpacity=".17"/><stop offset="100%" stopColor="#3478f6" stopOpacity="0"/></linearGradient></defs><path d="M0 146 C30 133 43 139 70 122 S110 105 140 112 S186 98 210 96 S250 77 280 84 S329 68 350 61 S390 73 420 48 S455 37 480 22 L480 190 L0 190Z" fill="url(#fillBlue)"/><path d="M0 146 C30 133 43 139 70 122 S110 105 140 112 S186 98 210 96 S250 77 280 84 S329 68 350 61 S390 73 420 48 S455 37 480 22" fill="none" stroke="#3478f6" strokeWidth="3" vectorEffect="non-scaling-stroke"/><path d="M0 158 C50 150 85 130 140 127 S210 115 280 109 S365 95 420 82 S450 75 480 68" fill="none" stroke="#9ca9ba" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke"/></svg><div className="chart-x"><span>Oct 20</span><span>Oct 27</span><span>Nov 03</span><span>Nov 10</span><span>Nov 16</span></div></div></div></section>
    <section className="panel sprint-panel"><div className="panel-head"><div><h2>Sprint execution</h2><p>Sprint 24 · ends in 4 days</p></div><button className="text-btn" onClick={() => onSelect("Backlog & Sprints")}>Open board <ChevronRight size={14}/></button></div><div className="sprint-progress"><div className="sprint-ring"><div><strong>68%</strong><small>complete</small></div></div><div className="sprint-stats"><div><span><i className="legend-blue"/>Completed</span><strong>34 <small>pts</small></strong></div><div><span><i className="legend-gray"/>Remaining</span><strong>16 <small>pts</small></strong></div><div><span><i className="legend-amber"/>At risk</span><strong>3 <small>tasks</small></strong></div></div></div><div className="sprint-footer"><span>Burndown is <b>on track</b></span><span className="tiny-bars">{[34,29,26,22,25,18,16,13,11,7,9,4].map((h,i)=><i key={i} style={{height:h}}/>)}</span></div></section>
    <section className="panel activity-panel"><div className="panel-head"><div><h2>Recent activity</h2><p>Latest updates from your workspace</p></div><button className="icon-btn small"><MoreHorizontal size={17}/></button></div><div className="activity-list">{[{icon:GitPullRequest,title:"Pull request approved",sub:"PR #248 · citizen-portal-frontend",time:"12 min ago",tone:"blue"},{icon:ShieldCheck,title:"Verification completed",sub:"E-Commerce Platform · 3 findings",time:"38 min ago",tone:"green"},{icon:FileCheck2,title:"Requirement updated",sub:"REQ-042 · Profile management",time:"1 hour ago",tone:"violet"},{icon:Bug,title:"Critical bug assigned",sub:"BUG-128 · Payment timeout",time:"2 hours ago",tone:"red"}].map(a=><div className="activity-item" key={a.title}><div className={`activity-icon ${a.tone}`}><a.icon size={15}/></div><div className="activity-copy"><strong>{a.title}</strong><small>{a.sub}</small></div><time>{a.time}</time></div>)}</div></section>
    <section className="panel tasks-panel"><div className="panel-head"><div><h2>My work</h2><p>Tasks assigned to you</p></div><button className="text-btn" onClick={() => onSelect("My Work")}>View all <ChevronRight size={14}/></button></div><div className="my-task-list">{[{id:"T-348",title:"Review auth flow edge cases",project:"Citizen Service Portal",status:"In review",tone:"blue"},{id:"T-352",title:"Update API contract docs",project:"E-Commerce Platform",status:"To do",tone:"gray"},{id:"T-361",title:"Investigate flaky test suite",project:"HR Management System",status:"In progress",tone:"amber"}].map(t=><div className="my-task" key={t.id}><span className="check-circle"/><div><strong>{t.title}</strong><small>{t.id} <span>·</span> {t.project}</small></div><Pill tone={t.tone}>{t.status}</Pill></div>)}</div></section>
    <section className="panel ai-panel"><div className="panel-head"><div><h2><span className="ai-spark"><Sparkles size={15}/></span> AI insights</h2><p>Signals surfaced by your agents</p></div><button className="text-btn" onClick={() => onSelect("AI Agent Center")}>Agent center <ChevronRight size={14}/></button></div><div className="insight-card"><div className="insight-icon"><AlertTriangle size={16}/></div><div><Pill tone="amber">ATTENTION NEEDED</Pill><strong>3 requirements have no linked test cases</strong><p>Adding coverage now could prevent release delays in Citizen Service Portal.</p><button className="text-btn" onClick={() => onSelect("Traceability")}>Review traceability <ChevronRight size={13}/></button></div></div><div className="insight-foot"><span><span className="live-dot"/> Generated 8 minutes ago</span><span>Suggestions require review</span></div></section></div>
    <div className="footer-note"><span><span className="live-dot"/> All systems operational</span><span>Last synced 2 minutes ago <span className="footer-divider">·</span> SDLM v2.4.0</span></div></>
}

function PageContent({ section, onSelect, onCreate, onVerify, userName }: { section: string; onSelect: (value: string) => void; onCreate: () => void; onVerify: () => void; userName: string }) {
 const [filter, setFilter] = useState("")
 const [tab, setTab] = useState("Overview")
 const [tasks,setTasks]=useState(tasksSeed)
 const [showUpload,setShowUpload]=useState(false)
 const filteredProjects=projects.filter(p=>p.name.toLowerCase().includes(filter.toLowerCase())||p.id.toLowerCase().includes(filter.toLowerCase()))
 const headingMap: Record<string,string> = { "My Work":"My work", "Backlog & Sprints":"Backlog & sprints", "Code Reviews":"Code reviews", "Verification Center":"Verification center", "Code Quality":"Code quality & security", "Test Management":"Test management", "Bugs & Issues":"Bugs & issues", "CI/CD Pipelines":"CI/CD pipelines", "AI Agent Center":"AI agent center", "AI Assistant":"Project assistant", "Knowledge Base":"Knowledge base", "Reports & Analytics":"Reports & analytics", "Team & Users":"Team & users", "Audit Logs":"Audit logs" }
 const descriptions:Record<string,string>={Projects:"Manage your software portfolio, teams, and delivery health.",Requirements:"Define, review, and track product requirements from idea to release.","Backlog & Sprints":"Plan team capacity and move work through your delivery pipeline.",Repositories:"Connect source code and inspect repository health.","Verification Center":"Run evidence-backed analysis across source, dependencies, build, and tests.","Code Quality":"Understand code health, security exposure, and maintainability trends.",Traceability:"Follow requirements through design, implementation, testing, defects, and release.","Test Management":"Organize test plans, cases, runs, and evidence.","Bugs & Issues":"Track defects from discovery through verified resolution.",Architecture:"Document system design, decisions, and component relationships.",Documents:"Keep engineering documentation organized, reviewed, and current.","Code Reviews":"Review proposed changes with context and quality signals.","CI/CD Pipelines":"Monitor builds, checks, and delivery automation.",Releases:"Coordinate release readiness and deployment environments.","AI Agent Center":"Review specialized agent activity and human-approved suggestions.","AI Assistant":"Ask questions with project context and cited evidence.","Knowledge Base":"Search indexed engineering documents and decisions.","Reports & Analytics":"Build operational and executive views across your portfolio.","Team & Users":"Manage workspace members, roles, and project access.",Integrations:"Configure source control and engineering tools.",Settings:"Manage workspace preferences and verification defaults.","Audit Logs":"Review workspace actions and security events.",Notifications:"Stay on top of changes that need your attention.","My Work":"Prioritize your assigned engineering work."}
 if (section === "Dashboard") return <LiveDashboard onSelect={onSelect} userName={userName} />
 if (section === "Integrations") return <IntegrationsPage />
 if (section === "Reports & Analytics") return <ReportsPage onSelect={onSelect} />
 if (section === "Verification Center") return <VerificationCenter onSelect={onSelect} />
 if (["Requirements", "Documents", "Architecture", "Test Management", "Traceability"].includes(section)) return <EngineeringWorkspace section={section} />
 if (["Audit Logs", "Knowledge Base", "AI Assistant"].includes(section)) return <WorkspaceIntelligence section={section} />
 if (section === "Code Quality" || section === "Bugs & Issues" || section === "Traceability") return <FindingModules section={section} onSelect={onSelect} />
 if (section === "Repositories") return <><div className="page-heading"><div><div className="eyebrow">ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> REPOSITORIES</div><h1>Repositories</h1><p>Connect source control, capture immutable commits, and run evidence-backed checks.</p></div></div><RepositoryPage onStartVerification={async repositoryId => { const response = await fetch("/api/verifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repositoryId }) }); const result = await response.json(); if (!response.ok) throw new Error(result.error || "Could not queue verification."); onSelect("Verification Center") }} /></>
 if(section==="Dashboard") return <Dashboard onSelect={onSelect} onCreate={onCreate} userName={userName}/>;
 return <><div className="page-heading"><div><div className="eyebrow">ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> {section.toUpperCase()}</div><h1>{headingMap[section]||section}</h1><p>{descriptions[section]||"Explore and manage the work across your engineering lifecycle."}</p></div><div className="heading-actions">{section === "Verification Center" && <button className="button secondary" onClick={()=>setShowUpload(true)}><Archive size={15}/> Upload ZIP</button>}<button className="button primary" onClick={section === "Verification Center" ? onVerify : onCreate}><Plus size={16}/>{section === "Verification Center" ? "New verification" : section === "Projects" ? "Create project" : `Create ${section.endsWith("s") ? section.slice(0,-1) : section.toLowerCase()}`}</button></div></div>
 {section==="Projects" ? <><div className="toolbar panel"><label className="table-search"><Search size={15}/><input placeholder="Search projects..." value={filter} onChange={e=>setFilter(e.target.value)}/></label><select aria-label="Status filter"><option>All statuses</option><option>On track</option><option>At risk</option><option>Delayed</option></select><select aria-label="Project owner"><option>All owners</option><option>A. Singh</option><option>R. Mehta</option></select><button className="button secondary"><Filter size={14}/> Filters</button><span className="view-label">{filteredProjects.length} projects</span></div><div className="panel project-list-panel"><div className="project-table-wrap"><table><thead><tr><th>PROJECT</th><th>PROJECT ID</th><th>PROJECT MANAGER</th><th>PROGRESS</th><th>OPEN BUGS</th><th>TEST COVERAGE</th><th>STATUS</th><th>UPDATED</th><th></th></tr></thead><tbody>{filteredProjects.map(p=><tr key={p.id} onClick={()=>onSelect("Project workspace")}><td><div className="project-cell"><div className={`project-symbol ${p.color}`}>{p.key[0]}</div><div><strong>{p.name}</strong><small>Web application · {p.key}</small></div></div></td><td>{p.id}</td><td>{p.owner}</td><td><div className="progress-cell"><Progress value={p.progress} tone={p.color}/><span>{p.progress}%</span></div></td><td>{p.bugs}</td><td>{p.coverage}%</td><td><Pill tone={p.status==="On track"?"green":p.status==="At risk"?"amber":"red"}>{p.status}</Pill></td><td>Nov {16-p.progress%8}, 2026</td><td><button className="icon-btn small"><MoreHorizontal size={16}/></button></td></tr>)}</tbody></table></div></div><div className="footer-note"><span>Showing {filteredProjects.length} of 12 projects</span><div className="pager"><button className="icon-btn small"><ChevronLeft size={15}/></button><button className="pager-current">1</button><button className="pager-number">2</button><button className="pager-number">3</button><button className="icon-btn small"><ChevronRight size={15}/></button></div></div></> : null}
 {section==="Requirements" ? <><div className="toolbar panel"><label className="table-search"><Search size={15}/><input placeholder="Search requirements..." value={filter} onChange={e=>setFilter(e.target.value)}/></label><select aria-label="Type"><option>All types</option><option>Functional</option><option>Non-functional</option></select><select aria-label="Status"><option>All statuses</option><option>Approved</option><option>In review</option></select><button className="button secondary"><Filter size={14}/> Filters</button><button className="button secondary">Import</button><button className="button secondary">Export</button></div><div className="panel project-list-panel"><div className="project-table-wrap"><table><thead><tr><th><input aria-label="Select all" type="checkbox"/></th><th>ID</th><th>REQUIREMENT</th><th>TYPE</th><th>PRIORITY</th><th>STATUS</th><th>OWNER</th><th>TRACEABILITY</th></tr></thead><tbody>{requirements.filter(r=>r.title.toLowerCase().includes(filter.toLowerCase())).map(r=><tr key={r.id}><td><input aria-label={`Select ${r.id}`} type="checkbox"/></td><td>{r.id}</td><td><strong>{r.title}</strong></td><td>{r.type}</td><td><Pill tone={r.priority==="High"?"amber":"gray"}>{r.priority}</Pill></td><td><Pill tone={r.status==="Approved"?"green":r.status==="Draft"?"gray":"blue"}>{r.status}</Pill></td><td>{["A. Singh","R. Mehta","P. Shah","D. Kumar","A. Singh"][requirements.indexOf(r)]}</td><td><div className="progress-cell"><Progress value={r.coverage}/><span>{r.coverage}%</span></div></td></tr>)}</tbody></table></div></div></> : null}
 {section==="Backlog & Sprints" ? <><div className="subnav"><button className={tab==="Backlog"?"selected":""} onClick={()=>setTab("Backlog")}>Backlog</button><button className={tab==="Sprints"?"selected":""} onClick={()=>setTab("Sprints")}>Sprints</button><button className={tab==="Board"?"selected":""} onClick={()=>setTab("Board")}>Board</button><span className="sprint-select">Sprint 24 · Nov 9–20 <ChevronDown size={14}/></span><span className="sprint-velocity">Velocity: 34 / 50 pts (68%)</span></div><div className="board-grid">{["To do","In progress","In review","Testing","Done"].map(status=><section className="board-column" key={status}><div className="column-head"><span className={`status-dot ${status.toLowerCase().replace(" ","-")}`}/><strong>{status}</strong><Pill>{tasks.filter(t=>t.status===status).length}</Pill><MoreHorizontal size={15}/></div>{tasks.filter(t=>t.status===status).map(task=><article className="task-card" key={task.id} draggable onDragStart={e=>e.dataTransfer.setData("task",task.id)}><div className="task-top"><span className="task-id">{task.id}</span><MoreHorizontal size={15}/></div><strong>{task.title}</strong><div className="task-meta"><span className="task-project">CSP</span><span>{task.points} pts</span><span className={`avatar tiny ${task.color}`}>{task.owner}</span></div></article>)}<button className="add-task" onClick={onCreate}><Plus size={14}/> Add task</button></section>)}</div><p className="hint-text">Drag cards to update task status. Changes are held in this demo workspace.</p></> : null}
 {section==="Project workspace" ? <><div className="workspace-project-head panel"><div className="project-symbol blue large">C</div><div className="workspace-project-title"><div className="eyebrow">PRJ-001 <span>·</span> CITIZEN SERVICES</div><h2>Citizen Service Portal <Pill tone="green">On track</Pill></h2><p>Unified digital gateway for citizen services and applications.</p></div><button className="button secondary"><Settings2 size={14}/> Edit project</button></div><div className="subnav project-tabs">{["Overview","Requirements","Backlog","Architecture","Documents","Repositories","Traceability","Verification","Testing","Bugs","Releases","Reports"].map(t=><button key={t} className={tab===t?"selected":""} onClick={()=>{setTab(t);if(["Requirements","Backlog","Traceability","Verification","Testing","Repositories","Bugs","Releases"].includes(t))onSelect(t==="Backlog"?"Backlog & Sprints":t==="Verification"?"Verification Center":t==="Testing"?"Test Management":t==="Bugs"?"Bugs & Issues":t)}}>{t}</button>)}</div><div className="dashboard-grid project-overview"><section className="panel"><div className="panel-head"><div><h2>Project progress</h2><p>Overall delivery status</p></div><strong className="progress-big">78%</strong></div><Progress value={78}/><div className="detail-pairs"><span>Start date <b>Jan 10, 2026</b></span><span>Target date <b>Jun 30, 2026</b></span><span>Project manager <b>A. Singh</b></span><span>Team members <b>12 contributors</b></span></div></section><section className="panel"><div className="panel-head"><div><h2>Key metrics</h2><p>Latest project signals</p></div></div><div className="mini-metrics"><div><strong>124</strong><span>Requirements</span></div><div><strong>56</strong><span>Tasks</span></div><div><strong className="negative">6</strong><span>Open bugs</span></div><div><strong className="positive">85%</strong><span>Test coverage</span></div></div></section><section className="panel"><div className="panel-head"><div><h2>Milestones</h2><p>Key delivery checkpoints</p></div><button className="text-btn">View plan</button></div>{["Requirements baseline","Design complete","Development complete","Release v1.0"].map((m,i)=><div className="milestone" key={m}><span className={`milestone-check ${i<2?"done":""}`}>{i<2?<Check size={12}/>:i===2?<Clock3 size={12}/>:""}</span><strong>{m}</strong><span>Jun {10+i*8}, 2026</span></div>)}</section><section className="panel"><div className="panel-head"><div><h2>Recent activity</h2><p>Latest project updates</p></div></div><div className="activity-list"><div className="activity-item"><div className="activity-icon blue"><GitCommitHorizontal size={15}/></div><div className="activity-copy"><strong>Feature branch merged</strong><small>feat/profile-settings · A. Singh</small></div><time>28m ago</time></div><div className="activity-item"><div className="activity-icon green"><Check size={15}/></div><div className="activity-copy"><strong>Sprint review completed</strong><small>Sprint 23 · 18 of 21 stories accepted</small></div><time>3h ago</time></div></div></section></div></> : null}
 {section==="Verification Center" ? <><div className="verification-banner"><div className="verify-orb"><ShieldCheck size={24}/></div><div><Pill tone="blue">AI-POWERED ANALYSIS</Pill><h2>Confidence in every release.</h2><p>Inspect source, evaluate quality, and get evidence-backed recommendations. No code is executed in your browser.</p></div><button className="button primary" onClick={onVerify}><Plus size={15}/> Start verification</button></div><div className="kpi-grid compact-kpis">{[{label:"Verifications this month",value:"24",icon:ShieldCheck,tone:"blue"},{label:"Avg. quality score",value:"8.1 / 10",icon:Activity,tone:"green"},{label:"Findings to review",value:"12",icon:AlertTriangle,tone:"amber"},{label:"Latest test pass rate",value:"87.4%",icon:Check,tone:"violet"}].map(k=><div className="kpi-card compact" key={k.label}><div className={`kpi-icon ${k.tone}`}><k.icon size={17}/></div><span className="kpi-label">{k.label}</span><strong>{k.value}</strong></div>)}</div><div className="panel project-list-panel"><div className="panel-head"><div><h2>Recent verifications</h2><p>Demo history · results are illustrative until a backend is connected</p></div><button className="button secondary" onClick={()=>setShowUpload(true)}><Archive size={15}/> Upload source</button></div><div className="project-table-wrap"><table><thead><tr><th>PROJECT / SOURCE</th><th>BRANCH</th><th>COMPLETED</th><th>QUALITY</th><th>FINDINGS</th><th>BUILD</th><th>STATUS</th></tr></thead><tbody>{[["Citizen Service Portal","citizen-portal-frontend","main","8.1","3","Passed","Completed"],["E-Commerce Platform","ecommerce-web","release/2.4","6.8","8","Warning","Completed"],["HR Management System","hr-platform-api","develop","9.2","1","Passed","Completed"]].map((r,i)=><tr key={r[0]}><td><div className="project-cell"><div className="repo-symbol"><Code2 size={16}/></div><div><strong>{r[0]}</strong><small>{r[1]}</small></div></div></td><td><span className="branch-label"><GitBranch size={13}/>{r[2]}</span></td><td>{["Today, 10:42 AM","Yesterday, 4:18 PM","Nov 13, 2026"][i]}</td><td><strong>{r[3]}</strong><small className="muted"> / 10</small></td><td>{r[4]}</td><td><Pill tone={i===1?"amber":"green"}>{r[5]}</Pill></td><td><Pill tone="green">{r[6]}</Pill></td></tr>)}</tbody></table></div></div><div className="dashboard-grid"><section className="panel"><div className="panel-head"><div><h2>Latest findings</h2><p>Review evidence and assign follow-up</p></div><button className="text-btn" onClick={()=>onSelect("Code Quality")}>All findings <ChevronRight size={14}/></button></div>{findings.map(f=><div className="finding-row" key={f.id}><Pill tone={f.severity.toLowerCase()}>{f.severity}</Pill><div><strong>{f.title}</strong><small>{f.id} · {f.file}:{f.line}</small></div><button className="icon-btn small"><ChevronRight size={15}/></button></div>)}</section><section className="panel"><div className="panel-head"><div><h2>Verification stages</h2><p>Typical analysis workflow</p></div></div><div className="stage-list">{["Source acquisition","Project inspection","Dependency analysis","Static analysis","Security checks","Build & test validation","Report generation"].map((s,i)=><div className="stage" key={s}><span className={`stage-icon ${i<5?"complete":""}`}>{i<5?<Check size={12}/>:i+1}</span><span>{s}</span><small>{i<5?"Ready":"On start"}</small></div>)}</div></section></div>{showUpload&&<Modal title="Upload source archive" onClose={()=>setShowUpload(false)}><p className="modal-description">Choose a ZIP archive for a simulated verification setup. The archive is not executed in the browser.</p><label className="upload-zone"><input type="file" accept=".zip,application/zip" onChange={e=>setFilter(e.target.files?.[0]?.name||"")}/><Archive size={23}/><strong>{filter||"Drop a ZIP file here or browse"}</strong><span>ZIP archives up to 100 MB</span></label><label className="field-label">Project<select><option>Citizen Service Portal</option><option>E-Commerce Platform</option><option>HR Management System</option></select></label><div className="modal-actions"><button className="button secondary" onClick={()=>setShowUpload(false)}>Cancel</button><button className="button primary" onClick={()=>{setShowUpload(false);onVerify()}}>Continue to verification</button></div></Modal>}</> : null}
 {section!=="Projects"&&section!=="Requirements"&&section!=="Backlog & Sprints"&&section!=="Project workspace"&&section!=="Verification Center" ? <GenericPage section={section} onSelect={onSelect} onCreate={onCreate} filter={filter} setFilter={setFilter} tab={tab} setTab={setTab}/> : null}
 </>
}

function GenericPage({section,onSelect,onCreate,filter,setFilter,tab,setTab}:{section:string;onSelect:(v:string)=>void;onCreate:()=>void;filter:string;setFilter:(v:string)=>void;tab:string;setTab:(v:string)=>void}) {
 const [view,setView]=useState("List")
 const [showUpload,setShowUpload]=useState(false)
 const panelTitle=section==="Repositories"?"Connected repositories":section==="Code Reviews"?"Open pull requests":section==="Test Management"?"Test cases":section==="Bugs & Issues"?"Open defects":section==="Traceability"?"Requirements traceability":section==="Code Quality"?"Findings by severity":section==="Releases"?"Release readiness":section==="CI/CD Pipelines"?"Recent pipeline runs":section==="AI Agent Center"?"Specialized agents":section==="Integrations"?"Available integrations":section==="Documents"?"Project documents":section==="Architecture"?"Architecture workspace":section==="Notifications"?"Recent notifications":section==="My Work"?"Assigned to me":section==="Reports & Analytics"?"Report library":section==="Team & Users"?"Workspace members":section==="Audit Logs"?"Recent audit events":section==="Knowledge Base"?"Indexed knowledge":section==="AI Assistant"?"Project assistant":section==="Settings"?"Workspace preferences":"Project activity"
 if(section==="AI Assistant") return <div className="assistant-layout"><div className="assistant-main panel"><div className="assistant-empty"><div className="assistant-mark"><Sparkles size={21}/></div><h2>Your engineering copilot</h2><p>Ask about project health, requirements, code reviews, test results, or release readiness. Responses in this demo use sample project context.</p><div className="suggestion-grid">{["What requirements lack test coverage?","Summarize the latest code review","Which bugs should we prioritize?","Explain the latest verification findings"].map(q=><button key={q} onClick={()=>setFilter(q)}>{q}<ChevronRight size={14}/></button>)}</div></div><div className="chat-input"><input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="Ask a question about your project..."/><button className="button primary" onClick={()=>setTab("response")}><ArrowUpRight size={15}/> Send</button></div>{tab==="response"&&<div className="assistant-response"><strong>Based on the current workspace data</strong><p>Three requirements are missing linked test cases. The highest priority is REQ-004, Payment integration, which is still in draft and has no traceability links. This is a demo response and should be verified against connected project sources.</p><small>Sources: Requirements · REQ-004, Traceability coverage · Updated today</small></div>}</div><aside className="panel assistant-context"><h3>Project context</h3><select><option>Citizen Service Portal</option>{projects.slice(1).map(p=><option key={p.id}>{p.name}</option>)}</select><h3>Suggested questions</h3>{["Project status","Unimplemented requirements","Failing tests","Critical findings"].map(q=><button className="context-link" key={q} onClick={()=>setFilter(`What are the ${q.toLowerCase()}?`)}>{q}<ChevronRight size={14}/></button>)}<div className="context-note"><LockKeyhole size={15}/> Answers cite workspace data and remain suggestions.</div></aside></div>
 if(section==="Architecture") return <><div className="subnav"><button className={tab==="Overview"?"selected":""} onClick={()=>setTab("Overview")}>System overview</button><button onClick={()=>setTab("Components")}>Components</button><button onClick={()=>setTab("Decisions")}>Decision records</button><button onClick={()=>setTab("APIs")}>API catalog</button></div><div className="architecture-layout"><div className="panel architecture-canvas"><div className="diagram-top"><span>Citizen Service Portal / System architecture</span><div><button className="icon-btn small">−</button><button className="icon-btn small">+</button><button className="icon-btn small"><MoreHorizontal size={15}/></button></div></div><div className="diagram-grid"><div className="arch-node frontend"><div><Code2 size={17}/><b>Web application</b></div><small>Next.js · React · TypeScript</small><span>Presentation layer</span></div><div className="connector horizontal one"/><div className="arch-node backend"><div><Workflow size={17}/><b>API services</b></div><small>Node.js · REST API</small><span>Application layer</span></div><div className="connector horizontal two"/><div className="arch-node database"><div><Boxes size={17}/><b>PostgreSQL</b></div><small>Relational database</small><span>Data layer</span></div><div className="connector vertical"/><div className="arch-node external"><div><Zap size={17}/><b>Identity provider</b></div><small>OAuth 2.0 · OIDC</small><span>External service</span></div><div className="arch-node external second"><div><Bell size={17}/><b>Notification service</b></div><small>Email · SMS gateway</small><span>External service</span></div></div><div className="diagram-legend"><span><i className="legend-blue"/> Application</span><span><i className="legend-cyan"/> Data store</span><span><i className="legend-violet"/> External service</span></div></div><aside className="panel architecture-aside"><h3>Architecture details</h3><p>Last reviewed Nov 12, 2026 by A. Singh</p><div className="detail-pairs vertical"><span>Components <b>5</b></span><span>Dependencies <b>4 relationships</b></span><span>Decision records <b>8 active</b></span><span>Documentation <b>92% complete</b></span></div><button className="button secondary full"><FileText size={14}/> View design docs</button></aside></div></>
 if(section==="Code Quality") return <><div className="quality-summary"><div className="panel quality-score"><div className="score-ring"><strong>8.1</strong><small>/10</small></div><div><Pill tone="green">GOOD</Pill><h2>Quality score</h2><p>+0.6 compared to last analysis</p></div></div>{[{n:"3",label:"Critical",tone:"red"},{n:"7",label:"High",tone:"amber"},{n:"12",label:"Medium",tone:"blue"},{n:"20",label:"Low",tone:"gray"}].map(i=><div className="panel severity-card" key={i.label}><span className={i.tone}>{i.label}</span><strong>{i.n}</strong><small>Findings</small></div>)}</div><div className="panel project-list-panel"><div className="panel-head"><div><h2>Findings</h2><p>Demo analysis · connect an analyzer for live results</p></div><select aria-label="Repository"><option>citizen-portal-backend</option><option>citizen-portal-frontend</option></select></div><div className="project-table-wrap"><table><thead><tr><th>FINDING</th><th>FILE</th><th>SEVERITY</th><th>CATEGORY</th><th>STATUS</th><th>ASSIGNEE</th></tr></thead><tbody>{findings.map(f=><tr key={f.id}><td><strong>{f.title}</strong><small>{f.id}</small></td><td><code>{f.file}:{f.line}</code></td><td><Pill tone={f.severity.toLowerCase()}>{f.severity}</Pill></td><td>{f.category}</td><td><Pill tone="amber">{f.state}</Pill></td><td>Unassigned</td></tr>)}</tbody></table></div></div></>
 if(section==="AI Agent Center") return <><div className="agent-grid">{[{name:"Requirements Agent",desc:"Finds ambiguity and missing acceptance criteria",state:"Active",icon:FileCheck2,project:"Citizen Service Portal",last:"4 min ago"},{name:"Planning Agent",desc:"Surfaces sprint risks and capacity signals",state:"Active",icon:Workflow,project:"E-Commerce Platform",last:"12 min ago"},{name:"Architecture Agent",desc:"Maps components and dependency relationships",state:"Idle",icon:Target,project:"HR Management System",last:"2 hours ago"},{name:"Code Review Agent",desc:"Highlights defects and maintainability concerns",state:"Active",icon:GitPullRequest,project:"Citizen Service Portal",last:"18 min ago"},{name:"Testing Agent",desc:"Suggests test cases and coverage improvements",state:"Active",icon:Check,project:"E-Commerce Platform",last:"31 min ago"},{name:"Security Analysis Agent",desc:"Prioritizes security signals for human review",state:"Review needed",icon:LockKeyhole,project:"Citizen Service Portal",last:"43 min ago"},{name:"Documentation Agent",desc:"Keeps technical references aligned with changes",state:"Active",icon:FileText,project:"HR Management System",last:"1 hour ago"},{name:"DevOps Agent",desc:"Summarizes pipeline health and deployment risks",state:"Idle",icon:Zap,project:"E-Commerce Platform",last:"3 hours ago"}].map((a,i)=><article className="panel agent-card" key={a.name}><div className="agent-top"><div className={`agent-icon agent-${i%4}`}><a.icon size={18}/></div><button className="icon-btn small"><MoreHorizontal size={16}/></button></div><h3>{a.name}</h3><p>{a.desc}</p><div className="agent-meta"><span className={`agent-state ${a.state==="Active"?"active":a.state==="Review needed"?"review":""}`}><i/> {a.state}</span><span>{a.last}</span></div><div className="agent-project">{a.project}</div></article>)}</div><div className="info-callout"><LockKeyhole size={15}/> AI outputs are suggestions. Human approval is required before code, security, or release decisions.</div></>
 if(section==="Traceability") return <><div className="coverage-row"><div className="panel coverage-score"><div className="score-ring"><strong>76%</strong></div><div><h3>Traceability coverage</h3><p>Requirements with end-to-end links</p></div></div><div className="panel coverage-metric"><strong>8</strong><span>Fully traced</span></div><div className="panel coverage-metric"><strong className="amber">3</strong><span>Partially traced</span></div><div className="panel coverage-metric"><strong className="red">2</strong><span>Not traced</span></div></div><div className="panel project-list-panel"><div className="panel-head"><div><h2>Requirements traceability</h2><p>Follow artifacts across the delivery lifecycle</p></div><button className="button secondary">Export matrix</button></div><div className="project-table-wrap"><table className="trace-table"><thead><tr><th>REQUIREMENT</th><th>DESIGN</th><th>TASK</th><th>COMMIT</th><th>TEST CASE</th><th>RESULT</th><th>BUG</th><th>RELEASE</th><th>COVERAGE</th></tr></thead><tbody>{requirements.map((r,i)=><tr key={r.id}><td><strong>{r.id}</strong><small>{r.title}</small></td>{[i===3?"—":"DES-0"+(i+1),"T-33"+(7+i),i===2?"a9b4d1":"c7fae2","TC-00"+(i+1),i===3?"—":"Passed",i===1?"BUG-121":"—","v1.0"].map((v,j)=><td key={j}><span className={v==="—"?"muted":"trace-link"}>{v}</span></td>)}<td><Pill tone={i===3?"red":i===1?"amber":"green"}>{i===3?"Not traced":i===1?"Partial":"Fully traced"}</Pill></td></tr>)}</tbody></table></div></div><section className="panel trace-flow"><h3>Lifecycle relationship</h3><div className="flow-row">{["Requirement","Design","Task","Commit","Test","Release"].map((s,i)=><div className="flow-node" key={s}><span className={i<5?"complete":""}>{i<5?<Check size={13}/>:<PackageCheck size={13}/>}</span><strong>{s}</strong>{i<5&&<ChevronRight size={15}/>}</div>)}</div></section></>
 if(section==="Releases")return <><div className="environment-grid">{[{name:"Development",version:"v1.4.0-rc.3",status:"Healthy",tone:"green",time:"Deployed 18 min ago"},{name:"Staging",version:"v1.3.2",status:"Healthy",tone:"green",time:"Deployed 2 hours ago"},{name:"Production",version:"v1.3.1",status:"Approval needed",tone:"amber",time:"Deployed Nov 12, 2026"}].map(e=><div className="panel environment-card" key={e.name}><div className="environment-title"><span className={`env-dot ${e.tone}`}/><h3>{e.name}</h3><MoreHorizontal size={16}/></div><Pill tone={e.tone}>{e.status}</Pill><strong>{e.version}</strong><small>{e.time}</small><button className="text-btn" onClick={()=>setTab(e.name)}>View deployment history <ChevronRight size={13}/></button></div>)}</div><div className="panel project-list-panel"><div className="panel-head"><div><h2>Release readiness</h2><p>v1.4.0 · target Nov 20, 2026</p></div><Pill tone="amber">Needs review</Pill></div><div className="readiness-list">{[["Requirements approved","92% complete",true],["Test pass rate ≥ 85%","87.4%",true],["Critical bugs resolved","1 open",false],["Security review","Pending approval",false],["Release notes","Draft ready",true]].map(r=><div className="readiness-item" key={String(r[0])}><span className={`readiness-icon ${r[2]?"ok":"warn"}`}>{r[2]?<Check size={13}/>:<Clock3 size={13}/>}</span><strong>{r[0]}</strong><span>{r[1]}</span></div>)}</div></div></>
 if(section==="Reports & Analytics")return <><div className="report-filters panel"><label>Date range<select><option>Last 30 days</option><option>Last quarter</option></select></label><label>Project<select><option>All projects</option></select></label><button className="button secondary"><Filter size={14}/> Apply filters</button></div><div className="report-grid">{[{name:"Project status report",desc:"Progress, milestones, and delivery risks",icon:Boxes,tag:"PROJECTS"},{name:"Requirements coverage",desc:"Requirement status and traceability gaps",icon:FileCheck2,tag:"REQUIREMENTS"},{name:"Code quality report",desc:"Quality trends, bugs, and vulnerabilities",icon:ShieldCheck,tag:"QUALITY"},{name:"Test execution report",desc:"Pass rates and coverage by test suite",icon:ListChecks,tag:"TESTING"},{name:"Release readiness",desc:"Go / no-go criteria across environments",icon:PackageCheck,tag:"DELIVERY"},{name:"Team performance",desc:"Capacity, throughput, and sprint trends",icon:Users,tag:"TEAM"}].map(r=><article className="panel report-card" key={r.name}><div className="doc-icon"><r.icon size={19}/></div><Pill tone="blue">{r.tag}</Pill><h3>{r.name}</h3><p>{r.desc}</p><div className="report-actions"><button className="text-btn" onClick={()=>setTab(r.name)}>Preview report <ChevronRight size={13}/></button><button className="icon-btn small" aria-label="Export report"><ArrowDownRight size={15}/></button></div></article>)}</div><div className="info-callout"><FileText size={15}/> Reports use workspace demo data. Export controls are presentational until a reporting service is connected.</div></>
 if(section==="Integrations")return <div className="integration-grid">{[{name:"GitHub",desc:"Source control and pull requests",connected:3,icon:"GH"},{name:"GitLab",desc:"Repositories and CI pipelines",connected:0,icon:"GL"},{name:"SonarQube",desc:"Static analysis and quality gates",connected:0,icon:"SQ"},{name:"Semgrep",desc:"Code security scanning",connected:0,icon:"S"},{name:"Playwright",desc:"Browser test automation",connected:0,icon:"PW"},{name:"GitHub Actions",desc:"Build and deployment workflows",connected:0,icon:"GA"},{name:"Slack",desc:"Team notifications and alerts",connected:0,icon:"SL"},{name:"Email",desc:"Workspace notification delivery",connected:0,icon:"EM"}].map(i=><article className="panel integration-card" key={i.name}><div className="integration-top"><div className="provider-icon">{i.icon}</div><Pill tone={i.connected?"green":"gray"}>{i.connected?"Connected · demo":"Not connected"}</Pill></div><h3>{i.name}</h3><p>{i.desc}</p><div className="integration-bottom"><small>{i.connected?`${i.connected} repositories linked`:"Requires authorization"}</small><button className="button secondary" onClick={()=>setTab(i.name)}>{i.connected?"Manage":"Configure"}</button></div></article>)}</div>
 if(section==="Team & Users")return <><div className="kpi-grid compact-kpis">{[{label:"Active members",value:"24",icon:Users,tone:"blue"},{label:"Pending invites",value:"3",icon:Clock3,tone:"amber"},{label:"Teams",value:"5",icon:Boxes,tone:"violet"},{label:"Projects",value:"12",icon:Target,tone:"green"}].map(k=><div className="kpi-card compact" key={k.label}><div className={`kpi-icon ${k.tone}`}><k.icon size={17}/></div><span className="kpi-label">{k.label}</span><strong>{k.value}</strong></div>)}</div><div className="panel project-list-panel"><div className="panel-head"><div><h2>Workspace members</h2><p>Manage roles, project access, and invitations</p></div><button className="button primary" onClick={onCreate}><Plus size={15}/> Invite member</button></div><div className="project-table-wrap"><table><thead><tr><th>MEMBER</th><th>ROLE</th><th>TEAM</th><th>PROJECTS</th><th>STATUS</th><th>LAST ACTIVE</th></tr></thead><tbody>{[["Arun Singh","AS","Administrator","Platform","8","Active","Now"],["Riya Mehta","RM","Project Manager","Product","4","Active","12 min ago"],["Dev Kumar","DK","Developer","Platform","3","Active","38 min ago"],["Priya Shah","PS","Tester","Quality","5","Active","1 hour ago"],["Sanjay Rao","SR","Code Reviewer","Platform","6","Active","3 hours ago"]].map(r=><tr key={r[0]}><td><div className="project-cell"><div className="avatar">{r[1]}</div><strong>{r[0]}</strong></div></td><td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}</td><td><Pill tone="green">{r[5]}</Pill></td><td>{r[6]}</td></tr>)}</tbody></table></div></div></>
 if(section==="Settings")return <div className="settings-layout"><nav className="panel settings-nav">{["Workspace","Project defaults","Preferences","Notifications","AI configuration","Verification profiles","Security","API settings"].map((s,i)=><button key={s} className={tab===(i===0?"Overview":s)?"selected":""} onClick={()=>setTab(s)}>{s}</button>)}</nav><section className="panel settings-content"><h2>{tab==="Overview"?"Workspace settings":tab}</h2><p>Configure defaults for your engineering workspace.</p>{[{name:"Workspace name",value:"Acme Corporation · Engineering"},{name:"Default project type",value:"Web application"},{name:"Default timezone",value:"UTC−08:00 Pacific Time"}].map(f=><label className="settings-field" key={f.name}><span>{f.name}</span><input defaultValue={f.value}/></label>)}<div className="settings-toggle"><div><strong>Require human review for AI suggestions</strong><small>AI-generated changes remain suggestions until approved.</small></div><input type="checkbox" defaultChecked/></div><div className="settings-actions"><button className="button primary" onClick={()=>setTab("Saved")}>Save changes</button>{tab==="Saved"&&<span className="positive">Settings updated in this demo.</span>}</div></section></div>
 if(section==="Notifications")return <div className="panel notifications-list">{[{icon:GitPullRequest,title:"Review requested on PR #248",detail:"Citizen Service Portal · Riya Mehta requested your review",time:"12 min ago",unread:true},{icon:ShieldCheck,title:"Verification completed",detail:"E-Commerce Platform · 3 findings require review",time:"38 min ago",unread:true},{icon:Bug,title:"Critical bug assigned to your team",detail:"BUG-128 · Payment request timeout",time:"2 hours ago",unread:true},{icon:FileCheck2,title:"Requirement approved",detail:"REQ-042 Profile management · A. Singh",time:"Yesterday",unread:false}].map(n=><div className="notification-row" key={n.title}><div className="activity-icon blue"><n.icon size={16}/></div><div><strong>{n.title}</strong><p>{n.detail}</p><small>{n.time}</small></div>{n.unread&&<i className="nav-dot"/>}</div>)}</div>
 if(section==="Audit Logs")return <><div className="toolbar panel"><label className="table-search"><Search size={15}/><input placeholder="Search audit events..." value={filter} onChange={e=>setFilter(e.target.value)}/></label><select><option>All actions</option><option>Authentication</option><option>Changes</option></select><select><option>All results</option><option>Success</option><option>Failure</option></select><button className="button secondary"><Filter size={14}/> Filters</button></div><div className="panel project-list-panel"><div className="project-table-wrap"><table><thead><tr><th>USER</th><th>ACTION</th><th>RESOURCE</th><th>TIMESTAMP</th><th>IP ADDRESS</th><th>RESULT</th></tr></thead><tbody>{[["Arun Singh","Updated requirement","REQ-042 · Profile management","Nov 16, 10:32 AM","192.0.2.18","Success"],["Riya Mehta","Approved pull request","PR #248 · citizen-portal-frontend","Nov 16, 10:18 AM","192.0.2.41","Success"],["Dev Kumar","Started verification","Citizen Service Portal","Nov 16, 09:54 AM","192.0.2.56","Success"],["System","Failed login attempt","Workspace authentication","Nov 15, 08:41 PM","192.0.2.99","Blocked"]].filter(r=>r[1].toLowerCase().includes(filter.toLowerCase())||r[2].toLowerCase().includes(filter.toLowerCase())).map(r=><tr key={r[1]}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td><td><code>{r[4]}</code></td><td><Pill tone={r[5]==="Success"?"green":"red"}>{r[5]}</Pill></td></tr>)}</tbody></table></div></div><div className="info-callout"><LockKeyhole size={15}/> IP addresses shown are reserved example addresses. This is demo audit data.</div></>
 if(section==="Knowledge Base")return <><div className="knowledge-search panel"><Search size={18}/><input placeholder="Search across documents, code, and decisions..." value={filter} onChange={e=>setFilter(e.target.value)}/><button className="button primary">Search</button></div><div className="knowledge-layout"><section className="panel project-list-panel"><div className="panel-head"><div><h2>Matching sources</h2><p>Indexed references from your workspace</p></div><Pill tone="green">Synced 8 min ago</Pill></div>{[{title:"Authentication and session management",source:"Software Requirements Specification · Section 4.2",match:"The platform shall authenticate users through secure session handling with configurable session expiry...",type:"DOCUMENT"},{title:"User registration flow",source:"src/auth/register.ts · Lines 18–46",match:"Registration flow validates email uniqueness and requires verification before activating the account...",type:"SOURCE CODE"},{title:"ADR-008: Identity provider",source:"Architecture decision records · Nov 04, 2026",match:"We chose a managed OIDC-compatible identity service to support SSO and simplify credential security...",type:"DECISION"}].map(k=><div className="knowledge-result" key={k.title}><Pill tone="blue">{k.type}</Pill><h3>{k.title}</h3><small>{k.source}</small><p>{k.match}</p><button className="text-btn">Open source <ChevronRight size={13}/></button></div>)}</section><aside className="panel knowledge-aside"><h3>Knowledge sources</h3>{[["Project documents","18 indexed","green"],["Source repositories","3 indexed","green"],["Architecture decisions","8 indexed","green"],["Verification reports","12 indexed","amber"]].map(r=><div className="source-status" key={r[0]}><span className={`env-dot ${r[2]}`}/><strong>{r[0]}</strong><small>{r[1]}</small></div>)}</aside></div></>
 return <><div className="toolbar panel"><label className="table-search"><Search size={15}/><input placeholder={`Search ${section.toLowerCase()}...`} value={filter} onChange={e=>setFilter(e.target.value)}/></label><select><option>All projects</option></select><button className="button secondary"><Filter size={14}/> Filters</button><span className="view-label">Updated just now</span></div><div className="panel project-list-panel"><div className="panel-head"><div><h2>{panelTitle}</h2><p>{section === "Repositories" ? "Connect source control and inspect repository health." : section === "Notifications" ? "Stay on top of changes that need your attention." : section === "My Work" ? "Prioritize your assigned engineering work." : "A clear view of your engineering workspace."}</p></div><button className="text-btn" onClick={()=>setView(view==="List"?"Grid":"List")}>{view==="List"?"Grid view":"List view"}</button></div><div className="project-table-wrap"><table><thead><tr><th>NAME</th><th>DETAILS</th><th>OWNER</th><th>UPDATED</th><th>STATUS</th><th></th></tr></thead><tbody>{[{name:"Citizen Service Portal",detail:"Unified services for citizens · PRJ-001",owner:"A. Singh",date:"12 min ago",state:"Active"},{name:"E-Commerce Platform",detail:"Marketplace and checkout · PRJ-002",owner:"R. Mehta",date:"38 min ago",state:"In review"},{name:"HR Management System",detail:"Employee operations · PRJ-003",owner:"D. Kumar",date:"2 hours ago",state:"Active"},{name:"Learning Management",detail:"Course delivery platform · PRJ-004",owner:"P. Shah",date:"Yesterday",state:"Needs review"}].filter(r=>r.name.toLowerCase().includes(filter.toLowerCase())||r.detail.toLowerCase().includes(filter.toLowerCase())).map(r=><tr key={r.name} onClick={()=>onSelect("Project workspace")}><td><div className="project-cell"><div className="project-symbol blue">{r.name[0]}</div><strong>{section==="AI Agent Center"?"Requirements Agent":section==="Reports & Analytics"?"Project status report":r.name}</strong></div></td><td>{section==="AI Agent Center"?"Analyzes requirements for gaps and ambiguity":r.detail}</td><td>{r.owner}</td><td>{r.date}</td><td><Pill tone={r.state==="Active"?"green":r.state==="Needs review"?"amber":"blue"}>{r.state}</Pill></td><td><button className="icon-btn small"><MoreHorizontal size={15}/></button></td></tr>)}</tbody></table></div><div className="generic-cards">{section==="AI Agent Center"&&["Requirements Agent","Planning Agent","Architecture Agent","Code Review Agent"].map((a,i)=><div className="generic-item" key={a}><div className={`agent-icon agent-${i}`}><Bot size={17}/></div><strong>{a}</strong><Pill tone="green">Active</Pill><small>Last execution · 12 min ago</small></div>)}</div></div><div className="info-callout"><Sparkles size={15}/> Demo workspace data. Connect an integration to enable live synchronization and execution.</div></>
}

function LiveDashboard({ onSelect, userName }: { onSelect: (value: string) => void; userName: string }) {
  const [repositories, setRepositories] = useState<RepositoryRecord[]>([])
  const [runs, setRuns] = useState<VerificationRun[]>([])
  const [findings, setFindings] = useState<FindingRecord[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const responses = await Promise.all(["/api/repositories", "/api/verifications", "/api/findings"].map(url => fetch(url, { cache: "no-store" })))
        const data = await Promise.all(responses.map(response => response.json()))
        const failed = responses.findIndex(response => !response.ok)
        if (failed >= 0) throw new Error(data[failed].error || "Could not load live workspace data.")
        if (active) {
          setRepositories(data[0].repositories as RepositoryRecord[])
          setRuns(data[1].verifications as VerificationRun[])
          setFindings(data[2].findings as FindingRecord[])
          setError("")
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load live workspace data.")
      }
    }
    void load()
    const timer = window.setInterval(() => void load(), 10000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])

  const activeRuns = runs.filter(run => run.status === "queued" || run.status === "running").length
  const completedRuns = runs.filter(run => run.status === "completed")
  const openFindings = findings.filter(finding => finding.state !== "Resolved")
  const latestScore = completedRuns[0]?.summary?.qualityScore
  const today = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }).format(new Date()).toUpperCase()
  const latestRunByRepository = new Map<string, VerificationRun>()
  for (const run of runs) if (!latestRunByRepository.has(run.repositoryId)) latestRunByRepository.set(run.repositoryId, run)

  return <>
    <div className="page-heading"><div><div className="eyebrow">{today} <span className="live-dot"/> LIVE WORKSPACE</div><h1>Good morning, {userName.split(/\s+/)[0]} <span className="wave">—</span></h1><p>Current source connections and verification activity from your SDLM workspace.</p></div><div className="heading-actions"><button className="button secondary" onClick={() => onSelect("Repositories")}><GitBranch size={14}/> Repositories</button><button className="button primary" onClick={() => onSelect("Verification Center")}><ShieldCheck size={15}/> Start verification</button></div></div>
    {error && <div className="repo-alert error" role="alert">{error}</div>}
    <div className="kpi-grid">{[
      { label: "Connected repositories", value: repositories.length, icon: GitBranch, tone: "blue", target: "Repositories" },
      { label: "Saved verification runs", value: runs.length, icon: ShieldCheck, tone: "green", target: "Verification Center" },
      { label: "Active scans", value: activeRuns, icon: Activity, tone: "violet", target: "Verification Center" },
      { label: "Open findings", value: openFindings.length, icon: AlertTriangle, tone: "amber", target: "Bugs & Issues" },
      { label: "Critical findings", value: openFindings.filter(finding => finding.severity === "Critical").length, icon: Bug, tone: "red", target: "Bugs & Issues" },
      { label: "Latest quality score", value: latestScore === undefined ? "—" : `${latestScore} / 10`, icon: Check, tone: "cyan", target: "Code Quality" },
    ].map(item => <button className="kpi-card" key={item.label} onClick={() => onSelect(item.target)}><div className={`kpi-icon ${item.tone}`}><item.icon size={17}/></div><span className="kpi-label">{item.label}<ChevronRight size={14}/></span><strong>{item.value}</strong><small>{item.label === "Latest quality score" ? "From the latest completed scan" : "Live workspace record"}</small></button>)}</div>
    <div className="dashboard-grid">
      <section className="panel project-panel"><div className="panel-head"><div><h2>Connected repositories</h2><p>Provider metadata and latest verification status</p></div><button className="text-btn" onClick={() => onSelect("Repositories")}>Manage repositories <ChevronRight size={14}/></button></div>{repositories.length ? <div className="project-table-wrap"><table><thead><tr><th>REPOSITORY</th><th>BRANCH</th><th>LANGUAGE</th><th>LAST PUSHED</th><th>QUALITY</th><th>STATUS</th></tr></thead><tbody>{repositories.slice(0, 6).map(repo => { const run = latestRunByRepository.get(repo.id); return <tr key={repo.id}><td><div className="project-cell"><div className={`provider-icon ${repo.provider}`}>{repo.provider === "github" ? "GH" : "GL"}</div><div><strong>{repo.fullName}</strong><small>{repo.visibility} · {repo.stars} stars</small></div></div></td><td><span className="branch-label"><GitBranch size={13}/>{repo.defaultBranch}</span></td><td>{repo.language || "—"}</td><td>{new Date(repo.updatedAt).toLocaleDateString()}</td><td>{run?.summary?.qualityScore === undefined ? "—" : `${run.summary.qualityScore} / 10`}</td><td><Pill tone={!run ? "gray" : run.status === "completed" ? "green" : run.status === "failed" ? "red" : "blue"}>{run?.status ?? "Not verified"}</Pill></td></tr> })}</tbody></table></div> : <div className="repository-empty"><GitBranch size={22}/><strong>No repositories connected</strong><span>Connect a provider repository to start receiving real workspace data.</span><button className="button secondary" onClick={() => onSelect("Repositories")}>Connect repository</button></div>}</section>
      <section className="panel chart-panel"><div className="panel-head"><div><h2>Verification activity</h2><p>Latest saved run stages</p></div><button className="text-btn" onClick={() => onSelect("Verification Center")}>View history <ChevronRight size={14}/></button></div>{runs.length ? runs.slice(0, 5).map(run => <div className="activity-item" key={run.id}><div className={`activity-icon ${run.status === "completed" ? "green" : run.status === "failed" ? "red" : "blue"}`}><ShieldCheck size={15}/></div><div className="activity-copy"><strong>{run.repositoryName}</strong><small>{run.status === "completed" ? `${run.summary?.scannedFiles ?? 0} files · ${run.commitSha?.slice(0, 10) ?? "commit"}` : run.stage}</small>{(run.status === "running" || run.status === "queued") && <Progress value={run.progress}/>}</div><Pill tone={run.status === "completed" ? "green" : run.status === "failed" ? "red" : "blue"}>{run.status === "running" || run.status === "queued" ? `${run.progress}%` : run.status}</Pill></div>) : <div className="repository-empty">No verification runs yet.</div>}</section>
      <section className="panel tasks-panel"><div className="panel-head"><div><h2>Latest findings</h2><p>Evidence from saved repository commits</p></div><button className="text-btn" onClick={() => onSelect("Code Quality")}>Review findings <ChevronRight size={14}/></button></div>{findings.length ? findings.slice(0, 5).map(finding => <div className="finding-row" key={finding.id}><Pill tone={finding.severity.toLowerCase()}>{finding.severity}</Pill><div><strong>{finding.title}</strong><small>{finding.repositoryName} · {sourceLink(finding) ? <a href={sourceLink(finding)!} target="_blank" rel="noreferrer">{finding.filePath}{finding.lineNumber ? `:${finding.lineNumber}` : ""}</a> : finding.category}</small></div><Pill tone={finding.state === "Resolved" ? "green" : "amber"}>{finding.state}</Pill></div>) : <div className="repository-empty">Findings will appear after the first completed verification.</div>}</section>
      <section className="panel ai-panel"><div className="panel-head"><div><h2>Workspace sources</h2><p>Provider connections currently linked to SDLM</p></div><button className="text-btn" onClick={() => onSelect("Integrations")}>Manage integrations <ChevronRight size={14}/></button></div>{(["github", "gitlab"] as const).map(provider => { const count = repositories.filter(repo => repo.provider === provider).length; return <div className="source-status" key={provider}><span className={`env-dot ${count ? "green" : ""}`}/><strong>{provider === "github" ? "GitHub" : "GitLab"}</strong><small>{count ? `${count} repositories connected` : "No repositories connected"}</small></div> })}</section>
    </div>
    <div className="footer-note"><span><span className="live-dot"/> Data loaded from SDLM APIs</span><span>Refreshes every 10 seconds <span className="footer-divider">·</span> SDLM</span></div>
  </>
}

function IntegrationsPage() {
  const [repositories, setRepositories] = useState<RepositoryRecord[]>([])
  const [error, setError] = useState("")
  useEffect(() => { fetch("/api/repositories", { cache: "no-store" }).then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || "Could not load repository connections."); setRepositories(result.repositories as RepositoryRecord[]) }).catch(cause => setError(cause instanceof Error ? cause.message : "Could not load repository connections.")) }, [])
  return <><div className="page-heading"><div><div className="eyebrow">ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> INTEGRATIONS</div><h1>Integrations</h1><p>Live repository provider connections for this account.</p></div></div>{error && <div className="repo-alert error" role="alert">{error}</div>}<div className="connection-grid">{(["github", "gitlab"] as const).map(provider => { const linked = repositories.filter(repo => repo.provider === provider); return <article className="panel connection-card" key={provider}><div className={`provider-icon ${provider}`}>{provider === "github" ? "GH" : "GL"}</div><div><h3>{provider === "github" ? "GitHub" : "GitLab"}</h3><p>Repository metadata and commit source access</p></div><Pill tone={linked.length ? "green" : "gray"}>{linked.length ? "Connected" : "Not connected"}</Pill><small>{linked.length ? `${linked.length} ${linked.length === 1 ? "repository" : "repositories"} linked` : "Connect a repository to enable this provider"}</small></article> })}</div><div className="info-callout"><LockKeyhole size={15}/> GitHub and GitLab tokens are encrypted in the SDLM database. Other engineering integrations are not configured.</div></>
}

function ReportsPage({ onSelect }: { onSelect: (value: string) => void }) {
  const [repositories, setRepositories] = useState<RepositoryRecord[]>([])
  const [runs, setRuns] = useState<VerificationRun[]>([])
  const [findings, setFindings] = useState<FindingRecord[]>([])
  const [lifecycle, setLifecycle] = useState<{ requirements: { id: string; key: string; title: string; status: string; linkCount: number; testCount: number; approvedTestCount: number; designLinkCount: number; codeLinkCount: number }[]; documents: { id: string; title: string; currentRevision: number }[]; testCases: { id: string; status: string }[] }>({ requirements: [], documents: [], testCases: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const urls = ["/api/repositories", "/api/verifications", "/api/findings", "/api/engineering"]
        const responses = await Promise.all(urls.map(url => fetch(url, { cache: "no-store" })))
        const data = await Promise.all(responses.map(response => response.json()))
        const failed = responses.findIndex(response => !response.ok)
        if (failed >= 0) throw new Error(data[failed].error || "Could not load report data.")
        if (!active) return
        setRepositories(data[0].repositories as RepositoryRecord[])
        setRuns(data[1].verifications as VerificationRun[])
        setFindings(data[2].findings as FindingRecord[])
        setLifecycle({ requirements: data[3].requirements ?? [], documents: data[3].documents ?? [], testCases: data[3].testCases ?? [] })
        setError("")
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load report data.")
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [])

  const exportReport = () => {
    const quote = (value: unknown) => `"${String(value ?? "").replace(/"/g, '""')}"`
    const rows = [
      ["Record type", "Repository", "Commit", "Status", "Score", "Severity", "Finding", "File", "Line", "State", "Evidence"],
      ...runs.map(run => ["Verification", run.repositoryName, run.commitSha ?? "", run.status, run.summary?.qualityScore ?? "", "", "", "", "", "", run.stage]),
      ...findings.map(finding => ["Finding", finding.repositoryName, finding.commitSha, "Completed", "", finding.severity, finding.title, finding.filePath ?? "", finding.lineNumber ?? "", finding.state, finding.evidence ?? finding.detail]),
      ...lifecycle.requirements.map(requirement => ["Requirement", "", "", requirement.status, "", "", `${requirement.key} ${requirement.title}`, "", "", `${requirement.linkCount} links · ${requirement.approvedTestCount}/${requirement.testCount} approved tests`, ""]),
      ...lifecycle.testCases.map(testCase => ["Test case", "", "", testCase.status, "", "", testCase.id, "", "", "Review state", "Execution is not recorded by this report"]),
    ]
    const csv = rows.map(row => row.map(quote).join(",")).join("\r\n")
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }))
    const anchor = document.createElement("a")
    anchor.href = url
    anchor.download = `sdlm-verification-report-${new Date().toISOString().slice(0, 10)}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const completedRuns = runs.filter(run => run.status === "completed")
  const activeRuns = runs.filter(run => run.status === "queued" || run.status === "running")
  const latestScores = completedRuns.map(run => run.summary?.qualityScore).filter((score): score is number => typeof score === "number")
  const averageScore = latestScores.length ? (latestScores.reduce((sum, score) => sum + score, 0) / latestScores.length).toFixed(1) : "—"
  const criticalOrHigh = findings.filter(finding => finding.severity === "Critical" || finding.severity === "High").length
  const linkedRequirements = lifecycle.requirements.filter(requirement => requirement.designLinkCount > 0 && requirement.approvedTestCount > 0 && requirement.codeLinkCount > 0).length
  const traceCoverage = lifecycle.requirements.length ? `${Math.round(linkedRequirements / lifecycle.requirements.length * 100)}%` : "—"

  return <>
    <div className="page-heading"><div><div className="eyebrow">ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> REPORTS</div><h1>Reports &amp; analytics</h1><p>Live verification history and evidence from connected repository commits.</p></div><div className="heading-actions"><button className="button secondary" onClick={() => onSelect("Verification Center")}><ShieldCheck size={14}/> Verification center</button><button className="button primary" onClick={exportReport} disabled={loading}><Archive size={14}/> Export CSV</button></div></div>
    {error && <div className="repo-alert error" role="alert">{error}</div>}
    <div className="kpi-grid compact-kpis">
      {[{ label: "Connected repositories", value: repositories.length, tone: "blue", icon: GitBranch }, { label: "Completed verifications", value: completedRuns.length, tone: "green", icon: Check }, { label: "Runs in progress", value: activeRuns.length, tone: "violet", icon: Activity }, { label: "Average quality score", value: averageScore === "—" ? averageScore : `${averageScore} / 10`, tone: "cyan", icon: ShieldCheck }, { label: "Latest findings", value: findings.length, tone: "amber", icon: AlertTriangle }, { label: "Critical / high", value: criticalOrHigh, tone: "red", icon: Bug }, { label: "Requirements", value: lifecycle.requirements.length, tone: "blue", icon: FileCheck2 }, { label: "Trace coverage", value: traceCoverage, tone: "green", icon: GitCommitHorizontal }].map(item => <div className="kpi-card compact" key={item.label}><div className={`kpi-icon ${item.tone}`}><item.icon size={17}/></div><span className="kpi-label">{item.label}</span><strong>{item.value}</strong></div>)}
    </div>
    <div className="panel project-list-panel"><div className="panel-head"><div><h2>Verification report</h2><p>Queued, running, completed, and failed runs with commit-level provenance</p></div></div>{loading ? <div className="repository-empty">Loading report data…</div> : runs.length ? <div className="project-table-wrap"><table><thead><tr><th>REPOSITORY / COMMIT</th><th>CREATED</th><th>PROGRESS</th><th>QUALITY</th><th>FINDINGS</th><th>STATUS</th></tr></thead><tbody>{runs.map(run => <tr key={run.id}><td><strong>{run.repositoryName}</strong><small><code>{run.commitSha?.slice(0, 12) ?? "Commit pending"}</code></small></td><td>{new Date(run.createdAt).toLocaleString()}</td><td><div className="progress-cell"><Progress value={run.progress}/><span>{run.progress}%</span></div><small>{run.stage}</small></td><td>{run.summary?.qualityScore === undefined ? "—" : `${run.summary.qualityScore} / 10`}</td><td>{Object.values(run.summary?.findings ?? {}).reduce((sum, value) => sum + value, 0)}</td><td><Pill tone={run.status === "completed" ? "green" : run.status === "failed" ? "red" : "blue"}>{run.status}</Pill></td></tr>)}</tbody></table></div> : <div className="repository-empty"><Archive size={22}/><strong>No report data yet</strong><span>Run verification on a connected repository to create report evidence.</span><button className="button secondary" onClick={() => onSelect("Verification Center")}>Start verification</button></div>}</div>
    <div className="panel project-list-panel"><div className="panel-head"><div><h2>Latest verified findings</h2><p>These are the latest completed scan results per repository; source links open the exact provider commit and line.</p></div><button className="text-btn" onClick={() => onSelect("Code Quality")}>Open Code Quality <ChevronRight size={14}/></button></div>{findings.length ? findings.map(finding => <div className="evidence-row" key={finding.id}><Pill tone={finding.severity.toLowerCase()}>{finding.severity}</Pill><div className="evidence-main"><strong>{finding.title}</strong><p>{finding.repositoryName} · {finding.category} · commit {finding.commitSha.slice(0, 10)}</p><small>{finding.detail}</small>{finding.filePath && sourceLink(finding) ? <a className="finding-source-link" href={sourceLink(finding)!} target="_blank" rel="noreferrer">{finding.filePath}{finding.lineNumber ? `:${finding.lineNumber}` : ""}</a> : <code>Repository-level check</code>}{finding.evidence && <code>{finding.evidence}</code>}</div><Pill tone={finding.state === "Resolved" ? "green" : "amber"}>{finding.state}</Pill></div>) : !loading && <div className="repository-empty">No findings in the latest completed repository scans.</div>}</div>
    <div className="panel project-list-panel"><div className="panel-head"><div><h2>Requirements and verification gaps</h2><p>Counts are derived from saved requirement links and review state. Test execution has not been integrated.</p></div><button className="text-btn" onClick={() => onSelect("Traceability")}>Open traceability <ChevronRight size={14}/></button></div>{lifecycle.requirements.length ? lifecycle.requirements.map(requirement => <div className="evidence-row" key={requirement.id}><Pill tone={requirement.linkCount ? "green" : "red"}>{requirement.linkCount ? "Linked" : "Gap"}</Pill><div className="evidence-main"><strong>{requirement.key} · {requirement.title}</strong><p>Status: {requirement.status} · {requirement.linkCount} evidence links · {requirement.approvedTestCount}/{requirement.testCount} approved tests</p></div><Pill tone={requirement.status === "approved" ? "green" : "amber"}>{requirement.status}</Pill></div>) : <div className="repository-empty">No saved requirements yet.</div>}</div>
    <div className="info-callout"><LockKeyhole size={15}/> Reports reflect persisted SDLM data. Quality scores are static-analysis heuristics; test cases are proposals until reviewed and executed. Builds and dependency audits are not included.</div>
  </>
}

function VerificationCenter({ onSelect }: { onSelect: (value: string) => void }) {
  const [repositories, setRepositories] = useState<RepositoryRecord[]>([])
  const [runs, setRuns] = useState<VerificationRun[]>([])
  const [selectedRun, setSelectedRun] = useState<VerificationRun | null>(null)
  const [findings, setFindings] = useState<FindingRecord[]>([])
  const [repositoryId, setRepositoryId] = useState("")
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const refresh = async () => {
    const [repoResponse, runResponse] = await Promise.all([
      fetch("/api/repositories", { cache: "no-store" }),
      fetch("/api/verifications", { cache: "no-store" }),
    ])
    const repoData = await repoResponse.json()
    const runData = await runResponse.json()
    if (!repoResponse.ok) throw new Error(repoData.error || "Could not load connected repositories.")
    if (!runResponse.ok) throw new Error(runData.error || "Could not load verification history.")
    setRepositories(repoData.repositories as RepositoryRecord[])
    const refreshedRuns = runData.verifications as VerificationRun[]
    setRuns(refreshedRuns)
    setSelectedRun(current => current ? refreshedRuns.find(run => run.id === current.id) ?? current : null)
    setRepositoryId(current => current || repoData.repositories[0]?.id || "")
  }

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        await refresh()
        if (active) setError("")
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load verification data.")
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    const timer = window.setInterval(() => { void load() }, 2500)
    return () => { active = false; window.clearInterval(timer) }
  }, [])

  useEffect(() => {
    if (!selectedRun) { setFindings([]); return }
    let active = true
    if (selectedRun.status !== "completed") { setFindings([]); return }
    fetch(`/api/findings?runId=${encodeURIComponent(selectedRun.id)}`, { cache: "no-store" })
      .then(async response => { const result = await response.json(); if (!response.ok) throw new Error(result.error || "Could not load finding evidence."); return result.findings as FindingRecord[] })
      .then(result => { if (active) setFindings(result) })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : "Could not load finding evidence.") })
    return () => { active = false }
  }, [selectedRun?.id, selectedRun?.status])

  const start = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!repositoryId) { setError("Connect a repository before starting verification."); return }
    setStarting(true); setError(""); setNotice("")
    try {
      const response = await fetch("/api/verifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ repositoryId }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not start verification.")
      setNotice(result.alreadyRunning ? "A verification is already running for this repository." : "Verification queued. Source acquisition and checks will appear below.")
      await refresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start verification.")
    } finally {
      setStarting(false)
    }
  }

  const openRun = async (run: VerificationRun) => {
    setSelectedRun(run)
  }

  const latestCompletedRun = runs.find(run => run.status === "completed")
  const totalFindings = Object.values(latestCompletedRun?.summary?.findings ?? {}).reduce((count, value) => count + value, 0)
  const latestScore = latestCompletedRun?.summary?.qualityScore

  return <>
    <div className="page-heading"><div><div className="eyebrow">ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> VERIFY &amp; SHIP</div><h1>Verification center</h1><p>Capture a provider commit, scan its source snapshot, and review evidence tied to exact files and lines.</p></div></div>
    <form className="panel verification-launch" onSubmit={start}>
      <div><div className="kpi-icon blue"><ShieldCheck size={17}/></div><h2>Verify a repository commit</h2><p>SDLM stores a source snapshot by commit SHA. Repository code and build scripts are never executed.</p></div>
      <label className="field-label">Connected repository<select value={repositoryId} onChange={event => setRepositoryId(event.target.value)} disabled={!repositories.length}><option value="">{repositories.length ? "Choose a repository" : "No repositories connected"}</option>{repositories.map(repo => <option value={repo.id} key={repo.id}>{repo.fullName} · {repo.defaultBranch}</option>)}</select></label>
      <button className="button primary" disabled={starting || !repositories.length}><ShieldCheck size={15}/>{starting ? "Queueing…" : "Start verification"}</button>
    </form>
    {error && <div className="repo-alert error" role="alert">{error}</div>}
    {notice && <div className="repo-alert success" role="status">{notice}</div>}
    <div className="kpi-grid compact-kpis"><div className="kpi-card compact"><div className="kpi-icon blue"><ShieldCheck size={17}/></div><span className="kpi-label">Saved verification runs</span><strong>{runs.length}</strong></div><div className="kpi-card compact"><div className="kpi-icon green"><Activity size={17}/></div><span className="kpi-label">Latest quality score</span><strong>{latestScore === undefined ? "—" : `${latestScore} / 10`}</strong></div><div className="kpi-card compact"><div className="kpi-icon amber"><AlertTriangle size={17}/></div><span className="kpi-label">Findings in latest scan</span><strong>{totalFindings}</strong></div><div className="kpi-card compact"><div className="kpi-icon violet"><Check size={17}/></div><span className="kpi-label">Execution policy</span><strong>Static only</strong></div></div>
    <div className="panel project-list-panel"><div className="panel-head"><div><h2>Verification history</h2><p>Progress, commit identity, and findings are saved in your SDLM workspace.</p></div></div>{loading ? <div className="repository-empty">Loading verification history…</div> : runs.length === 0 ? <div className="repository-empty"><ShieldCheck size={22}/><strong>No verifications yet</strong><span>Choose a connected repository above to capture its current commit and begin a scan.</span></div> : <div className="project-table-wrap"><table><thead><tr><th>REPOSITORY / COMMIT</th><th>CREATED</th><th>PROGRESS</th><th>QUALITY</th><th>FINDINGS</th><th>STATUS</th></tr></thead><tbody>{runs.map(run => <tr key={run.id} className="clickable-row" onClick={() => void openRun(run)}><td><strong>{run.repositoryName}</strong><small>{run.commitSha ? run.commitSha.slice(0, 12) : run.branch || "Commit pending"}</small></td><td>{new Date(run.createdAt).toLocaleString()}</td><td><div className="progress-cell"><Progress value={run.progress}/><span>{run.progress}%</span></div><small>{run.stage}</small></td><td>{run.summary?.qualityScore === undefined ? "—" : `${run.summary.qualityScore} / 10`}</td><td>{Object.values(run.summary?.findings ?? {}).reduce((sum, value) => sum + value, 0)}</td><td><Pill tone={run.status === "completed" ? "green" : run.status === "failed" ? "red" : "blue"}>{run.status}</Pill></td></tr>)}</tbody></table></div>}</div>
    {selectedRun && <div className="panel project-list-panel"><div className="panel-head"><div><h2>Evidence · {selectedRun.repositoryName}</h2><p>Commit {selectedRun.commitSha ?? "pending"} · {selectedRun.summary?.scannedFiles ?? 0} source files inspected{selectedRun.summary?.omittedFiles ? ` · ${selectedRun.summary.omittedFiles} source files omitted by snapshot limits` : ""}{selectedRun.summary?.treeTruncated ? " · provider tree was truncated" : ""}</p></div><button className="text-btn" onClick={() => onSelect("Code Quality")}>Open Code Quality <ChevronRight size={14}/></button></div>{selectedRun.error && <div className="repo-alert error">{selectedRun.error}</div>}{selectedRun.summary?.inspectionMode && <p className="hint-text">{selectedRun.summary.inspectionMode}</p>}{findings.length ? findings.map(finding => <div className="evidence-row" key={finding.id}><Pill tone={finding.severity.toLowerCase()}>{finding.severity}</Pill><div><strong>{finding.title}</strong><p>{finding.detail}</p><small>{finding.filePath ? <a href={sourceLink(finding) ?? undefined} target="_blank" rel="noreferrer">{finding.filePath}{finding.lineNumber ? `:${finding.lineNumber}` : ""}</a> : "Repository-level check"}{finding.evidence ? ` · ${finding.evidence}` : ""}</small></div></div>) : <div className="repository-empty">{selectedRun.status === "completed" ? "No findings were produced by this scan." : "Evidence will appear when the analysis reaches the finding stage."}</div>}</div>}
  </>
}

function FindingModules({ section, onSelect }: { section: string; onSelect: (value: string) => void }) {
  const [findings, setFindings] = useState<FindingRecord[]>([])
  const [runs, setRuns] = useState<VerificationRun[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const isTraceability = section === "Traceability"
  const isBugs = section === "Bugs & Issues"

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const response = await fetch(isTraceability ? "/api/verifications" : "/api/findings", { cache: "no-store" })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || "Could not load verification data.")
        if (active) {
          if (isTraceability) setRuns(result.verifications as VerificationRun[])
          else setFindings(result.findings as FindingRecord[])
          setError("")
        }
      } catch (cause) {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load verification data.")
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [isTraceability])

  const updateState = async (finding: FindingRecord, state: FindingRecord["state"]) => {
    setFindings(current => current.map(item => item.id === finding.id ? { ...item, state } : item))
    try {
      const response = await fetch(`/api/findings/${encodeURIComponent(finding.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not update finding state.")
      setError("")
    } catch (cause) {
      setFindings(current => current.map(item => item.id === finding.id ? { ...item, state: finding.state } : item))
      setError(cause instanceof Error ? cause.message : "Could not update finding state.")
    }
  }

  const title = isTraceability ? "Repository traceability" : isBugs ? "Detected issues" : "Code quality findings"
  const completedRuns = runs.filter(run => run.status === "completed")
  const latestScore = runs.find(run => run.status === "completed")?.summary?.qualityScore
  const severities = ["Critical", "High", "Medium", "Low", "Info"] as const

  return <>
    <div className="page-heading"><div><div className="eyebrow">ENGINEERING WORKSPACE <span className="eyebrow-dot">/</span> {section.toUpperCase()}</div><h1>{isTraceability ? "Source traceability" : isBugs ? "Detected issues" : "Code quality & security"}</h1><p>{isTraceability ? "Follow the provider commit through the saved source snapshot, verification run, and evidence." : "Review scan findings with repository, commit, file, line, and redacted evidence."}</p></div><button className="button secondary" onClick={() => onSelect("Verification Center")}><ShieldCheck size={14}/> Verification center</button></div>
    {error && <div className="repo-alert error" role="alert">{error}</div>}
    {isTraceability ? <div className="panel project-list-panel"><div className="panel-head"><div><h2>{title}</h2><p>Every completed row links a repository branch to an immutable commit, archive, scan, and result.</p></div></div>{loading ? <div className="repository-empty">Loading traceability…</div> : completedRuns.length ? <div className="project-table-wrap"><table><thead><tr><th>REPOSITORY</th><th>BRANCH</th><th>COMMIT</th><th>SNAPSHOT</th><th>SCAN</th><th>RESULT</th></tr></thead><tbody>{completedRuns.map(run => <tr key={run.id}><td><strong>{run.repositoryName}</strong></td><td>{run.branch || "—"}</td><td><code>{run.commitSha?.slice(0, 12) || "—"}</code></td><td><code>{run.snapshotId?.slice(0, 8) || "—"}</code></td><td><button className="text-btn" onClick={() => onSelect("Verification Center")}>Open verification <ChevronRight size={13}/></button></td><td>{run.summary?.scannedFiles ?? 0} files · {Object.values(run.summary?.findings ?? {}).reduce((sum, value) => sum + value, 0)} findings</td></tr>)}</tbody></table></div> : <div className="repository-empty"><GitCommitHorizontal size={22}/><strong>No source trace links yet</strong><span>Run a repository verification to establish commit-to-evidence traceability.</span><button className="button secondary" onClick={() => onSelect("Verification Center")}>Start verification</button></div>}</div> : <>
      {!isBugs && <div className="quality-summary"><div className="panel quality-score"><div className="score-ring"><strong>{latestScore === undefined ? "—" : latestScore}</strong><small>/10</small></div><div><Pill tone={latestScore === undefined ? "gray" : latestScore >= 8 ? "green" : latestScore >= 6 ? "amber" : "red"}>{latestScore === undefined ? "NO SCAN" : "STATIC SCORE"}</Pill><h2>Latest quality score</h2><p>Computed from findings in the latest completed repository scan.</p></div></div>{severities.slice(0, 4).map(severity => <div className="panel severity-card" key={severity}><span className={severity.toLowerCase()}>{severity}</span><strong>{findings.filter(finding => finding.severity === severity && finding.state !== "Resolved").length}</strong><small>Open findings</small></div>)}</div>}
      <div className="panel project-list-panel"><div className="panel-head"><div><h2>{title}</h2><p>{isBugs ? "Findings are candidates for triage; SDLM does not create bugs automatically." : "Every finding is attached to a saved commit and source location."}</p></div></div>{loading ? <div className="repository-empty">Loading findings…</div> : findings.length ? findings.map(finding => <div className="evidence-row" key={finding.id}><Pill tone={finding.severity.toLowerCase()}>{finding.severity}</Pill><div className="evidence-main"><strong>{finding.title}</strong><p>{finding.repositoryName} · {finding.category} · commit {finding.commitSha.slice(0, 10)}</p><small>{finding.detail}</small>{finding.filePath && sourceLink(finding) ? <a className="finding-source-link" href={sourceLink(finding)!} target="_blank" rel="noreferrer">{finding.filePath}{finding.lineNumber ? `:${finding.lineNumber}` : ""}</a> : <code>Repository-level check</code>}{finding.evidence && <code>{finding.evidence}</code>}</div><label className="finding-state"><span>Status</span><select aria-label={`State for ${finding.title}`} value={finding.state} onChange={event => void updateState(finding, event.target.value as FindingRecord["state"])}>{["Open", "Needs review", "Accepted", "Resolved"].map(state => <option key={state}>{state}</option>)}</select></label></div>) : <div className="repository-empty"><Activity size={22}/><strong>No saved scan findings</strong><span>Run verification on a connected repository to populate this view with live results.</span><button className="button secondary" onClick={() => onSelect("Verification Center")}>Start verification</button></div>}</div>
    </>}
  </>
}

function RepositoryPage({ onStartVerification }: { onStartVerification: (repositoryId: string) => Promise<void> }) {
  const [repositories, setRepositories] = useState<RepositoryRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [provider, setProvider] = useState<RepositoryProvider | "">("")
  const [url, setUrl] = useState("")
  const [token, setToken] = useState("")
  const [busy, setBusy] = useState(false)
  const [verifyingId, setVerifyingId] = useState("")
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")

  const loadRepositories = async () => {
    setLoading(true)
    try {
      const response = await fetch("/api/repositories", { cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not load repositories.")
      setRepositories(result.repositories as RepositoryRecord[])
      setError("")
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load repositories.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void loadRepositories() }, [])

  const closeDialog = () => { setProvider(""); setUrl(""); setToken(""); setError("") }
  const openDialog = (selected: RepositoryProvider = "github") => { setProvider(selected); setUrl(""); setToken(""); setError("") }
  const syncRepository = (repository: RepositoryRecord) => { setProvider(repository.provider); setUrl(repository.url); setToken(""); setError("") }

  const connectRepository = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!provider) { setError("Choose GitHub or GitLab."); return }
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/repositories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, url, token }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not connect this repository.")
      setRepositories(current => [result.repository as RepositoryRecord, ...current.filter(repo => repo.id !== result.repository.id)])
      setNotice(`${result.repository.fullName} ${result.updated ? "synced" : "connected"}.`)
      closeDialog()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not connect this repository.")
    } finally {
      setBusy(false)
    }
  }

  const disconnectRepository = async (repository: RepositoryRecord) => {
    if (!window.confirm(`Disconnect ${repository.fullName}?`)) return
    setError("")
    try {
      const response = await fetch(`/api/repositories?id=${encodeURIComponent(repository.id)}`, { method: "DELETE" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not disconnect repository.")
      setRepositories(current => current.filter(item => item.id !== repository.id))
      setNotice(`${repository.fullName} disconnected.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect repository.")
    }
  }

  const verifyRepository = async (repository: RepositoryRecord) => {
    setVerifyingId(repository.id); setError("")
    try {
      await onStartVerification(repository.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not queue verification.")
      setVerifyingId("")
    }
  }

  const forgetProviderCredential = async () => {
    if (!provider) return
    const providerName = provider === "github" ? "GitHub" : "GitLab"
    if (!window.confirm(`Remove the saved ${providerName} access token?`)) return
    try {
      const response = await fetch(`/api/repositories?forgetCredential=${provider}`, { method: "DELETE" })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || "Could not remove the saved token.")
      setNotice(`${providerName} access token removed.`)
      closeDialog()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not remove the saved token.")
    }
  }

  const providerCount = (name: RepositoryProvider) => repositories.filter(repo => repo.provider === name).length

  return <>
    <div className="connection-grid">
      {(["github", "gitlab"] as const).map(name => <div className="panel connection-card" key={name}>
        <div className={`provider-icon ${name}`}>{name === "github" ? "GH" : "GL"}</div>
        <div><h3>{name === "github" ? "GitHub" : "GitLab"}</h3><p>{name === "github" ? "Connect GitHub repositories" : "Connect GitLab projects"}</p></div>
        <Pill tone={providerCount(name) ? "green" : "gray"}>{providerCount(name) ? `${providerCount(name)} connected` : "Not connected"}</Pill>
        <button className="button secondary" onClick={() => openDialog(name)}>Connect {name === "github" ? "GitHub" : "GitLab"}</button>
      </div>)}
    </div>
    {error && <div className="repo-alert error" role="alert">{error}</div>}
    {notice && <div className="repo-alert success" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message"><X size={14}/></button></div>}
    <div className="panel project-list-panel">
      <div className="panel-head"><div><h2>Connected repositories <Pill tone="blue">{repositories.length}</Pill></h2><p>Repository details are fetched from GitHub or GitLab and saved to your SDLM workspace.</p></div><div className="heading-actions"><button className="button secondary" onClick={loadRepositories} disabled={loading}><Activity size={14}/> Reload list</button><button className="button primary" onClick={() => openDialog()}><Plus size={14}/> Connect repository</button></div></div>
      {loading ? <div className="repository-empty">Loading repositories…</div> : repositories.length === 0 ? <div className="repository-empty"><GitBranch size={22}/><strong>No repositories connected</strong><span>Connect a public repository or provide an access token for a private one.</span><button className="button secondary" onClick={() => openDialog()}>Connect your first repository</button></div> : <div className="project-table-wrap"><table><thead><tr><th>REPOSITORY</th><th>DEFAULT BRANCH</th><th>LANGUAGE</th><th>VISIBILITY</th><th>STARS</th><th>LAST PUSHED</th><th></th></tr></thead><tbody>{repositories.map(repo => <tr key={repo.id}>
        <td><div className="project-cell"><div className={`provider-icon ${repo.provider}`}>{repo.provider === "github" ? "GH" : "GL"}</div><div><a href={repo.url} target="_blank" rel="noreferrer"><strong>{repo.fullName}</strong></a><small>{repo.description || repo.provider.toUpperCase()}</small></div></div></td>
        <td><span className="branch-label"><GitBranch size={13}/>{repo.defaultBranch}</span></td><td>{repo.language || "—"}</td><td><Pill tone={repo.visibility === "private" ? "amber" : "green"}>{repo.visibility}</Pill></td><td>{repo.stars.toLocaleString()}</td><td>{new Date(repo.updatedAt).toLocaleDateString()}</td><td className="repository-actions"><button className="icon-btn small" aria-label={`Sync ${repo.fullName}`} title="Sync repository metadata" onClick={() => syncRepository(repo)}><Activity size={14}/></button><button className="icon-btn small" aria-label={`Verify ${repo.fullName}`} title="Capture source snapshot and verify" disabled={Boolean(verifyingId)} onClick={() => void verifyRepository(repo)}>{verifyingId === repo.id ? <Clock3 size={14}/> : <ShieldCheck size={14}/>}</button><button className="icon-btn small" aria-label={`Disconnect ${repo.fullName}`} title="Disconnect repository" onClick={() => void disconnectRepository(repo)}><X size={15}/></button></td>
      </tr>)}</tbody></table></div>}
    </div>
    {provider !== "" && <Modal title={`Connect ${provider === "github" ? "GitHub" : "GitLab"} repository`} onClose={closeDialog}>
      <form onSubmit={connectRepository}>
        <label className="field-label">Provider<select value={provider} onChange={event => setProvider(event.target.value as RepositoryProvider)}><option value="github">GitHub</option><option value="gitlab">GitLab</option></select></label>
        <label className="field-label">Repository URL<input type="url" required value={url} onChange={event => setUrl(event.target.value)} placeholder={provider === "github" ? "https://github.com/owner/repository" : "https://gitlab.com/group/project"}/></label>
        <label className="field-label">Access token <span className="muted">Optional for public repositories</span><input type="password" autoComplete="off" value={token} onChange={event => setToken(event.target.value)} placeholder="Paste a provider access token"/></label>
        <p className="hint-text">Use a read-only provider token. SDLM encrypts it before storing it so future repository syncs can reuse your access.</p>
        {error && <div className="login-error" role="alert">{error}</div>}
        <div className="modal-actions"><button type="button" className="button secondary" onClick={closeDialog}>Cancel</button><button type="button" className="button secondary" onClick={() => void forgetProviderCredential()}>Forget saved token</button><button type="submit" className="button primary" disabled={busy}>{busy ? "Connecting…" : "Connect repository"}</button></div>
      </form>
    </Modal>}
  </>
}

function Modal({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}) { return <div className="modal-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-head"><h2 id="modal-title">{title}</h2><button className="icon-btn" aria-label="Close dialog" onClick={onClose}><X size={17}/></button></div>{children}</section></div> }

function LoginScreen({ onAuthenticate }: { onAuthenticate: (mode: "signin" | "create", name: string, email: string, password: string) => Promise<string | null> }) {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [mode, setMode] = useState<"signin" | "create">("signin")
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState("")

  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setError("")
    try {
      const result = await onAuthenticate(mode, name.trim(), email.trim(), password)
      if (result) setError(result)
    } catch {
      setError("We couldn’t save your account in this browser. Please try again.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-screen">
      <aside className="login-story">
        <div className="login-brand"><SdlmMark/><div><strong>SDLM</strong><small>SOFTWARE DELIVERY LIFECYCLE</small></div></div>
        <div className="login-story-copy">
          <div className="login-status"><i/> SOFTWARE DELIVERY, IN SYNC</div>
          <h1>Bring every part of delivery <em>into focus.</em></h1>
          <p>One connected workspace for the people, plans, and quality signals behind every release.</p>
          <ul><li><Check/>Requirements through release, connected</li><li><Check/>Clear ownership across every team</li><li><Check/>Quality signals you can act on</li></ul>
        </div>
        <div className="login-story-footer"><span><ShieldCheck/> Protected workspace access</span><small>© 2026 SDLM</small></div>
      </aside>
      <section className="login-side">
        <button className="login-back" onClick={() => {setMode("signin");setError("")}}><ChevronLeft size={16}/>Back to workspace</button>
        <div className="login-form-wrap">
          <div className="login-lock"><LockKeyhole size={19}/></div>
          <p className="login-kicker">YOUR ENGINEERING WORKSPACE</p>
          <h2>{mode === "signin" ? "Welcome back" : "Create your account"}</h2>
          <p className="login-subtitle">{mode === "signin" ? "Sign in to continue to your SDLM workspace." : "Set up your account to join your engineering workspace."}</p>
          <div className="login-tabs" role="tablist" aria-label="Authentication options">
            <button role="tab" aria-selected={mode === "signin"} className={mode === "signin" ? "selected" : ""} onClick={() => {setMode("signin");setError("")}}>Sign in</button>
            <button role="tab" aria-selected={mode === "create"} className={mode === "create" ? "selected" : ""} onClick={() => {setMode("create");setError("")}}>Create account</button>
          </div>
          <form onSubmit={handleSubmit} className="login-form">
            {mode === "create" && <label className="login-field">Full name<input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name"/> <span className="sr-only">Your name will appear in the workspace profile.</span></label>}
            <label className="login-field">Email address<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" autoComplete="email"/></label>
            <label className="login-field">Password<span className="password-wrap"><input type={showPassword ? "text" : "password"} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" autoComplete={mode === "signin" ? "current-password" : "new-password"}/><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
            {error && <div className="login-error" role="alert">{error}</div>}
            <button type="submit" className="login-submit" disabled={submitting}>{submitting ? "Please wait…" : mode === "signin" ? "Sign in to workspace" : "Create account"}<ArrowRight size={17}/></button>
          </form>
          <p className="login-secure"><ShieldCheck size={14}/>Your account is protected with secure authentication.</p>
          <p className="login-policy">By continuing, you agree to your organization&apos;s access and security policies.</p>
        </div>
        <div className="login-side-footer">Built for teams that ship with confidence <Workflow size={14}/></div>
      </section>
    </div>
  )
}

export default function SdlmApp() {
 const [section,setSection]=useState("Dashboard"),[collapsed,setCollapsed]=useState(false),[dark,setDark]=useState(false),[modal,setModal]=useState(false),[projectName,setProjectName]=useState(""),[created,setCreated]=useState<string[]>([]),[toast,setToast]=useState(""),[user,setUser]=useState<AppUser|null>(null)

 useEffect(() => {
   let active = true
   fetch("/api/auth", { cache: "no-store" })
     .then(response => response.ok ? response.json() : Promise.reject())
     .then(data => { if (active && data.user) setUser(data.user as AppUser) })
     .catch(() => {})
   return () => { active = false }
 }, [])

 const select=(value:string)=>{setSection(value);window.scrollTo({top:0,behavior:"smooth"})}
 const showToast=(message:string)=>{setToast(message);window.setTimeout(()=>setToast(""),3200)}
 const [progress,setProgress]=useState(false)
 const startVerification=()=>{setProgress(true);showToast("Verification started in demo mode — no code was executed.");window.setTimeout(()=>setProgress(false),4500)}

 const handleAuthenticate=async(mode:"signin"|"create",name:string,email:string,password:string):Promise<string|null>=>{
   try {
     const response=await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode,name,email,password})})
     const result=await response.json()
     if(!response.ok)return result.error||"We couldn’t sign you in. Please try again."
     setUser(result.user as AppUser)
     return null
   } catch {
     return "The SDLM server could not be reached. Please check your connection and try again."
   }
 }

 const handleLogout=async()=>{
   await fetch("/api/auth",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({mode:"logout"})}).catch(()=>{})
   setUser(null)
   setSection("Dashboard")
 }

 if (!user) {
   return <LoginScreen onAuthenticate={handleAuthenticate} />
 }

 return <div className={`app-shell ${dark?"dark-mode":""}`}><Sidebar active={section} onSelect={select} collapsed={collapsed} onCollapse={()=>setCollapsed(!collapsed)} user={user}/><main className="main-shell"><Topbar section={section} onSelect={select} dark={dark} setDark={setDark} onLogout={handleLogout}/><div className="content-shell"><PageContent key={section} section={section} onSelect={select} onCreate={()=>setModal(true)} onVerify={startVerification} userName={user.name}/>{created.length>0&&<div className="sr-only" aria-live="polite">{created.length} projects created</div>}{progress&&<div className="progress-toast"><div className="toast-spinner"/><div><strong>Verification queued</strong><small>Simulation only · backend worker not connected</small></div><button aria-label="Dismiss" onClick={()=>setProgress(false)}><X size={15}/></button></div>}</div></main>{toast&&<div className="toast-message"><Check size={15}/>{toast}<button onClick={()=>setToast("")} aria-label="Dismiss"><X size={14}/></button></div>}{modal&&<Modal title={section==="Projects"||section==="Dashboard"?"Create project":section==="Team & Users"?"Invite team member":`Create ${section.toLowerCase()}`} onClose={()=>setModal(false)}><form onSubmit={e=>{e.preventDefault();const name=projectName.trim();if(!name){showToast("Enter a name to continue.");return}if(section==="Projects"||section==="Dashboard"){setCreated([...created,name]);setProjectName("");setModal(false);showToast(`${name} added to the demo project list.`)}else{setModal(false);showToast("Saved to the demo workspace.")}}}><label className="field-label">{section==="Team & Users"?"Email address":"Name"}<input required autoFocus value={projectName} onChange={e=>setProjectName(e.target.value)} placeholder={section==="Team & Users"?"teammate@company.com":"e.g. Customer Portal"}/></label><label className="field-label">{section==="Team & Users"?"Role":"Description"}{section==="Team & Users"?<select><option>Developer</option><option>Project Manager</option><option>Tester</option><option>Viewer</option></select>:<textarea placeholder="What is this work about?" rows={3}/>}</label>{(section==="Projects"||section==="Dashboard")&&<label className="field-label">Project type<select><option>Web application</option><option>API / Service</option><option>Mobile application</option><option>Platform</option></select></label>}<div className="modal-actions"><button type="button" className="button secondary" onClick={()=>setModal(false)}>Cancel</button><button type="submit" className="button primary"><Plus size={14}/>{section==="Team & Users"?"Send invitation":"Create"}</button></div></form></Modal>}</div>
}
