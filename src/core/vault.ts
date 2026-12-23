/**
 * EXITRAMP FSM DATA VAULT — Core Vault Engine
 * Cloud Dynasty
 */

import { v4 as uuidv4 } from 'uuid';
import * as fs from 'fs-extra';
import * as path from 'path';
import {
  Job,
  Customer,
  FormInstance,
  MediaAsset,
  Communication,
  BackupSnapshot,
  VaultContent,
  UUID,
} from '../types/schema';

const VAULT_VERSION = '1.0.0';
const SCHEMA_VERSION = '2024.12.exitramp.1';

export class DataVault {
  private jobs: Map<UUID, Job> = new Map();
  private customers: Map<UUID, Customer> = new Map();
  private forms: Map<UUID, FormInstance> = new Map();
  private media: Map<UUID, MediaAsset> = new Map();
  private communications: Map<UUID, Communication> = new Map();
  private snapshots: BackupSnapshot[] = [];
  private basePath: string;

  constructor(basePath: string = './vault-data') {
    this.basePath = basePath;
  }

  /** Ensure vault storage directories exist */
  async initialize(): Promise<void> {
    await fs.ensureDir(this.basePath);
    await fs.ensureDir(path.join(this.basePath, 'media'));
    await fs.ensureDir(path.join(this.basePath, 'snapshots'));
  }

  // ─── Ingest (Continuous Backup) ───────────────────────────────────────────

  upsertJob(job: Omit<Job, 'type' | 'vaultVersion'> & { type?: 'job' }): Job {
    const now = new Date().toISOString();
    const full: Job = {
      ...job,
      type: 'job',
      vaultVersion: VAULT_VERSION,
      createdAt: job.createdAt || now,
      updatedAt: now,
      id: job.id || uuidv4(),
    };
    this.jobs.set(full.id, full);
    return full;
  }

  upsertCustomer(customer: Omit<Customer, 'type' | 'vaultVersion'> & { type?: 'customer' }): Customer {
    const now = new Date().toISOString();
    const full: Customer = {
      ...customer,
      type: 'customer',
      vaultVersion: VAULT_VERSION,
      createdAt: customer.createdAt || now,
      updatedAt: now,
      id: customer.id || uuidv4(),
    };
    this.customers.set(full.id, full);
    return full;
  }

  upsertForm(form: Omit<FormInstance, 'type' | 'vaultVersion'> & { type?: 'form' }): FormInstance {
    const now = new Date().toISOString();
    const full: FormInstance = {
      ...form,
      type: 'form',
      vaultVersion: VAULT_VERSION,
      createdAt: form.createdAt || now,
      updatedAt: now,
      id: form.id || uuidv4(),
    };
    this.forms.set(full.id, full);
    return full;
  }

  upsertMedia(media: Omit<MediaAsset, 'type' | 'vaultVersion'> & { type?: 'media' }): MediaAsset {
    const now = new Date().toISOString();
    const full: MediaAsset = {
      ...media,
      type: 'media',
      vaultVersion: VAULT_VERSION,
      createdAt: media.createdAt || now,
      updatedAt: now,
      id: media.id || uuidv4(),
    };
    this.media.set(full.id, full);
    return full;
  }

  upsertCommunication(comm: Omit<Communication, 'type' | 'vaultVersion'> & { type?: 'communication' }): Communication {
    const now = new Date().toISOString();
    const full: Communication = {
      ...comm,
      type: 'communication',
      vaultVersion: VAULT_VERSION,
      createdAt: comm.createdAt || now,
      updatedAt: now,
      id: comm.id || uuidv4(),
    };
    this.communications.set(full.id, full);
    return full;
  }

  // ─── Query ────────────────────────────────────────────────────────────────

  getJob(id: UUID): Job | undefined {
    return this.jobs.get(id);
  }

  getAllJobs(): Job[] {
    return Array.from(this.jobs.values());
  }

  getCustomer(id: UUID): Customer | undefined {
    return this.customers.get(id);
  }

  getAllCustomers(): Customer[] {
    return Array.from(this.customers.values());
  }

  getAllForms(): FormInstance[] {
    return Array.from(this.forms.values());
  }

  getAllMedia(): MediaAsset[] {
    return Array.from(this.media.values());
  }

  getAllCommunications(): Communication[] {
    return Array.from(this.communications.values());
  }

  getEntityCounts() {
    return {
      jobs: this.jobs.size,
      customers: this.customers.size,
      forms: this.forms.size,
      media: this.media.size,
      communications: this.communications.size,
    };
  }

  // ─── Continuous Backup Snapshot ───────────────────────────────────────────

  createSnapshot(sourceSystem: string, notes?: string): BackupSnapshot {
    const snapshot: BackupSnapshot = {
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      sourceSystem,
      entityCounts: this.getEntityCounts(),
      notes,
    };
    this.snapshots.push(snapshot);
    return snapshot;
  }

  getSnapshots(): BackupSnapshot[] {
    return [...this.snapshots];
  }

  /** Build full vault content for packaging */
  getVaultContent(sourceSystem: string = 'EXITRAMP'): VaultContent {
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

  // ─── Persistence (simple JSON for prototype) ──────────────────────────────

  async persist(): Promise<void> {
    await this.initialize();
    const data = {
      jobs: this.getAllJobs(),
      customers: this.getAllCustomers(),
      forms: this.getAllForms(),
      media: this.getAllMedia(),
      communications: this.getAllCommunications(),
      snapshots: this.snapshots,
    };
    await fs.writeJson(path.join(this.basePath, 'vault.json'), data, { spaces: 2 });
  }

  async load(): Promise<void> {
    const file = path.join(this.basePath, 'vault.json');
    if (!(await fs.pathExists(file))) return;
    const data = await fs.readJson(file);
    (data.jobs || []).forEach((j: Job) => this.jobs.set(j.id, j));
    (data.customers || []).forEach((c: Customer) => this.customers.set(c.id, c));
    (data.forms || []).forEach((f: FormInstance) => this.forms.set(f.id, f));
    (data.media || []).forEach((m: MediaAsset) => this.media.set(m.id, m));
    (data.communications || []).forEach((c: Communication) => this.communications.set(c.id, c));
    this.snapshots = data.snapshots || [];
  }

  /** Clear all in-memory data (for tests) */
  clear(): void {
    this.jobs.clear();
    this.customers.clear();
    this.forms.clear();
    this.media.clear();
    this.communications.clear();
    this.snapshots = [];
  }
}

export { VAULT_VERSION, SCHEMA_VERSION };
