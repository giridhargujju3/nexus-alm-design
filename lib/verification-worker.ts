import { createHash, randomUUID } from "node:crypto"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { gunzipSync, gzipSync } from "node:zlib"
import type { QueryResultRow } from "pg"
import { decryptCredential } from "@/lib/credential-vault"
import { ensureDatabase, query } from "@/lib/database"

const MAX_SOURCE_FILE_BYTES = 2 * 1024 * 1024
const MAX_SOURCE_FILES = 2_000
const MAX_ANALYZED_BYTES = 16 * 1024 * 1024
const MAX_SNAPSHOT_JSON_BYTES = 32 * 1024 * 1024
const MAX_FINDINGS = 250
const dataDirectory = process.env.SDLM_DATA_DIR || path.join(process.cwd(), ".data")
const textExtensions = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py", ".go", ".java", ".kt", ".rs", ".cs",
  ".php", ".rb", ".sh", ".yaml", ".yml", ".json", ".toml", ".sql", ".md", ".html", ".css", ".scss",
  ".env", ".xml", ".gradle", ".properties", ".tf", ".hcl", ".dockerfile", ".c", ".h", ".cc", ".cpp", ".cxx", ".hpp",
])
const ignoredPath = /(^|\/)(node_modules|vendor|\.git|\.next|dist|build|coverage|target)(\/|$)/i

type Repository = QueryResultRow & {
  id: string
  account_id: string
  provider: "github" | "gitlab"
  full_name: string
  default_branch: string
  visibility: "private" | "public"
}
type SourceFile = { path: string; text: string }
type TreeEntry = { path?: string; type?: string; size?: number; sha?: string }
type FindingDraft = {
  fingerprint: string
  severity: "Critical" | "High" | "Medium" | "Low" | "Info"
  category: string
  title: string
  detail: string
  filePath: string | null
  lineNumber: number | null
  evidence: string | null
}

async function readLimited(response: Response, limit: number) {
  if (!response.body) throw new Error("The repository provider returned an empty source file.")
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel()
        throw new Error("A repository source file exceeded the 2 MB per-file limit.")
      }
      chunks.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  return Buffer.concat(chunks.map(chunk => Buffer.from(chunk)))
}

async function getProviderToken(accountId: string, provider: Repository["provider"]) {
  const result = await query<{ token_ciphertext: string; token_iv: string; token_tag: string }>(
    "SELECT token_ciphertext, token_iv, token_tag FROM sdlm_integrations WHERE account_id = $1 AND provider = $2",
    [accountId, provider],
  )
  const saved = result.rows[0]
  return saved ? decryptCredential({ ciphertext: saved.token_ciphertext, iv: saved.token_iv, tag: saved.token_tag }) : ""
}

async function providerJson<T = Record<string, unknown>>(url: string, headers: Record<string, string>): Promise<T> {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000), cache: "no-store" })
  if (!response.ok) {
    if (response.status === 401 || response.status === 403 || response.status === 404) {
      throw new Error("The repository provider denied access. Reconnect the repository or update its saved token.")
    }
    throw new Error(`The repository provider returned an error (${response.status}).`)
  }
  return response.json() as Promise<T>
}

