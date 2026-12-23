/**
 * EXITRAMP FSM DATA VAULT — Enterprise Verification Suite
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { DataVault } = require('./vault');
const { MigrationPackageBuilder } = require('./migration-package');
const { createSampleDataset } = require('./sample-data');
const { AuditLog } = require('./audit-log');
const { BackupEngine } = require('./backup-engine');
const { listConnectors, getConnector } = require('./connectors');
const {
  computeMediaDedup,
  analyzeReadiness,
  simulateImport,
  validatePackage,
} = require('./migration-intelligence');
const { importPackageIntoVault } = require('./package-importer');
const { searchVault, generateOperationalInsights } = require('./intelligence-assistant');
const { SecurityCenter } = require('./security-center');
const { generateDocxBuffer, generatePdfBuffer } = require('./report-generator');
const { BackupScheduler } = require('./backup-scheduler');
const { detectAndSuggestMappings, applyFieldMapping } = require('./field-mapper');
const { signPackage, verifyPackageSignature } = require('./package-signer');

const TEST_DIR = path.join(__dirname, '../enterprise-test-output');
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    ${err.message}`);
    failed++;
  }
}

if (fs.existsSync(TEST_DIR)) fs.rmSync(TEST_DIR, { recursive: true, force: true });
fs.mkdirSync(TEST_DIR, { recursive: true });

console.log('\nEXITRAMP FSM DATA VAULT — Enterprise Test Suite\n');

const vaultDir = path.join(TEST_DIR, 'vault');
const vault = new DataVault(vaultDir);
vault.initialize();
const sample = createSampleDataset();
sample.customers.forEach((c) => vault.upsertCustomer(c));
sample.jobs.forEach((j) => vault.upsertJob(j));
sample.forms.forEach((f) => vault.upsertForm(f));
sample.media.forEach((m) => vault.upsertMedia(m));
sample.communications.forEach((c) => vault.upsertCommunication(c));

console.log('BackupEngine — Full, Incremental, Differential & Restore');
const backupEngine = new BackupEngine(vaultDir);
backupEngine.load();
let fullSnap;
let incrSnap;

test('creates full baseline backup with SHA-256 digest', () => {
  fullSnap = backupEngine.createBackup(vault, { type: 'full', sourceSystem: 'LegacyFSM-Pro', notes: 'Baseline' });
  assert.strictEqual(fullSnap.backupType, 'full');
  assert.strictEqual(fullSnap.changes.added, 9);
  assert.ok(/^[0-9a-f]{64}$/.test(fullSnap.checksumSha256));
  assert.strictEqual(backupEngine.verify(fullSnap.id).valid, true);
});

test('detects incremental changes accurately', () => {
  vault.upsertJob({
    id: 'job-extra-1',
    number: 'WO-99901',
    title: 'Added job',
    status: 'scheduled',
    priority: 'high',
    customerId: sample.customers[0].id,
  });
  incrSnap = backupEngine.createBackup(vault, { type: 'incremental', sourceSystem: 'LegacyFSM-Pro', notes: 'After add' });
  assert.strictEqual(incrSnap.baseSnapshotId, fullSnap.id);
  assert.strictEqual(incrSnap.changes.added, 1);
  assert.strictEqual(incrSnap.changes.totalChanged, 1);
});

test('detects differential changes against last full backup', () => {
  vault.upsertJob({
    id: 'job-extra-2',
    number: 'WO-99902',
    title: 'Second added job',
    status: 'draft',
    priority: 'low',
    customerId: sample.customers[0].id,
  });
  const diffSnap = backupEngine.createBackup(vault, { type: 'differential', sourceSystem: 'LegacyFSM-Pro', notes: 'Diff test' });
  assert.strictEqual(diffSnap.baseSnapshotId, fullSnap.id);
  assert.strictEqual(diffSnap.changes.added, 2);
});

test('restores point-in-time snapshot and captures pre-restore safety backup', () => {
  const beforeCount = backupEngine.listBackups().length;
  const result = backupEngine.restore(vault, fullSnap.id);
  assert.strictEqual(result.restoredSnapshotId, fullSnap.id);
  assert.ok(result.safetySnapshotId);
  assert.strictEqual(vault.getAllJobs().length, 2);
  assert.strictEqual(backupEngine.listBackups().length, beforeCount + 1);
});

test('enforces retention policy and blocks path traversal snapshot IDs', () => {
  assert.strictEqual(backupEngine.safeSnapshotPath('../vault'), null);
  const res = backupEngine.setRetentionPolicy({ maxSnapshots: 2 });
  assert.strictEqual(res.policy.maxSnapshots, 2);
  assert.ok(backupEngine.listBackups().length <= 2);
});

console.log('\nAuditLog — Tamper-Evident Hash Chain');
test('records events and detects tampering', () => {
  const log = new AuditLog(vaultDir);
  log.load();
  log.record({ action: 'backup.created', targetType: 'backup', targetId: 's1' });
  log.record({ action: 'package.built', targetType: 'package', targetId: 'p1' });
  assert.strictEqual(log.verifyChain().valid, true);
  // Tamper in-memory
  log.events[0].action = 'tampered';
  assert.strictEqual(log.verifyChain().valid, false);
});

console.log('\nUniversal FSM Connector SDK');
test('lists 8 adapters honestly with credentialsConfigured=false and normalizes payloads', () => {
  const list = listConnectors();
  assert.strictEqual(list.length, 8);
  assert.ok(list.every((c) => c.credentialsConfigured === false));
  const jobber = getConnector('jobber');
  const norm = jobber.normalize({
    clients: [{ id: 'C1', companyName: 'Acme HVAC', primaryEmail: 'a@acme.example' }],
    workOrders: [{ id: 'J1', jobNumber: 'JB-1', title: 'Tune-up', clientId: 'C1' }],
    photos: [{ id: 'P1', name: 'coil.jpg', jobId: 'J1' }],
  });
  assert.strictEqual(norm.customers[0].name, 'Acme HVAC');
  assert.strictEqual(norm.jobs[0].number, 'JB-1');
  assert.strictEqual(norm.media[0].filename, 'coil.jpg');
});

console.log('\nMigration Intelligence & Strict Packaging');
test('computes duplicate media savings and transparent readiness score', () => {
  const dedup = computeMediaDedup([
    { id: '1', filename: 'a.jpg', sizeBytes: 1000, checksumSha256: 'abc' },
    { id: '2', filename: 'b.jpg', sizeBytes: 1000, checksumSha256: 'abc' },
    { id: '3', filename: 'c.jpg', sizeBytes: 500, checksumSha256: 'xyz' },
  ]);
  assert.strictEqual(dedup.duplicateFiles, 1);
  assert.strictEqual(dedup.reclaimableBytes, 1000);

  const readiness = analyzeReadiness(vault.toJSON());
  assert.strictEqual(readiness.maxScore, 100);
  assert.strictEqual(readiness.factors.length, 5);
  assert.ok(readiness.score >= 0 && readiness.score <= 100);
});

test('simulates import without mutating vault and flags duplicate job numbers', () => {
  const beforeJobs = vault.getAllJobs().length;
  const plan = simulateImport(vault.toJSON(), 'LegacyFSM-Pro', {
    jobs: [{ number: 'WO-77821', title: 'Duplicate test' }, { number: 'WO-NEW-1', title: 'New job' }],
    customers: [],
    forms: [],
    media: [{ filename: 'missing.jpg', packagePath: '' }],
    communications: [],
  });
  assert.strictEqual(vault.getAllJobs().length, beforeJobs);
  assert.strictEqual(plan.conflictCount, 1);
  assert.strictEqual(plan.wouldCreate.jobs, 1);
  assert.strictEqual(plan.warnings.length, 1);
});

test('strictMedia reports missing originals without creating placeholders and validatePackage catches corruption', () => {
  const builder = new MigrationPackageBuilder();
  const outDir = path.join(TEST_DIR, 'packages');
  fs.mkdirSync(outDir, { recursive: true });
  const content = vault.getVaultContent('LegacyFSM-Pro');
  const strictResult = builder.build(content, {
    outputDir: outDir,
    packageName: 'strict-pkg',
    includeMedia: true,
    strictMedia: true,
  });
  assert.strictEqual(strictResult.manifest.integrityReport.complete, false);
  assert.strictEqual(strictResult.manifest.integrityReport.missingMediaCount, 2);
  assert.strictEqual(strictResult.manifest.integrityReport.placeholderMediaCount, 0);

  const validReport = validatePackage(strictResult.workDir);
  assert.strictEqual(validReport.valid, true);
  assert.strictEqual(validReport.placeholderMedia.length, 0);

  // Corrupt a JSON file and verify validation catches it
  fs.writeFileSync(path.join(strictResult.workDir, 'data/jobs.json'), '{corrupt');
  const badReport = validatePackage(strictResult.workDir);
  assert.strictEqual(badReport.valid, false);
  assert.ok(badReport.corruptedFiles.length >= 1);
});

console.log('\nPackage Importer — Round-Trip Integrity');
test('imports valid package with pre-import safety backup and rejects corrupted package before mutating vault', () => {
  const builder = new MigrationPackageBuilder();
  const outDir = path.join(TEST_DIR, 'import-packages');
  fs.mkdirSync(outDir, { recursive: true });

  const sourceVaultDir = path.join(TEST_DIR, 'source-vault');
  const sourceVault = new DataVault(sourceVaultDir);
  sourceVault.initialize();
  const srcSample = createSampleDataset();
  srcSample.customers.forEach((c) => sourceVault.upsertCustomer(c));
  srcSample.jobs.forEach((j) => sourceVault.upsertJob(j));
  srcSample.forms.forEach((f) => sourceVault.upsertForm(f));
  srcSample.media.forEach((m) => sourceVault.upsertMedia(m));
  srcSample.communications.forEach((c) => sourceVault.upsertCommunication(c));

  const pkg = builder.build(sourceVault.getVaultContent('LegacyFSM-Pro'), {
    outputDir: outDir,
    packageName: 'roundtrip-pkg',
    includeMedia: true,
    strictMedia: false,
  });

  const targetVaultDir = path.join(TEST_DIR, 'target-vault');
  const targetVault = new DataVault(targetVaultDir);
  targetVault.initialize();
  const targetBackup = new BackupEngine(targetVaultDir);
  targetBackup.load();

  const res = importPackageIntoVault({
    pkgDir: pkg.workDir,
    vault: targetVault,
    backupEngine: targetBackup,
    mediaTargetDir: path.join(targetVaultDir, 'media'),
    mode: 'merge',
  });
  assert.ok(res.safetyBackupId);
  assert.strictEqual(res.imported.jobs, 2);
  assert.strictEqual(targetVault.getAllJobs().length, 2);
  assert.strictEqual(targetBackup.listBackups().length, 1);

  // Corrupt package and verify rejection leaves targetVault untouched
  fs.writeFileSync(path.join(pkg.workDir, 'data/customers.json'), 'INVALID{');
  let threw = false;
  try {
    importPackageIntoVault({
      pkgDir: pkg.workDir,
      vault: targetVault,
      backupEngine: targetBackup,
      mode: 'replace',
    });
  } catch (err) {
    threw = Boolean(err.validation && err.validation.valid === false);
  }
  assert.strictEqual(threw, true);
  assert.strictEqual(targetVault.getAllJobs().length, 2);
});

console.log('\nLocal Intelligence Assistant — Read-Only Search & Insights');
test('searches across vault domains and generates read-only operational insights', () => {
  const res = searchVault(vault.toJSON(), 'WO-77821');
  assert.ok(res.totalMatches >= 1);
  assert.strictEqual(res.results[0].domain, 'job');

  const insights = generateOperationalInsights({
    vaultState: vault.toJSON(),
    readiness: analyzeReadiness(vault.toJSON()),
    backups: backupEngine.listBackups(),
    backupVerify: backupEngine.verifyAll(),
    auditChain: { valid: true, totalEvents: 2 },
  });
  assert.strictEqual(insights.readOnly, true);
  assert.strictEqual(insights.mode, 'deterministic-local');
  assert.ok(Array.isArray(insights.insights) && insights.insights.length >= 1);
  assert.ok(Array.isArray(insights.recommendations) && insights.recommendations.length >= 1);
});

console.log('\nSecurity Center — Hashed Scoped API Keys');
test('stores only SHA-256 key hash, enforces scopes with timing-safe verification, and revokes cleanly', () => {
  const secDir = path.join(TEST_DIR, 'sec-vault');
  const sec = new SecurityCenter(secDir);
  sec.load();

  const created = sec.createKey({ label: 'CI Export Bot', scopes: ['read', 'export'] });
  assert.ok(created.apiKey.startsWith('exr_live_'));
  const diskText = fs.readFileSync(path.join(secDir, 'api-keys.json'), 'utf8');
  assert.ok(!diskText.includes(created.apiKey), 'Plaintext key must never be stored on disk');

  assert.strictEqual(sec.verifyKey(created.apiKey, 'read').valid, true);
  assert.strictEqual(sec.verifyKey(created.apiKey, 'export').valid, true);
  assert.strictEqual(sec.verifyKey(created.apiKey, 'import').valid, false);
  assert.strictEqual(sec.verifyKey('exr_live_wrong', 'read').valid, false);

  assert.strictEqual(sec.revokeKey(created.metadata.id), true);
  assert.strictEqual(sec.verifyKey(created.apiKey, 'read').valid, false);

  const posture = sec.getPosture({ auditChainValid: true, backupsAllValid: true });
  assert.ok(posture.controls.length >= 8);
});

console.log('\nReport Generator — Zero-Dependency DOCX & PDF 1.4');
test('produces valid OOXML DOCX (ZIP magic) and PDF 1.4 (header + %%EOF trailer) buffers', () => {
  const reportData = {
    schemaVersion: '2024.12.exitramp.1',
    generatedAt: new Date().toISOString(),
    entityCounts: vault.getEntityCounts(),
    readiness: analyzeReadiness(vault.toJSON()),
    analytics: {
      totals: { mediaBytes: 1024, backups: 2, backupBytes: 4096, packages: 1 },
      integrity: { backupsAllValid: true },
    },
    auditChain: { valid: true, totalEvents: 5 },
    connectors: listConnectors(),
  };

  const docx = generateDocxBuffer(reportData);
  assert.ok(docx.length > 500);
  assert.strictEqual(docx[0], 0x50); // P
  assert.strictEqual(docx[1], 0x4b); // K
  assert.strictEqual(docx[2], 0x03);
  assert.strictEqual(docx[3], 0x04);
  assert.ok(docx.toString('utf8').includes('word/document.xml'));

  const pdf = generatePdfBuffer(reportData);
  const pdfText = pdf.toString('utf8');
  assert.ok(pdfText.startsWith('%PDF-1.4\n'));
  assert.ok(pdfText.trimEnd().endsWith('%%EOF'));
  assert.ok(pdfText.includes('EXITRAMP FSM DATA VAULT'));
});

console.log('\nBackup Scheduler — Intervals, Retries & Failure Alerts');
test('persists schedule config, retries failed runs, logs notifications, and runs cleanly on success', () => {
  const schedDir = path.join(TEST_DIR, 'sched-vault');
  const sVault = new DataVault(schedDir);
  sVault.initialize();
  const sBackup = new BackupEngine(schedDir);
  sBackup.load();
  const sAudit = new AuditLog(schedDir);
  sAudit.load();
  const sched = new BackupScheduler(schedDir, { backupEngine: sBackup, vault: sVault, auditLog: sAudit });
  sched.load();

  const cfg = sched.configure({ enabled: true, intervalMinutes: 30, backupType: 'full', maxRetries: 2 });
  assert.strictEqual(cfg.enabled, true);
  assert.strictEqual(cfg.intervalMinutes, 30);
  assert.ok(cfg.nextRunAt);

  // Forced failure tests retry loop and notification queue
  const failRes = sched.executeRun({
    trigger: 'test',
    backupFn: () => { throw new Error('Simulated disk busy'); },
  });
  assert.strictEqual(failRes.run.status, 'failed');
  assert.strictEqual(failRes.run.attempts, 3); // 1 initial + 2 retries
  assert.strictEqual(failRes.schedule.consecutiveFailures, 1);
  assert.strictEqual(failRes.schedule.notifications.length, 1);

  // Subsequent success resets consecutiveFailures
  const okRes = sched.executeRun({ trigger: 'manual' });
  assert.strictEqual(okRes.run.status, 'success');
  assert.strictEqual(okRes.schedule.consecutiveFailures, 0);
  assert.strictEqual(sBackup.listBackups().length, 1);

  sched.clearNotifications();
  assert.strictEqual(sched.getStatus().notifications.length, 0);
});

console.log('\nField Mapper — Auto Schema Detection & Custom Transform');
test('detects vendor export aliases and applies custom user-approved field mappings', () => {
  const vendorPayload = {
    clients: [{ external_id: 'V-1', company_name: 'Apex Cooling', primary_email: 'ops@apex.example' }],
    work_orders: [{ wo_number: 'APX-10', job_title: 'Chiller Repair', client_id: 'V-1', custom_note: 'Priority rooftop' }],
  };
  const detected = detectAndSuggestMappings(vendorPayload);
  assert.strictEqual(detected.totalCollections, 2);
  const jobCol = detected.collections.find((c) => c.entity === 'jobs');
  assert.strictEqual(jobCol.suggestedMap.wo_number, 'number');
  assert.strictEqual(jobCol.suggestedMap.job_title, 'title');

  const transformed = applyFieldMapping(vendorPayload, {
    customers: { external_id: 'sourceId', company_name: 'name', primary_email: 'email' },
    jobs: { wo_number: 'number', job_title: 'title', client_id: 'customerId', custom_note: 'description' },
  }, 'ApexFSM');
  assert.strictEqual(transformed.customers[0].name, 'Apex Cooling');
  assert.strictEqual(transformed.jobs[0].number, 'APX-10');
  assert.strictEqual(transformed.jobs[0].description, 'Priority rooftop');
});

console.log('\nPackage Signer — Deterministic Fingerprint & HMAC Verification');
test('signs package with SHA-256 fingerprint and HMAC-SHA256 and detects tampering', () => {
  const builder = new MigrationPackageBuilder();
  const sigOut = path.join(TEST_DIR, 'sig-packages');
  fs.mkdirSync(sigOut, { recursive: true });
  const pkg = builder.build(vault.getVaultContent('LegacyFSM-Pro'), {
    outputDir: sigOut,
    packageName: 'signed-pkg',
    includeMedia: false,
  });

  // Unsigned fingerprint mode
  const fpSig = signPackage(pkg.workDir, '');
  assert.strictEqual(fpSig.algorithm, 'SHA-256-FINGERPRINT');
  assert.strictEqual(verifyPackageSignature(pkg.workDir, '').valid, true);

  // HMAC mode with runtime secret (never hardcoded in production)
  const testSecret = 'test-runtime-signing-value';
  const hmacSig = signPackage(pkg.workDir, testSecret);
  assert.strictEqual(hmacSig.algorithm, 'HMAC-SHA256');
  assert.strictEqual(verifyPackageSignature(pkg.workDir, testSecret).valid, true);
  assert.strictEqual(verifyPackageSignature(pkg.workDir, 'wrong-value').valid, false);

  // Tamper manifest checksum and verify failure
  const mPath = path.join(pkg.workDir, 'manifest.json');
  const m = JSON.parse(fs.readFileSync(mPath, 'utf8'));
  m.sourceSystem = 'TamperedSource';
  fs.writeFileSync(mPath, JSON.stringify(m, null, 2));
  assert.strictEqual(verifyPackageSignature(pkg.workDir, testSecret).valid, false);
});

// Cleanup
fs.rmSync(TEST_DIR, { recursive: true, force: true });

console.log('\n────────────────────────────────────────');
console.log(`  Passed: ${passed}`);
console.log(`  Failed: ${failed}`);
console.log('────────────────────────────────────────');
process.exit(failed > 0 ? 1 : 0);
