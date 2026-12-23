/**
 * EXITRAMP FSM DATA VAULT — Enterprise API Server
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Zero-dependency Node.js server integrating:
 * - DataVault core (jobs, customers, forms, media, communications)
 * - BackupEngine (full / incremental / differential snapshots, retention, PITR restore)
 * - Universal FSM Connector SDK (8 modular adapters)
 * - Migration Intelligence (readiness score, dry-run simulation, dedup, validation)
 * - Tamper-evident hash-chained AuditLog
 * - Real binary media storage & pure-Node portable ZIP generation
 */

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { DataVault, VAULT_VERSION, SCHEMA_VERSION } = require('./lib/vault');
const { MigrationPackageBuilder } = require('./lib/migration-package');
const { createSampleDataset } = require('./lib/sample-data');
const { AuditLog } = require('./lib/audit-log');
const { BackupEngine } = require('./lib/backup-engine');
const { listConnectors, getConnector } = require('./lib/connectors');
const {
  computeMediaDedup,
  analyzeReadiness,
  simulateImport,
  validatePackage,
} = require('./lib/migration-intelligence');
const { importPackageIntoVault } = require('./lib/package-importer');
const { searchVault, generateOperationalInsights } = require('./lib/intelligence-assistant');
const { SecurityCenter } = require('./lib/security-center');
const { generateDocxBuffer, generatePdfBuffer } = require('./lib/report-generator');
const { BackupScheduler } = require('./lib/backup-scheduler');
const { detectAndSuggestMappings, applyFieldMapping } = require('./lib/field-mapper');
const { signPackage, verifyPackageSignature } = require('./lib/package-signer');

const HOST = '0.0.0.0';
const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL);
const ROOT_DIR = __dirname;
const SEED_DEMO_DIR = path.join(ROOT_DIR, 'demo-output');
const DEMO_DIR = process.env.EXITRAMP_DATA_DIR
  ? path.resolve(process.env.EXITRAMP_DATA_DIR)
  : IS_VERCEL
    ? path.join(os.tmpdir(), 'exitramp-data')
    : SEED_DEMO_DIR;
const VAULT_DIR = path.join(DEMO_DIR, 'vault');
const VAULT_MEDIA_DIR = path.join(VAULT_DIR, 'media');
const PACKAGES_DIR = path.join(DEMO_DIR, 'packages');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const BRANDING_DIR = path.join(ROOT_DIR, 'branding');

const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_MEDIA_JSON_BYTES = 14 * 1024 * 1024;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_WRITES = 120;

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
  '.zip': 'application/zip',
};

const ALLOWED_UPLOAD_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

const vault = new DataVault(VAULT_DIR);
const packageBuilder = new MigrationPackageBuilder();
const auditLog = new AuditLog(VAULT_DIR);
const backupEngine = new BackupEngine(VAULT_DIR);
const securityCenter = new SecurityCenter(VAULT_DIR);
const backupScheduler = new BackupScheduler(VAULT_DIR, { backupEngine, vault, auditLog });
const writeBuckets = new Map();

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  if (typeof zlib.crc32 === 'function') {
    return zlib.crc32(buf) >>> 0;
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function collectFilesRecursive(baseDir, currentDir = baseDir, list = []) {
  const entries = fs.readdirSync(currentDir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(baseDir, full, list);
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).split(path.sep).join('/');
      list.push({ rel, full });
    }
  }
  list.sort((a, b) => a.rel.localeCompare(b.rel));
  return list;
}

function buildZipBuffer(sourceDir) {
  const files = collectFilesRecursive(sourceDir);
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { rel, full } of files) {
    const nameBuf = Buffer.from(rel, 'utf8');
    const dataBuf = fs.readFileSync(full);
    const crc = crc32(dataBuf);
    const stat = fs.statSync(full);
    const mtime = stat.mtime;
    const dosTime =
      ((mtime.getHours() & 0x1f) << 11) |
      ((mtime.getMinutes() & 0x3f) << 5) |
      (Math.floor(mtime.getSeconds() / 2) & 0x1f);
    const dosDate =
      (((Math.max(1980, mtime.getFullYear()) - 1980) & 0x7f) << 9) |
      (((mtime.getMonth() + 1) & 0x0f) << 5) |
      (mtime.getDate() & 0x1f);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDirSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function attachLocalMediaBinaries() {
  let dirty = false;
  const jobs = vault.getAllJobs();
  const generatorJob = jobs.find((j) => String(j.number || '').includes('77890'));

  for (const m of vault.getAllMedia()) {
    const safeName = path.basename(m.filename || '');
    const candidate = path.join(VAULT_MEDIA_DIR, safeName);
    if (safeName && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const buf = fs.readFileSync(candidate);
      const hash = sha256Buffer(buf);
      if (m.packagePath !== candidate || m.sizeBytes !== buf.length || m.checksumSha256 !== hash) {
        vault.upsertMedia({
          ...m,
          packagePath: candidate,
          sizeBytes: buf.length,
          checksumSha256: hash,
        });
        dirty = true;
      }
    }
  }

  const genFile = path.join(VAULT_MEDIA_DIR, 'gen-main-01.jpg');
  if (
    generatorJob &&
    fs.existsSync(genFile) &&
    !vault.getAllMedia().some((m) => path.basename(m.filename || '') === 'gen-main-01.jpg')
  ) {
    const buf = fs.readFileSync(genFile);
    const created = vault.upsertMedia({
      jobId: generatorJob.id,
      customerId: generatorJob.customerId,
      sourceSystem: generatorJob.sourceSystem || 'LegacyFSM-Pro',
      filename: 'gen-main-01.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: buf.length,
      checksumSha256: sha256Buffer(buf),
      packagePath: genFile,
      caption: 'GEN-MAIN-01 open enclosure inspection',
      capturedAt: new Date().toISOString(),
      capturedBy: 'tech.morgan@field.example',
    });
    const mediaIds = Array.isArray(generatorJob.mediaIds)
      ? Array.from(new Set([...generatorJob.mediaIds, created.id]))
      : [created.id];
    vault.upsertJob({ ...generatorJob, mediaIds });
    dirty = true;
  }

  if (dirty) vault.persist();
}

function seedSampleData() {
  const sample = createSampleDataset();
  sample.customers.forEach((c) => vault.upsertCustomer(c));
  sample.jobs.forEach((j) => vault.upsertJob(j));
  sample.forms.forEach((f) => vault.upsertForm(f));
  sample.media.forEach((m) => vault.upsertMedia(m));
  sample.communications.forEach((c) => vault.upsertCommunication(c));
  attachLocalMediaBinaries();
  vault.persist();
}

let _initialized = false;

function ensureInitialized() {
  if (_initialized) return;
  if (
    DEMO_DIR !== SEED_DEMO_DIR &&
    fs.existsSync(SEED_DEMO_DIR) &&
    !fs.existsSync(path.join(VAULT_DIR, 'vault.json'))
  ) {
    fs.mkdirSync(DEMO_DIR, { recursive: true });
    fs.cpSync(SEED_DEMO_DIR, DEMO_DIR, { recursive: true, force: false, errorOnExist: false });
  }
  vault.initialize();
  fs.mkdirSync(VAULT_MEDIA_DIR, { recursive: true });
  fs.mkdirSync(PACKAGES_DIR, { recursive: true });
  vault.load();
  auditLog.load();
  backupEngine.load();
  securityCenter.load();
  backupScheduler.load();
  if (!IS_VERCEL) {
    backupScheduler.startTimer(30000);
  }

  const counts = vault.getEntityCounts();
  const total =
    counts.jobs + counts.customers + counts.forms + counts.media + counts.communications;
  if (total === 0) {
    seedSampleData();
    auditLog.record({
      action: 'vault.seeded',
      targetType: 'vault',
      details: vault.getEntityCounts(),
    });
  } else {
    attachLocalMediaBinaries();
  }

  if (backupEngine.listBackups().length === 0) {
    const snap = backupEngine.createBackup(vault, {
      type: 'full',
      sourceSystem: 'LegacyFSM-Pro',
      notes: 'Initial baseline full backup',
    });
    vault.persist();
    auditLog.record({
      action: 'backup.created',
      targetType: 'backup',
      targetId: snap.id,
      details: { backupType: 'full', changes: snap.changes },
    });
  }
  _initialized = true;
}

function checkRateLimit(req) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
    .split(',')[0]
    .trim();
  const now = Date.now();
  const entry = writeBuckets.get(ip);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    writeBuckets.set(ip, { windowStart: now, count: 1 });
    return true;
  }
  entry.count++;
  return entry.count <= RATE_MAX_WRITES;
}

