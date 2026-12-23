/**
 * EXITRAMP FSM DATA VAULT — Automated Backup Scheduler & Alert Engine
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Persists backup schedule configuration, retry policy, run history, and
 * failure notifications. Uses an unref'd timer so process shutdown is clean.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALLOWED_TYPES = new Set(['full', 'incremental', 'differential']);

class BackupScheduler {
  constructor(vaultDir, { backupEngine, vault, auditLog, onAfterBackup } = {}) {
    this.vaultDir = vaultDir;
    this.scheduleFile = path.join(vaultDir, 'backup-schedule.json');
    this.backupEngine = backupEngine;
    this.vault = vault;
    this.auditLog = auditLog;
    this.onAfterBackup = onAfterBackup || null;
    this.timer = null;
    this.running = false;
    this.state = {
      enabled: false,
      intervalMinutes: 60,
      backupType: 'incremental',
      maxRetries: 2,
      sourceSystem: 'Multi-Source Vault',
      nextRunAt: null,
      lastRunAt: null,
      lastStatus: 'idle',
      lastError: null,
      consecutiveFailures: 0,
      runHistory: [],
      notifications: [],
    };
  }

  load() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    if (!fs.existsSync(this.scheduleFile)) {
      this.persist();
      return;
    }
    try {
      const parsed = JSON.parse(fs.readFileSync(this.scheduleFile, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        this.state = {
          ...this.state,
          ...parsed,
          runHistory: Array.isArray(parsed.runHistory) ? parsed.runHistory.slice(0, 50) : [],
          notifications: Array.isArray(parsed.notifications) ? parsed.notifications.slice(0, 50) : [],
        };
      }
    } catch {
      // Keep safe defaults on malformed config
    }
  }

  persist() {
    fs.mkdirSync(this.vaultDir, { recursive: true });
    fs.writeFileSync(this.scheduleFile, JSON.stringify(this.state, null, 2));
  }

  getStatus() {
    return {
      ...this.state,
      timerActive: Boolean(this.timer),
      currentlyRunning: this.running,
    };
  }

  configure(input = {}) {
    const enabled = Boolean(input.enabled);
    const intervalRaw = input.intervalMinutes !== undefined ? Number(input.intervalMinutes) : this.state.intervalMinutes;
    if (!Number.isFinite(intervalRaw) || intervalRaw < 5 || intervalRaw > 10080) {
      throw new Error('intervalMinutes must be between 5 and 10080 (7 days)');
    }
    const intervalMinutes = Math.floor(intervalRaw);

    const rawType = String(input.backupType || this.state.backupType).toLowerCase();
    const backupType = ALLOWED_TYPES.has(rawType) ? rawType : 'incremental';

    const retriesRaw = input.maxRetries !== undefined ? Number(input.maxRetries) : this.state.maxRetries;
    if (!Number.isFinite(retriesRaw) || retriesRaw < 0 || retriesRaw > 5) {
      throw new Error('maxRetries must be an integer between 0 and 5');
    }
    const maxRetries = Math.floor(retriesRaw);

    const sourceSystem =
      typeof input.sourceSystem === 'string' && input.sourceSystem.trim()
        ? input.sourceSystem.trim()
        : this.state.sourceSystem;

    this.state.enabled = enabled;
    this.state.intervalMinutes = intervalMinutes;
    this.state.backupType = backupType;
    this.state.maxRetries = maxRetries;
    this.state.sourceSystem = sourceSystem;
    this.state.nextRunAt = enabled ? new Date(Date.now() + intervalMinutes * 60 * 1000).toISOString() : null;
    this.persist();

    if (this.auditLog) {
      this.auditLog.record({
        action: 'backup.schedule_updated',
        targetType: 'backup_schedule',
        details: { enabled, intervalMinutes, backupType, maxRetries },
      });
    }

    return this.getStatus();
  }

  clearNotifications() {
    this.state.notifications = [];
    this.persist();
    return this.getStatus();
  }

  addNotification(severity, message) {
    this.state.notifications.unshift({
      id: `ntf-${crypto.randomUUID()}`,
      severity,
      message,
      createdAt: new Date().toISOString(),
    });
    if (this.state.notifications.length > 50) {
      this.state.notifications = this.state.notifications.slice(0, 50);
    }
  }

  executeRun({ trigger = 'manual', backupFn } = {}) {
    if (this.running) {
      throw new Error('A scheduled backup run is already in progress');
    }
    this.running = true;
    const runId = `run-${crypto.randomUUID()}`;
    const startedAt = new Date().toISOString();
    const maxAttempts = 1 + this.state.maxRetries;
    let attempts = 0;
    let lastErr = null;
    let createdSnap = null;

    try {
      while (attempts < maxAttempts) {
        attempts++;
        try {
          if (typeof backupFn === 'function') {
            createdSnap = backupFn(attempts);
          } else {
            createdSnap = this.backupEngine.createBackup(this.vault, {
              type: this.state.backupType,
              sourceSystem: this.state.sourceSystem,
              notes: `Scheduled (${trigger}) ${this.state.backupType} backup — attempt ${attempts}`,
            });
            this.vault.persist();
            if (typeof this.onAfterBackup === 'function') {
              this.onAfterBackup(createdSnap);
            }
          }
          lastErr = null;
          break;
        } catch (err) {
          lastErr = err;
        }
      }

      const completedAt = new Date().toISOString();
      if (!lastErr && createdSnap) {
        this.state.lastRunAt = completedAt;
        this.state.lastStatus = 'success';
        this.state.lastError = null;
        this.state.consecutiveFailures = 0;
        this.state.nextRunAt = this.state.enabled
          ? new Date(Date.now() + this.state.intervalMinutes * 60 * 1000).toISOString()
          : null;

        const record = {
          id: runId,
          trigger,
          status: 'success',
          backupType: this.state.backupType,
          attempts,
          snapshotId: createdSnap.id,
          startedAt,
          completedAt,
          error: null,
        };
        this.state.runHistory.unshift(record);
        this.state.runHistory = this.state.runHistory.slice(0, 50);
        this.persist();

        if (this.auditLog) {
          this.auditLog.record({
            action: 'backup.scheduled_succeeded',
            targetType: 'backup_schedule',
            targetId: createdSnap.id,
            details: { trigger, attempts, backupType: this.state.backupType },
          });
        }
        return { run: record, schedule: this.getStatus() };
      }

      const errMsg = lastErr ? lastErr.message : 'Unknown backup failure';
      this.state.lastRunAt = completedAt;
      this.state.lastStatus = 'failed';
      this.state.lastError = errMsg;
      this.state.consecutiveFailures++;
      // Exponential backoff (capped at 60 min) when enabled
      if (this.state.enabled) {
        const backoffMin = Math.min(60, Math.pow(2, this.state.consecutiveFailures));
        this.state.nextRunAt = new Date(Date.now() + backoffMin * 60 * 1000).toISOString();
      }
      const record = {
        id: runId,
        trigger,
        status: 'failed',
        backupType: this.state.backupType,
        attempts,
        snapshotId: null,
        startedAt,
        completedAt,
        error: errMsg,
      };
      this.state.runHistory.unshift(record);
      this.state.runHistory = this.state.runHistory.slice(0, 50);
      this.addNotification(
        'error',
        `Scheduled ${this.state.backupType} backup failed after ${attempts} attempt(s): ${errMsg}`
      );
      this.persist();

      if (this.auditLog) {
        this.auditLog.record({
          action: 'backup.scheduled_failed',
          targetType: 'backup_schedule',
          outcome: 'failure',
          details: { trigger, attempts, error: errMsg },
        });
      }
      return { run: record, schedule: this.getStatus() };
    } finally {
      this.running = false;
    }
  }

  startTimer(pollIntervalMs = 30000) {
    this.stopTimer();
    this.timer = setInterval(() => {
      if (!this.state.enabled || !this.state.nextRunAt || this.running) return;
      if (Date.now() >= new Date(this.state.nextRunAt).getTime()) {
        try {
          this.executeRun({ trigger: 'timer' });
        } catch {
          // Recorded inside executeRun
        }
      }
    }, pollIntervalMs);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  stopTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

module.exports = { BackupScheduler };
