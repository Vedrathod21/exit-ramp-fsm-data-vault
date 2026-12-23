/**
 * EXITRAMP FSM DATA VAULT — Migration Intelligence Engine
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Schema detection, duplicate detection, measurable migration readiness scoring,
 * dry-run simulation, and migration package integrity/corruption validation.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function computeMediaDedup(mediaList) {
  const groups = new Map();
  for (const m of mediaList || []) {
    if (!m.checksumSha256) continue;
    const list = groups.get(m.checksumSha256) || [];
    list.push(m);
    groups.set(m.checksumSha256, list);
  }
  const duplicateGroups = [];
  let duplicateFiles = 0;
  let reclaimableBytes = 0;
  for (const [checksum, items] of groups.entries()) {
    if (items.length > 1) {
      duplicateGroups.push({
        checksumSha256: checksum,
        count: items.length,
        files: items.map((i) => ({ id: i.id, filename: i.filename, sizeBytes: i.sizeBytes || 0 })),
      });
      duplicateFiles += items.length - 1;
      for (let i = 1; i < items.length; i++) {
        reclaimableBytes += Number(items[i].sizeBytes) || 0;
      }
    }
  }
  return {
    uniqueHashes: groups.size,
    duplicateGroups,
    duplicateFiles,
    reclaimableBytes,
  };
}

function findDuplicateRecords(vaultState) {
  const jobNumbers = new Map();
  for (const j of vaultState.jobs || []) {
    const key = String(j.number || '').trim().toLowerCase();
    if (!key) continue;
    jobNumbers.set(key, (jobNumbers.get(key) || 0) + 1);
  }
  const duplicateJobs = Array.from(jobNumbers.entries())
    .filter(([, count]) => count > 1)
    .map(([number, count]) => ({ field: 'number', value: number, count }));

  const custEmails = new Map();
  for (const c of vaultState.customers || []) {
    const key = String(c.email || '').trim().toLowerCase();
    if (!key) continue;
    custEmails.set(key, (custEmails.get(key) || 0) + 1);
  }
  const duplicateCustomers = Array.from(custEmails.entries())
    .filter(([, count]) => count > 1)
    .map(([email, count]) => ({ field: 'email', value: email, count }));

  return {
    jobs: duplicateJobs,
    customers: duplicateCustomers,
    totalDuplicates: duplicateJobs.length + duplicateCustomers.length,
  };
}

function analyzeReadiness(vaultState) {
  const jobs = vaultState.jobs || [];
  const customers = vaultState.customers || [];
  const forms = vaultState.forms || [];
  const media = vaultState.media || [];
  const comms = vaultState.communications || [];

  const customerIds = new Set(customers.map((c) => c.id));
  const validCustomerLinks = jobs.filter((j) => customerIds.has(j.customerId)).length;
  const jobsWithForms = jobs.filter(
    (j) => forms.some((f) => f.jobId === j.id) || (j.formIds && j.formIds.length > 0)
  ).length;
  const jobsWithMedia = jobs.filter(
    (j) => media.some((m) => m.jobId === j.id) || (j.mediaIds && j.mediaIds.length > 0)
  ).length;
  const mediaWithBinary = media.filter(
    (m) => m.packagePath && fs.existsSync(m.packagePath) && fs.statSync(m.packagePath).isFile()
  ).length;
  const mediaWithChecksum = media.filter((m) => Boolean(m.checksumSha256)).length;
  const duplicates = findDuplicateRecords(vaultState);

  const ratio = (num, den) => (den > 0 ? num / den : 1);

  const factors = [
    {
      key: 'customer_links',
      label: 'Customer referential integrity',
      weight: 20,
      numerator: validCustomerLinks,
      denominator: jobs.length,
      points: Math.round(ratio(validCustomerLinks, jobs.length) * 20),
    },
    {
      key: 'form_coverage',
      label: 'Jobs with structured forms',
      weight: 20,
      numerator: jobsWithForms,
      denominator: jobs.length,
      points: Math.round(ratio(jobsWithForms, jobs.length) * 20),
    },
    {
      key: 'media_binaries',
      label: 'Media records with original binaries',
      weight: 20,
      numerator: mediaWithBinary,
      denominator: media.length,
      points: Math.round(ratio(mediaWithBinary, media.length) * 20),
    },
    {
      key: 'media_checksums',
      label: 'Media records with SHA-256 digests',
      weight: 20,
      numerator: mediaWithChecksum,
      denominator: media.length,
      points: Math.round(ratio(mediaWithChecksum, media.length) * 20),
    },
    {
      key: 'duplicate_hygiene',
      label: 'Zero duplicate job numbers or emails',
      weight: 20,
      numerator: duplicates.totalDuplicates === 0 ? 1 : 0,
      denominator: 1,
      points: Math.max(0, 20 - duplicates.totalDuplicates * 5),
    },
  ];

  const totalRecords = jobs.length + customers.length + forms.length + media.length + comms.length;
  const score = totalRecords === 0 ? 0 : factors.reduce((sum, f) => sum + f.points, 0);

  return {
    score,
    maxScore: 100,
    totalRecords,
    factors,
    duplicates,
    mediaDedup: computeMediaDedup(media),
    calculatedAt: new Date().toISOString(),
  };
}

function detectSchema(payload) {
  const data = payload && typeof payload === 'object' ? payload : {};
  const collections = {};
  for (const key of ['customers', 'jobs', 'forms', 'media', 'communications', 'clients', 'accounts', 'workOrders', 'checklists', 'photos', 'attachments', 'messages', 'notes']) {
    if (Array.isArray(data[key])) {
      const sampleKeys = data[key][0] && typeof data[key][0] === 'object' ? Object.keys(data[key][0]) : [];
      collections[key] = { count: data[key].length, sampleFields: sampleKeys };
    }
  }
  return {
    isArrayRoot: Array.isArray(data),
    detectedCollections: collections,
    totalIncomingRecords: Array.isArray(data)
      ? data.length
      : Object.values(collections).reduce((sum, c) => sum + c.count, 0),
  };
}

function simulateImport(vaultState, sourceSystem, normalizedPayload) {
  const existingJobNums = new Set((vaultState.jobs || []).map((j) => String(j.number || '').toLowerCase()));
  const existingJobSourceIds = new Set(
    (vaultState.jobs || []).filter((j) => j.sourceId).map((j) => `${j.sourceSystem}:${j.sourceId}`)
  );
  const existingCustEmails = new Set(
    (vaultState.customers || []).filter((c) => c.email).map((c) => String(c.email).toLowerCase())
  );
  const existingCustIds = new Set(
    (vaultState.customers || []).filter((c) => c.sourceId).map((c) => `${c.sourceSystem}:${c.sourceId}`)
  );

  const incoming = normalizedPayload || {};
  const plan = {
    sourceSystem,
    schema: detectSchema(incoming),
    wouldCreate: { customers: 0, jobs: 0, forms: 0, media: 0, communications: 0 },
    duplicatesDetected: [],
    warnings: [],
  };

  for (const c of incoming.customers || []) {
    const key = `${sourceSystem}:${c.sourceId}`;
    if ((c.sourceId && existingCustIds.has(key)) || (c.email && existingCustEmails.has(String(c.email).toLowerCase()))) {
      plan.duplicatesDetected.push({ entity: 'customer', identifier: c.email || c.name, reason: 'Matches existing email or source ID' });
    } else {
      plan.wouldCreate.customers++;
    }
  }

  for (const j of incoming.jobs || []) {
    const key = `${sourceSystem}:${j.sourceId}`;
    if ((j.sourceId && existingJobSourceIds.has(key)) || existingJobNums.has(String(j.number || '').toLowerCase())) {
      plan.duplicatesDetected.push({ entity: 'job', identifier: j.number, reason: 'Matches existing work order number or source ID' });
    } else {
      plan.wouldCreate.jobs++;
    }
  }

  plan.wouldCreate.forms = (incoming.forms || []).length;
  plan.wouldCreate.media = (incoming.media || []).length;
  plan.wouldCreate.communications = (incoming.communications || []).length;

  for (const m of incoming.media || []) {
    if (!m.packagePath) {
      plan.warnings.push(`Media record "${m.filename}" has no binary attached yet; attach before strict export.`);
    }
  }

  const totalIncoming =
    (incoming.customers || []).length +
    (incoming.jobs || []).length +
    (incoming.forms || []).length +
    (incoming.media || []).length +
    (incoming.communications || []).length;
  plan.totalIncoming = totalIncoming;
  plan.conflictCount = plan.duplicatesDetected.length;
  plan.readyToImport = totalIncoming > 0;
  return plan;
}

function validatePackage(pkgDir) {
  const report = {
    valid: true,
    checkedAt: new Date().toISOString(),
    manifestFound: false,
    filesChecked: 0,
    corruptedFiles: [],
    missingFiles: [],
    invalidJsonFiles: [],
    placeholderMedia: [],
    missingMediaReported: [],
  };

  const manifestPath = path.join(pkgDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    report.valid = false;
    report.missingFiles.push('manifest.json');
    return report;
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    report.manifestFound = true;
  } catch {
    report.valid = false;
    report.invalidJsonFiles.push('manifest.json');
    return report;
  }

  if (manifest.integrityReport && Array.isArray(manifest.integrityReport.missingMedia)) {
    report.missingMediaReported = manifest.integrityReport.missingMedia;
  }

  const resolvedBase = path.resolve(pkgDir);
  const checksums = manifest.checksums || {};
  for (const [rel, expectedHash] of Object.entries(checksums)) {
    const target = path.resolve(resolvedBase, rel);
    if (!target.startsWith(resolvedBase + path.sep)) {
      report.valid = false;
      report.corruptedFiles.push({ file: rel, reason: 'Path outside package boundary' });
      continue;
    }
    if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
      report.valid = false;
      report.missingFiles.push(rel);
      continue;
    }
    const buf = fs.readFileSync(target);
    report.filesChecked++;
    const actualHash = sha256Buffer(buf);
    if (actualHash !== expectedHash) {
      report.valid = false;
      report.corruptedFiles.push({ file: rel, expected: expectedHash, actual: actualHash });
    }
    if (rel.endsWith('.json')) {
      try {
        JSON.parse(buf.toString('utf8'));
      } catch {
        report.valid = false;
        report.invalidJsonFiles.push(rel);
      }
    }
    if (rel.startsWith('media/') && buf.slice(0, 64).toString('utf8').includes('EXITRAMP MEDIA PLACEHOLDER')) {
      report.placeholderMedia.push(rel);
    }
  }

  return report;
}

module.exports = {
  computeMediaDedup,
  findDuplicateRecords,
  analyzeReadiness,
  detectSchema,
  simulateImport,
  validatePackage,
};
