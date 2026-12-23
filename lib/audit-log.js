/**
 * EXITRAMP FSM DATA VAULT — Tamper-Evident Audit Log
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Append-only SHA-256 hash-chained event log persisted to disk.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const GENESIS_HASH = '0'.repeat(64);

function computeEventHash(event) {
  const payload = JSON.stringify({
    seq: event.seq,
    id: event.id,
    timestamp: event.timestamp,
    action: event.action,
    actor: event.actor,
    targetType: event.targetType,
    targetId: event.targetId,
    outcome: event.outcome,
    details: event.details,
    prevHash: event.prevHash,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

class AuditLog {
  constructor(vaultDir) {
    this.vaultDir = vaultDir;
    this.logFile = path.join(vaultDir, 'audit-log.json');
    this.events = [];
  }

  load() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    if (!fs.existsSync(this.logFile)) {
      this.events = [];
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.logFile, 'utf8'));
      this.events = Array.isArray(parsed) ? parsed : [];
    } catch {
      this.events = [];
    }
  }

  persist() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    fs.writeFileSync(this.logFile, JSON.stringify(this.events, null, 2));
  }

  record({ action, actor = 'local-operator', targetType = 'vault', targetId = '', outcome = 'success', details = {} }) {
    const prev = this.events.length ? this.events[this.events.length - 1] : null;
    const event = {
      seq: prev ? prev.seq + 1 : 1,
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      action: String(action || 'unknown'),
      actor: String(actor),
      targetType: String(targetType),
      targetId: String(targetId || ''),
      outcome: outcome === 'failure' ? 'failure' : 'success',
      details: details && typeof details === 'object' ? details : {},
      prevHash: prev ? prev.hash : GENESIS_HASH,
    };
    event.hash = computeEventHash(event);
    this.events.push(event);
    this.persist();
    return event;
  }

  list(limit = 100) {
    const max = Math.max(1, Math.min(500, Number(limit) || 100));
    return [...this.events].reverse().slice(0, max);
  }

  verifyChain() {
    let expectedPrev = GENESIS_HASH;
    for (let i = 0; i < this.events.length; i++) {
      const ev = this.events[i];
      if (ev.seq !== i + 1) {
        return { valid: false, totalEvents: this.events.length, brokenAtSeq: ev.seq, reason: 'Sequence mismatch' };
      }
      if (ev.prevHash !== expectedPrev) {
        return { valid: false, totalEvents: this.events.length, brokenAtSeq: ev.seq, reason: 'Previous hash mismatch' };
      }
      const recomputed = computeEventHash(ev);
      if (ev.hash !== recomputed) {
        return { valid: false, totalEvents: this.events.length, brokenAtSeq: ev.seq, reason: 'Event hash mismatch' };
      }
      expectedPrev = ev.hash;
    }
    return {
      valid: true,
      totalEvents: this.events.length,
      headHash: this.events.length ? this.events[this.events.length - 1].hash : GENESIS_HASH,
    };
  }
}

module.exports = { AuditLog, GENESIS_HASH };
