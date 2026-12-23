-- EXITRAMP FSM DATA VAULT — Cloud Dynasty
-- Phase 2 PostgreSQL Multi-Tenant Schema Evolution Blueprint
-- Note: Blueprint DDL for cloud deployment; active local runtime remains zero-dependency JSON.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Tenants & Organization Isolation
CREATE TABLE tenants (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  plan_tier       TEXT NOT NULL DEFAULT 'starter' CHECK (plan_tier IN ('starter', 'professional', 'business', 'enterprise')),
  storage_quota_b BIGINT NOT NULL DEFAULT 10737418240, -- 10 GB default
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Users & RBAC
CREATE TABLE users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  email           TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('owner', 'admin', 'operator', 'auditor', 'viewer')),
  mfa_enabled     BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, email)
);

-- 3. Hashed Scoped API Keys
CREATE TABLE api_keys (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  label           TEXT NOT NULL,
  key_prefix      TEXT NOT NULL,
  key_sha256_hash CHAR(64) NOT NULL UNIQUE,
  scopes          TEXT[] NOT NULL,
  active          BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at      TIMESTAMPTZ
);

-- 4. Canonical FSM Entities
CREATE TABLE customers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  source_system   TEXT NOT NULL,
  source_id       TEXT,
  name            TEXT NOT NULL,
  email           TEXT,
  phone           TEXT,
  address_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_customers_tenant_email ON customers (tenant_id, LOWER(email));
CREATE INDEX idx_customers_tenant_source ON customers (tenant_id, source_system, source_id);

CREATE TABLE jobs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  customer_id     UUID REFERENCES customers(id) ON DELETE SET NULL,
  source_system   TEXT NOT NULL,
  source_id       TEXT,
  number          TEXT NOT NULL,
  title           TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('draft', 'scheduled', 'in_progress', 'completed', 'cancelled', 'on_hold')),
  priority        TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
  description     TEXT,
  metadata_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_jobs_tenant_number ON jobs (tenant_id, LOWER(number));
CREATE INDEX idx_jobs_tenant_status ON jobs (tenant_id, status);

CREATE TABLE forms (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id          UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  job_id             UUID REFERENCES jobs(id) ON DELETE SET NULL,
  customer_id        UUID REFERENCES customers(id) ON DELETE SET NULL,
  source_system      TEXT NOT NULL,
  source_id          TEXT,
  form_template_name TEXT NOT NULL,
  status             TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'approved', 'rejected')),
  fields_json        JSONB NOT NULL DEFAULT '[]'::jsonb,
  submitted_by       TEXT,
  submitted_at       TIMESTAMPTZ
);

CREATE TABLE media_assets (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  job_id          UUID REFERENCES jobs(id) ON DELETE SET NULL,
  customer_id     UUID REFERENCES customers(id) ON DELETE SET NULL,
  source_system   TEXT NOT NULL,
  source_id       TEXT,
  filename        TEXT NOT NULL,
  mime_type       TEXT NOT NULL,
  size_bytes      BIGINT NOT NULL CHECK (size_bytes >= 0),
  checksum_sha256 CHAR(64) NOT NULL,
  object_uri      TEXT, -- S3/GCS URI in cloud deployment
  caption         TEXT,
  captured_by     TEXT,
  captured_at     TIMESTAMPTZ
);
CREATE INDEX idx_media_tenant_sha256 ON media_assets (tenant_id, checksum_sha256);

CREATE TABLE communications (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  job_id          UUID REFERENCES jobs(id) ON DELETE SET NULL,
  customer_id     UUID REFERENCES customers(id) ON DELETE SET NULL,
  source_system   TEXT NOT NULL,
  source_id       TEXT,
  channel         TEXT NOT NULL CHECK (channel IN ('email', 'sms', 'phone', 'note', 'chat', 'other')),
  direction       TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound', 'internal')),
  subject         TEXT,
  body            TEXT NOT NULL,
  sender          TEXT,
  recipients      TEXT[],
  status          TEXT NOT NULL DEFAULT 'sent',
  sent_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Backups & Schedules
CREATE TABLE backup_snapshots (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  backup_type      TEXT NOT NULL CHECK (backup_type IN ('full', 'incremental', 'differential')),
  base_snapshot_id UUID REFERENCES backup_snapshots(id) ON DELETE SET NULL,
  source_system    TEXT NOT NULL,
  object_uri       TEXT NOT NULL,
  size_bytes       BIGINT NOT NULL,
  checksum_sha256  CHAR(64) NOT NULL,
  entity_counts    JSONB NOT NULL,
  changes_summary  JSONB NOT NULL,
  notes            TEXT,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE backup_schedules (
  tenant_id            UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
  enabled              BOOLEAN NOT NULL DEFAULT FALSE,
  interval_minutes     INTEGER NOT NULL DEFAULT 60 CHECK (interval_minutes BETWEEN 5 AND 10080),
  backup_type          TEXT NOT NULL DEFAULT 'incremental' CHECK (backup_type IN ('full', 'incremental', 'differential')),
  max_retries          INTEGER NOT NULL DEFAULT 2 CHECK (max_retries BETWEEN 0 AND 5),
  next_run_at          TIMESTAMPTZ,
  last_run_at          TIMESTAMPTZ,
  last_status          TEXT NOT NULL DEFAULT 'idle',
  consecutive_failures INTEGER NOT NULL DEFAULT 0
);

-- 6. Migration Packages
CREATE TABLE migration_packages (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id           UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  package_name        TEXT NOT NULL,
  schema_version      TEXT NOT NULL,
  strict_media        BOOLEAN NOT NULL DEFAULT FALSE,
  file_count          INTEGER NOT NULL,
  total_bytes         BIGINT NOT NULL,
  fingerprint_sha256  CHAR(64),
  signature_algorithm TEXT,
  object_uri          TEXT NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Append-Only Hash-Chained Audit Trail
CREATE TABLE audit_events (
  seq             BIGSERIAL PRIMARY KEY,
  tenant_id       UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  action          TEXT NOT NULL,
  target_type     TEXT NOT NULL,
  target_id       TEXT,
  outcome         TEXT NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'failure')),
  details_json    JSONB NOT NULL DEFAULT '{}'::jsonb,
  prev_hash       CHAR(64) NOT NULL,
  event_hash      CHAR(64) NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_audit_tenant_created ON audit_events (tenant_id, created_at DESC);

-- Enable Row-Level Security (RLS) on tenant-scoped tables in production
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE forms ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE backup_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE migration_packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
