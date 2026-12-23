# EXITRAMP FSM Data Vault — Existing Project Audit & Enterprise Evolution Report

**Brand:** Cloud Dynasty · *Beyond Boundaries. Beyond Time.*  
**Baseline Version:** 1.0.0 (`2024.12.exitramp.1`)  
**Audit Date:** December 2026

---

## A. Existing Architecture Report

| Layer | Files | Actual State Verified |
|---|---|---|
| Core JS Vault Engine | `lib/vault.js`, `lib/schema.js` | Working zero-dependency in-memory `Map` store with JSON persistence (`vault.json`), upsert/get/delete APIs, snapshot records, and entity counts. |
| Package Builder | `lib/migration-package.js` | Working package directory builder producing `data/*.json`, `manifest.json` (with SHA-256 checksums), `README.md`, and real media file copy when `packagePath` exists (placeholder fallback otherwise). |
| TypeScript Reference | `src/core/*.ts`, `src/types/schema.ts`, `src/cli/package-migration.ts`, `src/demo/*.ts` | Reference source only; imports `uuid`, `fs-extra`, `archiver`, `commander`, `chalk` which are not declared in `package.json`. No `tsconfig.json` present. |
| HTTP Server | `server.js` | Zero-dependency Node.js HTTP server on port 3000 (`0.0.0.0`) providing CRUD, real base64 media upload, vendor-neutral JSON import, CSV export, completeness audit, and pure-Node STORE ZIP download. |
| Web UI | `public/index.html`, `branding/cloud-dynasty-tokens.css` | Cloud Dynasty-styled sidebar workspace with Overview, Jobs (unified detail drawer), Customers, Forms, Media (real JPEG uploads/previews), Communications, Import Sources, and Migration Packages. |
| Demo & Docs | `demo-output/`, `docs/*.docx`, `docs/*.pdf`, `docs/generate_docs.py` | Pre-generated demo package, 3 real inspection photographs (`rtu-01-before.jpg`, `rtu-01-after.jpg`, `gen-main-01.jpg`), and product specification docs. |
| Tests | `lib/run-tests.js` | 6/6 passing Node `assert` unit/integration tests covering upsert, entity counts, snapshot, persist/load, package build, and sample dataset integrity. |

---

## B. Feature Gap Analysis

| Module | Previously Working | Partially Working | Missing / Next Milestone |
|---|---|---|---|
| Backup Engine | Manual snapshots, JSON persist/load | Snapshot metadata only (no full state copy) | Incremental/differential backups, content-hash change detection, retention policies, point-in-time restore, automated retry |
| Connector Ecosystem | JSON importer with 3 sample presets | Manual paste only | Formal Connector SDK contract across 8 FSM platforms, live OAuth 2.0 connectors (requires vendor API keys & credentials), webhook ingestion |
| Migration Intelligence | Basic link audit & importer | No dry-run preview | Schema detection, duplicate detection, measurable readiness score, dry-run simulation, package corruption validation |
| Enterprise Media Vault | Real binary uploads (≤10 MB), SHA-256 hash, ZIP inclusion | Local disk only; no dedup view | Duplicate detection by SHA-256, strict-mode missing-media reporting, S3/GCS object storage adapter, video/office preview pipeline |
| Security & Sovereignty | Path confinement, CSV formula neutralization, MIME allowlist, size limits | Single-tenant local workspace | Hash-chained audit log, rate limiting, security headers, origin verification; future RBAC/MFA/tenant isolation with Firebase Auth or PostgreSQL |
| Analytics & Monitoring | Basic record/media counts | Static overview strip | Real computed backup stats, source distribution, deduplication savings, snapshot timeline, integrity status |
| AI Intelligence | None | — | Future opt-in server-side layer with human approval gates (requires API key configuration) |
| SaaS & Billing | None | — | Future multi-org workspaces, entitlements, and Stripe integration (requires provider credentials) |

---

## C. Security Audit

Verified safeguards and prioritized risks:

