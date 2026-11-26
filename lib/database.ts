import { readFile } from "node:fs/promises"
import path from "node:path"
import { createHash } from "node:crypto"
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg"
import type { Account, RepositoryRecord } from "@/lib/auth-store"

const globalForDatabase = globalThis as typeof globalThis & { sdlmPool?: Pool; sdlmDatabaseReady?: Promise<void> }
export const pool = globalForDatabase.sdlmPool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
})
globalForDatabase.sdlmPool = pool

const legacyDirectory = process.env.SDLM_DATA_DIR || path.join(process.cwd(), ".data")

async function readLegacy<T>(filename: string): Promise<T[]> {
  try {
    return JSON.parse(await readFile(path.join(legacyDirectory, filename), "utf8")) as T[]
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return []
    throw error
  }
}

async function importLegacyJson(client: PoolClient) {
  const migrationName = "import_json_store_v1"
  const alreadyImported = await client.query("SELECT 1 FROM sdlm_migrations WHERE name = $1", [migrationName])
  if (alreadyImported.rowCount) return

  const [accounts, sessions, repositories] = await Promise.all([
    readLegacy<Account>("accounts.json"),
    readLegacy<{ token?: string; tokenHash?: string; accountId: string; expiresAt: number }>("sessions.json"),
    readLegacy<RepositoryRecord>("repositories.json"),
  ])

  for (const account of accounts) {
    await client.query(
      `INSERT INTO sdlm_accounts (id, name, email, role, salt, password_hash, created_at)
       VALUES ($1, $2, lower($3), $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
      [account.id, account.name, account.email, account.role, account.salt, account.passwordHash, account.createdAt],
    )
  }

  const existingAccounts = await client.query<{ id: string }>("SELECT id FROM sdlm_accounts")
  const accountIds = new Set(existingAccounts.rows.map(row => row.id))
  for (const session of sessions) {
    if (!accountIds.has(session.accountId)) continue
    const tokenHash = session.tokenHash ?? (session.token ? createHash("sha256").update(session.token).digest("hex") : null)
    if (!tokenHash) continue
    await client.query(
      `INSERT INTO sdlm_sessions (token_hash, account_id, expires_at)
       VALUES ($1, $2, $3) ON CONFLICT (token_hash) DO NOTHING`,
      [tokenHash, session.accountId, new Date(session.expiresAt)],
    )
  }

  for (const repository of repositories) {
    if (!accountIds.has(repository.accountId)) continue
    await client.query(
      `INSERT INTO sdlm_repositories
        (id, account_id, provider, name, full_name, url, default_branch, language, description, visibility, stars, updated_at, connected_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (id) DO NOTHING`,
      [repository.id, repository.accountId, repository.provider, repository.name, repository.fullName, repository.url,
        repository.defaultBranch, repository.language, repository.description, repository.visibility, repository.stars,
        repository.updatedAt, repository.connectedAt],
    )
  }

  await client.query("INSERT INTO sdlm_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING", [migrationName])
}

async function initializeDatabase() {
  const client = await pool.connect()
  try {
    await client.query("BEGIN")
    await client.query(`
      CREATE TABLE IF NOT EXISTS sdlm_accounts (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        role TEXT NOT NULL,
        salt TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE UNIQUE INDEX IF NOT EXISTS sdlm_accounts_email_lower_idx ON sdlm_accounts (lower(email));
      CREATE TABLE IF NOT EXISTS sdlm_sessions (
        token_hash TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sdlm_sessions_expiry_idx ON sdlm_sessions (expires_at);
      CREATE TABLE IF NOT EXISTS sdlm_repositories (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        provider TEXT NOT NULL CHECK (provider IN ('github', 'gitlab')),
        name TEXT NOT NULL,
        full_name TEXT NOT NULL,
        url TEXT NOT NULL,
        default_branch TEXT NOT NULL,
        language TEXT,
        description TEXT,
        visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
        stars INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL,
        connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (account_id, url)
      );
      CREATE INDEX IF NOT EXISTS sdlm_repositories_account_idx ON sdlm_repositories (account_id);
      CREATE TABLE IF NOT EXISTS sdlm_integrations (
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        provider TEXT NOT NULL CHECK (provider IN ('github', 'gitlab')),
        token_ciphertext TEXT NOT NULL,
        token_iv TEXT NOT NULL,
        token_tag TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (account_id, provider)
      );
      CREATE TABLE IF NOT EXISTS sdlm_snapshots (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        repository_id TEXT NOT NULL REFERENCES sdlm_repositories(id) ON DELETE CASCADE,
        commit_sha TEXT NOT NULL,
        branch TEXT NOT NULL,
        archive_file TEXT NOT NULL,
        file_count INTEGER NOT NULL,
        archive_bytes BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (repository_id, commit_sha)
      );
      CREATE INDEX IF NOT EXISTS sdlm_snapshots_account_idx ON sdlm_snapshots (account_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS sdlm_verification_runs (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        repository_id TEXT NOT NULL REFERENCES sdlm_repositories(id) ON DELETE CASCADE,
        snapshot_id TEXT REFERENCES sdlm_snapshots(id) ON DELETE SET NULL,
        status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'completed', 'failed')),
        progress INTEGER NOT NULL DEFAULT 0,
        stage TEXT NOT NULL DEFAULT 'Queued',
        summary JSONB,
        error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        completed_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS sdlm_verifications_account_idx ON sdlm_verification_runs (account_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS sdlm_verifications_queue_idx ON sdlm_verification_runs (status, created_at);
      CREATE UNIQUE INDEX IF NOT EXISTS sdlm_verifications_active_repository_idx
        ON sdlm_verification_runs (account_id, repository_id) WHERE status IN ('queued', 'running');
      CREATE TABLE IF NOT EXISTS sdlm_findings (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        run_id TEXT NOT NULL REFERENCES sdlm_verification_runs(id) ON DELETE CASCADE,
        snapshot_id TEXT NOT NULL REFERENCES sdlm_snapshots(id) ON DELETE CASCADE,
        fingerprint TEXT NOT NULL,
        severity TEXT NOT NULL CHECK (severity IN ('Critical', 'High', 'Medium', 'Low', 'Info')),
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        detail TEXT NOT NULL,
        file_path TEXT,
        line_number INTEGER,
        evidence TEXT,
        state TEXT NOT NULL DEFAULT 'Open' CHECK (state IN ('Open', 'Needs review', 'Accepted', 'Resolved')),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (run_id, fingerprint)
      );
      CREATE INDEX IF NOT EXISTS sdlm_findings_account_idx ON sdlm_findings (account_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS sdlm_documents (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        repository_id TEXT REFERENCES sdlm_repositories(id) ON DELETE SET NULL,
        title TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('operational-requirements', 'system-requirements', 'design', 'test-plan', 'other')),
        current_revision INTEGER NOT NULL DEFAULT 1,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS sdlm_documents_account_idx ON sdlm_documents (account_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS sdlm_document_revisions (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        document_id TEXT NOT NULL REFERENCES sdlm_documents(id) ON DELETE CASCADE,
        revision INTEGER NOT NULL,
        filename TEXT,
        mime_type TEXT NOT NULL DEFAULT 'text/plain',
        content_text TEXT NOT NULL,
        checksum TEXT NOT NULL,
        created_by TEXT NOT NULL REFERENCES sdlm_accounts(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (document_id, revision)
      );
      CREATE TABLE IF NOT EXISTS sdlm_requirements (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        document_id TEXT REFERENCES sdlm_documents(id) ON DELETE SET NULL,
        document_revision INTEGER,
        source_reference TEXT,
        key TEXT NOT NULL,
        title TEXT NOT NULL,
        statement TEXT NOT NULL,
        requirement_type TEXT NOT NULL CHECK (requirement_type IN ('operational', 'functional', 'non-functional', 'interface', 'safety')),
        priority TEXT NOT NULL CHECK (priority IN ('critical', 'high', 'medium', 'low')),
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'proposed', 'in-review', 'approved', 'rejected', 'obsolete')),
        version INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NOT NULL REFERENCES sdlm_accounts(id),
        updated_by TEXT NOT NULL REFERENCES sdlm_accounts(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (account_id, key)
      );
      CREATE INDEX IF NOT EXISTS sdlm_requirements_account_idx ON sdlm_requirements (account_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS sdlm_design_artifacts (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        document_id TEXT REFERENCES sdlm_documents(id) ON DELETE SET NULL,
        document_revision INTEGER,
        key TEXT NOT NULL,
        title TEXT NOT NULL,
        level TEXT NOT NULL CHECK (level IN ('high-level', 'low-level', 'architecture')),
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in-review', 'approved', 'rejected', 'obsolete')),
        created_by TEXT NOT NULL REFERENCES sdlm_accounts(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (account_id, key)
      );
      CREATE TABLE IF NOT EXISTS sdlm_test_cases (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        requirement_id TEXT NOT NULL REFERENCES sdlm_requirements(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        steps JSONB NOT NULL DEFAULT '[]'::jsonb,
        expected_result TEXT NOT NULL,
        origin TEXT NOT NULL CHECK (origin IN ('manual', 'rule-template', 'local-ai')),
        status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'in-review', 'approved', 'rejected')),
        created_by TEXT NOT NULL REFERENCES sdlm_accounts(id),
        reviewed_by TEXT REFERENCES sdlm_accounts(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      ALTER TABLE sdlm_test_cases ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
      CREATE TABLE IF NOT EXISTS sdlm_trace_links (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        requirement_id TEXT NOT NULL REFERENCES sdlm_requirements(id) ON DELETE CASCADE,
        target_type TEXT NOT NULL CHECK (target_type IN ('design', 'test-case', 'code', 'finding', 'release')),
        target_id TEXT NOT NULL,
        target_label TEXT NOT NULL,
        target_url TEXT,
        created_by TEXT NOT NULL REFERENCES sdlm_accounts(id),
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        UNIQUE (requirement_id, target_type, target_id)
      );
      CREATE INDEX IF NOT EXISTS sdlm_trace_links_requirement_idx ON sdlm_trace_links (account_id, requirement_id);
      CREATE TABLE IF NOT EXISTS sdlm_audit_events (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES sdlm_accounts(id) ON DELETE CASCADE,
        actor_id TEXT NOT NULL REFERENCES sdlm_accounts(id),
        action TEXT NOT NULL,
        object_type TEXT NOT NULL,
        object_id TEXT NOT NULL,
        details JSONB NOT NULL DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS sdlm_audit_events_account_idx ON sdlm_audit_events (account_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS sdlm_migrations (name TEXT PRIMARY KEY, completed_at TIMESTAMPTZ NOT NULL DEFAULT now());
    `)
    await importLegacyJson(client)
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function ensureDatabase() {
  if (!globalForDatabase.sdlmDatabaseReady) {
    globalForDatabase.sdlmDatabaseReady = initializeDatabase().catch(error => {
      globalForDatabase.sdlmDatabaseReady = undefined
      throw error
    })
  }
  return globalForDatabase.sdlmDatabaseReady
}

export async function query<T extends QueryResultRow = QueryResultRow>(text: string, values: unknown[] = []): Promise<QueryResult<T>> {
  await ensureDatabase()
  return pool.query<T>(text, values)
}