async function resolveCommit(repository: Repository, accountId: string) {
  const segments = repository.full_name.split("/").filter(Boolean)
  const token = await getProviderToken(accountId, repository.provider)
  const commonHeaders: Record<string, string> = repository.provider === "github"
    ? { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "SDLM", ...(token ? { Authorization: `Bearer ${token}` } : {}) }
    : { ...(token ? { "PRIVATE-TOKEN": token } : {}) }
  let commitSha = ""
  let treeUrl = ""
  if (repository.provider === "github") {
    if (segments.length !== 2) throw new Error("This GitHub repository has an unsupported path format.")
    const pathPart = segments.map(encodeURIComponent).join("/")
    const commit = await providerJson(`https://api.github.com/repos/${pathPart}/commits/${encodeURIComponent(repository.default_branch)}`, commonHeaders)
    commitSha = String(commit.sha ?? "")
    treeUrl = `https://api.github.com/repos/${pathPart}/git/trees/${encodeURIComponent(commitSha)}?recursive=1`
  } else {
    if (segments.length < 2) throw new Error("This GitLab repository has an unsupported path format.")
    const project = encodeURIComponent(repository.full_name)
    const commit = await providerJson(`https://gitlab.com/api/v4/projects/${project}/repository/commits/${encodeURIComponent(repository.default_branch)}`, commonHeaders)
    commitSha = String(commit.id ?? "")
    treeUrl = `https://gitlab.com/api/v4/projects/${project}/repository/tree?ref=${encodeURIComponent(commitSha)}&recursive=true&per_page=100&page=1`
  }
  if (!/^[a-f\d]{7,64}$/i.test(commitSha)) throw new Error("The provider did not return a valid commit identifier.")
  return { commitSha, treeUrl, headers: commonHeaders }
}

function isSourceFile(filePath: string) {
  if (!filePath || filePath.startsWith("/") || filePath.split("/").some(part => part === "..") || ignoredPath.test(filePath)) return false
  const extension = path.extname(filePath).toLowerCase()
  const base = path.basename(filePath).toLowerCase()
  return textExtensions.has(extension) || ["dockerfile", "makefile", ".gitignore", ".npmrc"].includes(base)
}

async function listSourceFiles(repository: Repository, commitSha: string, treeUrl: string, headers: Record<string, string>) {
  let entries: TreeEntry[] = []
  let truncated = false
  if (repository.provider === "github") {
    const tree = await providerJson<{ tree?: TreeEntry[]; truncated?: boolean }>(treeUrl, headers)
    entries = tree.tree ?? []
    truncated = Boolean(tree.truncated)
  } else {
    const project = encodeURIComponent(repository.full_name)
    for (let page = 1; page <= 20; page += 1) {
      const pageUrl = `https://gitlab.com/api/v4/projects/${project}/repository/tree?ref=${encodeURIComponent(commitSha)}&recursive=true&per_page=100&page=${page}`
      const batch = await providerJson<TreeEntry[]>(pageUrl, headers)
      entries.push(...batch)
      if (batch.length < 100) break
      if (page === 20) truncated = true
    }
  }
  const candidates = entries
    .filter(entry => entry.type === "blob" && entry.path && isSourceFile(entry.path))
    .map(entry => ({ path: entry.path!, sha: entry.sha, size: Number(entry.size ?? 0) }))
    .filter(entry => entry.size <= MAX_SOURCE_FILE_BYTES)
    .sort((left, right) => left.path.localeCompare(right.path))
  const selected: typeof candidates = []
  let budget = 0
  for (const candidate of candidates) {
    const estimatedSize = candidate.size || 64 * 1024
    if (selected.length >= MAX_SOURCE_FILES || budget + estimatedSize > MAX_ANALYZED_BYTES) { truncated = true; continue }
    selected.push(candidate)
    budget += estimatedSize
  }
  return { candidates: selected, omittedFiles: Math.max(0, candidates.length - selected.length), truncated }
}

