/**
 * EXITRAMP FSM DATA VAULT — Core Vault Engine (Plain JS)
 * Cloud Dynasty
 *
 * Vendor-neutral continuous backup for FSM jobs, media, forms, communications.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VAULT_VERSION = '1.0.0';
const SCHEMA_VERSION = '2024.12.exitramp.1';

function uuid() {
  return crypto.randomUUID();
}

class DataVault {
  constructor(basePath = './vault-data') {
    this.basePath = basePath;
    this.jobs = new Map();
    this.customers = new Map();
    this.forms = new Map();
    this.media = new Map();
    this.communications = new Map();
    this.snapshots = [];
  }

  ensureDir(dir) {
    fs.mkdirSync(dir, { recursive: true });
  }

  initialize() {
    this.ensureDir(this.basePath);
    this.ensureDir(path.join(this.basePath, 'media'));
    this.ensureDir(path.join(this.basePath, 'snapshots'));
  }

  upsertJob(job) {
    const now = new Date().toISOString();
    const full = {
      ...job,
      type: 'job',
      vaultVersion: VAULT_VERSION,
      createdAt: job.createdAt || now,
      updatedAt: now,
      id: job.id || uuid(),
    };
    this.jobs.set(full.id, full);
    return full;
  }

  upsertCustomer(customer) {
    const now = new Date().toISOString();
    const full = {
      ...customer,
      type: 'customer',
      vaultVersion: VAULT_VERSION,
      createdAt: customer.createdAt || now,
      updatedAt: now,
      id: customer.id || uuid(),
    };
    this.customers.set(full.id, full);
    return full;
  }

  upsertForm(form) {
    const now = new Date().toISOString();
    const full = {
      ...form,
      type: 'form',
      vaultVersion: VAULT_VERSION,
      createdAt: form.createdAt || now,
      updatedAt: now,
      id: form.id || uuid(),
    };
    this.forms.set(full.id, full);
    return full;
  }

  upsertMedia(media) {
    const now = new Date().toISOString();
    const full = {
      ...media,
      type: 'media',
      vaultVersion: VAULT_VERSION,
      createdAt: media.createdAt || now,
      updatedAt: now,
      id: media.id || uuid(),
    };
    this.media.set(full.id, full);
    return full;
  }

  upsertCommunication(comm) {
    const now = new Date().toISOString();
    const full = {
      ...comm,
      type: 'communication',
      vaultVersion: VAULT_VERSION,
      createdAt: comm.createdAt || now,
      updatedAt: now,
      id: comm.id || uuid(),
    };
    this.communications.set(full.id, full);
    return full;
  }

  getJob(id) { return this.jobs.get(id); }
  getAllJobs() { return Array.from(this.jobs.values()); }
  getCustomer(id) { return this.customers.get(id); }
  getAllCustomers() { return Array.from(this.customers.values()); }
  getForm(id) { return this.forms.get(id); }
  getAllForms() { return Array.from(this.forms.values()); }
  getMedia(id) { return this.media.get(id); }
  getAllMedia() { return Array.from(this.media.values()); }
  getCommunication(id) { return this.communications.get(id); }
  getAllCommunications() { return Array.from(this.communications.values()); }

  deleteJob(id) { return this.jobs.delete(id); }
  deleteCustomer(id) { return this.customers.delete(id); }
  deleteForm(id) { return this.forms.delete(id); }
  deleteMedia(id) { return this.media.delete(id); }
  deleteCommunication(id) { return this.communications.delete(id); }

  getEntityCounts() {
    return {
      jobs: this.jobs.size,
      customers: this.customers.size,
      forms: this.forms.size,
      media: this.media.size,
      communications: this.communications.size,
    };
  }

  createSnapshot(sourceSystem, notes) {
    const snapshot = {
      id: uuid(),
      createdAt: new Date().toISOString(),
      sourceSystem,
      entityCounts: this.getEntityCounts(),
      notes,
    };
    this.snapshots.push(snapshot);
    return snapshot;
  }

  getSnapshots() { return [...this.snapshots]; }

  getVaultContent(sourceSystem = 'EXITRAMP') {
    const snapshot = this.createSnapshot(sourceSystem, 'Full vault content for migration package');
    return {
      snapshot,
      jobs: this.getAllJobs(),
      customers: this.getAllCustomers(),
      forms: this.getAllForms(),
      media: this.getAllMedia(),
      communications: this.getAllCommunications(),
    };
  }

  persist() {
    this.initialize();
    const data = {
      jobs: this.getAllJobs(),
      customers: this.getAllCustomers(),
      forms: this.getAllForms(),
      media: this.getAllMedia(),
      communications: this.getAllCommunications(),
      snapshots: this.snapshots,
    };
    fs.writeFileSync(path.join(this.basePath, 'vault.json'), JSON.stringify(data, null, 2));
  }

  load() {
    const file = path.join(this.basePath, 'vault.json');
    if (!fs.existsSync(file)) return;
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    (data.jobs || []).forEach((j) => this.jobs.set(j.id, j));
    (data.customers || []).forEach((c) => this.customers.set(c.id, c));
    (data.forms || []).forEach((f) => this.forms.set(f.id, f));
    (data.media || []).forEach((m) => this.media.set(m.id, m));
    (data.communications || []).forEach((c) => this.communications.set(c.id, c));
    this.snapshots = data.snapshots || [];
  }

  toJSON() {
    return {
      jobs: this.getAllJobs(),
      customers: this.getAllCustomers(),
      forms: this.getAllForms(),
      media: this.getAllMedia(),
      communications: this.getAllCommunications(),
      snapshots: this.getSnapshots(),
    };
  }

  fromJSON(data) {
    if (!data || typeof data !== 'object') {
      throw new Error('Invalid vault state payload');
    }
    this.jobs.clear();
    this.customers.clear();
    this.forms.clear();
    this.media.clear();
    this.communications.clear();
    (data.jobs || []).forEach((j) => this.jobs.set(j.id, j));
    (data.customers || []).forEach((c) => this.customers.set(c.id, c));
    (data.forms || []).forEach((f) => this.forms.set(f.id, f));
    (data.media || []).forEach((m) => this.media.set(m.id, m));
    (data.communications || []).forEach((c) => this.communications.set(c.id, c));
    if (Array.isArray(data.snapshots)) {
      this.snapshots = [...data.snapshots];
    }
  }

  clear() {
    this.jobs.clear();
    this.customers.clear();
    this.forms.clear();
    this.media.clear();
    this.communications.clear();
    this.snapshots = [];
  }
}

module.exports = { DataVault, VAULT_VERSION, SCHEMA_VERSION, uuid };
