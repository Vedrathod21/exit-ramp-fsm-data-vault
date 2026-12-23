# EXITRAMP FSM DATA VAULT — Enterprise Master Delivery Report

**Parent Brand:** Cloud Dynasty (*Beyond Boundaries. Beyond Time.*)  
**Framework:** CD-UAMMPI&EO (Universal Advanced Master Multi-Professional Intelligence & Engineering Organization)  
**Schema Version:** `2024.12.exitramp.1`  
**Runtime:** Zero-dependency Node.js (`>= 18`) HTTP API + Cloud Dynasty Web Workspace (`http://0.0.0.0:3000`)

---

## A. Executive Overview

EXITRAMP FSM Data Vault is a vendor-neutral data sovereignty platform for Field Service Management (FSM) operations. It eliminates vendor lock-in by preserving complete job history, customer records, forms/checklists, real binary site media, and customer communications inside a portable, checksummed vault with continuous backup snapshots and one-click ZIP migration packages.

This evolution increment preserves the original repository foundations (`lib/`, `src/`, `branding/`, `docs/`, `demo-output/`) while adding four verified enterprise modules:

1. **Round-Trip Package Importer** (`/lib/package-importer.js`) — Validates SHA-256 checksums and JSON integrity before mutating the vault, captures an automatic pre-import safety full backup, merges or replaces records, and copies real non-placeholder media binaries.
2. **Deterministic Local Intelligence Center** (`/lib/intelligence-assistant.js`) — Read-only cross-domain search across all 5 entity collections, backup/audit health explanations, anomaly flagging, and advisory recommendations requiring human approval. Requires zero external AI keys.
3. **Security Center & Scoped API Keys** (`/lib/security-center.js`) — Issues least-privilege API keys (`read`, `backup`, `export`, `import`) stored strictly as SHA-256 hashes (plaintext shown once at creation), verified with constant-time comparison, plus honest live safeguard reporting.
4. **Zero-Dependency Report Generator** (`/lib/report-generator.js`) — Generates genuine, openable OOXML Word (`.docx`) and multi-page PDF 1.4 (`.pdf`) executive reports straight from live vault state, backup checks, readiness score, and audit chain status.

---

## B. Dynamic Professional Organization & Discovered Roles

| Level | Division / Team | Primary Responsibilities Delivered |
| :--- | :--- | :--- |
| Level 1 | Supreme Master Command | Strategic alignment with Cloud Dynasty identity, backward compatibility, honest scope boundaries |
| Level 2 | Core Vault & Portability Engineering | DataVault CRUD, strict media packaging, pure-Node ZIP writer, round-trip package importer |
| Level 2 | Backup & Reliability Engineering | Full/incremental/differential snapshots, change detection, retention pruning, reversible PITR restore |
| Level 2 | Integration & Adapter Ecosystem | 8 modular FSM connector adapters with normalized export ingestion and dry-run simulation |
| Level 2 | Security & Trust Engineering | Path confinement, origin validation, write rate limiting, CSV neutralization, hashed API keys, hash-chained audit log |
| Level 2 | Intelligence & Analytics Division | Readiness scoring (5×20 pt), SHA-256 media deduplication, cross-domain search, read-only anomaly detection |
| Level 2 | Production & Documentation Delivery | Zero-dependency DOCX/PDF generator, Cloud Dynasty web UI, automated test suites |
| Discovered | Media Forensics Specialist | Ensures placeholder text files are never silently treated as real field photos during import or validation |
| Discovered | Data Hygiene Specialist | Flags duplicate job numbers, duplicate customer emails, orphaned customer links, and missing forms |

---

## C. Architecture & Knowledge Graph

```mermaid
flowchart LR
  subgraph Sources["FSM Export Sources (8 Modular Adapters)"]
    JB[Jobber]
    ST[ServiceTitan]
    HCP[Housecall Pro]
    OT[5 Additional Adapters]
  end

  subgraph Core["EXITRAMP Runtime (server.js)"]
    API[HTTP API + Safeguards]
    DV[DataVault Core]
    BE[Backup Engine]
    MI[Migration Intelligence]
    PI[Package Importer]
    IA[Local Intelligence]
    SC[Security Center]
    AL[Hash-Chained Audit Log]
    RG[DOCX / PDF Generator]
  end

  subgraph Outputs["Portable Deliverables"]
    ZIP[Checksummed Migration ZIP]
    CSV[Formula-Safe CSV Exports]
    DOCX[EXITRAMP_MASTER_REPORT.docx]
    PDF[EXITRAMP_MASTER_REPORT.pdf]
    UI[Cloud Dynasty Web Workspace]
  end

  Sources --> API
  API --> MI --> DV
  API --> DV
  DV <--> BE
  DV <--> PI
  DV --> IA
  API --> SC
  API --> AL
  DV --> RG
  RG --> DOCX
  RG --> PDF
  DV --> ZIP
  DV --> CSV
  API --> UI
```

---

## D. Failure & What-If Scenario Matrix