function isSameOriginAllowed(req) {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser API client
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!expectedHost) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === expectedHost;
  } catch {
    return false;
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function readJsonBody(req, maxBytes = MAX_JSON_BYTES) {
  if (req.body !== undefined && req.body !== null && req.readableEnded) {
    if (typeof req.body === 'string') {
      if (Buffer.byteLength(req.body, 'utf8') > maxBytes) {
        return Promise.reject(new Error('PAYLOAD_TOO_LARGE'));
      }
      if (!req.body.trim()) return Promise.resolve({});
      try {
        return Promise.resolve(JSON.parse(req.body));
      } catch {
        return Promise.reject(new Error('INVALID_JSON'));
      }
    }
    if (Buffer.isBuffer(req.body)) {
      if (req.body.length > maxBytes) return Promise.reject(new Error('PAYLOAD_TOO_LARGE'));
      if (req.body.length === 0) return Promise.resolve({});
      try {
        return Promise.resolve(JSON.parse(req.body.toString('utf8')));
      } catch {
        return Promise.reject(new Error('INVALID_JSON'));
      }
    }
    if (typeof req.body === 'object') {
      const approxBytes = Buffer.byteLength(JSON.stringify(req.body), 'utf8');
      if (approxBytes > maxBytes) return Promise.reject(new Error('PAYLOAD_TOO_LARGE'));
      return Promise.resolve(req.body);
    }
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function safeResolve(baseDir, relativePath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relativePath);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

function sanitizePackageName(name) {
  if (typeof name !== 'string') return '';
  const trimmed = name.trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) return null;
  if (trimmed === '.' || trimmed === '..' || trimmed.includes('..')) return null;
  return trimmed;
}

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'attachment.bin'));
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || 'attachment.bin';
}