async function fetchSourceFile(repository: Repository, commitSha: string, entry: { path: string; sha?: string }, headers: Record<string, string>) {
  let url: string
  let requestHeaders = headers
  if (repository.provider === "github" && repository.visibility === "public") {
    url = `https://raw.githubusercontent.com/${repository.full_name.split("/").map(encodeURIComponent).join("/")}/${encodeURIComponent(commitSha)}/${entry.path.split("/").map(encodeURIComponent).join("/")}`
    requestHeaders = {}
  } else if (repository.provider === "github") {
    if (!entry.sha) throw new Error("The source provider omitted a file identifier.")
    const pathPart = repository.full_name.split("/").map(encodeURIComponent).join("/")
    const blob = await providerJson<{ content?: string; encoding?: string }>(`https://api.github.com/repos/${pathPart}/git/blobs/${encodeURIComponent(entry.sha)}`, headers)
    if (blob.encoding !== "base64" || !blob.content) throw new Error("The provider returned an unsupported source file encoding.")
    const content = Buffer.from(blob.content.replace(/\s/g, ""), "base64")
    if (content.byteLength > MAX_SOURCE_FILE_BYTES) throw new Error("A repository source file exceeded the 2 MB per-file limit.")
    const text = content.toString("utf8")
    return text.includes("\u0000") ? null : text
  } else {
    const project = encodeURIComponent(repository.full_name)
    url = `https://gitlab.com/api/v4/projects/${project}/repository/files/${encodeURIComponent(entry.path)}/raw?ref=${encodeURIComponent(commitSha)}`
  }
  const response = await fetch(url, { headers: requestHeaders, signal: AbortSignal.timeout(20_000), cache: "no-store" })
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 || response.status === 404
    ? "The provider denied access to a source file. Reconnect the repository or update its saved token."
    : `The provider returned an error while fetching a source file (${response.status}).`)
  const content = await readLimited(response, MAX_SOURCE_FILE_BYTES)
  const text = content.toString("utf8")
  return text.includes("\u0000") ? null : text
}

