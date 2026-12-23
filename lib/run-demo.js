/**
 * EXITRAMP FSM DATA VAULT — End-to-End Demo
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 */

const path = require('path');
const fs = require('fs');
const { DataVault } = require('./vault');
const { MigrationPackageBuilder } = require('./migration-package');
const { createSampleDataset } = require('./sample-data');

const DEMO_DIR = path.join(process.cwd(), 'demo-output');

function log(msg, color) {
  // Simple color codes
  const colors = {
    gold: '\x1b[33m',
    blue: '\x1b[34m',
    silver: '\x1b[37m',
    violet: '\x1b[35m',
    green: '\x1b[32m',
    reset: '\x1b[0m',
    bold: '\x1b[1m',
  };
  const c = colors[color] || '';
  console.log(`${c}${msg}${colors.reset}`);
}

function main() {
  log('\n══════════════════════════════════════════════════════════════', 'gold');
  log('  EXITRAMP FSM DATA VAULT', 'gold');
  log('  Cloud Dynasty  ·  Beyond Boundaries. Beyond Time.', 'silver');
  log('══════════════════════════════════════════════════════════════\n', 'gold');

  // 1. Initialize
  log('▶  Initializing vendor-neutral Data Vault...', 'blue');
  const vault = new DataVault(path.join(DEMO_DIR, 'vault'));
  vault.initialize();
  vault.clear();

  // 2. Ingest sample (continuous backup simulation)
  log('▶  Ingesting continuous backup from legacy FSM source...', 'blue');
  const sample = createSampleDataset();
  sample.customers.forEach((c) => vault.upsertCustomer(c));
  sample.jobs.forEach((j) => vault.upsertJob(j));
  sample.forms.forEach((f) => vault.upsertForm(f));
  sample.media.forEach((m) => vault.upsertMedia(m));
  sample.communications.forEach((c) => vault.upsertCommunication(c));

  const counts = vault.getEntityCounts();
  log(
    `   Jobs: ${counts.jobs} | Customers: ${counts.customers} | Forms: ${counts.forms} | Media: ${counts.media} | Communications: ${counts.communications}`,
    'silver'
  );

  // 3. Persist
  log('▶  Persisting vault state...', 'blue');
  vault.persist();
  log(`   Vault written to ${path.join(DEMO_DIR, 'vault')}`, 'silver');

  // 4. Snapshot
  log('▶  Creating continuous backup snapshot...', 'blue');
  const snapshot = vault.createSnapshot('LegacyFSM-Pro', 'Demo continuous backup cycle');
  log(`   Snapshot ID: ${snapshot.id}`, 'silver');
  log(`   Created:     ${snapshot.createdAt}`, 'silver');

  // 5. One-click migration package
  log('▶  Generating one-click migration package...', 'blue');
  const content = vault.getVaultContent('LegacyFSM-Pro');
  const builder = new MigrationPackageBuilder();
  const packagesDir = path.join(DEMO_DIR, 'packages');
  fs.mkdirSync(packagesDir, { recursive: true });

  const result = builder.build(content, {
    outputDir: packagesDir,
    sourceSystem: 'LegacyFSM-Pro',
    targetHint: 'Any modern FSM / Archive / Data Warehouse',
    includeMedia: true,
    packageName: 'exitramp-demo-migration-package',
  });

  log(`   Package directory: ${result.workDir}`, 'silver');
  if (result.zipPath && fs.existsSync(result.zipPath)) {
    const size = fs.statSync(result.zipPath).size;
    log(`   ZIP package:       ${result.zipPath} (${(size / 1024).toFixed(1)} KB)`, 'silver');
  } else {
    log('   ZIP not created (system zip unavailable); directory package is complete.', 'silver');
  }

  log('\n──────────────────────────────────────────────────────────────', 'gold');
  log('  DEMO COMPLETE', 'gold');
  log('  Continuous backup ingested.', 'silver');
  log('  Vendor-neutral vault persisted.', 'silver');
  log('  One-click migration package generated.', 'silver');
  log('──────────────────────────────────────────────────────────────', 'gold');
  log('\n  Cloud Dynasty · EXITRAMP FSM DATA VAULT', 'violet');
  log('  Beyond Boundaries. Beyond Time.\n', 'violet');
}

main();