function serveFile(res, filePath, options = {}) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendError(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = options.contentType || MIME_TYPES[ext] || 'application/octet-stream';
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Cache-Control': 'no-store',
    };
    if (options.downloadName) {
      const safeName = path.basename(options.downloadName).replace(/["\r\n]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${safeName}"`;
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

function csvCell(value) {
  let str = value === undefined || value === null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\r\n]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

function toCsv(headers, rows) {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

function computeAudit() {
  const jobs = vault.getAllJobs();
  const customers = vault.getAllCustomers();
  const forms = vault.getAllForms();
  const media = vault.getAllMedia();
  const comms = vault.getAllCommunications();
  const snapshots = vault.getSnapshots();

  const customerIds = new Set(customers.map((c) => c.id));
  const sources = Array.from(
    new Set(
      [...jobs, ...customers, ...forms, ...media, ...comms]
        .map((r) => r.sourceSystem)
        .filter(Boolean)
    )
  );

  const mediaWithBinary = media.filter(
    (m) => m.packagePath && fs.existsSync(m.packagePath) && fs.statSync(m.packagePath).isFile()
  );
  const mediaWithChecksum = media.filter((m) => Boolean(m.checksumSha256));
  const totalMediaBytes = media.reduce((sum, m) => sum + (Number(m.sizeBytes) || 0), 0);

  const orphanedJobs = jobs.filter((j) => !customerIds.has(j.customerId));
  const jobsWithoutForms = jobs.filter(
    (j) => !forms.some((f) => f.jobId === j.id) && !(j.formIds && j.formIds.length)
  );
  const jobsWithoutMedia = jobs.filter(
    (j) => !media.some((m) => m.jobId === j.id) && !(j.mediaIds && j.mediaIds.length)
  );
  const jobsWithoutComms = jobs.filter(
    (j) => !comms.some((c) => c.jobId === j.id) && !(j.communicationIds && j.communicationIds.length)
  );

  const issues = [];
  if (orphanedJobs.length > 0) {
    issues.push({
      severity: 'warning',
      domain: 'Jobs',
      message: `${orphanedJobs.length} job(s) reference a customer ID not present in the vault.`,
      items: orphanedJobs.map((j) => j.number),
    });
  }
  const placeholderMedia = media.filter((m) => !(m.packagePath && fs.existsSync(m.packagePath)));
  if (placeholderMedia.length > 0) {
    issues.push({
      severity: 'warning',
      domain: 'Media',
      message: `${placeholderMedia.length} media record(s) have no local binary attached yet.`,
      items: placeholderMedia.map((m) => m.filename),
    });
  }
  if (jobsWithoutForms.length > 0) {
    issues.push({
      severity: 'info',
      domain: 'Forms',
      message: `${jobsWithoutForms.length} job(s) have no checklist or form linked.`,
      items: jobsWithoutForms.map((j) => j.number),
    });
  }
  if (jobsWithoutComms.length > 0) {
    issues.push({
      severity: 'info',
      domain: 'Communications',
      message: `${jobsWithoutComms.length} job(s) have no logged customer message thread.`,
      items: jobsWithoutComms.map((j) => j.number),
    });
  }

  return {
    checkedAt: new Date().toISOString(),
    sources,
    totalRecords: jobs.length + customers.length + forms.length + media.length + comms.length,
    totalMediaBytes,
    snapshotsCount: snapshots.length,
    lastSnapshotAt: snapshots.length ? snapshots[snapshots.length - 1].createdAt : null,
    coverage: {
      customerLinksValid: jobs.length ? jobs.length - orphanedJobs.length : 0,
      jobsTotal: jobs.length,
      jobsWithForms: jobs.length - jobsWithoutForms.length,
      jobsWithMedia: jobs.length - jobsWithoutMedia.length,
      jobsWithComms: jobs.length - jobsWithoutComms.length,
      mediaWithBinary: mediaWithBinary.length,
      mediaWithChecksum: mediaWithChecksum.length,
      mediaTotal: media.length,
    },
    issues,
  };
}

function getVaultPayload() {
  const media = vault.getAllMedia().map((m) => {
    const hasBinary = Boolean(
      m.packagePath && fs.existsSync(m.packagePath) && fs.statSync(m.packagePath).isFile()
    );
    return {
      ...m,
      hasBinary,
      previewUrl: hasBinary ? `/api/vault/media/${encodeURIComponent(m.id)}/file` : null,
    };
  });

  return {
    vaultVersion: VAULT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    entityCounts: vault.getEntityCounts(),
    jobs: vault.getAllJobs(),
    customers: vault.getAllCustomers(),
    forms: vault.getAllForms(),
    media,
    communications: vault.getAllCommunications(),
    snapshots: vault.getSnapshots(),
    audit: computeAudit(),
    readiness: analyzeReadiness(vault.toJSON()),
  };
}

function listPackages() {
  if (!fs.existsSync(PACKAGES_DIR)) return [];
  const entries = fs.readdirSync(PACKAGES_DIR, { withFileTypes: true });
  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const pkgDir = path.join(PACKAGES_DIR, entry.name);
    const manifestPath = path.join(pkgDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const files = collectFilesRecursive(pkgDir);
      const totalBytes = files.reduce((sum, f) => sum + fs.statSync(f.full).size, 0);
      packages.push({
        name: entry.name,
        fileCount: files.length,
        totalBytes,
        manifest,
      });
    } catch {
      // Skip malformed manifests
    }
  }
  packages.sort((a, b) =>
    String(b.manifest.createdAt || '').localeCompare(String(a.manifest.createdAt || ''))
  );
  return packages;
}

function computeAnalytics() {
  const state = vault.toJSON();
  const backups = backupEngine.listBackups();
  const packages = listPackages();
  const readiness = analyzeReadiness(state);
  const dedup = computeMediaDedup(state.media);
  const chainStatus = auditLog.verifyChain();
  const backupVerify = backupEngine.verifyAll();

  const sourceCounts = {};
  for (const col of ['jobs', 'customers', 'forms', 'media', 'communications']) {
    for (const r of state[col]) {
      const src = r.sourceSystem || 'Unspecified';
      sourceCounts[src] = (sourceCounts[src] || 0) + 1;
    }
  }

  const backupTypeCounts = { full: 0, incremental: 0, differential: 0 };
  let totalBackupBytes = 0;
  for (const b of backups) {
    backupTypeCounts[b.backupType] = (backupTypeCounts[b.backupType] || 0) + 1;
    totalBackupBytes += Number(b.sizeBytes) || 0;
  }

  const totalMediaBytes = state.media.reduce((sum, m) => sum + (Number(m.sizeBytes) || 0), 0);
  const totalPackageBytes = packages.reduce((sum, p) => sum + (Number(p.totalBytes) || 0), 0);

  return {
    generatedAt: new Date().toISOString(),
    totals: {
      records: readiness.totalRecords,
      mediaBytes: totalMediaBytes,
      backupBytes: totalBackupBytes,
      packageBytes: totalPackageBytes,
      backups: backups.length,
      packages: packages.length,
      auditEvents: chainStatus.totalEvents,
    },
    readinessScore: readiness.score,
    integrity: {
      backupsAllValid: backupVerify.allValid,
      backupsFailed: backupVerify.failedCount,
      auditChainValid: chainStatus.valid,
    },
    deduplication: dedup,
    backupTypeCounts,
    sourceDistribution: Object.entries(sourceCounts)
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count),
    backupTimeline: backups.slice(0, 12).reverse().map((b) => ({
      id: b.id,
      createdAt: b.createdAt,
      backupType: b.backupType,
      totalChanged: b.changes ? b.changes.totalChanged : 0,
      sizeBytes: b.sizeBytes || 0,
    })),
    connectorsSummary: {
      totalAdapters: listConnectors().length,
      configuredLive: listConnectors().filter((c) => c.credentialsConfigured).length,
    },
  };
}

function buildReportData() {
  const state = vault.toJSON();
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    entityCounts: vault.getEntityCounts(),
    readiness: analyzeReadiness(state),
    analytics: computeAnalytics(),
    auditChain: auditLog.verifyChain(),
    connectors: listConnectors(),
    scheduler: backupScheduler.getStatus(),
    signingSecretConfigured: Boolean(process.env.EXITRAMP_SIGNING_SECRET),
  };
}

function linkToJob(jobId, field, itemId) {
  if (!jobId) return;
  const job = vault.getJob(jobId);
  if (!job) return;
  const current = Array.isArray(job[field]) ? job[field] : [];
  if (!current.includes(itemId)) {
    vault.upsertJob({ ...job, [field]: [...current, itemId] });
  }
}

function ingestNormalizedData(sourceSystem, normalized) {
  const imported = { customers: 0, jobs: 0, forms: 0, media: 0, communications: 0 };
  const customerIdMap = new Map();
  const jobIdMap = new Map();

  for (const c of normalized.customers || []) {
    const created = vault.upsertCustomer(c);
    if (c.sourceId) customerIdMap.set(String(c.sourceId), created.id);
    imported.customers++;
  }

  for (const j of normalized.jobs || []) {
    const mappedCustId =
      customerIdMap.get(String(j.customerId || '')) ||
      (j.customerId && vault.getCustomer(j.customerId) ? j.customerId : '') ||
      (vault.getAllCustomers()[0] && vault.getAllCustomers()[0].id) ||
      'unassigned';
    const created = vault.upsertJob({ ...j, customerId: mappedCustId });
    if (j.sourceId) jobIdMap.set(String(j.sourceId), created.id);
    jobIdMap.set(j.number, created.id);
    imported.jobs++;
  }

  for (const f of normalized.forms || []) {
    const linkedJobId = jobIdMap.get(String(f.jobId || '')) || (f.jobId && vault.getJob(f.jobId) ? f.jobId : undefined);
    const created = vault.upsertForm({
      ...f,
      jobId: linkedJobId,
      customerId: customerIdMap.get(String(f.customerId || '')) || f.customerId || undefined,
    });
    if (linkedJobId) linkToJob(linkedJobId, 'formIds', created.id);
    imported.forms++;
  }

  for (const m of normalized.media || []) {
    const linkedJobId = jobIdMap.get(String(m.jobId || '')) || (m.jobId && vault.getJob(m.jobId) ? m.jobId : undefined);
    const created = vault.upsertMedia({
      ...m,
      jobId: linkedJobId,
      customerId: customerIdMap.get(String(m.customerId || '')) || m.customerId || undefined,
    });
    if (linkedJobId) linkToJob(linkedJobId, 'mediaIds', created.id);
    imported.media++;
  }

  for (const cm of normalized.communications || []) {
    const linkedJobId = jobIdMap.get(String(cm.jobId || '')) || (cm.jobId && vault.getJob(cm.jobId) ? cm.jobId : undefined);
    const created = vault.upsertCommunication({
      ...cm,
      jobId: linkedJobId,
      customerId: customerIdMap.get(String(cm.customerId || '')) || cm.customerId || undefined,
    });
    if (linkedJobId) linkToJob(linkedJobId, 'communicationIds', created.id);
    imported.communications++;
  }

  const total =
    imported.customers + imported.jobs + imported.forms + imported.media + imported.communications;
  if (total > 0) {
    vault.persist();
    const snap = backupEngine.createBackup(vault, {
      type: 'incremental',
      sourceSystem,
      notes: `Auto backup after importing ${total} record(s) from ${sourceSystem}`,
    });
    vault.persist();
    auditLog.record({
      action: 'import.completed',
      targetType: 'source',
      targetId: sourceSystem,
      details: { imported, backupId: snap.id },
    });
  }
  return imported;
}

function verifyPackageChecksums(pkgDir, manifest) {
  const results = {};
  const checksums = manifest.checksums || {};
  for (const [rel, expected] of Object.entries(checksums)) {
    const target = safeResolve(pkgDir, rel);
    if (!target || !fs.existsSync(target)) {
      results[rel] = { expected, actual: null, valid: false };
      continue;
    }
    const buf = fs.readFileSync(target);
    const actual = sha256Buffer(buf);
    results[rel] = { expected, actual, valid: actual === expected };
  }
  return results;
}

async function handleApi(req, res, pathname, url) {
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
  if (isMutation) {
    if (!isSameOriginAllowed(req)) {
      auditLog.record({
        action: 'security.origin_rejected',
        targetType: 'api',
        targetId: pathname,
        outcome: 'failure',
      });
      return sendError(res, 403, 'Cross-origin request rejected');
    }
    if (!checkRateLimit(req)) {
      return sendError(res, 429, 'Too many write requests. Please retry shortly.');
    }
  }

  // Core Vault
  if (req.method === 'GET' && pathname === '/api/vault') {
    return sendJson(res, 200, getVaultPayload());
  }
  if (req.method === 'GET' && pathname === '/api/vault/audit') {
    return sendJson(res, 200, computeAudit());
  }
  if (req.method === 'GET' && pathname === '/api/analytics') {
    return sendJson(res, 200, computeAnalytics());
  }
  if (req.method === 'GET' && pathname === '/api/media/dedup') {
    return sendJson(res, 200, computeMediaDedup(vault.getAllMedia()));
  }
  if (req.method === 'GET' && pathname === '/api/audit-log') {
    const limit = Number(url.searchParams.get('limit')) || 100;
    return sendJson(res, 200, {
      chain: auditLog.verifyChain(),
      events: auditLog.list(limit),
    });
  }

  // Migration Intelligence
  if (req.method === 'GET' && pathname === '/api/migration/readiness') {
    return sendJson(res, 200, analyzeReadiness(vault.toJSON()));
  }
  if (req.method === 'POST' && pathname === '/api/migration/simulate') {
    const body = await readJsonBody(req);
    const sourceSystem =
      typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
        ? body.sourceSystem.trim()
        : 'External-FSM';
    const connector = getConnector(body.connectorId || sourceSystem.toLowerCase().replace(/\s+/g, ''));
    const fallbackConnector = getConnector('jobber');
    const normalized = connector
      ? connector.normalize(body.data)
      : fallbackConnector.normalize(body.data);
    // Keep caller sourceSystem label
    for (const col of Object.keys(normalized)) {
      normalized[col] = normalized[col].map((item) => ({ ...item, sourceSystem }));
    }
    const plan = simulateImport(vault.toJSON(), sourceSystem, normalized);
    return sendJson(res, 200, plan);
  }

  // Connectors SDK
  if (req.method === 'GET' && pathname === '/api/connectors') {
    return sendJson(res, 200, { connectors: listConnectors() });
  }
  const connNormMatch = pathname.match(/^\/api\/connectors\/([^/]+)\/normalize$/);
  if (req.method === 'POST' && connNormMatch) {
    const connector = getConnector(decodeURIComponent(connNormMatch[1]));
    if (!connector) return sendError(res, 404, 'Connector adapter not found');
    const body = await readJsonBody(req);
    const normalized = connector.normalize(body.data || {});
    return sendJson(res, 200, {
      connector: { id: connector.id, name: connector.name, authType: connector.authType },
      normalized,
      simulation: simulateImport(vault.toJSON(), connector.name, normalized),
    });
  }

  // Intelligent Backup Engine
  if (req.method === 'GET' && pathname === '/api/backups') {
    return sendJson(res, 200, {
      policy: backupEngine.getPolicy(),
      backups: backupEngine.listBackups(),
    });
  }
  if (req.method === 'GET' && pathname === '/api/backups/verify-all') {
    return sendJson(res, 200, backupEngine.verifyAll());
  }
  if (req.method === 'POST' && pathname === '/api/backups') {
    const body = await readJsonBody(req);
    const snap = backupEngine.createBackup(vault, {
      type: body.type || 'full',
      sourceSystem: body.sourceSystem || 'Multi-Source Vault',
      notes: body.notes || undefined,
    });
    vault.persist();
    auditLog.record({
      action: 'backup.created',
      targetType: 'backup',
      targetId: snap.id,
      details: { backupType: snap.backupType, changes: snap.changes },
    });
    return sendJson(res, 201, { backup: snap, policy: backupEngine.getPolicy() });
  }
  if (req.method === 'POST' && pathname === '/api/backups/retention') {
    const body = await readJsonBody(req);
    const result = backupEngine.setRetentionPolicy({ maxSnapshots: body.maxSnapshots });
    auditLog.record({
      action: 'backup.retention_updated',
      targetType: 'backup_policy',
      details: result,
    });
    return sendJson(res, 200, result);
  }
  if (req.method === 'GET' && pathname === '/api/backups/schedule') {
    return sendJson(res, 200, backupScheduler.getStatus());
  }
  if (req.method === 'POST' && pathname === '/api/backups/schedule') {
    const body = await readJsonBody(req);
    try {
      const status = backupScheduler.configure(body);
      return sendJson(res, 200, status);
    } catch (err) {
      return sendError(res, 400, err.message);
    }
  }
  if (req.method === 'POST' && pathname === '/api/backups/schedule/run-now') {
    try {
      const result = backupScheduler.executeRun({ trigger: 'manual' });
      return sendJson(res, result.run.status === 'success' ? 201 : 500, result);
    } catch (err) {
      return sendError(res, 409, err.message);
    }
  }
  if (req.method === 'POST' && pathname === '/api/backups/notifications/clear') {
    return sendJson(res, 200, backupScheduler.clearNotifications());
  }
  const backupVerifyMatch = pathname.match(/^\/api\/backups\/([^/]+)\/verify$/);
  if (req.method === 'GET' && backupVerifyMatch) {
    const id = decodeURIComponent(backupVerifyMatch[1]);
    return sendJson(res, 200, backupEngine.verify(id));
  }
  const backupRestoreMatch = pathname.match(/^\/api\/backups\/([^/]+)\/restore$/);
  if (req.method === 'POST' && backupRestoreMatch) {
    const id = decodeURIComponent(backupRestoreMatch[1]);
    try {
      const result = backupEngine.restore(vault, id);
      attachLocalMediaBinaries();
      auditLog.record({
        action: 'backup.restored',
        targetType: 'backup',
        targetId: id,
        details: result,
      });
      return sendJson(res, 200, { ...result, vault: getVaultPayload() });
    } catch (err) {
      auditLog.record({
        action: 'backup.restore_failed',
        targetType: 'backup',
        targetId: id,
        outcome: 'failure',
        details: { error: err.message },
      });
      return sendError(res, 400, err.message);
    }
  }

  // Vault Seed & Clear
  if (req.method === 'POST' && pathname === '/api/vault/seed') {
    seedSampleData();
    auditLog.record({ action: 'vault.seeded', targetType: 'vault', details: vault.getEntityCounts() });
    return sendJson(res, 200, getVaultPayload());
  }
  if (req.method === 'POST' && pathname === '/api/vault/clear') {
    const safety = backupEngine.createBackup(vault, {
      type: 'full',
      sourceSystem: 'EXITRAMP-Safety',
      notes: 'Auto safety backup before clearing vault',
    });
    vault.clear();
    vault.persist();
    auditLog.record({
      action: 'vault.cleared',
      targetType: 'vault',
      details: { safetySnapshotId: safety.id },
    });
    return sendJson(res, 200, { ...getVaultPayload(), safetySnapshotId: safety.id });
  }

  // Vendor-neutral Import
  if (req.method === 'POST' && pathname === '/api/vault/import') {
    const body = await readJsonBody(req, MAX_JSON_BYTES);
    const sourceSystem =
      typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
        ? body.sourceSystem.trim()
        : 'External-FSM';
    if (!body.data || typeof body.data !== 'object') {
      return sendError(res, 400, 'Provide a JSON object or array under "data"');
    }
    const connector = getConnector(body.connectorId || sourceSystem.toLowerCase().replace(/\s+/g, ''));
    const normalized = (connector || getConnector('jobber')).normalize(body.data);
    for (const col of Object.keys(normalized)) {
      normalized[col] = normalized[col].map((item) => ({ ...item, sourceSystem }));
    }
    const imported = ingestNormalizedData(sourceSystem, normalized);
    return sendJson(res, 201, { sourceSystem, imported, vault: getVaultPayload() });
  }

  // CSV Exports
  const csvMatch = pathname.match(/^\/api\/vault\/export\/(jobs|customers|forms|media|communications)\.csv$/);
  if (req.method === 'GET' && csvMatch) {
    const col = csvMatch[1];
    let csv = '';
    if (col === 'jobs') {
      csv = toCsv(
        ['id', 'number', 'title', 'status', 'priority', 'customerId', 'sourceSystem', 'sourceId', 'updatedAt'],
        vault.getAllJobs().map((j) => [j.id, j.number, j.title, j.status, j.priority, j.customerId, j.sourceSystem, j.sourceId, j.updatedAt])
      );
    } else if (col === 'customers') {
      csv = toCsv(
        ['id', 'name', 'email', 'phone', 'sourceSystem', 'sourceId', 'notes', 'updatedAt'],
        vault.getAllCustomers().map((c) => [c.id, c.name, c.email, c.phone, c.sourceSystem, c.sourceId, c.notes, c.updatedAt])
      );
    } else if (col === 'forms') {
      csv = toCsv(
        ['id', 'formTemplateName', 'jobId', 'customerId', 'status', 'submittedBy', 'submittedAt', 'fieldCount'],
        vault.getAllForms().map((f) => [f.id, f.formTemplateName, f.jobId, f.customerId, f.status, f.submittedBy, f.submittedAt, (f.fields || []).length])
      );
    } else if (col === 'media') {
      csv = toCsv(
        ['id', 'filename', 'mimeType', 'sizeBytes', 'checksumSha256', 'jobId', 'caption', 'capturedBy', 'capturedAt'],
        vault.getAllMedia().map((m) => [m.id, m.filename, m.mimeType, m.sizeBytes, m.checksumSha256, m.jobId, m.caption, m.capturedBy, m.capturedAt])
      );
    } else if (col === 'communications') {
      csv = toCsv(
        ['id', 'channel', 'direction', 'subject', 'body', 'jobId', 'customerId', 'from', 'sentAt', 'status'],
        vault.getAllCommunications().map((c) => [c.id, c.channel, c.direction, c.subject, c.body, c.jobId, c.customerId, c.from, c.sentAt, c.status])
      );
    }
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="exitramp-${col}.csv"`,
    });
    return res.end(csv);
  }

  // Entity Create Routes
  if (req.method === 'POST' && pathname === '/api/vault/customers') {
    const body = await readJsonBody(req);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return sendError(res, 400, 'Customer name is required');
    const customer = vault.upsertCustomer({
      name,
      email: typeof body.email === 'string' ? body.email.trim() || undefined : undefined,
      phone: typeof body.phone === 'string' ? body.phone.trim() || undefined : undefined,
      sourceSystem: typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'EXITRAMP-Web',
      notes: typeof body.notes === 'string' ? body.notes.trim() || undefined : undefined,
    });
    vault.persist();
    auditLog.record({ action: 'customer.created', targetType: 'customer', targetId: customer.id, details: { name } });
    return sendJson(res, 201, { customer, entityCounts: vault.getEntityCounts() });
  }

  if (req.method === 'POST' && pathname === '/api/vault/jobs') {
    const body = await readJsonBody(req);
    const number = typeof body.number === 'string' ? body.number.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (!number || !title) return sendError(res, 400, 'Job number and title are required');
    const allowedStatuses = ['draft', 'scheduled', 'in_progress', 'completed', 'cancelled', 'on_hold'];
    const allowedPriorities = ['low', 'medium', 'high', 'urgent'];
    const job = vault.upsertJob({
      number,
      title,
      status: allowedStatuses.includes(body.status) ? body.status : 'scheduled',
      priority: allowedPriorities.includes(body.priority) ? body.priority : 'medium',
      customerId: (typeof body.customerId === 'string' && body.customerId.trim()) || (vault.getAllCustomers()[0] && vault.getAllCustomers()[0].id) || 'unassigned',
      description: typeof body.description === 'string' ? body.description.trim() || undefined : undefined,
      sourceSystem: typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'EXITRAMP-Web',
    });
    vault.persist();
    auditLog.record({ action: 'job.created', targetType: 'job', targetId: job.id, details: { number } });
    return sendJson(res, 201, { job, entityCounts: vault.getEntityCounts() });
  }

  if (req.method === 'POST' && pathname === '/api/vault/forms') {
    const body = await readJsonBody(req);
    const name = typeof body.formTemplateName === 'string' ? body.formTemplateName.trim() : '';
    if (!name) return sendError(res, 400, 'Form template name is required');
    const jobId = typeof body.jobId === 'string' && body.jobId.trim() ? body.jobId.trim() : undefined;
    const fields = Array.isArray(body.fields)
      ? body.fields.filter((f) => f && f.label).map((f, idx) => ({
          key: String(f.key || f.label.toLowerCase().replace(/[^a-z0-9]+/g, '_') || `field_${idx}`),
          label: String(f.label),
          type: String(f.type || 'text'),
          value: f.value !== undefined ? f.value : '',
          required: Boolean(f.required),
        }))
      : [];
    const form = vault.upsertForm({
      formTemplateName: name,
      jobId,
      customerId: jobId && vault.getJob(jobId) ? vault.getJob(jobId).customerId : undefined,
      status: ['draft', 'submitted', 'approved', 'rejected'].includes(body.status) ? body.status : 'submitted',
      submittedAt: new Date().toISOString(),
      submittedBy: typeof body.submittedBy === 'string' && body.submittedBy.trim() ? body.submittedBy.trim() : 'ops@vault.local',
      sourceSystem: typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'EXITRAMP-Web',
      fields,
    });
    if (jobId) linkToJob(jobId, 'formIds', form.id);
    vault.persist();
    auditLog.record({ action: 'form.created', targetType: 'form', targetId: form.id, details: { name } });
    return sendJson(res, 201, { form, entityCounts: vault.getEntityCounts() });
  }

  if (req.method === 'POST' && pathname === '/api/vault/communications') {
    const body = await readJsonBody(req);
    const messageBody = typeof body.body === 'string' ? body.body.trim() : '';
    if (!messageBody) return sendError(res, 400, 'Message body is required');
    const jobId = typeof body.jobId === 'string' && body.jobId.trim() ? body.jobId.trim() : undefined;
    const comm = vault.upsertCommunication({
      channel: ['email', 'sms', 'phone', 'note', 'chat', 'other'].includes(body.channel) ? body.channel : 'note',
      direction: ['inbound', 'outbound', 'internal'].includes(body.direction) ? body.direction : 'outbound',
      jobId,
      customerId: jobId && vault.getJob(jobId) ? vault.getJob(jobId).customerId : undefined,
      subject: typeof body.subject === 'string' ? body.subject.trim() || undefined : undefined,
      body: messageBody,
      from: typeof body.from === 'string' ? body.from.trim() || undefined : undefined,
      to: typeof body.to === 'string' && body.to.trim() ? [body.to.trim()] : undefined,
      sentAt: new Date().toISOString(),
      status: 'sent',
      sourceSystem: typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'EXITRAMP-Web',
    });
    if (jobId) linkToJob(jobId, 'communicationIds', comm.id);
    vault.persist();
    auditLog.record({ action: 'communication.created', targetType: 'communication', targetId: comm.id, details: { channel: comm.channel } });
    return sendJson(res, 201, { communication: comm, entityCounts: vault.getEntityCounts() });
  }

  if (req.method === 'POST' && pathname === '/api/vault/media') {
    const body = await readJsonBody(req, MAX_MEDIA_JSON_BYTES);
    const filename = sanitizeFilename(body.filename || 'photo.jpg');
    const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
      return sendError(res, 400, 'Unsupported file type. Allowed: JPEG, PNG, WebP, GIF, PDF, TXT, CSV.');
    }
    const rawBase64 = typeof body.dataBase64 === 'string' ? body.dataBase64 : '';
    if (!rawBase64) return sendError(res, 400, 'File content is required');
    const stripped = rawBase64.includes(',') ? rawBase64.split(',')[1] : rawBase64;
    const buf = Buffer.from(stripped, 'base64');
    if (buf.length === 0 || buf.length > 10 * 1024 * 1024) {
      return sendError(res, 400, 'File must be between 1 byte and 10 MB');
    }

    fs.mkdirSync(VAULT_MEDIA_DIR, { recursive: true });
    let destName = filename;
    let destPath = safeResolve(VAULT_MEDIA_DIR, destName);
    if (!destPath) return sendError(res, 400, 'Invalid filename');
    if (fs.existsSync(destPath)) {
      const ext = path.extname(filename);
      const stem = path.basename(filename, ext);
      destName = `${stem}-${Date.now()}${ext}`;
      destPath = safeResolve(VAULT_MEDIA_DIR, destName);
    }
    fs.writeFileSync(destPath, buf);

    const hash = sha256Buffer(buf);
    const existingDuplicate = vault.getAllMedia().find((m) => m.checksumSha256 === hash);
    const jobId = typeof body.jobId === 'string' && body.jobId.trim() ? body.jobId.trim() : undefined;
    const mediaRecord = vault.upsertMedia({
      jobId,
      customerId: jobId && vault.getJob(jobId) ? vault.getJob(jobId).customerId : undefined,
      filename: destName,
      mimeType,
      sizeBytes: buf.length,
      checksumSha256: hash,
      packagePath: destPath,
      caption: typeof body.caption === 'string' ? body.caption.trim() || undefined : undefined,
      capturedAt: new Date().toISOString(),
      capturedBy: typeof body.capturedBy === 'string' && body.capturedBy.trim() ? body.capturedBy.trim() : 'ops@vault.local',
      sourceSystem: typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'EXITRAMP-Web',
    });
    if (jobId) linkToJob(jobId, 'mediaIds', mediaRecord.id);
    vault.persist();
    auditLog.record({
      action: 'media.uploaded',
      targetType: 'media',
      targetId: mediaRecord.id,
      details: { filename: destName, sizeBytes: buf.length, duplicateOf: existingDuplicate ? existingDuplicate.id : null },
    });
    return sendJson(res, 201, {
      media: {
        ...mediaRecord,
        hasBinary: true,
        duplicateOf: existingDuplicate ? existingDuplicate.filename : null,
        previewUrl: `/api/vault/media/${encodeURIComponent(mediaRecord.id)}/file`,
      },
      entityCounts: vault.getEntityCounts(),
    });
  }

  const mediaFileMatch = pathname.match(/^\/api\/vault\/media\/([^/]+)\/file$/);
  if (req.method === 'GET' && mediaFileMatch) {
    const id = decodeURIComponent(mediaFileMatch[1]);
    const record = vault.getMedia(id);
    if (!record || !record.packagePath) return sendError(res, 404, 'Media file not found');
    const resolved = safeResolve(VAULT_MEDIA_DIR, path.basename(record.packagePath));
    if (!resolved || !fs.existsSync(resolved)) return sendError(res, 404, 'Media file missing on disk');
    return serveFile(res, resolved, {
      contentType: record.mimeType || undefined,
      downloadName: url.searchParams.get('download') === '1' ? record.filename : undefined,
    });
  }

  const deleteMatch = pathname.match(/^\/api\/vault\/(jobs|customers|forms|media|communications)\/([^/]+)$/);
  if (req.method === 'DELETE' && deleteMatch) {
    const col = deleteMatch[1];
    const id = decodeURIComponent(deleteMatch[2]);
    let deleted = false;
    if (col === 'jobs') deleted = vault.deleteJob(id);
    else if (col === 'customers') deleted = vault.deleteCustomer(id);
    else if (col === 'forms') deleted = vault.deleteForm(id);
    else if (col === 'media') deleted = vault.deleteMedia(id);
    else if (col === 'communications') deleted = vault.deleteCommunication(id);
    if (!deleted) return sendError(res, 404, 'Record not found');
    vault.persist();
    auditLog.record({ action: `${col}.deleted`, targetType: col, targetId: id });
    return sendJson(res, 200, { deleted: true, entityCounts: vault.getEntityCounts() });
  }

  // Legacy snapshot endpoint (kept backward compatible, now creates real backup)
  if (req.method === 'POST' && pathname === '/api/vault/snapshots') {
    const body = await readJsonBody(req);
    const snap = backupEngine.createBackup(vault, {
      type: body.type || 'full',
      sourceSystem: typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'LegacyFSM-Pro',
      notes: typeof body.notes === 'string' && body.notes.trim() ? body.notes.trim() : 'Manual backup snapshot',
    });
    vault.persist();
    auditLog.record({ action: 'backup.created', targetType: 'backup', targetId: snap.id, details: { backupType: snap.backupType } });
    return sendJson(res, 201, { snapshot: snap, snapshots: vault.getSnapshots() });
  }

  // Packages
  if (req.method === 'GET' && pathname === '/api/packages') {
    return sendJson(res, 200, { packages: listPackages() });
  }
  if (req.method === 'POST' && pathname === '/api/packages') {
    const body = await readJsonBody(req);
    const sanitizedName = sanitizePackageName(body.packageName || '');
    if (sanitizedName === null) {
      return sendError(res, 400, 'Package name may only contain letters, numbers, dots, underscores, and hyphens');
    }
    const sourceSystem = typeof body.sourceSystem === 'string' && body.sourceSystem.trim() ? body.sourceSystem.trim() : 'LegacyFSM-Pro';
    const targetHint = typeof body.targetHint === 'string' && body.targetHint.trim() ? body.targetHint.trim() : 'Any modern FSM / Archive / Data Warehouse';
    const includeMedia = body.includeMedia !== false;
    const strictMedia = body.strictMedia === true;

    const content = vault.getVaultContent(sourceSystem);
    const result = packageBuilder.build(content, {
      outputDir: PACKAGES_DIR,
      sourceSystem,
      targetHint,
      includeMedia,
      strictMedia,
      packageName: sanitizedName || undefined,
    });
    vault.persist();
    const pkgName = path.basename(result.workDir);
    const files = collectFilesRecursive(result.workDir);
    const totalBytes = files.reduce((sum, f) => sum + fs.statSync(f.full).size, 0);
    auditLog.record({
      action: 'package.built',
      targetType: 'package',
      targetId: pkgName,
      details: { strictMedia, fileCount: files.length, totalBytes, missingMediaCount: result.manifest.integrityReport.missingMediaCount },
    });
    return sendJson(res, 201, { name: pkgName, fileCount: files.length, totalBytes, manifest: result.manifest });
  }

  const pkgValidateMatch = pathname.match(/^\/api\/packages\/([^/]+)\/validate$/);
  if (req.method === 'POST' && pkgValidateMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(pkgValidateMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir || !fs.existsSync(pkgDir)) return sendError(res, 404, 'Package not found');
    const report = validatePackage(pkgDir);
    auditLog.record({
      action: 'package.validated',
      targetType: 'package',
      targetId: pkgName,
      outcome: report.valid ? 'success' : 'failure',
      details: { filesChecked: report.filesChecked, corrupted: report.corruptedFiles.length },
    });
    return sendJson(res, 200, { name: pkgName, ...report });
  }

  const pkgImportMatch = pathname.match(/^\/api\/packages\/([^/]+)\/import$/);
  if (req.method === 'POST' && pkgImportMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(pkgImportMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir || !fs.existsSync(pkgDir)) return sendError(res, 404, 'Package not found');
    const body = await readJsonBody(req);
    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    try {
      const result = importPackageIntoVault({
        pkgDir,
        vault,
        backupEngine,
        mediaTargetDir: VAULT_MEDIA_DIR,
        mode,
      });
      attachLocalMediaBinaries();
      auditLog.record({
        action: 'package.imported',
        targetType: 'package',
        targetId: pkgName,
        details: { mode: result.mode, imported: result.imported, safetyBackupId: result.safetyBackupId },
      });
      return sendJson(res, 200, { name: pkgName, ...result, vault: getVaultPayload() });
    } catch (err) {
      auditLog.record({
        action: 'package.import_failed',
        targetType: 'package',
        targetId: pkgName,
        outcome: 'failure',
        details: { error: err.message },
      });
      if (err.validation) {
        return sendJson(res, 400, { error: err.message, validation: err.validation });
      }
      return sendError(res, 400, err.message);
    }
  }

  // Local Deterministic Intelligence (Read-Only)
  if (req.method === 'GET' && pathname === '/api/intelligence/search') {
    const q = url.searchParams.get('q') || '';
    const limit = Number(url.searchParams.get('limit')) || 25;
    return sendJson(res, 200, searchVault(vault.toJSON(), q, limit));
  }
  if (req.method === 'GET' && pathname === '/api/intelligence/insights') {
    const state = vault.toJSON();
    return sendJson(
      res,
      200,
      generateOperationalInsights({
        vaultState: state,
        readiness: analyzeReadiness(state),
        backups: backupEngine.listBackups(),
        backupVerify: backupEngine.verifyAll(),
        auditChain: auditLog.verifyChain(),
      })
    );
  }

  // Security Center & Scoped API Keys
  if (req.method === 'GET' && pathname === '/api/security/posture') {
    const auditChain = auditLog.verifyChain();
    const backupVerify = backupEngine.verifyAll();
    return sendJson(
      res,
      200,
      securityCenter.getPosture({
        auditChainValid: auditChain.valid,
        backupsAllValid: backupVerify.allValid,
      })
    );
  }
  if (req.method === 'GET' && pathname === '/api/security/keys') {
    return sendJson(res, 200, { keys: securityCenter.listKeys() });
  }
  if (req.method === 'POST' && pathname === '/api/security/keys') {
    const body = await readJsonBody(req);
    try {
      const created = securityCenter.createKey({ label: body.label, scopes: body.scopes });
      auditLog.record({
        action: 'security.api_key_created',
        targetType: 'api_key',
        targetId: created.metadata.id,
        details: { label: created.metadata.label, scopes: created.metadata.scopes },
      });
      return sendJson(res, 201, created);
    } catch (err) {
      return sendError(res, 400, err.message);
    }
  }
  const keyDeleteMatch = pathname.match(/^\/api\/security\/keys\/([^/]+)$/);
  if (req.method === 'DELETE' && keyDeleteMatch) {
    const id = decodeURIComponent(keyDeleteMatch[1]);
    const revoked = securityCenter.revokeKey(id);
    if (!revoked) return sendError(res, 404, 'API key not found');
    auditLog.record({
      action: 'security.api_key_revoked',
      targetType: 'api_key',
      targetId: id,
    });
    return sendJson(res, 200, { revoked: true, keys: securityCenter.listKeys() });
  }

  // Generated Master Reports (DOCX & PDF)
  if (req.method === 'GET' && pathname === '/api/reports/master.docx') {
    const docxBuf = generateDocxBuffer(buildReportData());
    auditLog.record({ action: 'report.downloaded', targetType: 'report', targetId: 'master.docx', details: { bytes: docxBuf.length } });
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Length': docxBuf.length,
      'Content-Disposition': 'attachment; filename="EXITRAMP_MASTER_REPORT.docx"',
      'Cache-Control': 'no-store',
    });
    return res.end(docxBuf);
  }
  if (req.method === 'GET' && pathname === '/api/reports/master.pdf') {
    const pdfBuf = generatePdfBuffer(buildReportData());
    auditLog.record({ action: 'report.downloaded', targetType: 'report', targetId: 'master.pdf', details: { bytes: pdfBuf.length } });
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/pdf',
      'Content-Length': pdfBuf.length,
      'Content-Disposition': 'attachment; filename="EXITRAMP_MASTER_REPORT.pdf"',
      'Cache-Control': 'no-store',
    });
    return res.end(pdfBuf);
  }

  // Schema Detection & Custom Field Mapping
  if (req.method === 'POST' && pathname === '/api/migration/detect-schema') {
    const body = await readJsonBody(req);
    if (!body || !body.data || typeof body.data !== 'object') {
      return sendError(res, 400, 'Provide a JSON object or array under "data"');
    }
    return sendJson(res, 200, detectAndSuggestMappings(body.data));
  }
  if (req.method === 'POST' && pathname === '/api/migration/transform-map') {
    const body = await readJsonBody(req);
    if (!body || !body.data || typeof body.data !== 'object') {
      return sendError(res, 400, 'Provide a JSON object or array under "data"');
    }
    const sourceSystem =
      typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
        ? body.sourceSystem.trim()
        : 'Custom-FSM';
    const mapped = applyFieldMapping(body.data, body.mappings, sourceSystem);
    const simulation = simulateImport(vault.toJSON(), sourceSystem, mapped);
    return sendJson(res, 200, { sourceSystem, mapped, simulation });
  }

  // Package Fingerprinting & Optional HMAC Signing
  const pkgSignMatch = pathname.match(/^\/api\/packages\/([^/]+)\/sign$/);
  if (req.method === 'POST' && pkgSignMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(pkgSignMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir || !fs.existsSync(pkgDir)) return sendError(res, 404, 'Package not found');
    const body = await readJsonBody(req);
    const secret = typeof body.signingSecret === 'string' && body.signingSecret.trim()
      ? body.signingSecret.trim()
      : process.env.EXITRAMP_SIGNING_SECRET;
    try {
      const sigDoc = signPackage(pkgDir, secret);
      auditLog.record({
        action: 'package.signed',
        targetType: 'package',
        targetId: pkgName,
        details: { algorithm: sigDoc.algorithm, keyConfigured: sigDoc.keyConfigured },
      });
      return sendJson(res, 200, { name: pkgName, ...sigDoc });
    } catch (err) {
      return sendError(res, 400, err.message);
    }
  }
  const pkgVerifySigMatch = pathname.match(/^\/api\/packages\/([^/]+)\/verify-signature$/);
  if (req.method === 'GET' && pkgVerifySigMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(pkgVerifySigMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir || !fs.existsSync(pkgDir)) return sendError(res, 404, 'Package not found');
    try {
      return sendJson(res, 200, { name: pkgName, ...verifyPackageSignature(pkgDir) });
    } catch (err) {
      return sendError(res, 400, err.message);
    }
  }

  // System Health & Runtime Diagnostics
  if (req.method === 'GET' && pathname === '/api/system/health') {
    const mem = process.memoryUsage();
    const auditChain = auditLog.verifyChain();
    const backupVerify = backupEngine.verifyAll();
    const analytics = computeAnalytics();
    const sched = backupScheduler.getStatus();
    const healthy = auditChain.valid && backupVerify.allValid;
    return sendJson(res, 200, {
      status: healthy ? 'healthy' : 'attention',
      checkedAt: new Date().toISOString(),
      runtime: {
        nodeVersion: process.version,
        platform: process.platform,
        uptimeSeconds: Math.round(process.uptime()),
        storageMode: IS_VERCEL ? 'ephemeral-tmp' : 'persistent-disk',
        rssBytes: mem.rss,
        heapUsedBytes: mem.heapUsed,
        heapTotalBytes: mem.heapTotal,
      },
      storage: {
        mediaBytes: analytics.totals.mediaBytes,
        backupBytes: analytics.totals.backupBytes,
        packageBytes: analytics.totals.packageBytes,
        totalBytes: analytics.totals.mediaBytes + analytics.totals.backupBytes + analytics.totals.packageBytes,
      },
      integrity: {
        auditChainValid: auditChain.valid,
        auditEvents: auditChain.totalEvents,
        backupsAllValid: backupVerify.allValid,
        backupsTotal: backupVerify.totalChecked,
        backupsFailed: backupVerify.failedCount,
      },
      scheduler: {
        enabled: sched.enabled,
        intervalMinutes: sched.intervalMinutes,
        backupType: sched.backupType,
        lastStatus: sched.lastStatus,
        lastRunAt: sched.lastRunAt,
        nextRunAt: sched.nextRunAt,
        notificationCount: sched.notifications.length,
      },
      security: {
        activeApiKeys: securityCenter.listKeys().filter((k) => k.active).length,
        signingSecretConfigured: Boolean(process.env.EXITRAMP_SIGNING_SECRET),
      },
      connectors: {
        adaptersReady: listConnectors().length,
        liveConfigured: listConnectors().filter((c) => c.credentialsConfigured).length,
      },
    });
  }

  const zipMatch = pathname.match(/^\/api\/packages\/([^/]+)\/download\.zip$/);
  if (req.method === 'GET' && zipMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(zipMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir || !fs.existsSync(pkgDir)) return sendError(res, 404, 'Package not found');
    const zipBuf = buildZipBuffer(pkgDir);
    auditLog.record({ action: 'package.downloaded', targetType: 'package', targetId: pkgName, details: { zipBytes: zipBuf.length } });
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'Content-Type': 'application/zip',
      'Content-Length': zipBuf.length,
      'Content-Disposition': `attachment; filename="${pkgName}.zip"`,
      'Cache-Control': 'no-store',
    });
    return res.end(zipBuf);
  }

  const verifyMatch = pathname.match(/^\/api\/packages\/([^/]+)\/verify$/);
  if (req.method === 'GET' && verifyMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(verifyMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir || !fs.existsSync(pkgDir)) return sendError(res, 404, 'Package not found');
    const manifestPath = path.join(pkgDir, 'manifest.json');
    if (!fs.existsSync(manifestPath)) return sendError(res, 404, 'Manifest not found');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const results = verifyPackageChecksums(pkgDir, manifest);
    const allValid = Object.values(results).every((r) => r.valid);
    return sendJson(res, 200, { name: pkgName, allValid, results });
  }

  const fileMatch = pathname.match(/^\/api\/packages\/([^/]+)\/files\/(.+)$/);
  if (req.method === 'GET' && fileMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(fileMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir) return sendError(res, 400, 'Invalid package path');
    const filePath = safeResolve(pkgDir, decodeURIComponent(fileMatch[2]));
    if (!filePath) return sendError(res, 400, 'Invalid file path');
    return serveFile(res, filePath, {
      downloadName: url.searchParams.get('download') === '1' ? path.basename(filePath) : undefined,
    });
  }

  const safePath = String(pathname || '').replace(/[^\w\-./]/g, '').slice(0, 120);
  return sendJson(res, 404, { error: 'API route not found (' + safePath + ')', path: safePath });
}

