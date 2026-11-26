import { createHash, randomBytes } from "node:crypto"
import { NextRequest, NextResponse } from "next/server"
import { SESSION_COOKIE_NAME } from "@/lib/auth-store"
import { query } from "@/lib/database"
import { decryptCredential, encryptCredential } from "@/lib/credential-vault"
import type { RepositoryRecord } from "@/lib/auth-store"

export const runtime = "nodejs"

async function currentAccount(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value
  if (!token) return null
  const tokenHash = createHash("sha256").update(token).digest("hex")
  const result = await query<{ id: string; name: string; email: string; role: string }>(
    `SELECT a.id, a.name, a.email, a.role
     FROM sdlm_sessions s JOIN sdlm_accounts a ON a.id = s.account_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  return result.rows[0] ?? null
}

export async function GET(request: NextRequest) {
  const account = await currentAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to view your repositories." }, { status: 401 })
  const result = await query<RepositoryRecord>(
    `SELECT id, account_id AS "accountId", provider, name, full_name AS "fullName", url,
      default_branch AS "defaultBranch", language, description, visibility, stars,
      updated_at AS "updatedAt", connected_at AS "connectedAt"
     FROM sdlm_repositories WHERE account_id = $1 ORDER BY connected_at DESC`,
    [account.id],
  )
  return NextResponse.json({ repositories: result.rows })
}

export async function POST(request: NextRequest) {
  const account = await currentAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to connect a repository." }, { status: 401 })

  let body: { provider?: string; url?: string; token?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 })
  }

  const provider = body.provider
  if (provider !== "github" && provider !== "gitlab") {
    return NextResponse.json({ error: "Choose GitHub or GitLab." }, { status: 400 })
  }

  let sourceUrl: URL
  try {
    sourceUrl = new URL(body.url ?? "")
  } catch {
    return NextResponse.json({ error: "Enter a valid repository URL." }, { status: 400 })
  }
  const expectedHost = provider === "github" ? "github.com" : "gitlab.com"
  if (sourceUrl.protocol !== "https:" || sourceUrl.hostname.toLowerCase() !== expectedHost) {
    return NextResponse.json({ error: `Use a repository URL hosted on ${expectedHost}.` }, { status: 400 })
  }
  if (sourceUrl.username || sourceUrl.password || sourceUrl.search || sourceUrl.hash) {
    return NextResponse.json({ error: "Repository URLs cannot contain embedded credentials or query parameters." }, { status: 400 })
  }

  let segments: string[]
  try {
    segments = sourceUrl.pathname.split("/").filter(Boolean).map(segment => decodeURIComponent(segment))
  } catch {
    return NextResponse.json({ error: "The repository URL contains invalid path encoding." }, { status: 400 })
  }
  if (segments.length < 2) return NextResponse.json({ error: "The repository URL must include its owner or group and repository name." }, { status: 400 })
  segments[segments.length - 1] = segments.at(-1)!.replace(/\.git$/i, "")
  let token = body.token?.trim() || ""
  if (!token) {
    const savedCredential = await query<{ token_ciphertext: string; token_iv: string; token_tag: string }>(
      "SELECT token_ciphertext, token_iv, token_tag FROM sdlm_integrations WHERE account_id = $1 AND provider = $2",
      [account.id, provider],
    )
    const saved = savedCredential.rows[0]
    if (saved) {
      try {
        token = decryptCredential({ ciphertext: saved.token_ciphertext, iv: saved.token_iv, tag: saved.token_tag })
      } catch {
        return NextResponse.json({ error: "The saved provider credential can’t be decrypted. Reconnect with a new access token." }, { status: 500 })
      }
    }
  }

  let upstream: Response
  let metadata: Record<string, unknown>
  try {
    if (provider === "github") {
      if (segments.length !== 2) return NextResponse.json({ error: "GitHub URLs must use the format github.com/owner/repository." }, { status: 400 })
      upstream = await fetch(`https://api.github.com/repos/${segments.map(encodeURIComponent).join("/")}`, {
        headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "SDLM" , ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      })
    } else {
      upstream = await fetch(`https://gitlab.com/api/v4/projects/${encodeURIComponent(segments.join("/"))}`, {
        headers: { ...(token ? { "PRIVATE-TOKEN": token } : {}) },
        signal: AbortSignal.timeout(12000),
        cache: "no-store",
      })
    }
    if (!upstream.ok) {
      const message = upstream.status === 404
        ? "Repository not found or not accessible. For a private repository, add a valid access token."
        : upstream.status === 401 || upstream.status === 403
          ? "The provider denied access. Check the token permissions and try again."
          : `The provider returned an error (${upstream.status}). Please try again.`
      return NextResponse.json({ error: message }, { status: upstream.status === 404 ? 404 : 502 })
    }
    metadata = await upstream.json() as Record<string, unknown>
  } catch (error) {
    const isTimeout = error instanceof Error && error.name === "TimeoutError"
    return NextResponse.json({ error: isTimeout ? "Repository lookup timed out. Please try again." : "Could not reach the repository provider. Check the server network and try again." }, { status: 502 })
  }

  const fullName = String(provider === "github" ? metadata.full_name ?? "" : metadata.path_with_namespace ?? "")
  const canonicalUrl = String(provider === "github" ? metadata.html_url ?? sourceUrl.href : metadata.web_url ?? sourceUrl.href)
  if (!fullName) return NextResponse.json({ error: "The provider returned incomplete repository details." }, { status: 502 })

  if (body.token?.trim()) {
    try {
      const encrypted = encryptCredential(body.token.trim())
      await query(
        `INSERT INTO sdlm_integrations (account_id, provider, token_ciphertext, token_iv, token_tag)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (account_id, provider) DO UPDATE SET
          token_ciphertext = EXCLUDED.token_ciphertext, token_iv = EXCLUDED.token_iv,
          token_tag = EXCLUDED.token_tag, updated_at = now()`,
        [account.id, provider, encrypted.ciphertext, encrypted.iv, encrypted.tag],
      )
    } catch {
      return NextResponse.json({ error: "Repository access succeeded, but SDLM could not securely save the credential. Check server encryption settings." }, { status: 500 })
    }
  }

  const existingResult = await query<{ id: string; connectedAt: string }>(
    `SELECT id, connected_at AS "connectedAt" FROM sdlm_repositories WHERE account_id = $1 AND url = $2 LIMIT 1`,
    [account.id, canonicalUrl],
  )
  const existing = existingResult.rows[0]
  const record: RepositoryRecord = {
    id: existing?.id ?? randomBytes(16).toString("hex"),
    accountId: account.id,
    provider,
    name: String(provider === "github" ? metadata.name ?? fullName.split("/").at(-1) : metadata.path ?? fullName.split("/").at(-1)),
    fullName,
    url: canonicalUrl,
    defaultBranch: String(metadata.default_branch ?? "main"),
    language: typeof metadata.language === "string" ? metadata.language : null,
    description: typeof metadata.description === "string" ? metadata.description : null,
    visibility: Boolean(provider === "github" ? metadata.private : metadata.visibility === "private") ? "private" : "public",
    stars: Number(provider === "github" ? metadata.stargazers_count : metadata.star_count) || 0,
    updatedAt: String(provider === "github" ? metadata.pushed_at ?? metadata.updated_at ?? new Date().toISOString() : metadata.last_activity_at ?? new Date().toISOString()),
    connectedAt: existing?.connectedAt ?? new Date().toISOString(),
  }

  await query(
    `INSERT INTO sdlm_repositories
      (id, account_id, provider, name, full_name, url, default_branch, language, description, visibility, stars, updated_at, connected_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (account_id, url) DO UPDATE SET
      provider = EXCLUDED.provider, name = EXCLUDED.name, full_name = EXCLUDED.full_name,
      default_branch = EXCLUDED.default_branch, language = EXCLUDED.language,
      description = EXCLUDED.description, visibility = EXCLUDED.visibility,
      stars = EXCLUDED.stars, updated_at = EXCLUDED.updated_at`,
    [record.id, record.accountId, record.provider, record.name, record.fullName, record.url,
      record.defaultBranch, record.language, record.description, record.visibility, record.stars,
      record.updatedAt, record.connectedAt],
  )
  return NextResponse.json({ repository: record, updated: Boolean(existing) }, { status: existing ? 200 : 201 })
}

export async function DELETE(request: NextRequest) {
  const account = await currentAccount(request)
  if (!account) return NextResponse.json({ error: "Sign in to disconnect a repository." }, { status: 401 })
  const search = new URL(request.url).searchParams
  const provider = search.get("forgetCredential")
  if (provider === "github" || provider === "gitlab") {
    await query("DELETE FROM sdlm_integrations WHERE account_id = $1 AND provider = $2", [account.id, provider])
    return NextResponse.json({ ok: true })
  }
  const id = search.get("id")
  if (!id) return NextResponse.json({ error: "Choose a repository to disconnect." }, { status: 400 })
  const removed = await query("DELETE FROM sdlm_repositories WHERE id = $1 AND account_id = $2", [id, account.id])
  if (!removed.rowCount) return NextResponse.json({ error: "Repository not found." }, { status: 404 })
  return NextResponse.json({ ok: true })
}
