/**
 * EXITRAMP FSM DATA VAULT — Security Center & Scoped API Key Registry
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Manages SHA-256 hashed scoped API keys (plaintext returned once at creation,
 * never stored on disk) and reports verified runtime security controls honestly.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALLOWED_SCOPES = new Set(['read', 'backup', 'export', 'import']);

function hashKey(plaintext) {
  return crypto.createHash('sha256').update(String(plaintext)).digest('hex');
}

class SecurityCenter {
  constructor(vaultDir) {
    this.vaultDir = vaultDir;
    this.keysFile = path.join(vaultDir, 'api-keys.json');
    this.keys = [];
  }

  load() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    if (!fs.existsSync(this.keysFile)) {
      this.keys = [];
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.keysFile, 'utf8'));
      this.keys = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.keys = [];
    }
  }

  persist() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    fs.writeFileSync(this.keysFile, JSON.stringify(this.keys, null, 2));
  }

  createKey({ label, scopes = ['read', 'export'] }) {
    const cleanLabel = String(label || '').trim();
    if (!cleanLabel) throw new Error('API key label is required');
    const cleanScopes = Array.from(
      new Set((Array.isArray(scopes) ? scopes : []).map((s) => String(s).toLowerCase()).filter((s) => ALLOWED_SCOPES.has(s)))
    );
    if (cleanScopes.length === 0) throw new Error('At least one valid scope is required (read, backup, export, import)');

    const randomSecret = crypto.randomBytes(24).toString('hex');
    const plaintextKey = `exr_live_${randomSecret}`;
    const record = {
      id: `key-${crypto.randomUUID()}`,
      label: cleanLabel,
      prefix: plaintextKey.slice(0, 15) + '…',
      keyHash: hashKey(plaintextKey),
      scopes: cleanScopes,
      createdAt: new Date().toISOString(),
      revokedAt: null,
      active: true,
    };
    this.keys.push(record);
    this.persist();

    const { keyHash, ...safeMeta } = record;
    return { apiKey: plaintextKey, metadata: safeMeta };
  }

  listKeys() {
    return this.keys
      .slice()
      .reverse()
      .map(({ keyHash, ...safeMeta }) => safeMeta);
  }

  verifyKey(plaintext, requiredScope) {
    if (!plaintext) return { valid: false, reason: 'Missing key' };
    const candidateHash = hashKey(plaintext);
    const match = this.keys.find((k) => {
      if (!k.active || k.revokedAt) return false;
      const a = Buffer.from(k.keyHash, 'hex');
      const b = Buffer.from(candidateHash, 'hex');
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    });
    if (!match) return { valid: false, reason: 'Invalid or revoked key' };
    if (requiredScope && !match.scopes.includes(requiredScope)) {
      return { valid: false, reason: `Missing required scope: ${requiredScope}` };
    }
    return { valid: true, keyId: match.id, label: match.label, scopes: match.scopes };
  }

  revokeKey(id) {
    const record = this.keys.find((k) => k.id === id);
    if (!record) return false;
    record.active = false;
    record.revokedAt = new Date().toISOString();
    this.persist();
    return true;
  }

  getPosture({ auditChainValid, backupsAllValid }) {
    const activeKeys = this.keys.filter((k) => k.active && !k.revokedAt).length;
    return {
      controls: [
        { name: 'Path confinement', status: 'enforced', detail: 'Resolved file paths stay within designated vault and package directories.' },
        { name: 'Upload type & size validation', status: 'enforced', detail: 'Allowlist of safe MIME types with sanitized filenames and 10 MB limit.' },
        { name: 'Cross-origin request guard', status: 'enforced', detail: 'Browser Origin validated against Host on state-changing API routes.' },
        { name: 'Write rate limiting', status: 'enforced', detail: 'Per-client sliding-window cap on mutation endpoints.' },
        { name: 'Spreadsheet formula neutralization', status: 'enforced', detail: 'CSV exports escape formula-leading characters.' },
        { name: 'Hashed scoped API keys', status: 'enforced', detail: `${activeKeys} active key(s) stored strictly as SHA-256 hashes.` },
        { name: 'Tamper-evident audit chain', status: auditChainValid ? 'enforced' : 'attention', detail: auditChainValid ? 'SHA-256 chain intact.' : 'Chain mismatch detected.' },
        { name: 'Snapshot integrity', status: backupsAllValid ? 'enforced' : 'attention', detail: backupsAllValid ? 'All snapshots match stored SHA-256 digests.' : 'One or more snapshots failed verification.' },
        { name: 'Multi-tenant SSO / RBAC / MFA', status: 'roadmap', detail: 'Planned for Phase 7 production cloud deployment (Firebase Auth / IdP).' },
        { name: 'Cloud KMS encryption at rest', status: 'roadmap', detail: 'Planned alongside PostgreSQL & S3/GCS object storage migration.' },
      ],
      activeKeys,
      totalKeys: this.keys.length,
    };
  }
}

module.exports = { SecurityCenter, ALLOWED_SCOPES };
