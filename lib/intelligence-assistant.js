/**
 * EXITRAMP FSM DATA VAULT — Local Intelligence & Search Engine
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Deterministic, read-only operational intelligence layer requiring zero external
 * AI API keys. Never modifies, deletes, or migrates vault records.
 */

const fs = require('fs');

function tokenize(query) {
  return String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9@._-]+/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function scoreMatch(text, tokens) {
  if (!tokens.length) return 0;
  const hay = String(text || '').toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) {
      score += 1;
      if (hay.split(/\s+/).includes(tok)) score += 0.5;
    }
  }
  return score;
}

function searchVault(vaultState, rawQuery, limit = 25) {
  const query = String(rawQuery || '').trim();
  const tokens = tokenize(query);
  if (!tokens.length) {
    return { query, totalMatches: 0, results: [] };
  }

  const results = [];

  for (const j of vaultState.jobs || []) {
    const blob = [j.number, j.title, j.description, j.status, j.priority, j.sourceSystem, j.sourceId].join(' ');
    const score = scoreMatch(blob, tokens);
    if (score > 0) {
      results.push({
        domain: 'job',
        id: j.id,
        title: `${j.number} — ${j.title}`,
        snippet: j.description || `${j.status} · ${j.priority} priority`,
        sourceSystem: j.sourceSystem || 'Unspecified',
        score,
      });
    }
  }

  for (const c of vaultState.customers || []) {
    const blob = [c.name, c.email, c.phone, c.notes, c.sourceSystem, c.sourceId].join(' ');
    const score = scoreMatch(blob, tokens);
    if (score > 0) {
      results.push({
        domain: 'customer',
        id: c.id,
        title: c.name,
        snippet: [c.email, c.phone, c.notes].filter(Boolean).join(' · ') || 'Customer account',
        sourceSystem: c.sourceSystem || 'Unspecified',
        score,
      });
    }
  }

  for (const f of vaultState.forms || []) {
    const fieldText = (f.fields || []).map((x) => `${x.label} ${x.value}`).join(' ');
    const blob = [f.formTemplateName, f.status, f.submittedBy, fieldText, f.sourceSystem].join(' ');
    const score = scoreMatch(blob, tokens);
    if (score > 0) {
      results.push({
        domain: 'form',
        id: f.id,
        title: f.formTemplateName,
        snippet: `${f.status} · ${(f.fields || []).length} field(s) · ${f.submittedBy || 'Unknown'}`,
        sourceSystem: f.sourceSystem || 'Unspecified',
        score,
      });
    }
  }

  for (const m of vaultState.media || []) {
    const blob = [m.filename, m.caption, m.mimeType, m.capturedBy, m.sourceSystem].join(' ');
    const score = scoreMatch(blob, tokens);
    if (score > 0) {
      results.push({
        domain: 'media',
        id: m.id,
        title: m.filename,
        snippet: m.caption || `${m.mimeType} · ${m.sizeBytes} bytes`,
        sourceSystem: m.sourceSystem || 'Unspecified',
        score,
      });
    }
  }

  for (const cm of vaultState.communications || []) {
    const blob = [cm.subject, cm.body, cm.channel, cm.direction, cm.from, cm.sourceSystem].join(' ');
    const score = scoreMatch(blob, tokens);
    if (score > 0) {
      results.push({
        domain: 'communication',
        id: cm.id,
        title: cm.subject || `${cm.channel.toUpperCase()} (${cm.direction})`,
        snippet: String(cm.body || '').slice(0, 140),
        sourceSystem: cm.sourceSystem || 'Unspecified',
        score,
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return {
    query,
    totalMatches: results.length,
    results: results.slice(0, Math.max(1, Math.min(100, Number(limit) || 25))),
  };
}

function generateOperationalInsights({ vaultState, readiness, backups, backupVerify, auditChain }) {
  const insights = [];
  const anomalies = [];
  const recommendations = [];

  const jobs = vaultState.jobs || [];
  const customers = vaultState.customers || [];
  const forms = vaultState.forms || [];
  const media = vaultState.media || [];
  const comms = vaultState.communications || [];
  const customerIds = new Set(customers.map((c) => c.id));

  // Backup health explanation
  const totalBackups = (backups || []).length;
  if (totalBackups === 0) {
    anomalies.push({ severity: 'high', category: 'Backup', message: 'No verified backup snapshots exist yet.' });
    recommendations.push('Capture a full baseline backup in Backup Center before making schema or platform changes.');
  } else if (backupVerify && !backupVerify.allValid) {
    anomalies.push({
      severity: 'high',
      category: 'Backup Integrity',
      message: `${backupVerify.failedCount} snapshot(s) failed SHA-256 verification.`,
    });
    recommendations.push('Inspect failing snapshots in Backup Center and capture a fresh full backup.');
  } else {
    insights.push(
      `Backup health is intact: ${totalBackups} snapshot(s) stored and verified with matching SHA-256 checksums.`
    );
  }

  // Audit chain check
  if (auditChain && !auditChain.valid) {
    anomalies.push({
      severity: 'high',
      category: 'Audit Integrity',
      message: `Audit chain break detected at sequence #${auditChain.brokenAtSeq}.`,
    });
  } else if (auditChain) {
    insights.push(
      `Audit trail integrity verified across ${auditChain.totalEvents} hash-chained event(s).`
    );
  }

  // Referential & coverage checks
  const orphanedJobs = jobs.filter((j) => !customerIds.has(j.customerId));
  if (orphanedJobs.length > 0) {
    anomalies.push({
      severity: 'medium',
      category: 'Referential Integrity',
      message: `${orphanedJobs.length} job(s) reference missing customer records: ${orphanedJobs.map((j) => j.number).join(', ')}.`,
    });
    recommendations.push('Link orphaned jobs to existing customer accounts before exporting a final migration package.');
  }

  const jobsMissingForms = jobs.filter(
    (j) => !forms.some((f) => f.jobId === j.id) && !(j.formIds && j.formIds.length)
  );
  if (jobsMissingForms.length > 0) {
    insights.push(
      `${jobsMissingForms.length} job(s) do not yet have a checklist/form attached (${jobsMissingForms.map((j) => j.number).join(', ')}).`
    );
    recommendations.push(
      `Attach completed checklists to ${jobsMissingForms.map((j) => j.number).join(', ')} to raise migration readiness from ${readiness.score}/100.`
    );
  }

  const missingBinaries = media.filter(
    (m) => !(m.packagePath && fs.existsSync(m.packagePath) && fs.statSync(m.packagePath).isFile())
  );
  if (missingBinaries.length > 0) {
    anomalies.push({
      severity: 'medium',
      category: 'Media Binaries',
      message: `${missingBinaries.length} media record(s) have metadata only with no local binary attached.`,
    });
    recommendations.push('Upload original media files before running a strict-media migration package.');
  }

  const jobsMissingComms = jobs.filter(
    (j) => !comms.some((c) => c.jobId === j.id) && !(j.communicationIds && j.communicationIds.length)
  );
  if (jobsMissingComms.length > 0) {
    insights.push(
      `${jobsMissingComms.length} job(s) have no archived customer communication thread (${jobsMissingComms.map((j) => j.number).join(', ')}).`
    );
  }

  if (readiness && readiness.mediaDedup && readiness.mediaDedup.duplicateFiles > 0) {
    insights.push(
      `Detected ${readiness.mediaDedup.duplicateFiles} duplicate media file(s) with identical SHA-256 checksums (${readiness.mediaDedup.reclaimableBytes} bytes reclaimable).`
    );
  }

  if (readiness && readiness.duplicates && readiness.duplicates.totalDuplicates > 0) {
    anomalies.push({
      severity: 'medium',
      category: 'Duplicate Records',
      message: `${readiness.duplicates.totalDuplicates} duplicate work order number(s) or customer email(s) detected.`,
    });
    recommendations.push('Review duplicate entries before migrating to a target FSM platform.');
  }

  if (recommendations.length === 0) {
    recommendations.push('Vault is ready for strict migration packaging. Schedule regular full backups before cutover.');
  }

  return {
    generatedAt: new Date().toISOString(),
    mode: 'deterministic-local',
    readOnly: true,
    readinessScore: readiness ? readiness.score : 0,
    insights,
    anomalies,
    recommendations,
  };
}

module.exports = { searchVault, generateOperationalInsights };
