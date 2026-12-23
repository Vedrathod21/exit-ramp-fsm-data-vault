/**
 * EXITRAMP FSM DATA VAULT — Web Server Wrapper
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Lightweight zero-dependency HTTP server exposing the existing DataVault
 * and MigrationPackageBuilder modules on port 3000 (0.0.0.0).
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { DataVault, VAULT_VERSION, SCHEMA_VERSION } = require('./lib/vault');
const { MigrationPackageBuilder } = require('./lib/migration-package');
const { createSampleDataset } = require('./lib/sample-data');

const HOST = '0.0.0.0';
const PORT = Number(process.env.PORT) || 3000;
const ROOT_DIR = __dirname;
const DEMO_DIR = path.join(ROOT_DIR, 'demo-output');
const VAULT_DIR = path.join(DEMO_DIR, 'vault');
const PACKAGES_DIR = path.join(DEMO_DIR, 'packages');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const BRANDING_DIR = path.join(ROOT_DIR, 'branding');
const MAX_BODY_BYTES = 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

const vault = new DataVault(VAULT_DIR);
const packageBuilder = new MigrationPackageBuilder();

function ensureInitializedVault() {
  vault.initialize();
  fs.mkdirSync(PACKAGES_DIR, { recursive: true });
  vault.load();

  const counts = vault.getEntityCounts();
  const total =
    counts.jobs + counts.customers + counts.forms + counts.media + counts.communications;
  if (total === 0) {
    seedSampleData();
  }
}

function seedSampleData() {
  const sample = createSampleDataset();
  sample.customers.forEach((c) => vault.upsertCustomer(c));
  sample.jobs.forEach((j) => vault.upsertJob(j));
  sample.forms.forEach((f) => vault.upsertForm(f));
  sample.media.forEach((m) => vault.upsertMedia(m));
  sample.communications.forEach((c) => vault.upsertCommunication(c));
  vault.persist();
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, statusCode, message) {
  sendJson(res, statusCode, { error: message });
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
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
  if (
    resolvedTarget !== resolvedBase &&
    !resolvedTarget.startsWith(resolvedBase + path.sep)
  ) {
    return null;
  }
  return resolvedTarget;
}

function serveFile(res, filePath, options = {}) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendError(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const headers = {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
    };
    if (options.downloadName) {
      const safeName = path.basename(options.downloadName).replace(/["\r\n]/g, '_');
      headers['Content-Disposition'] = `attachment; filename="${safeName}"`;
    }
    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

function listPackages() {
  if (!fs.existsSync(PACKAGES_DIR)) return [];
  const entries = fs.readdirSync(PACKAGES_DIR, { withFileTypes: true });
  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(PACKAGES_DIR, entry.name, 'manifest.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      packages.push({
        name: entry.name,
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
    const actual = crypto.createHash('sha256').update(buf).digest('hex');
    results[rel] = { expected, actual, valid: actual === expected };
  }
  return results;
}

function sanitizePackageName(name) {
  if (typeof name !== 'string') return '';
  const trimmed = name.trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z0-9._-]+$/.test(trimmed)) return null;
  if (trimmed === '.' || trimmed === '..' || trimmed.includes('..')) return null;
  return trimmed;
}

function getVaultPayload() {
  return {
    vaultVersion: VAULT_VERSION,
    schemaVersion: SCHEMA_VERSION,
    entityCounts: vault.getEntityCounts(),
    jobs: vault.getAllJobs(),
    customers: vault.getAllCustomers(),
    forms: vault.getAllForms(),
    media: vault.getAllMedia(),
    communications: vault.getAllCommunications(),
    snapshots: vault.getSnapshots(),
  };
}

async function handleApi(req, res, pathname, url) {
  // GET /api/vault
  if (req.method === 'GET' && pathname === '/api/vault') {
    return sendJson(res, 200, getVaultPayload());
  }

  // POST /api/vault/seed
  if (req.method === 'POST' && pathname === '/api/vault/seed') {
    seedSampleData();
    return sendJson(res, 200, getVaultPayload());
  }

  // POST /api/vault/clear
  if (req.method === 'POST' && pathname === '/api/vault/clear') {
    vault.clear();
    vault.persist();
    return sendJson(res, 200, getVaultPayload());
  }

  // POST /api/vault/customers
  if (req.method === 'POST' && pathname === '/api/vault/customers') {
    const body = await readJsonBody(req);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!name) return sendError(res, 400, 'Customer name is required');
    const customer = vault.upsertCustomer({
      name,
      email: typeof body.email === 'string' ? body.email.trim() || undefined : undefined,
      phone: typeof body.phone === 'string' ? body.phone.trim() || undefined : undefined,
      sourceSystem:
        typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
          ? body.sourceSystem.trim()
          : 'EXITRAMP-Web',
      notes: typeof body.notes === 'string' ? body.notes.trim() || undefined : undefined,
    });
    vault.persist();
    return sendJson(res, 201, { customer, entityCounts: vault.getEntityCounts() });
  }

  // POST /api/vault/jobs
  if (req.method === 'POST' && pathname === '/api/vault/jobs') {
    const body = await readJsonBody(req);
    const number = typeof body.number === 'string' ? body.number.trim() : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const customerId = typeof body.customerId === 'string' ? body.customerId.trim() : '';
    if (!number || !title) return sendError(res, 400, 'Job number and title are required');
    const allowedStatuses = ['draft', 'scheduled', 'in_progress', 'completed', 'cancelled', 'on_hold'];
    const allowedPriorities = ['low', 'medium', 'high', 'urgent'];
    const status = allowedStatuses.includes(body.status) ? body.status : 'scheduled';
    const priority = allowedPriorities.includes(body.priority) ? body.priority : 'medium';

    const job = vault.upsertJob({
      number,
      title,
      status,
      priority,
      customerId: customerId || (vault.getAllCustomers()[0] && vault.getAllCustomers()[0].id) || 'unassigned',
      description:
        typeof body.description === 'string' ? body.description.trim() || undefined : undefined,
      sourceSystem:
        typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
          ? body.sourceSystem.trim()
          : 'EXITRAMP-Web',
    });
    vault.persist();
    return sendJson(res, 201, { job, entityCounts: vault.getEntityCounts() });
  }

  // POST /api/vault/snapshots
  if (req.method === 'POST' && pathname === '/api/vault/snapshots') {
    const body = await readJsonBody(req);
    const sourceSystem =
      typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
        ? body.sourceSystem.trim()
        : 'LegacyFSM-Pro';
    const notes =
      typeof body.notes === 'string' && body.notes.trim()
        ? body.notes.trim()
        : 'Manual backup snapshot';
    const snapshot = vault.createSnapshot(sourceSystem, notes);
    vault.persist();
    return sendJson(res, 201, { snapshot, snapshots: vault.getSnapshots() });
  }

  // GET /api/packages
  if (req.method === 'GET' && pathname === '/api/packages') {
    return sendJson(res, 200, { packages: listPackages() });
  }

  // POST /api/packages
  if (req.method === 'POST' && pathname === '/api/packages') {
    const body = await readJsonBody(req);
    const sanitizedName = sanitizePackageName(body.packageName || '');
    if (sanitizedName === null) {
      return sendError(
        res,
        400,
        'Package name may only contain letters, numbers, dots, underscores, and hyphens'
      );
    }
    const sourceSystem =
      typeof body.sourceSystem === 'string' && body.sourceSystem.trim()
        ? body.sourceSystem.trim()
        : 'LegacyFSM-Pro';
    const targetHint =
      typeof body.targetHint === 'string' && body.targetHint.trim()
        ? body.targetHint.trim()
        : 'Any modern FSM / Archive / Data Warehouse';
    const includeMedia = body.includeMedia !== false;

    const content = vault.getVaultContent(sourceSystem);
    const result = packageBuilder.build(content, {
      outputDir: PACKAGES_DIR,
      sourceSystem,
      targetHint,
      includeMedia,
      packageName: sanitizedName || undefined,
    });
    vault.persist();
    return sendJson(res, 201, {
      name: path.basename(result.workDir),
      manifest: result.manifest,
    });
  }

  // GET /api/packages/:name/verify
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

  // GET /api/packages/:name/files/*
  const fileMatch = pathname.match(/^\/api\/packages\/([^/]+)\/files\/(.+)$/);
  if (req.method === 'GET' && fileMatch) {
    const pkgName = sanitizePackageName(decodeURIComponent(fileMatch[1]));
    if (!pkgName) return sendError(res, 400, 'Invalid package name');
    const pkgDir = safeResolve(PACKAGES_DIR, pkgName);
    if (!pkgDir) return sendError(res, 400, 'Invalid package path');
    const relFile = decodeURIComponent(fileMatch[2]);
    const filePath = safeResolve(pkgDir, relFile);
    if (!filePath) return sendError(res, 400, 'Invalid file path');
    const download = url.searchParams.get('download') === '1';
    return serveFile(res, filePath, {
      downloadName: download ? path.basename(filePath) : undefined,
    });
  }

  return sendError(res, 404, 'API route not found');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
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
      // SPA fallback to index.html for unknown non-API GET routes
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
});

ensureInitializedVault();

server.listen(PORT, HOST, () => {
  console.log('EXITRAMP FSM DATA VAULT — Cloud Dynasty');
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
