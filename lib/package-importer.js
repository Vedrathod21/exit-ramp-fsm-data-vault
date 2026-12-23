/**
 * EXITRAMP FSM DATA VAULT — Package Importer (Round-Trip Verification)
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Validates integrity and SHA-256 checksums before importing a migration
 * package back into a DataVault, with an automatic pre-import safety backup.
 */

const fs = require('fs');
const path = require('path');
const { validatePackage } = require('./migration-intelligence');

function readJsonArray(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  return Array.isArray(parsed) ? parsed : [];
}

function importPackageIntoVault({ pkgDir, vault, backupEngine, mediaTargetDir, mode = 'merge' }) {
  const validation = validatePackage(pkgDir);
  if (!validation.valid) {
    const err = new Error(
      `Package validation failed (${validation.corruptedFiles.length} corrupted, ${validation.missingFiles.length} missing, ${validation.invalidJsonFiles.length} invalid JSON). Import aborted.`
    );
    err.validation = validation;
    throw err;
  }

  const manifest = JSON.parse(fs.readFileSync(path.join(pkgDir, 'manifest.json'), 'utf8'));
  const files = manifest.files || {};

  const safetyBackup = backupEngine
    ? backupEngine.createBackup(vault, {
        type: 'full',
        sourceSystem: 'EXITRAMP-Safety',
        notes: `Pre-import safety backup before importing package ${path.basename(pkgDir)}`,
      })
    : null;

  if (mode === 'replace') {
    vault.clear();
  }

  const imported = { customers: 0, jobs: 0, forms: 0, media: 0, communications: 0 };

  const customers = readJsonArray(path.join(pkgDir, files.customers || 'data/customers.json'));
  const jobs = readJsonArray(path.join(pkgDir, files.jobs || 'data/jobs.json'));
  const forms = readJsonArray(path.join(pkgDir, files.forms || 'data/forms.json'));
  const media = readJsonArray(path.join(pkgDir, files.mediaIndex || 'data/media-index.json'));
  const comms = readJsonArray(path.join(pkgDir, files.communications || 'data/communications.json'));

  customers.forEach((c) => {
    if (c && c.name) {
      vault.upsertCustomer(c);
      imported.customers++;
    }
  });
  jobs.forEach((j) => {
    if (j && j.number && j.title) {
      vault.upsertJob(j);
      imported.jobs++;
    }
  });
  forms.forEach((f) => {
    if (f && f.formTemplateName) {
      vault.upsertForm(f);
      imported.forms++;
    }
  });

  if (mediaTargetDir) fs.mkdirSync(mediaTargetDir, { recursive: true });
  const resolvedPkgBase = path.resolve(pkgDir);

  media.forEach((m) => {
    if (!m || !m.filename) return;
    const safeName = path.basename(m.filename);
    const srcCandidate = path.resolve(resolvedPkgBase, 'media', safeName);
    let localPath = m.packagePath || '';
    if (
      mediaTargetDir &&
      srcCandidate.startsWith(resolvedPkgBase + path.sep) &&
      fs.existsSync(srcCandidate) &&
      fs.statSync(srcCandidate).isFile()
    ) {
      const head = fs.readFileSync(srcCandidate).slice(0, 64).toString('utf8');
      if (!head.includes('EXITRAMP MEDIA PLACEHOLDER')) {
        const dest = path.join(mediaTargetDir, safeName);
        fs.copyFileSync(srcCandidate, dest);
        localPath = dest;
      }
    }
    vault.upsertMedia({ ...m, filename: safeName, packagePath: localPath });
    imported.media++;
  });

  comms.forEach((c) => {
    if (c && c.body) {
      vault.upsertCommunication(c);
      imported.communications++;
    }
  });

  vault.persist();

  return {
    packageId: manifest.packageId,
    mode: mode === 'replace' ? 'replace' : 'merge',
    imported,
    safetyBackupId: safetyBackup ? safetyBackup.id : null,
    validation,
  };
}

module.exports = { importPackageIntoVault };