async function requestListener(req, res) {
  try {
    ensureInitialized();
    const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
    let url = new URL(req.url || '/', `${proto}://${host}`);
    if (url.pathname === '/api/index.js' || url.pathname === '/api/index') {
      const rawP = url.searchParams.get('__p');
      if (rawP && !rawP.startsWith('//') && !rawP.includes('$1') && !rawP.includes(':path')) {
        const cleanSub = rawP.replace(/^\/+/, '').replace(/^api\/+/, '');
        if (cleanSub && cleanSub !== 'index.js' && cleanSub !== 'index') {
          const nextParams = new URLSearchParams(url.searchParams);
          nextParams.delete('__p');
          const nextQs = nextParams.toString();
          const nextUrl = '/api/' + cleanSub + (nextQs ? '?' + nextQs : '');
          req.url = nextUrl;
          url = new URL(nextUrl, `${proto}://${host}`);
        }
      }
    }
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
      return await handleApi(req, res, pathname, url);
    }

    if (req.method === 'GET' && pathname === '/branding/cloud-dynasty-tokens.css') {
      return serveFile(res, path.join(BRANDING_DIR, 'cloud-dynasty-tokens.css'));
    }

    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
    }

    if (req.method === 'GET') {
      const publicTarget = safeResolve(PUBLIC_DIR, pathname.replace(/^\/+/, ''));
      if (publicTarget && fs.existsSync(publicTarget) && fs.statSync(publicTarget).isFile()) {
        return serveFile(res, publicTarget);
      }
      return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
    }

    return sendError(res, 405, 'Method not allowed');
  } catch (err) {
    if (err && err.message === 'PAYLOAD_TOO_LARGE') {
      return sendError(res, 413, 'Request payload too large');
    }
    if (err && err.message === 'INVALID_JSON') {
      return sendError(res, 400, 'Invalid JSON body');
    }
    console.error('[EXITRAMP] Server error:', err);
    return sendError(res, 500, 'Internal server error');
  }
}

const server = http.createServer(requestListener);

if (require.main === module) {
  ensureInitialized();
  server.listen(PORT, HOST, () => {
    console.log('EXITRAMP FSM DATA VAULT — Cloud Dynasty');
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

module.exports = requestListener;
module.exports.requestListener = requestListener;
module.exports.ensureInitialized = ensureInitialized;

