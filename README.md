# SDLM

SDLM is a software delivery lifecycle workspace with PostgreSQL-backed accounts, connected repositories, commit snapshots, and verification history.

## Run with Docker Compose

1. Copy `.env.example` to `.env` and replace both values with unique random secrets. For example, use `openssl rand -hex 32` for `SDLM_ENCRYPTION_KEY`.
2. Keep `.env` private and back it up. The PostgreSQL password and encryption key are required after restarts; saved GitHub and GitLab tokens cannot be decrypted if the encryption key is lost.
3. Start the services with `docker compose up -d --build`.
4. Open SDLM at `http://localhost:4111`.

Compose runs PostgreSQL, the web app, and a separate verification worker. PostgreSQL and source snapshots use named Docker volumes.

## Connect and verify a repository

1. Sign in and open **Repositories**.
2. Connect a GitHub or GitLab URL. Public repositories work without a token. Private repositories need a provider token with read access; SDLM encrypts saved tokens and lets you remove them from the connection dialog.
3. Select **Verify** beside a repository, or open **Verification Center** and start a run.
4. SDLM resolves the branch to a commit SHA, saves an immutable compressed snapshot of supported text files, and runs static checks in the worker container.
5. Review progress and evidence in **Verification Center**, findings in **Code Quality** and **Bugs & Issues**, and commit-to-snapshot links in **Traceability**.

Snapshots are capped at 2,000 files and 16 MB of source text per run. Generated, vendored, and binary files are excluded. Static checks report likely credential literals, dynamic evaluation, direct HTML insertion, TODO/FIXME markers, and missing recognizable tests. The quality score is a heuristic based on those findings. Repository code, build scripts, and tests are not executed.

## Requirements, documents, design, and traceability

- **Documents** stores pasted text as immutable revisions with SHA-256 checksums. It currently accepts text content through the SDLM form; direct PDF/Word upload and OCR are not implemented.
- Normative lines containing `shall`, `must`, `should`, or `required to` are surfaced as candidates. These are rule-based matches, not AI extraction. A user can create them as proposed requirements and review them before approval.
- **Requirements** keeps status, priority, revision, source document, and source line. **Architecture** stores design artifacts. **Test Management** creates explicitly unexecuted test-case proposals from a deterministic template.
- **Traceability** calculates coverage from saved requirement-to-design, test-case, code, finding, and release links. It does not infer that an artifact satisfies a requirement; a reviewer creates and approves the relationship.
- **Reports & Analytics** exports saved repository scans, findings, and lifecycle records. **Audit Logs** lists saved document, requirement, design, test, trace-link, and finding-state changes.

## Optional on-premise AI

Set `SDLM_AI_BASE_URL` and `SDLM_AI_MODEL` in `.env` to an Ollama-compatible local service. Optional `SDLM_AI_FALLBACK_BASE_URL` and `SDLM_AI_FALLBACK_MODEL` provide a second endpoint/model if the primary does not answer. The assistant sends workspace context only to these server-side endpoints, returns source identifiers, and labels answers as advisory. With no local model configured, the assistant reports that it is unavailable; it does not fabricate an answer. AI generated requirement extraction, test execution, and safety verification are not claimed as implemented.

## Specification items still requiring deployment work

This application is an implementation in progress against the procurement specification. Direct office/PDF ingestion with OCR, Active Directory, full multi-user RBAC administration, analysis for the specified avionics coding standards and memory/buffer defects, automated test execution, 100-user capacity evidence, a redundant server with zero-data-loss failover, 99.5% uptime evidence, vendor support, warranty, training, and handover are not provided by this Compose setup. These need infrastructure, standards, identity-provider details, and acceptance testing before the system can be represented as compliant or safety-certified.
