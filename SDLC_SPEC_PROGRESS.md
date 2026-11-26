# SDLM technical specification implementation status

This tracker separates implemented application behavior from requirements that still need engineering or infrastructure work. “Implemented” means code exists; production acceptance evidence is a separate requirement.

## Application foundation

- [x] PostgreSQL-backed application, session authentication, and repository verification worker.
- [x] Persisted document records with immutable text revisions and SHA-256 checksums.
- [x] Requirement records with status, priority, source document revision, source line, and audit events.
- [x] Rule-based normative-line candidates (`shall`, `must`, `should`, `required to`), explicitly requiring user review.
- [x] Persisted design artifacts, requirement-linked proposed test cases, and trace links.
- [x] Coverage calculated from saved trace links; reports include requirement/link/test review counts.
- [x] Audit history for document revision, requirement, design, proposed test, trace-link, and finding-status changes.
- [x] On-premise Ollama-compatible assistant endpoint, primary plus optional fallback configuration, advisory answer labels, and source identifiers.
- [x] Additional C/C++ source patterns for unsafe string/memory functions and constant-false conditionals, labeled as heuristics.

## Still required by the procurement specification

- [ ] Upload and parse native PDF/Word files, OCR scanned documents, preserve originals, and extract structured requirements with page/section references.
- [ ] Multi-user workspace tenancy, RBAC enforcement, membership administration, and Active Directory integration.
- [ ] Controlled OR/SRS/HLD/LLD baselines, review workflows, change impact, and bidirectional traceability across verified code, executed tests, defects, and releases.
- [ ] Standards-specific static analysis and defensible memory/buffer/unreachable-code checks; configure the actual required coding standards before claiming conformance.
- [ ] Test execution adapters, captured results, coverage imports, and approved automated test-case generation.
- [ ] Durable release, change-control, and complete audit-event workflows.
- [ ] On-premise deployment architecture and operational controls for 100 concurrent users, measured through load testing.
- [ ] Redundant application/AI infrastructure, PostgreSQL replication, backup/restore, and tested failover with the required recovery objective.
- [ ] Monitoring and measured 99.5% availability, security acceptance, documentation, training, support, warranty, and handover.

The current Docker Compose deployment is a development foundation. It must not be represented as a certified safety-critical platform or as meeting the procurement availability, capacity, or zero-data-loss targets until those items have implementation and independent acceptance evidence.
