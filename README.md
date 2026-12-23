# 🚀 EXITRAMP FSM DATA VAULT

**Cloud Dynasty Product** · *Beyond Boundaries. Beyond Time.*  
*Built on Vision, United by Purpose, Defined by Infinity.*

---

## 📌 What is this project?

**EXITRAMP FSM Data Vault** is a vendor-neutral continuous backup, data sovereignty, and one-click migration package platform built for **Field Service Management (FSM)** systems. It helps operations teams, developers, and service businesses preserve complete job histories, customer records, site media, inspection forms, and customer communications in an open, verifiable format—and migrate cleanly between platforms without lock-in.

---

## 🎯 Problem Statement

Many operations teams and developers face serious challenges when managing or switching Field Service Management platforms:

- **Incomplete exports** that drop photos, checklists, forms, or message threads during offboarding.
- **Tool sprawl** across separate apps for quoting, field photos, forms, invoicing, and customer comms.
- **Vendor lock-in** and high switching costs caused by proprietary data schemas.
- **Manual archiving projects** requiring virtual assistants or manual downloads to save historical records.
- **No tamper-evident verification** to confirm whether exported archives and media binaries are complete and unaltered.

---

## ✨ Features

- **Continuous Backup & Recovery (`Backup Engine` & `Backup Scheduler`)**: Full, incremental, and differential snapshots with retention rules, SHA-256 verification, reversible point-in-time restore, configurable schedules, retries, exponential backoff, and run history.
- **Vendor-Neutral Canonical Storage (`Vault` & `Schema`)**: Open JSON schema (`2024.12.exitramp.1`) linking jobs, customers, forms, binary media, and customer communications.
- **One-Click Migration Packages (`Migration Package` & `Package Signer`)**: Portable, zero-dependency ZIP archives containing structured JSON data, media binaries, manifest files, SHA-256 fingerprints, and optional HMAC-SHA256 signing via `EXITRAMP_SIGNING_SECRET`.
- **Validated Round-Trip Import (`Package Importer`)**: Import migration packages back into the vault with automatic pre-import safety backups.
- **FSM Connectors & Field Mapper**: Modular SDK with 8 FSM platform adapter blueprints, automatic source-field detection, suggested mappings, and dry-run transformation previews.
- **Migration Intelligence & Readiness**: Five-dimension readiness scoring, deduplication checks, and cutover simulation.
- **Immutable Audit Log**: Append-only SHA-256 hash-chained audit ledger tracking every vault mutation.
- **Deterministic Intelligence Center**: Fast cross-domain search and operational insights across jobs, customers, forms, media, and communications.
- **Security Center**: Scoped, SHA-256 hashed API keys (`read`, `backup`, `export`, `import`), same-origin mutation protection, write rate limiting, security headers, and CSV formula neutralization.
- **Pure-Node Report Generation**: Generates valid `.docx` (OOXML) and `.pdf` (PDF 1.4) master vault reports with zero external packages.
- **Cloud Dynasty Web Console**: Responsive desktop and mobile workspace featuring the *Celestial Sovereignty* palette, Five-Font Dynasty typography, the interactive **Seven Pillars** navigation grid, **The Light Realm** contrast band, and real-time System Health views.

---

## 🛠️ Tech Stack

| Layer | Technology |
|------|------------|
| **Runtime** | Node.js `>= 18` (zero external runtime npm dependencies) |
| **Backend Server** | Built-in Node.js `http`, `fs`, `path`, `crypto`, `zlib` (`server.js`) |
| **Core Engine** | Modular CommonJS JavaScript (`lib/*.js`) & TypeScript types/CLI sources (`src/`) |
| **Frontend UI** | Semantic HTML5, CSS3 Custom Properties (`branding/cloud-dynasty-tokens.css`), Vanilla JavaScript (`public/index.html`) |
| **Typography** | Cormorant Garamond, Instrument Serif, Manrope, Space Grotesk, IBM Plex Mono |
| **Data & Reports** | Open JSON Schema, Pure-Node STORE ZIP, OOXML `.docx`, PDF 1.4, PostgreSQL evolution DDL (`docs/schema-postgresql.sql`) |
| **Security** | SHA-256 hash chaining, optional HMAC-SHA256 signing, scoped hashed API keys |

---

## 📥 Installation

### Requirements

- **Node.js** `>= 18.0.0`
- **npm** (bundled with Node.js)

### Setup Steps

```bash
# 1. Clone the repository
git clone https://github.com/Vedrathod21/exit-ramp-fsm-data-vault.git
cd exit-ramp-fsm-data-vault

# 2. Verify syntax across server and all runtime modules
npm run build

# 3. Start the web console & REST API server (port 3000)
npm run dev
```

Open `http://localhost:3000` in your browser to access the EXITRAMP FSM Data Vault dashboard.

*(Optional)* Set `EXITRAMP_SIGNING_SECRET` in your environment if you want HMAC-SHA256 cryptographic signing on migration packages instead of deterministic SHA-256 fingerprints.

---

## 🚀 How to Use

### Common Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start the web console and API server on port `3000` |
| `npm start` | Start the production server (`node server.js`) |
| `npm run build` | Run syntax validation (`node --check`) across server and all `lib/` modules |
| `npm run lint` | Lint core server and backend modules |
| `npm test` | Run core vault and migration package tests |
| `npm run test:enterprise` | Run enterprise tests (scheduler, field mapper, signer, importer, security, reports) |
| `npm run demo` | Run the end-to-end demo script generating sample vault data and migration output |

### Quick Workflow