1. **Path traversal**: Existing `safeResolve` checks trailing `path.sep` boundary on package downloads, media previews, and static file serving. Hardened further across backup restore IDs and validation routes.
2. **File uploads**: Upload route enforces MIME allowlist, filename sanitization, and 10 MB payload limit.
3. **Spreadsheet injection**: CSV exports neutralize cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r`.
4. **DOM safety**: Web UI builds DOM nodes with `textContent` and `createElement` (no `innerHTML` sinks with untrusted data).
5. **Auditability (new)**: Added append-only SHA-256 hash-chained audit log (`lib/audit-log.js`) recording mutations, restores, package builds, and verifications.
6. **Request protection (new)**: Added security response headers (`X-Content-Type-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy`), sliding-window rate limiting on write endpoints, and same-origin validation when an `Origin` header is present on state-changing requests.
7. **Remaining gaps for multi-tenant production**: No user authentication, RBAC, MFA, tenant isolation, TLS termination (handled by reverse proxy), or encrypted-at-rest key management yet — required before multi-customer SaaS deployment.

---

## D. Technical Debt Report

- Dual source trees (`lib/*.js` active runtime vs `src/*.ts` uncompiled reference with undeclared npm dependencies). Recommendation: keep `lib/*.js` as the stable runtime while gradually consolidating or adding a `tsconfig.json` build pipeline once package dependencies are formalized.
- File-based JSON persistence (`vault.json`) loads the entire dataset into memory. Acceptable for single-tenant prototypes and small fleets; larger multi-tenant workloads require PostgreSQL + object storage + streaming ZIP generation.
- `demo-output/vault/media/` stores binaries on container-local ephemeral disk in AI Studio preview. Production deployments should swap to S3/GCS via a storage adapter interface.
- Single-file `public/index.html` keeps deployment zero-build today; migrating to modular components (Vite/React) is recommended once Phase 8+ team/billing consoles grow.

---

## E. Proposed Architecture

```
Web UI (Cloud Dynasty Design Tokens)
        │
HTTP API Layer (server.js — validation, rate limit, origin checks, security headers)
        │
  ┌─────┼──────────────┬───────────────────┬──────────────────┐
  │     │              │                   │                  │
DataVault  BackupEngine  MigrationIntel   ConnectorSDK    AuditLog
(lib/)     (snapshots,   (readiness,      (8 FSM          (SHA-256
           diff/incr,    dry-run sim,     adapter         hash-chained
           PITR restore) dedup, validate) contracts)      events)
  │            │               │
MigrationPackageBuilder   Media Store (SHA-256 + dedup check)
  │
Pure-Node ZIP Stream / Open JSON Schema 2024.12.exitramp.1
```

Production scale-up replaces the local JSON and media directories behind the same module interfaces with PostgreSQL, S3/GCS object storage, and Redis/BullMQ background workers.

---

## F. Prioritized Feature Roadmap

- **Implemented now (Phases 1–6 foundation, zero extra dependencies):**
  - Phase 1: Complete repository audit & security hardening (headers, rate limiting, origin checks, audit trail).
  - Phase 3: Intelligent Backup Engine (`full` / `incremental` / `differential` snapshots, change detection, retention policy, SHA-256 integrity checks, point-in-time restore with pre-restore safety snapshot).
  - Phase 4: Enterprise Media Vault upgrades (SHA-256 deduplication detection & reclaimable bytes report, strict-mode missing-media manifest reporting).
  - Phase 5: Migration Intelligence (schema detection, duplicate detection, measurable 0–100 readiness score with exact breakdown, dry-run migration simulator, full package corruption/integrity validator).
  - Phase 6: Modular Connector SDK registry covering 8 FSM platforms with honest credential status and live normalization dry-run previews.
  - Phase 8/9: Expanded Cloud Dynasty dashboard with Backup Center, Connectors, Migration Intelligence, Analytics, and Audit Log backed 100% by real server calculations.
- **Next milestones requiring external infrastructure/credentials:**
  - Phase 2 (Production DB): Provision PostgreSQL (Cloud SQL) + Drizzle/migrations + S3/GCS object storage adapter.
  - Phase 6 (Live APIs): Implement live OAuth 2.0 connectors as vendor developer app credentials become available (Jobber, ServiceTitan, Housecall Pro, etc.).
  - Phase 7 (Auth/Multi-tenancy): Add Firebase Auth / SSO, RBAC, tenant isolation, MFA, and encrypted secrets vault.
  - Phase 10 (AI Layer): Add optional server-side natural-language search and field-mapping suggestions with mandatory human approval gates.
  - Phase 11 (Commercial SaaS): Add organization onboarding, usage quotas, entitlements, and Stripe billing webhooks.
  - Phase 12 (Scale & Hardening): Streaming ZIP/uploads, load benchmarks, container CI/CD, observability, and independent security testing.

---

## G. Database & Schema Evolution Plan

Preserve existing entity fields (`id`, `type`, `vaultVersion`, `createdAt`, `updatedAt`, `sourceSystem`, `sourceId`, `tags`) for full backward compatibility with `2024.12.exitramp.1`.

Target PostgreSQL multi-tenant tables for Phase 2:
- `organizations`, `users`, `memberships` (tenant isolation via `organization_id` + row-level security)
- `customers`, `jobs`, `forms`, `media_assets`, `communications` (indexed on `(organization_id, source_system, source_id)`)
- `backup_snapshots`, `backup_entries` (content-hash deduplicated incremental manifests)
- `connectors`, `connector_sync_runs` (encrypted OAuth tokens via KMS / secret manager)
- `migration_jobs`, `migration_audit_records`
- `audit_events` (append-only, hash-chained)

---

## H. Implementation & Testing Strategy

- Keep `lib/run-tests.js` completely unchanged (6/6 baseline regression gate).
- Add `lib/enterprise-tests.js` covering backup types, change detection, retention pruning, point-in-time restore, hash-chained audit tamper detection, connector SDK normalization, migration simulation, duplicate detection, readiness scoring, strict-mode missing media reporting, package corruption detection, and security boundaries.
- Run `npm run build`, `npm run lint`, `npm test`, `npm run test:enterprise`, and live HTTP verification against port 3000.

---

## I. Deployment Strategy

- Runtime: Node.js 22 on Linux, bound to `0.0.0.0:3000`, stateless API behind HTTPS reverse proxy in production.
- Required production environment variables when moving beyond single-tenant local mode: `DATABASE_URL`, `OBJECT_STORE_BUCKET`, `SESSION_SECRET`, and vendor OAuth credentials stored in a secret manager.
- Backups of vault metadata and media buckets must use cross-region versioning and periodic restore drills.
