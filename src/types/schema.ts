/**
 * EXITRAMP FSM DATA VAULT — Neutral Data Schema
 * Cloud Dynasty
 *
 * Vendor-neutral, portable representation of Field Service Management entities.
 * Designed for continuous backup and one-click migration packages.
 */

export type UUID = string;
export type ISODateTime = string;

/** Core identity for any vault entity */
export interface VaultEntity {
  id: UUID;
  vaultVersion: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  sourceSystem?: string;
  sourceId?: string;
  tags?: string[];
}

/** Job / Work Order */
export interface Job extends VaultEntity {
  type: 'job';
  number: string;
  title: string;
  status: 'draft' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled' | 'on_hold';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  description?: string;
  customerId: UUID;
  location?: Address;
  scheduledStart?: ISODateTime;
  scheduledEnd?: ISODateTime;
  actualStart?: ISODateTime;
  actualEnd?: ISODateTime;
  assignedTechnicianIds?: UUID[];
  formIds?: UUID[];
  mediaIds?: UUID[];
  communicationIds?: UUID[];
  customFields?: Record<string, unknown>;
}

/** Customer / Account */
export interface Customer extends VaultEntity {
  type: 'customer';
  name: string;
  email?: string;
  phone?: string;
  addresses?: Address[];
  notes?: string;
  customFields?: Record<string, unknown>;
}

/** Address */
export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode?: string;
  country: string;
  lat?: number;
  lng?: number;
}

/** Form / Checklist instance */
export interface FormInstance extends VaultEntity {
  type: 'form';
  formTemplateId?: string;
  formTemplateName: string;
  jobId?: UUID;
  customerId?: UUID;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  submittedAt?: ISODateTime;
  submittedBy?: string;
  fields: FormField[];
}

export interface FormField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'boolean' | 'date' | 'select' | 'signature' | 'photo' | 'file';
  value: unknown;
  required?: boolean;
}

/** Media / Attachment (photo, video, document) */
export interface MediaAsset extends VaultEntity {
  type: 'media';
  jobId?: UUID;
  customerId?: UUID;
  formId?: UUID;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  checksumSha256?: string;
  /** Relative path inside the migration package */
  packagePath: string;
  caption?: string;
  capturedAt?: ISODateTime;
  capturedBy?: string;
}

/** Customer communication (email, SMS, note, call log) */
export interface Communication extends VaultEntity {
  type: 'communication';
  channel: 'email' | 'sms' | 'phone' | 'note' | 'chat' | 'other';
  direction: 'inbound' | 'outbound' | 'internal';
  jobId?: UUID;
  customerId?: UUID;
  subject?: string;
  body: string;
  from?: string;
  to?: string[];
  sentAt: ISODateTime;
  status?: 'sent' | 'delivered' | 'failed' | 'draft';
  attachments?: UUID[]; // media IDs
}

/** Continuous backup snapshot metadata */
export interface BackupSnapshot {
  id: UUID;
  createdAt: ISODateTime;
  sourceSystem: string;
  entityCounts: {
    jobs: number;
    customers: number;
    forms: number;
    media: number;
    communications: number;
  };
  notes?: string;
}

/** One-click migration package manifest */
export interface MigrationPackageManifest {
  packageId: UUID;
  packageVersion: string;
  createdAt: ISODateTime;
  product: 'EXITRAMP FSM DATA VAULT';
  brand: 'Cloud Dynasty';
  tagline: 'Beyond Boundaries. Beyond Time.';
  sourceSystem?: string;
  targetHint?: string;
  entityCounts: BackupSnapshot['entityCounts'];
  mediaIncluded: boolean;
  schemaVersion: string;
  files: {
    jobs: string;
    customers: string;
    forms: string;
    communications: string;
    mediaIndex: string;
    mediaFolder: string;
    snapshot: string;
  };
  checksums?: Record<string, string>;
}

/** Full vault content for a single backup cycle */
export interface VaultContent {
  snapshot: BackupSnapshot;
  jobs: Job[];
  customers: Customer[];
  forms: FormInstance[];
  media: MediaAsset[];
  communications: Communication[];
}
