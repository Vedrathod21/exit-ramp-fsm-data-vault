/**
 * EXITRAMP FSM DATA VAULT — Test Suite (Plain Node assert)
 * Cloud Dynasty
 */

const path = require('path');
const fs = require('fs');
const assert = require('assert');
const { DataVault, VAULT_VERSION } = require('./vault');
const { MigrationPackageBuilder } = require('./migration-package');
const { createSampleDataset } = require('./sample-data');

const TEST_DIR = path.join(__dirname, '../test-output');
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.log(`  ✗ ${name}`);
    console.log(`    ${e.message}`);
    failed++;
  }
}

function asyncTest(name, fn) {
  // For sync compatibility we treat as sync
  test(name, fn);
}

console.log('\nEXITRAMP FSM DATA VAULT — Test Suite');
console.log('Cloud Dynasty · Beyond Boundaries. Beyond Time.\n');

// Cleanup
if (fs.existsSync(TEST_DIR)) {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
}

const vault = new DataVault(path.join(TEST_DIR, 'vault'));
vault.initialize();

console.log('DataVault — Continuous Backup');
test('should upsert and retrieve a job', () => {
  vault.clear();
  const job = vault.upsertJob({
    id: 'job-1',
    number: 'WO-001',
    title: 'Test Job',
    status: 'scheduled',
    priority: 'medium',
    customerId: 'cust-1',
  });
  assert.strictEqual(job.id, 'job-1');
  assert.strictEqual(job.type, 'job');
  assert.strictEqual(job.vaultVersion, VAULT_VERSION);
  assert.deepStrictEqual(vault.getJob('job-1'), job);
  assert.strictEqual(vault.getAllJobs().length, 1);
});

test('should upsert customer, form, media, communication', () => {
  vault.clear();
  vault.upsertCustomer({ id: 'c1', name: 'Test Customer' });
  vault.upsertForm({ id: 'f1', formTemplateName: 'Checklist', status: 'draft', fields: [] });
  vault.upsertMedia({
    id: 'm1',
    filename: 'photo.jpg',
    mimeType: 'image/jpeg',
    sizeBytes: 1024,
    packagePath: '',
  });
  vault.upsertCommunication({
    id: 'comm1',
    channel: 'email',
    direction: 'outbound',
    body: 'Hello',
    sentAt: new Date().toISOString(),
  });
  const counts = vault.getEntityCounts();
  assert.deepStrictEqual(counts, {
    jobs: 0,
    customers: 1,
    forms: 1,
    media: 1,
    communications: 1,
  });
});

test('should create snapshot with correct entity counts', () => {
  vault.clear();
  vault.upsertJob({
    id: 'j1',
    number: 'WO-1',
    title: 'T',
    status: 'draft',
    priority: 'low',
    customerId: 'c1',
  });
  const snap = vault.createSnapshot('TestSystem', 'Unit test');
  assert.strictEqual(snap.sourceSystem, 'TestSystem');
  assert.strictEqual(snap.entityCounts.jobs, 1);
  assert.strictEqual(snap.notes, 'Unit test');
  assert.strictEqual(vault.getSnapshots().length, 1);
});

test('should persist and load vault state', () => {
  vault.clear();
  vault.upsertCustomer({ id: 'persist-c1', name: 'Persisted Customer' });
  vault.persist();

  const vault2 = new DataVault(path.join(TEST_DIR, 'vault'));
  vault2.load();
  assert.strictEqual(vault2.getAllCustomers().length, 1);
  assert.strictEqual(vault2.getCustomer('persist-c1').name, 'Persisted Customer');
});

console.log('\nMigrationPackageBuilder — One-Click Packages');
test('should generate a valid migration package', () => {
  vault.clear();
  const sample = createSampleDataset();
  sample.customers.forEach((c) => vault.upsertCustomer(c));
  sample.jobs.forEach((j) => vault.upsertJob(j));
  sample.forms.forEach((f) => vault.upsertForm(f));
  sample.media.forEach((m) => vault.upsertMedia(m));
  sample.communications.forEach((c) => vault.upsertCommunication(c));

  const content = vault.getVaultContent('LegacyFSM-Pro');
  const builder = new MigrationPackageBuilder();
  const packagesDir = path.join(TEST_DIR, 'packages');
  fs.mkdirSync(packagesDir, { recursive: true });

  const result = builder.build(content, {
    outputDir: packagesDir,
    sourceSystem: 'LegacyFSM-Pro',
    targetHint: 'Test Target',
    includeMedia: true,
    packageName: 'test-migration-package',
  });

  assert.ok(fs.existsSync(result.workDir));
  assert.ok(fs.existsSync(path.join(result.workDir, 'manifest.json')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'README.md')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'data/jobs.json')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'data/customers.json')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'data/forms.json')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'data/communications.json')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'data/media-index.json')));
  assert.ok(fs.existsSync(path.join(result.workDir, 'data/snapshot.json')));

  const manifest = JSON.parse(fs.readFileSync(path.join(result.workDir, 'manifest.json'), 'utf8'));
  assert.strictEqual(manifest.product, 'EXITRAMP FSM DATA VAULT');
  assert.strictEqual(manifest.brand, 'Cloud Dynasty');
  assert.strictEqual(manifest.tagline, 'Beyond Boundaries. Beyond Time.');
  assert.strictEqual(manifest.entityCounts.jobs, 2);
  assert.strictEqual(manifest.entityCounts.customers, 2);
  assert.strictEqual(manifest.entityCounts.forms, 1);
  assert.strictEqual(manifest.entityCounts.media, 2);
  assert.strictEqual(manifest.entityCounts.communications, 2);
  assert.ok(manifest.checksums);
  assert.ok(Object.keys(manifest.checksums).length > 0);
});

console.log('\nSample Data Integrity');
test('sample dataset should contain linked entities', () => {
  const sample = createSampleDataset();
  assert.ok(sample.jobs.length > 0);
  assert.ok(sample.customers.length > 0);
  const job = sample.jobs[0];
  const customer = sample.customers.find((c) => c.id === job.customerId);
  assert.ok(customer);
  if (job.formIds && job.formIds.length > 0) {
    const form = sample.forms.find((f) => f.id === job.formIds[0]);
    assert.ok(form);
    assert.strictEqual(form.jobId, job.id);
  }
});

// Summary
console.log('\n────────────────────────────────────────');
console.log(`  Passed: ${passed}`);
console.log(`  Failed: ${failed}`);
console.log('────────────────────────────────────────');
if (failed > 0) {
  console.log('TESTS FAILED\n');
  process.exit(1);
} else {
  console.log('ALL TESTS PASSED\n');
  console.log('Cloud Dynasty · EXITRAMP FSM DATA VAULT');
  console.log('Beyond Boundaries. Beyond Time.\n');
  process.exit(0);
}
