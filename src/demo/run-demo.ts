/**
 * EXITRAMP FSM DATA VAULT — End-to-End Demonstration
 * Cloud Dynasty
 */

import * as path from 'path';
import * as fs from 'fs-extra';
import chalk from 'chalk';
import { DataVault } from '../core/vault';
import { MigrationPackageBuilder } from '../core/migration-package';
import { createSampleDataset } from './sample-data';

const DEMO_DIR = path.join(process.cwd(), 'demo-output');

async function main() {
  console.log(chalk.hex('#C8A96B').bold('\n══════════════════════════════════════════════════════════════'));
  console.log(chalk.hex('#C8A96B').bold('  EXITRAMP FSM DATA VAULT'));
  console.log(chalk.hex('#D9E0E8')('  Cloud Dynasty  ·  Beyond Boundaries. Beyond Time.'));
  console.log(chalk.hex('#C8A96B').bold('══════════════════════════════════════════════════════════════\n'));

  // 1. Initialize vault
  console.log(chalk.hex('#315D91')('▶  Initializing vendor-neutral Data Vault...'));
  const vault = new DataVault(path.join(DEMO_DIR, 'vault'));
  await vault.initialize();
  vault.clear();

  // 2. Ingest sample FSM data (simulating continuous backup from a legacy system)
  console.log(chalk.hex('#315D91')('▶  Ingesting continuous backup from legacy FSM source...'));
  const sample = createSampleDataset();

  sample.customers.forEach((c) => vault.upsertCustomer(c));
  sample.jobs.forEach((j) => vault.upsertJob(j));
  sample.forms.forEach((f) => vault.upsertForm(f));
  sample.media.forEach((m) => vault.upsertMedia(m));
  sample.communications.forEach((c) => vault.upsertCommunication(c));

  const counts = vault.getEntityCounts();
  console.log(chalk.hex('#AAB7C8')(`   Jobs: ${counts.jobs} | Customers: ${counts.customers} | Forms: ${counts.forms} | Media: ${counts.media} | Communications: ${counts.communications}`));

  // 3. Persist vault state
  console.log(chalk.hex('#315D91')('▶  Persisting vault state...'));
  await vault.persist();
  console.log(chalk.hex('#AAB7C8')(`   Vault written to ${path.join(DEMO_DIR, 'vault')}`));

  // 4. Create continuous backup snapshot
  console.log(chalk.hex('#315D91')('▶  Creating continuous backup snapshot...'));
  const snapshot = vault.createSnapshot('LegacyFSM-Pro', 'Demo continuous backup cycle');
  console.log(chalk.hex('#AAB7C8')(`   Snapshot ID: ${snapshot.id}`));
  console.log(chalk.hex('#AAB7C8')(`   Created:     ${snapshot.createdAt}`));

  // 5. Generate one-click migration package
  console.log(chalk.hex('#315D91')('▶  Generating one-click migration package...'));
  const content = vault.getVaultContent('LegacyFSM-Pro');
  const builder = new MigrationPackageBuilder();
  const zipPath = await builder.build(content, {
    outputDir: path.join(DEMO_DIR, 'packages'),
    sourceSystem: 'LegacyFSM-Pro',
    targetHint: 'Any modern FSM / Archive / Data Warehouse',
    includeMedia: true,
    packageName: 'exitramp-demo-migration-package',
  });

  const stats = await fs.stat(zipPath);
  console.log(chalk.hex('#AAB7C8')(`   Package: ${zipPath}`));
  console.log(chalk.hex('#AAB7C8')(`   Size:    ${(stats.size / 1024).toFixed(1)} KB`));

  // 6. Summary
  console.log(chalk.hex('#C8A96B').bold('\n──────────────────────────────────────────────────────────────'));
  console.log(chalk.hex('#F4F3EF').bold('  DEMO COMPLETE'));
  console.log(chalk.hex('#D9E0E8')('  Continuous backup ingested.'));
  console.log(chalk.hex('#D9E0E8')('  Vendor-neutral vault persisted.'));
  console.log(chalk.hex('#D9E0E8')('  One-click migration package generated.'));
  console.log(chalk.hex('#C8A96B').bold('──────────────────────────────────────────────────────────────'));
  console.log(chalk.hex('#6550A0')('\n  Cloud Dynasty · EXITRAMP FSM DATA VAULT'));
  console.log(chalk.hex('#6550A0')('  Beyond Boundaries. Beyond Time.\n'));
}

main().catch((err) => {
  console.error(chalk.red('Demo failed:'), err);
  process.exit(1);
});
