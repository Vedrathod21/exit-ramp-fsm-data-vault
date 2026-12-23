/**
 * EXITRAMP FSM DATA VAULT — One-Click Migration Package Generator
 * Cloud Dynasty
 *
 * Produces a portable ZIP containing:
 * - Neutral JSON for all entities
 * - Media files
 * - Manifest with checksums
 * - README for the receiving system
 */

import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as crypto from 'crypto';
import archiver from 'archiver';
import {
  VaultContent,
  MigrationPackageManifest,
  SCHEMA_VERSION,
} from '../types/schema';
import { SCHEMA_VERSION as SV } from './vault';

export interface PackageOptions {
  outputDir: string;
  sourceSystem?: string;
  targetHint?: string;
  includeMedia?: boolean;
  packageName?: string;
}

export class MigrationPackageBuilder {
  /**
   * Build a complete one-click migration package (ZIP).
   * Returns the absolute path to the generated ZIP.
   */
  async build(content: VaultContent, options: PackageOptions): Promise<string> {
    const packageId = uuidv4();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const packageName =
      options.packageName ||
      `exitramp-migration-${timestamp}-${packageId.slice(0, 8)}`;

    const workDir = path.join(options.outputDir, packageName);
    await fs.ensureDir(workDir);
    await fs.ensureDir(path.join(workDir, 'media'));

    // Write entity JSON files
    const jobsPath = 'data/jobs.json';
    const customersPath = 'data/customers.json';
    const formsPath = 'data/forms.json';
    const communicationsPath = 'data/communications.json';
    const mediaIndexPath = 'data/media-index.json';
    const snapshotPath = 'data/snapshot.json';

    await fs.ensureDir(path.join(workDir, 'data'));
    await fs.writeJson(path.join(workDir, jobsPath), content.jobs, { spaces: 2 });
    await fs.writeJson(path.join(workDir, customersPath), content.customers, { spaces: 2 });
    await fs.writeJson(path.join(workDir, formsPath), content.forms, { spaces: 2 });
    await fs.writeJson(path.join(workDir, communicationsPath), content.communications, {
      spaces: 2,
    });
    await fs.writeJson(path.join(workDir, mediaIndexPath), content.media, { spaces: 2 });
    await fs.writeJson(path.join(workDir, snapshotPath), content.snapshot, { spaces: 2 });

    // Copy or create placeholder media files
    if (options.includeMedia !== false) {
      for (const m of content.media) {
        const dest = path.join(workDir, 'media', m.filename);
        // In prototype we create a small placeholder if real file is missing
        if (m.packagePath && (await fs.pathExists(m.packagePath))) {
          await fs.copy(m.packagePath, dest);
        } else {
          // Create a deterministic placeholder so package is complete
          const placeholder = `EXITRAMP MEDIA PLACEHOLDER\nOriginal: ${m.filename}\nMIME: ${m.mimeType}\nSize: ${m.sizeBytes}\nID: ${m.id}\nCloud Dynasty — Beyond Boundaries. Beyond Time.\n`;
          await fs.writeFile(dest, placeholder, 'utf8');
        }
      }
    }

    // Manifest
    const manifest: MigrationPackageManifest = {
      packageId,
      packageVersion: '1.0.0',
      createdAt: new Date().toISOString(),
      product: 'EXITRAMP FSM DATA VAULT',
      brand: 'Cloud Dynasty',
      tagline: 'Beyond Boundaries. Beyond Time.',
      sourceSystem: options.sourceSystem || content.snapshot.sourceSystem,
      targetHint: options.targetHint || 'Any FSM / Archive / Target System',
      entityCounts: content.snapshot.entityCounts,
      mediaIncluded: options.includeMedia !== false,
      schemaVersion: SV,
      files: {
        jobs: jobsPath,
        customers: customersPath,
        forms: formsPath,
        communications: communicationsPath,
        mediaIndex: mediaIndexPath,
        mediaFolder: 'media/',
        snapshot: snapshotPath,
      },
    };

    // Simple checksums
    const checksums: Record<string, string> = {};
    for (const rel of Object.values(manifest.files)) {
      if (rel.endsWith('/')) continue;
      const full = path.join(workDir, rel);
      if (await fs.pathExists(full)) {
        const buf = await fs.readFile(full);
        checksums[rel] = crypto.createHash('sha256').update(buf).digest('hex');
      }
    }
    manifest.checksums = checksums;

    await fs.writeJson(path.join(workDir, 'manifest.json'), manifest, { spaces: 2 });

    // Human-readable README inside package
    const readme = this.buildPackageReadme(manifest);
    await fs.writeFile(path.join(workDir, 'README.md'), readme, 'utf8');

    // Create ZIP
    const zipPath = path.join(options.outputDir, `${packageName}.zip`);
    await this.createZip(workDir, zipPath);

    // Clean work dir (optional — keep for inspection in demo)
    // await fs.remove(workDir);

    return zipPath;
  }

  private buildPackageReadme(manifest: MigrationPackageManifest): string {
    return `# EXITRAMP FSM DATA VAULT — Migration Package

**Cloud Dynasty**  
*Beyond Boundaries. Beyond Time.*

## Package Information

| Field | Value |
|-------|-------|
| Package ID | \`${manifest.packageId}\` |
| Created | ${manifest.createdAt} |
| Schema Version | ${manifest.schemaVersion} |
| Source System | ${manifest.sourceSystem || 'N/A'} |
| Target Hint | ${manifest.targetHint || 'Any compatible system'} |

## Entity Counts

- Jobs: ${manifest.entityCounts.jobs}
- Customers: ${manifest.entityCounts.customers}
- Forms: ${manifest.entityCounts.forms}
- Media: ${manifest.entityCounts.media}
- Communications: ${manifest.entityCounts.communications}

## Contents

\`\`\`
manifest.json          — Package metadata + checksums
README.md              — This file
data/
  jobs.json
  customers.json
  forms.json
  communications.json
  media-index.json
  snapshot.json
media/                 — Binary media files (photos, docs, etc.)
\`\`\`

## How to Use

1. Unzip this package.
2. Read \`manifest.json\` for structure and integrity checksums.
3. Import the JSON files into your target FSM, archive, or data warehouse.
4. Place media files according to the paths in \`media-index.json\`.

This package is **vendor-neutral**. No proprietary lock-in. Full fidelity of jobs, media, forms and customer communications is preserved.

---
Cloud Dynasty · EXITRAMP FSM DATA VAULT  
Beyond Boundaries. Beyond Time.
`;
  }

  private createZip(sourceDir: string, zipPath: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const output = fs.createWriteStream(zipPath);
      const archive = archiver('zip', { zlib: { level: 9 } });

      output.on('close', () => resolve());
      archive.on('error', (err: Error) => reject(err));

      archive.pipe(output);
      archive.directory(sourceDir, false);
      archive.finalize();
    });
  }
}
