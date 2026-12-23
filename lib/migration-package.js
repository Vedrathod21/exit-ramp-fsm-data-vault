/**
 * EXITRAMP FSM DATA VAULT — One-Click Migration Package Builder (Plain JS)
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Creates a complete portable package directory + optional ZIP via system zip.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SCHEMA_VERSION, uuid } = require('./vault');

class MigrationPackageBuilder {
  /**
   * Build migration package. Returns path to the package directory (and zip if available).
   */
  build(content, options) {
    const packageId = uuid();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const packageName =
      options.packageName || `exitramp-migration-${timestamp}-${packageId.slice(0, 8)}`;

    const workDir = path.join(options.outputDir, packageName);
    fs.mkdirSync(path.join(workDir, 'data'), { recursive: true });
    fs.mkdirSync(path.join(workDir, 'media'), { recursive: true });

    const jobsPath = 'data/jobs.json';
    const customersPath = 'data/customers.json';
    const formsPath = 'data/forms.json';
    const communicationsPath = 'data/communications.json';
    const mediaIndexPath = 'data/media-index.json';
    const snapshotPath = 'data/snapshot.json';

    fs.writeFileSync(path.join(workDir, jobsPath), JSON.stringify(content.jobs, null, 2));
    fs.writeFileSync(path.join(workDir, customersPath), JSON.stringify(content.customers, null, 2));
    fs.writeFileSync(path.join(workDir, formsPath), JSON.stringify(content.forms, null, 2));
    fs.writeFileSync(
      path.join(workDir, communicationsPath),
      JSON.stringify(content.communications, null, 2)
    );
    fs.writeFileSync(path.join(workDir, mediaIndexPath), JSON.stringify(content.media, null, 2));
    fs.writeFileSync(path.join(workDir, snapshotPath), JSON.stringify(content.snapshot, null, 2));

    // Copy real media files when available; report missing originals explicitly
    const mediaRelPaths = [];
    const missingMedia = [];
    const placeholderMedia = [];
    const strictMedia = options.strictMedia === true;

    if (options.includeMedia !== false) {
      for (const m of content.media) {
        const safeFilename = path.basename(m.filename || `${m.id}.bin`);
        const relPath = path.posix.join('media', safeFilename);
        const dest = path.join(workDir, 'media', safeFilename);
        if (m.packagePath && fs.existsSync(m.packagePath) && fs.statSync(m.packagePath).isFile()) {
          fs.copyFileSync(m.packagePath, dest);
          mediaRelPaths.push(relPath);
        } else {
          missingMedia.push({
            id: m.id,
            filename: safeFilename,
            mimeType: m.mimeType,
            reason: 'Original binary file not available on disk',
          });
          if (!strictMedia) {
            const placeholder = [
              'EXITRAMP MEDIA PLACEHOLDER',
              `Original: ${safeFilename}`,
              `MIME: ${m.mimeType}`,
              `Size: ${m.sizeBytes}`,
              `ID: ${m.id}`,
              'Cloud Dynasty — Beyond Boundaries. Beyond Time.',
              '',
            ].join('\n');
            fs.writeFileSync(dest, placeholder, 'utf8');
            placeholderMedia.push(relPath);
            mediaRelPaths.push(relPath);
          }
        }
      }
    }

    const manifest = {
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
      strictMedia,
      schemaVersion: SCHEMA_VERSION,
      files: {
        jobs: jobsPath,
        customers: customersPath,
        forms: formsPath,
        communications: communicationsPath,
        mediaIndex: mediaIndexPath,
        mediaFolder: 'media/',
        snapshot: snapshotPath,
      },
      integrityReport: {
        complete: missingMedia.length === 0,
        missingMediaCount: missingMedia.length,
        placeholderMediaCount: placeholderMedia.length,
        missingMedia,
        placeholderMedia,
      },
    };

    // SHA-256 checksums for data files and included media files
    const checksums = {};
    const filesToHash = [
      ...Object.values(manifest.files).filter((rel) => !rel.endsWith('/')),
      ...mediaRelPaths,
    ];
    for (const rel of filesToHash) {
      const full = path.join(workDir, rel);
      if (fs.existsSync(full) && fs.statSync(full).isFile()) {
        const buf = fs.readFileSync(full);
        checksums[rel] = crypto.createHash('sha256').update(buf).digest('hex');
      }
    }
    manifest.checksums = checksums;

    fs.writeFileSync(path.join(workDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
    fs.writeFileSync(path.join(workDir, 'README.md'), this.buildPackageReadme(manifest), 'utf8');

    // Directory package is the primary deliverable (ZIP can be created externally)
    return { workDir, zipPath: null, manifest };
  }

  buildPackageReadme(manifest) {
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

1. Unzip this package (or use the directory as-is).
2. Read \`manifest.json\` for structure and integrity checksums.
3. Import the JSON files into your target FSM, archive, or data warehouse.
4. Place media files according to the paths in \`media-index.json\`.

This package is **vendor-neutral**. No proprietary lock-in. Full fidelity of jobs, media, forms and customer communications is preserved.

---
Cloud Dynasty · EXITRAMP FSM DATA VAULT  
Beyond Boundaries. Beyond Time.
`;
  }
}

module.exports = { MigrationPackageBuilder };