| Scenario | Built-In Safeguard | Verified Behavior |
| :--- | :--- | :--- |
| Corrupted migration package imported | `validatePackage()` runs before any vault mutation | Import rejected with HTTP 400 and detailed validation report; target vault untouched |
| Accidental destructive import or clear | Automatic pre-import / pre-clear safety full backup | Full recoverable snapshot recorded in `backup-index.json` prior to change |
| Missing original site photo | `strictMedia: true` packaging option | Recorded explicitly in `manifest.integrityReport.missingMedia`; zero fake placeholders |
| Tampered audit history | SHA-256 hash chain across `audit-log.json` | `verifyChain()` identifies exact broken sequence number |
| Path traversal in snapshot or package names | `sanitizePackageName()` + `safeResolve()` | Out-of-bounds paths rejected with HTTP 400 or null |
| Plaintext API key leak from disk | One-way SHA-256 hashing in `api-keys.json` | Full key returned once on creation; disk holds only prefix and digest |
| Formula injection in CSV downloads | `csvCell()` prefix escaping | Formula-leading characters neutralized before export |
| Cross-origin browser mutation | `isSameOriginAllowed()` check | Mismatched `Origin` rejected with HTTP 403 and logged |

---

## E. Optimization & Resource Considerations

- **Zero External Runtime Dependencies:** Eliminates supply-chain bloat and installs cleanly in constrained Node.js `>= 18` environments.
- **Content-Hash Change Detection:** Incremental and differential backups avoid duplicating unchanged work while preserving complete recovery integrity.
- **Media Deduplication Index:** Identifies identical binary assets via SHA-256 and calculates reclaimable bytes before packaging.
- **Deterministic Read-Only Search:** Sub-millisecond local cross-domain query execution without external network latency or API costs.

---

## F. Three-Level Independent Audit (Verified vs. Roadmap)

### Level 1 — Implemented & Verified in This Runtime
- Core `DataVault` CRUD and persistence across 5 entities (`jobs`, `customers`, `forms`, `media`, `communications`).
- Full / incremental / differential backup engine, retention pruning, SHA-256 verification, and reversible PITR restore.
- Round-trip package export, ZIP download, deep validation, and validated package import with safety backup.
- Universal FSM connector SDK with 8 adapters for normalized JSON export ingestion and dry-run simulation.
- Tamper-evident hash-chained audit trail.
- Security Center with active safeguards posture and SHA-256 hashed scoped API keys.
- Local deterministic cross-domain search and read-only operational insights.
- Live DOCX + PDF executive report generation and downloadable endpoints.
- Cloud Dynasty web workspace preserving tokens (`#030509`, `#C8A96B`, `#315D91`, `#6550A0`) and typography.

### Level 2 — Partial / Environment-Bounded
- Local filesystem JSON persistence (`demo-output/vault/`) rather than a hosted relational database or object store.
- Connector SDK adapters normalize uploaded/pasted exports immediately; live vendor API sync requires vendor OAuth/API credentials.
- Generated `.docx` and `.pdf` files use clean pure-Node OOXML and PDF 1.4 writers because Python office/PDF libraries (`python-docx`, `reportlab`, `libreoffice`) are not installed in this container.

### Level 3 — Production Roadmap (Not Yet Implemented)
- Multi-tenant PostgreSQL database schema and S3/GCS encrypted object storage.
- Organization SSO, RBAC, MFA, and user authentication flows (e.g., Firebase Auth).
- Live OAuth 2.0 integrations, webhook ingestion, and background sync queues for the 8 FSM platforms.
- Optional LLM-powered operational assistant (strictly opt-in with human approval).
- Commercial billing, tenant metering, and automated off-site disaster recovery replication.

---

## G. Improvement Register

| Priority | Area | Next Engineering Action |
| :--- | :--- | :--- |
| P0 | Persistence | Introduce PostgreSQL + S3/GCS repository adapters behind existing `DataVault` interface |
| P0 | Auth & RBAC | Add multi-tenant accounts, session auth, and role enforcement on mutating API routes |
| P1 | Live Sync | Implement OAuth 2.0 token storage and paginated polling workers for Jobber and ServiceTitan first |
| P1 | Scheduling | Add cron-based automated backup scheduler with failure webhook/email alerts |
| P2 | Packaging | Add streaming DEFLATE compression for multi-gigabyte media archives |
| P2 | Compliance | Add signed immutable archival exports and retention legal-hold flags |

---

## H. Verified Deliverables

- `/server.js` — Integrated HTTP API server and static workspace host on port 3000.
- `/public/index.html` — Cloud Dynasty web workspace including Backup Center, Connectors, Import Sources, Readiness, Migration Packages (with Import Package), Analytics, Intelligence Center, Security Center, and Audit Log.
- `/lib/package-importer.js`, `/lib/intelligence-assistant.js`, `/lib/security-center.js`, `/lib/report-generator.js` — New enterprise modules.
- `/lib/audit-log.js`, `/lib/backup-engine.js`, `/lib/connectors.js`, `/lib/migration-intelligence.js` — Existing enterprise foundation modules.
- `/lib/enterprise-tests.js` — Expanded automated verification suite (14 tests).
- `/docs/EXITRAMP_MASTER_REPORT.docx` — Live OOXML Word executive report generated from active vault state.
- `/docs/EXITRAMP_MASTER_REPORT.pdf` — Live PDF 1.4 executive report generated from active vault state.
- `/docs/ENTERPRISE_MASTER_DELIVERY.md` — This consolidated CD-UAMMPI&EO delivery document.
- `/docs/ENTERPRISE_AUDIT_AND_ROADMAP.md` — Earlier deep project audit and 12-phase roadmap (preserved).
