/**
 * EXITRAMP FSM DATA VAULT — Intelligent Backup Engine
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Supports full, incremental, and differential backups with SHA-256 change
 * detection, retention policies, integrity verification, and point-in-time restore.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BACKUP_TYPES = new Set(['full', 'incremental', 'differential']);

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function stableHashEntity(entity) {
  const keys = Object.keys(entity || {}).sort();
  const normalized = {};
  for (const k of keys) {
    normalized[k] = entity[k];
  }
  return sha256(JSON.stringify(normalized));
}

function buildHashIndex(state) {
  const index = {};
  for (const col of ['jobs', 'customers', 'forms', 'media', 'communications']) {
    const items = Array.isArray(state[col]) ? state[col] : [];
    for (const item of items) {
      if (item && item.id) {
        index[`${col}:${item.id}`] = stableHashEntity(item);
      }
    }
  }
  return index;
}

function diffHashIndex(prevIndex, currIndex) {
  let added = 0;
  let modified = 0;
  let removed = 0;
  for (const [key, hash] of Object.entries(currIndex)) {
    if (!(key in prevIndex)) added++;
    else if (prevIndex[key] !== hash) modified++;
  }
  for (const key of Object.keys(prevIndex)) {
    if (!(key in currIndex)) removed++;
  }
  return { added, modified, removed, totalChanged: added + modified + removed };
}

class BackupEngine {
  constructor(vaultDir) {
    this.vaultDir = vaultDir;
    this.snapshotsDir = path.join(vaultDir, 'snapshots');
    this.indexFile = path.join(vaultDir, 'backup-index.json');
    this.policyFile = path.join(vaultDir, 'backup-policy.json');
    this.entries = [];
    this.policy = { maxSnapshots: 25 };
  }

  load() {
    fs.mkdirSync(this.snapshotsDir, { recursive: true });
    if (fs.existsSync(this.indexFile)) {
      try {
        const data = JSON.parse(fs.readFileSync(this.indexFile, 'utf8'));
        this.entries = Array.isArray(data) ? data : [];
      } catch {
        this.entries = [];
      }
    }
    if (fs.existsSync(this.policyFile)) {
      try {
        const p = JSON.parse(fs.readFileSync(this.policyFile, 'utf8'));
        if (p && Number.isFinite(Number(p.maxSnapshots)) && Number(p.maxSnapshots) >= 2) {
          this.policy.maxSnapshots = Math.min(200, Math.floor(Number(p.maxSnapshots)));
        }
      } catch {
        // Keep default policy
      }
    }
  }

  saveIndex() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    fs.writeFileSync(this.indexFile, JSON.stringify(this.entries, null, 2));
  }

  setRetentionPolicy({ maxSnapshots }) {
    const num = Math.floor(Number(maxSnapshots));
    if (!Number.isFinite(num) || num < 2 || num > 200) {
      throw new Error('maxSnapshots must be an integer between 2 and 200');
    }
    this.policy.maxSnapshots = num;
    fs.mkdirSync(this.vaultDir, { recursive: true });
    fs.writeFileSync(this.policyFile, JSON.stringify(this.policy, null, 2));
    const pruned = this.enforceRetention();
    return { policy: { ...this.policy }, prunedCount: pruned };
  }

  getPolicy() {
    return { ...this.policy };
  }

  safeSnapshotPath(id) {
    if (!/^[a-zA-Z0-9._-]+$/.test(String(id || ''))) return null;
    const base = path.resolve(this.snapshotsDir);
    const target = path.resolve(base, `${id}.json`);
    if (!target.startsWith(base + path.sep)) return null;
    return target;
  }

  createBackup(vault, options = {}) {
    fs.mkdirSync(this.snapshotsDir, { recursive: true });
    const rawType = String(options.type || 'full').toLowerCase();
    const backupType = BACKUP_TYPES.has(rawType) ? rawType : 'full';
    const sourceSystem = String(options.sourceSystem || 'Multi-Source Vault').trim();
    const notes = String(options.notes || `${backupType} backup`).trim();

    const state = vault.toJSON();
    const currHashes = buildHashIndex(state);
    const entityCounts = vault.getEntityCounts();

    let baseEntry = null;
    if (backupType === 'incremental' && this.entries.length > 0) {
      baseEntry = this.entries[this.entries.length - 1];
    } else if (backupType === 'differential') {
      for (let i = this.entries.length - 1; i >= 0; i--) {
        if (this.entries[i].backupType === 'full') {
          baseEntry = this.entries[i];
          break;
        }
      }
    }

    const prevHashes = baseEntry && baseEntry.hashIndex ? baseEntry.hashIndex : {};
    const changes = baseEntry
      ? diffHashIndex(prevHashes, currHashes)
      : {
          added: Object.keys(currHashes).length,
          modified: 0,
          removed: 0,
          totalChanged: Object.keys(currHashes).length,
        };

    const id = `snap-${crypto.randomUUID()}`;
    const createdAt = new Date().toISOString();
    const snapshotRecord = {
      id,
      createdAt,
      backupType,
      sourceSystem,
      notes,
      baseSnapshotId: baseEntry ? baseEntry.id : null,
      entityCounts,
      changes,
      state,
    };

    const serialized = JSON.stringify(snapshotRecord, null, 2);
    const checksumSha256 = sha256(serialized);
    const targetPath = this.safeSnapshotPath(id);
    fs.writeFileSync(targetPath, serialized, 'utf8');

    const entry = {
      id,
      createdAt,
      backupType,
      sourceSystem,
      notes,
      baseSnapshotId: baseEntry ? baseEntry.id : null,
      entityCounts,
      changes,
      sizeBytes: Buffer.byteLength(serialized, 'utf8'),
      checksumSha256,
      hashIndex: currHashes,
    };

    this.entries.push(entry);
    vault.createSnapshot(sourceSystem, `[${backupType.toUpperCase()}] ${notes}`);
    this.enforceRetention();
    this.saveIndex();

    const { hashIndex, ...publicEntry } = entry;
    return publicEntry;
  }

  enforceRetention() {
    let pruned = 0;
    while (this.entries.length > this.policy.maxSnapshots) {
      const oldest = this.entries.shift();
      const target = oldest ? this.safeSnapshotPath(oldest.id) : null;
      if (target && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
      pruned++;
    }
    if (pruned > 0) this.saveIndex();
    return pruned;
  }

  listBackups() {
    return [...this.entries]
      .reverse()
      .map(({ hashIndex, ...publicEntry }) => publicEntry);
  }

  verify(id) {
    const entry = this.entries.find((e) => e.id === id);
    if (!entry) return { found: false, valid: false, reason: 'Snapshot not found in index' };
    const target = this.safeSnapshotPath(id);
    if (!target || !fs.existsSync(target)) {
      return { found: false, valid: false, id, reason: 'Snapshot file missing on disk' };
    }
    const raw = fs.readFileSync(target, 'utf8');
    const actual = sha256(raw);
    const valid = actual === entry.checksumSha256;
    return {
      found: true,
      valid,
      id,
      expectedChecksum: entry.checksumSha256,
      actualChecksum: actual,
      reason: valid ? 'Checksum verified' : 'Snapshot file checksum mismatch',
    };
  }

  verifyAll() {
    const results = this.entries.map((e) => this.verify(e.id));
    return {
      allValid: results.every((r) => r.valid),
      totalChecked: results.length,
      failedCount: results.filter((r) => !r.valid).length,
      results,
    };
  }

  restore(vault, id) {
    const check = this.verify(id);
    if (!check.found || !check.valid) {
      throw new Error(check.reason || 'Backup verification failed — restore aborted');
    }
    const target = this.safeSnapshotPath(id);
    const record = JSON.parse(fs.readFileSync(target, 'utf8'));

    // Capture a safety snapshot before overwriting current vault state
    const safetyBackup = this.createBackup(vault, {
      type: 'full',
      sourceSystem: 'EXITRAMP-Safety',
      notes: `Pre-restore safety backup before restoring ${id}`,
    });

    vault.fromJSON(record.state);
    vault.persist();

    return {
      restoredSnapshotId: id,
      restoredFromCreatedAt: record.createdAt,
      safetySnapshotId: safetyBackup.id,
      entityCounts: vault.getEntityCounts(),
    };
  }
}

module.exports = { BackupEngine, buildHashIndex, diffHashIndex };
