/**
 * EXITRAMP CLI — Generate migration package from existing vault
 * Cloud Dynasty
 */

import * as path from 'path';
import { Command } from 'commander';
import chalk from 'chalk';
import { DataVault } from '../core/vault';
import { MigrationPackageBuilder } from '../core/migration-package';

const program = new Command();

program
  .name('exitramp-package')
  .description('EXITRAMP FSM DATA VAULT — One-click migration package generator')
  .option('-v, --vault <path>', 'Path to vault data directory', './vault-data')
  .option('-o, --output <path>', 'Output directory for package', './packages')
  .option('-s, --source <name>', 'Source system name', 'EXITRAMP')
  .option('-t, --target <hint>', 'Target system hint', 'Any compatible system')
  .action(async (opts) => {
    console.log(chalk.hex('#C8A96B')('EXITRAMP FSM DATA VAULT — Package Generator'));
    console.log(chalk.hex('#D9E0E8')('Cloud Dynasty · Beyond Boundaries. Beyond Time.\n'));

    const vault = new DataVault(opts.vault);
    await vault.load();

    const counts = vault.getEntityCounts();
    if (counts.jobs + counts.customers + counts.forms + counts.media + counts.communications === 0) {
      console.log(chalk.yellow('Vault is empty. Run the demo first or ingest data.'));
      process.exit(1);
    }

    console.log(chalk.hex('#AAB7C8')(`Loaded vault: ${JSON.stringify(counts)}`));

    const content = vault.getVaultContent(opts.source);
    const builder = new MigrationPackageBuilder();
    const zipPath = await builder.build(content, {
      outputDir: opts.output,
      sourceSystem: opts.source,
      targetHint: opts.target,
      includeMedia: true,
    });

    console.log(chalk.green(`\nMigration package created:\n  ${zipPath}`));
  });

program.parse(process.argv);
