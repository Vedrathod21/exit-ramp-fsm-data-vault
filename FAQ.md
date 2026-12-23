# 🧑‍🔬 Frequently Asked Questions (FAQ)

Answers to common questions about **EXITRAMP FSM Data Vault** (*Cloud Dynasty*).

---

## General Questions

### What is EXITRAMP FSM Data Vault?
**EXITRAMP FSM Data Vault** is a vendor-neutral continuous backup, data sovereignty, and one-click migration package platform for Field Service Management (FSM) systems. It preserves complete job histories, customer records, forms, binary site media, and customer communications under an open JSON schema (`2024.12.exitramp.1`).

### Why was this project created?
Field service teams frequently get trapped inside proprietary platforms with incomplete exports, missing photos or forms, and high switching costs when migrating tools. This project was created to give organizations full ownership of their operational history through verifiable backups and portable, one-click migration packages.

### Who can use this project?
- **Operations & Field Service Teams** preparing to back up or migrate operational history between FSM tools.
- **Developers & Architects** building vendor-neutral data pipelines, connectors, or archival workflows.
- **Learners & Open-Source Enthusiasts** exploring zero-dependency Node.js architecture, SHA-256 hash-chained audit logs, pure-Node ZIP/PDF/DOCX generation, and modular SaaS UI design.

---

## Installation Questions

### How do I install this project?
```bash
git clone https://github.com/Vedrathod21/exit-ramp-fsm-data-vault.git
cd exit-ramp-fsm-data-vault
npm run build
npm run dev
```
Then open `http://localhost:3000` in your browser.

### What are the requirements?
- **Node.js `>= 18.0.0`**
- **npm** (included with Node.js)
- No external database server or third-party runtime npm packages are required to run the local vault server and web console.
- Optional environment variable: `EXITRAMP_SIGNING_SECRET` to enable HMAC-SHA256 package signing (otherwise deterministic SHA-256 manifest fingerprinting is used).

---

## Technical Questions

### Which technologies are used?
- **Runtime**: Node.js (`>= 18`) with built-in modules (`http`, `fs`, `path`, `crypto`, `zlib`).
- **Backend**: `server.js` and 18 modular files in `lib/` (vault, backup engine, scheduler, connectors, field mapper, package importer/signer, readiness intelligence, audit log, security center, report generator, and test suites).
- **Frontend**: Responsive single-page console in `public/index.html` styled with the Cloud Dynasty design token system (`branding/cloud-dynasty-tokens.css`).
- **Typography**: Cormorant Garamond, Instrument Serif, Manrope, Space Grotesk, and IBM Plex Mono.
- **Reference DDL**: PostgreSQL multi-tenant evolution schema with RLS in `docs/schema-postgresql.sql`.

### Can I modify the source code?
Yes, you can inspect and experiment with the source code locally or in a fork for learning and development purposes. Since the package is currently marked `UNLICENSED` in `package.json`, please review licensing terms or contact the author before commercial redistribution.

### Does it support APIs?
Yes. `server.js` exposes a full REST API covering vault records (jobs, customers, forms, media, communications), backup snapshots and scheduling, connector adapters, field mapping, readiness analysis, package creation/signing/import, audit chain verification, scoped API key management, report downloads (`.docx`/`.pdf`), CSV exports, and system health (`GET /api/system/health`).

---

## Contribution Questions

### How can I contribute?
1. Fork the repository.
2. Create a feature or fix branch.
3. Make clean, well-structured changes following repository conventions.
4. Run `npm run build`, `npm run lint`, `npm test`, and `npm run test:enterprise`.
5. Submit a Pull Request describing your changes.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full contribution guide.

### How can I report bugs?
Open a new issue on GitHub using the [Bug Report template](.github/ISSUE_TEMPLATE/bug_report.md). Include clear reproduction steps, expected vs. actual behavior, your OS/Node version, and any relevant logs or screenshots.

---

## Support

- **GitHub Repository**: [Vedrathod21/exit-ramp-fsm-data-vault](https://github.com/Vedrathod21/exit-ramp-fsm-data-vault)
- **Author Profile**: [AUTHOR/ABOUT.md](AUTHOR/ABOUT.md)
- **Email**: vedrathod2003@gmail.com
- **Documentation**: Explore `README.md` and `docs/` for architecture specs and reports.