1. **Seed or Import Data**: Use the **Overview** screen to load sample FSM records, or open **Import Sources** to ingest records and map external fields.
2. **Audit Completeness**: Check **Readiness** and **Overview** metrics to catch missing photos, forms, customer links, or checksums.
3. **Create & Schedule Backups**: Visit **Backup Center** to take manual snapshots, configure automatic schedules, or verify backup integrity.
4. **Build a Migration Package**: Click **Build Migration ZIP** in the header to export a verified, portable archive containing JSON data, media binaries, and manifest checksums.
5. **Verify Integrity**: Inspect **Audit Log**, **Security Center**, and **System Health** to confirm hash-chain validity and runtime safeguards.

---

## 🏗️ Project Architecture

The project follows a modular four-layer architecture:

- **Input Layer**:
  - REST API endpoints in `server.js` (same-origin checks, rate limiting, scoped API key auth)
  - FSM connector adapters & payload normalization (`lib/connectors.js`)
  - Interactive field mapping & schema detection (`lib/field-mapper.js`)
  - Validated migration package importer (`lib/package-importer.js`)
  - Sample FSM data seeding (`lib/sample-data.js`) and binary media uploads
- **Processing Layer**:
  - Canonical vault storage & entity linking (`lib/vault.js`, `lib/schema.js`)
  - Snapshot engine & persistent automated scheduler (`lib/backup-engine.js`, `lib/backup-scheduler.js`)
  - Migration readiness scoring & deduplication (`lib/migration-intelligence.js`)
  - Cross-domain deterministic search & operational insights (`lib/intelligence-assistant.js`)
- **Logic Layer**:
  - Append-only SHA-256 hash-chained audit ledger (`lib/audit-log.js`)
  - Security safeguards & SHA-256 hashed API key management (`lib/security-center.js`)
  - Deterministic SHA-256 fingerprinting & optional HMAC-SHA256 signing (`lib/package-signer.js`)
  - Pure-Node OOXML `.docx` and PDF 1.4 report builder (`lib/report-generator.js`)
- **Output Layer**:
  - Cloud Dynasty responsive web console (`public/index.html`, `branding/cloud-dynasty-tokens.css`)
  - Portable migration package ZIP archives & manifests (`lib/migration-package.js`)
  - Generated `.docx` and `.pdf` master reports (`docs/`)
  - Exportable CSVs (with formula neutralization) and JSON archives

---

## 💡 Why use this project?

- **Zero External Dependencies**: Runs directly on standard Node.js `>= 18` without heavy third-party supply-chain bloat.
- **Complete Fidelity**: Preserves job history, customer links, forms, media binaries, and customer comms together—never partial CSV dumps.
- **Verifiable Sovereignty**: SHA-256 checksums, hash-chained audit logs, and optional HMAC signing make every archive auditable.
- **Vendor-Neutral by Design**: Built on an open JSON schema so your data stays readable years after leaving any SaaS platform.
- **Reversible Safety**: Automatic pre-import safety backups and reversible snapshot restores reduce migration risk.

---

## ❓ Frequently Asked Questions (FAQ)

### What is this project?
EXITRAMP FSM Data Vault is a vendor-neutral backup and migration platform that stores Field Service Management records (jobs, customers, forms, photos, and messages) in an open schema and exports portable, verifiable migration ZIP packages.

### Is this project free?
This repository is currently licensed as `UNLICENSED` as a Cloud Dynasty internal product prototype. Review the license terms below or reach out to the author before commercial redistribution.

### How can I install it?
Clone the repository, ensure Node.js `>= 18` is installed, run `npm run build` to verify syntax, and run `npm run dev` to launch the server at `http://localhost:3000`. No external npm packages are required.

### Can developers contribute?
Yes! Check [CONTRIBUTING.md](CONTRIBUTING.md) for branch, testing, and Pull Request guidelines.

### Is it suitable for beginners?
Yes. Because the project uses clean, zero-dependency JavaScript with built-in Node.js modules and readable modular files under `lib/`, beginners can inspect every layer—from HTTP routing to SHA-256 hashing and ZIP packaging—without complex build tooling.

For more answers, see [FAQ.md](FAQ.md).

---

## 🤝 Contributing

Contributions, ideas, documentation improvements, and bug fixes are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a Pull Request.

---

## 🐛 Issues and Feedback

Found a bug or have a feature idea? Open an issue using the template at [`.github/ISSUE_TEMPLATE/bug_report.md`](.github/ISSUE_TEMPLATE/bug_report.md) with reproduction steps, environment details, and any relevant logs.

---

## 📄 License

`UNLICENSED` — Cloud Dynasty product prototype. See `package.json` for package metadata.

---

## 🏷️ Keywords & Topics

`field-service-management` · `fsm` · `data-portability` · `data-sovereignty` · `continuous-backup` · `migration-tool` · `vendor-neutral` · `zero-dependencies` · `nodejs` · `sha256` · `audit-log` · `backup-scheduler` · `cloud-dynasty` · `exitramp` · `open-schema` · `automation` · `developer-tools`

---

## ⭐ Support

If you find **EXITRAMP FSM Data Vault** helpful or inspiring:

- Star the repository on [GitHub](https://github.com/Vedrathod21/exit-ramp-fsm-data-vault)
- Read more about the creator in [AUTHOR/ABOUT.md](AUTHOR/ABOUT.md)
- Share feedback via GitHub Issues or email **vedrathod2003@gmail.com**

---

*Cloud Dynasty — Eternal Luxury × Celestial Futurism × Architectural Minimalism × Digital Sovereignty.*