function lineEvidence(line: string) {
  return line
    .replace(/\bAKIA[0-9A-Z]{16}\b/g, "[REDACTED]")
    .replace(/((?:api[_-]?key|client[_-]?secret|password|access[_-]?token)\b\s*[:=]\s*)(?:['"][^'"]*['"]|[^\s,;]+)/ig, "$1[REDACTED]")
    .replace(/(['"])([^'"\n]{6,})\1/g, (_match, quote: string) => `${quote}[REDACTED]${quote}`)
    .slice(0, 240)
}

function analyzeSources(files: SourceFile[], snapshotId: string): FindingDraft[] {
  const findings: FindingDraft[] = []
  const add = (draft: Omit<FindingDraft, "fingerprint">) => {
    if (findings.length >= MAX_FINDINGS) return
    const fingerprint = createHash("sha256").update([snapshotId, draft.category, draft.filePath ?? "", draft.lineNumber ?? 0, draft.title].join("\0")).digest("hex")
    findings.push({ ...draft, fingerprint })
  }
  const testFiles = files.filter(file => /(^|\/)(__tests__\/|.*\.(test|spec)\.)/i.test(file.path))
  const manifests = files.filter(file => ["package.json", "pyproject.toml", "go.mod", "Cargo.toml", "pom.xml", "build.gradle", "composer.json"].includes(path.basename(file.path).toLowerCase()))

  for (const file of files) {
    const cFamily = /\.(?:c|h|cc|cpp|cxx|hpp)$/i.test(file.path)
    const lines = file.text.split(/\r?\n/)
    for (let index = 0; index < lines.length && findings.length < MAX_FINDINGS; index += 1) {
      const line = lines[index]
      if (cFamily && /\bgets\s*\(/.test(line)) {
        add({ severity: "Critical", category: "Memory safety heuristic", title: "Unsafe unbounded input function", detail: "The C gets function has no destination-size argument and can overflow its buffer. Replace it with bounded input handling. A reviewer must confirm the actual call path and requirements impact.", filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      } else if (cFamily && /\b(?:strcpy|strcat|sprintf)\s*\(/.test(line)) {
        const fn = line.match(/\b(?:strcpy|strcat|sprintf)\s*\(/)?.[0]?.replace(/\s*\($/, "") ?? "unbounded string operation"
        add({ severity: "High", category: "Memory safety heuristic", title: `Review ${fn} buffer bounds`, detail: `The ${fn} call does not carry a destination capacity. Check source and destination lengths, termination, and all call paths; this pattern is a review lead, not proof of exploitable overflow.`, filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      } else if (cFamily && /\b(?:strncpy|memcpy|memmove)\s*\(/.test(line)) {
        const fn = line.match(/\b(?:strncpy|memcpy|memmove)\s*\(/)?.[0]?.replace(/\s*\($/, "") ?? "bounded memory operation"
        add({ severity: "Medium", category: "Memory safety heuristic", title: `Review ${fn} size and termination`, detail: `Check that the size argument cannot exceed either buffer and that string termination is handled where required. Static pattern matching cannot establish bounds safety.`, filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      }
      if (/\bif\s*\(\s*(?:false|0)\s*\)/.test(line)) {
        add({ severity: "Low", category: "Possible unreachable code", title: "Constant-false conditional", detail: "This branch appears disabled by a constant condition. Confirm whether it is intentional configuration or unreachable code.", filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      }
      if (/-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/.test(line)) {
        add({ severity: "Critical", category: "Secret exposure", title: "Private key material in source", detail: "A private key marker appears in a tracked source file. Revoke or rotate the key and remove it from repository history.", filePath: file.path, lineNumber: index + 1, evidence: "Private key marker detected; source text withheld." })
      } else if (/\bAKIA[0-9A-Z]{16}\b/.test(line)) {
        add({ severity: "Critical", category: "Secret exposure", title: "AWS access key pattern in source", detail: "A string matches the format of an AWS access key ID. Verify it and rotate the credential if it is active.", filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      } else if (/\b(?:api[_-]?key|client[_-]?secret|password|access[_-]?token)\b\s*[:=]\s*['"][^'"]{8,}['"]/i.test(line) && !/process\.env|import\.meta\.env|example|placeholder|dummy|changeme/i.test(line)) {
        const keyName = line.match(/\b(?:api[_-]?key|client[_-]?secret|password|access[_-]?token)\b/i)?.[0] ?? "credential"
        add({ severity: "High", category: "Secret exposure", title: "Possible hardcoded credential", detail: `A literal value is assigned to ${keyName}. Move credentials to a secret manager or environment variable.`, filePath: file.path, lineNumber: index + 1, evidence: `${keyName} = [REDACTED]` })
      }
      if (/\beval\s*\(/.test(line)) {
        add({ severity: "High", category: "Security", title: "Dynamic code evaluation", detail: "Dynamic evaluation can execute untrusted input. Review the source and replace it with explicit parsing or dispatch logic where possible.", filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      }
      if (/\b(?:innerHTML\s*=|dangerouslySetInnerHTML\s*=)/.test(line)) {
        add({ severity: "Medium", category: "Security", title: "Direct HTML injection point", detail: "Direct HTML insertion can create cross-site scripting risks if content is not safely encoded or sanitized.", filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      }
      if (/\b(?:TODO|FIXME)\b/i.test(line)) {
        add({ severity: "Low", category: "Maintainability", title: "Unresolved TODO or FIXME", detail: "A source comment marks work that may still need an owner or follow-up.", filePath: file.path, lineNumber: index + 1, evidence: lineEvidence(line) })
      }
    }
  }

  if (!testFiles.length) add({ severity: "Medium", category: "Test coverage", title: "No test files detected", detail: "The scanned source snapshot did not contain recognizable test or spec files. Confirm the repository test layout or add automated tests.", filePath: null, lineNumber: null, evidence: `${files.length} source files inspected.` })
  if (!manifests.length) add({ severity: "Info", category: "Build readiness", title: "No supported project manifest detected", detail: "No common package, build, or dependency manifest was found. Build and dependency checks were not run.", filePath: null, lineNumber: null, evidence: "Static inspection only; repository commands are never executed." })
  return findings
}

async function setProgress(runId: string, progress: number, stage: string) {
  await query("UPDATE sdlm_verification_runs SET progress = $2, stage = $3, updated_at = now() WHERE id = $1", [runId, progress, stage])
}

async function obtainSnapshot(repository: Repository, accountId: string, runId: string) {
  await setProgress(runId, 8, "Resolving the default branch commit")
  const { commitSha, treeUrl, headers } = await resolveCommit(repository, accountId)
  const existing = await query<{ id: string; archive_file: string; file_count: number; archive_bytes: string }>(
    "SELECT id, archive_file, file_count, archive_bytes FROM sdlm_snapshots WHERE repository_id = $1 AND commit_sha = $2",
    [repository.id, commitSha],
  )
  if (existing.rows[0]) {
    const cached = existing.rows[0]
    try {
      const compressed = await readFile(path.join(dataDirectory, cached.archive_file))
      const payload = JSON.parse(gunzipSync(compressed, { maxOutputLength: MAX_SNAPSHOT_JSON_BYTES }).toString("utf8")) as { format: string; files: SourceFile[]; omittedFiles: number; treeTruncated: boolean }
      if (payload.format !== "sdlm-source-snapshot-v1" || !Array.isArray(payload.files)) throw new Error("Invalid saved source snapshot.")
      return { id: cached.id, commitSha, files: payload.files, snapshotBytes: compressed.byteLength, omittedFiles: payload.omittedFiles, treeTruncated: payload.treeTruncated }
    } catch {
      await query("DELETE FROM sdlm_snapshots WHERE id = $1", [cached.id])
    }
  }

  await setProgress(runId, 22, "Listing files at the immutable commit")
  const tree = await listSourceFiles(repository, commitSha, treeUrl, headers)
  if (!tree.candidates.length) throw new Error("No supported text source files were found at this commit.")
  await setProgress(runId, 36, `Downloading ${tree.candidates.length} bounded source files`)
  const downloaded = new Array<SourceFile | null>(tree.candidates.length).fill(null)
  let nextIndex = 0
  let completedFiles = 0
  const downloadWorker = async () => {
    while (true) {
      const index = nextIndex++
      if (index >= tree.candidates.length) return
      const entry = tree.candidates[index]
      const text = await fetchSourceFile(repository, commitSha, entry, headers)
      if (text !== null) downloaded[index] = { path: entry.path, text }
      completedFiles += 1
      if (completedFiles === tree.candidates.length || completedFiles % 20 === 0) {
        await setProgress(runId, 36 + Math.floor(completedFiles / tree.candidates.length * 20), `Downloading source files (${completedFiles}/${tree.candidates.length})`)
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(6, tree.candidates.length) }, () => downloadWorker()))
  const files: SourceFile[] = []
  let actualSourceBytes = 0
  for (const file of downloaded) {
    if (!file) continue
    const size = Buffer.byteLength(file.text)
    if (actualSourceBytes + size > MAX_ANALYZED_BYTES) break
    actualSourceBytes += size
    files.push(file)
  }
  if (!files.length) throw new Error("No supported source files were found in the repository archive.")

  await setProgress(runId, 62, "Saving immutable source snapshot")
  const payload = { format: "sdlm-source-snapshot-v1", commitSha, branch: repository.default_branch, files, omittedFiles: tree.omittedFiles, treeTruncated: tree.truncated }
  const compressedSnapshot = gzipSync(Buffer.from(JSON.stringify(payload)))
  const id = randomUUID()
  const relativePath = `snapshots/${id}.source.json.gz`
  await mkdir(path.join(dataDirectory, "snapshots"), { recursive: true })
  await writeFile(path.join(dataDirectory, relativePath), compressedSnapshot, { mode: 0o600, flag: "wx" })
  await query(
    `INSERT INTO sdlm_snapshots (id, account_id, repository_id, commit_sha, branch, archive_file, file_count, archive_bytes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (repository_id, commit_sha) DO NOTHING`,
    [id, accountId, repository.id, commitSha, repository.default_branch, relativePath, files.length, compressedSnapshot.byteLength],
  )
  const saved = await query<{ id: string }>("SELECT id FROM sdlm_snapshots WHERE repository_id = $1 AND commit_sha = $2", [repository.id, commitSha])
  return { id: saved.rows[0].id, commitSha, files, snapshotBytes: compressedSnapshot.byteLength, omittedFiles: tree.omittedFiles, treeTruncated: tree.truncated }
}

async function executeRun(run: { id: string; account_id: string; repository_id: string }) {
  try {
    const repoResult = await query<Repository>(
      `SELECT id, account_id, provider, full_name, default_branch, visibility FROM sdlm_repositories
       WHERE id = $1 AND account_id = $2`,
      [run.repository_id, run.account_id],
    )
    const repository = repoResult.rows[0]
    if (!repository) throw new Error("The connected repository no longer exists.")

    const snapshot = await obtainSnapshot(repository, run.account_id, run.id)
    await query("UPDATE sdlm_verification_runs SET snapshot_id = $2 WHERE id = $1", [run.id, snapshot.id])
    await setProgress(run.id, 60, "Running static source checks")
    const findings = analyzeSources(snapshot.files, snapshot.id)
    const severityCounts = { Critical: 0, High: 0, Medium: 0, Low: 0, Info: 0 }
    for (const finding of findings) severityCounts[finding.severity] += 1
    const penalty = severityCounts.Critical * 2.5 + severityCounts.High * 1.6 + severityCounts.Medium * 0.7 + severityCounts.Low * 0.2
    const score = Math.max(0, Math.round((10 - Math.min(10, penalty)) * 10) / 10)
    const summary = {
      scannedFiles: snapshot.files.length,
      sourceSnapshotBytes: snapshot.snapshotBytes,
      omittedFiles: snapshot.omittedFiles,
      treeTruncated: snapshot.treeTruncated,
      testFiles: snapshot.files.filter(file => /(^|\/)(__tests__\/|.*\.(test|spec)\.)/i.test(file.path)).length,
      qualityScore: score,
      findings: severityCounts,
      inspectionMode: "Static source inspection only. No repository code, build scripts, or tests were executed.",
    }

    await setProgress(run.id, 84, "Saving findings and evidence")
    for (const finding of findings) {
      const id = `${run.id}:${finding.fingerprint.slice(0, 20)}`
      await query(
        `INSERT INTO sdlm_findings
          (id, account_id, run_id, snapshot_id, fingerprint, severity, category, title, detail, file_path, line_number, evidence)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (run_id, fingerprint) DO NOTHING`,
        [id, run.account_id, run.id, snapshot.id, finding.fingerprint, finding.severity, finding.category,
          finding.title, finding.detail, finding.filePath, finding.lineNumber, finding.evidence],
      )
    }
    await query(
      `UPDATE sdlm_verification_runs SET status = 'completed', progress = 100, stage = 'Complete', summary = $2,
       error = NULL, completed_at = now(), updated_at = now() WHERE id = $1`,
      [run.id, JSON.stringify(summary)],
    )
  } catch (cause) {
    const message = cause instanceof Error ? cause.message.slice(0, 500) : "Verification could not be completed."
    await query(
      `UPDATE sdlm_verification_runs SET status = 'failed', stage = 'Failed', error = $2,
       updated_at = now(), completed_at = now() WHERE id = $1`,
      [run.id, message],
    )
  }
}

let workerRunning = false
let recoveryDone = false
async function workOne() {
  if (workerRunning) return
  workerRunning = true
  try {
    await ensureDatabase()
    if (!recoveryDone) {
      await query(`UPDATE sdlm_verification_runs SET status = 'queued', stage = 'Queued after restart', progress = 0
        WHERE status = 'running' AND updated_at < now() - interval '10 minutes'`)
      recoveryDone = true
    }
    const claimed = await query<{ id: string; account_id: string; repository_id: string }>(
      `UPDATE sdlm_verification_runs SET status = 'running', progress = 2, stage = 'Preparing verification',
       updated_at = now() WHERE id = (
         SELECT id FROM sdlm_verification_runs WHERE status = 'queued' ORDER BY created_at
         FOR UPDATE SKIP LOCKED LIMIT 1
       ) RETURNING id, account_id, repository_id`,
    )
    if (claimed.rows[0]) await executeRun(claimed.rows[0])
  } catch (error) {
    console.error("SDLM verification worker error", error)
  } finally {
    workerRunning = false
  }
}

const workerGlobal = globalThis as typeof globalThis & { sdlmVerificationTimer?: ReturnType<typeof setInterval> }
export function startVerificationWorker() {
  if (workerGlobal.sdlmVerificationTimer) return
  workerGlobal.sdlmVerificationTimer = setInterval(() => void workOne(), 1500)
  workerGlobal.sdlmVerificationTimer.unref?.()
  setTimeout(() => void workOne(), 300)
}
