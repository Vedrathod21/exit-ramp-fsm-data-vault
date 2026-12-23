/**
 * EXITRAMP FSM DATA VAULT — Universal FSM Connector SDK & Registry
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Modular adapter architecture for normalizing exports from major FSM platforms
 * into the open EXITRAMP schema (2024.12.exitramp.1).
 * Note: Live OAuth/API sync requires real vendor developer credentials and is
 * marked clearly as adapter-ready until credentials are configured.
 */

const path = require('path');

function sanitizeFilename(name) {
  const base = path.basename(String(name || 'attachment.bin'));
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
  return cleaned || 'attachment.bin';
}

function createFieldMapper(platformName, mapHints = {}) {
  return function normalize(payload) {
    const data = payload && typeof payload === 'object' ? payload : {};
    const rawCustomers = Array.isArray(data.customers)
      ? data.customers
      : Array.isArray(data.clients)
        ? data.clients
        : Array.isArray(data.accounts)
          ? data.accounts
          : [];
    const rawJobs = Array.isArray(data.jobs)
      ? data.jobs
      : Array.isArray(data.workOrders)
        ? data.workOrders
        : Array.isArray(data)
          ? data
          : [];
    const rawForms = Array.isArray(data.forms)
      ? data.forms
      : Array.isArray(data.checklists)
        ? data.checklists
        : [];
    const rawMedia = Array.isArray(data.media)
      ? data.media
      : Array.isArray(data.attachments)
        ? data.attachments
        : Array.isArray(data.photos)
          ? data.photos
          : [];
    const rawComms = Array.isArray(data.communications)
      ? data.communications
      : Array.isArray(data.messages)
        ? data.messages
        : Array.isArray(data.notes)
          ? data.notes
          : [];

    const allowedStatuses = new Set(['draft', 'scheduled', 'in_progress', 'completed', 'cancelled', 'on_hold']);
    const allowedPriorities = new Set(['low', 'medium', 'high', 'urgent']);

    const customers = rawCustomers
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        sourceSystem: platformName,
        sourceId: String(r.sourceId || r.id || r.customerId || '').trim() || undefined,
        name: String(r.name || r.company || r.companyName || r.clientName || r.accountName || '').trim(),
        email: r.email || r.primaryEmail ? String(r.email || r.primaryEmail).trim() : undefined,
        phone: r.phone || r.primaryPhone ? String(r.phone || r.primaryPhone).trim() : undefined,
        addresses: Array.isArray(r.addresses)
          ? r.addresses
          : r.city
            ? [{ line1: String(r.address || r.street || ''), city: String(r.city), state: String(r.state || ''), country: String(r.country || 'US') }]
            : undefined,
        notes: r.notes ? String(r.notes) : undefined,
      }))
      .filter((c) => Boolean(c.name));

    const jobs = rawJobs
      .filter((r) => r && typeof r === 'object')
      .map((r, idx) => {
        const number = String(r.number || r.workOrder || r.jobNumber || r.sourceId || r.id || `${mapHints.prefix || 'JOB'}-${idx + 1}`).trim();
        const statusRaw = String(r.status || r.jobStatus || 'scheduled').toLowerCase().replace(/[\s-]+/g, '_');
        const priorityRaw = String(r.priority || 'medium').toLowerCase();
        return {
          sourceSystem: platformName,
          sourceId: String(r.sourceId || r.id || number).trim(),
          number,
          title: String(r.title || r.name || r.summary || r.description || number).trim(),
          status: allowedStatuses.has(statusRaw) ? statusRaw : 'scheduled',
          priority: allowedPriorities.has(priorityRaw) ? priorityRaw : 'medium',
          description: r.description ? String(r.description) : undefined,
          customerId: String(r.customerId || r.clientId || r.accountId || '').trim(),
          customFields: r.customFields && typeof r.customFields === 'object' ? r.customFields : undefined,
        };
      });

    const forms = rawForms
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        sourceSystem: platformName,
        sourceId: r.sourceId || r.id ? String(r.sourceId || r.id) : undefined,
        formTemplateName: String(r.formTemplateName || r.name || r.title || 'Imported Form').trim(),
        jobId: r.jobId || r.workOrderId ? String(r.jobId || r.workOrderId) : undefined,
        customerId: r.customerId || r.clientId ? String(r.customerId || r.clientId) : undefined,
        status: ['draft', 'submitted', 'approved', 'rejected'].includes(r.status) ? r.status : 'submitted',
        submittedAt: r.submittedAt || new Date().toISOString(),
        submittedBy: r.submittedBy ? String(r.submittedBy) : undefined,
        fields: Array.isArray(r.fields) ? r.fields : [],
      }));

    const media = rawMedia
      .filter((r) => r && typeof r === 'object')
      .map((r, idx) => ({
        sourceSystem: platformName,
        sourceId: r.sourceId || r.id ? String(r.sourceId || r.id) : undefined,
        jobId: r.jobId || r.workOrderId ? String(r.jobId || r.workOrderId) : undefined,
        customerId: r.customerId || r.clientId ? String(r.customerId || r.clientId) : undefined,
        filename: sanitizeFilename(r.filename || r.name || `asset-${idx + 1}.jpg`),
        mimeType: String(r.mimeType || r.contentType || 'image/jpeg'),
        sizeBytes: Number(r.sizeBytes || r.size) || 0,
        packagePath: '',
        caption: r.caption || r.description ? String(r.caption || r.description) : undefined,
        capturedAt: r.capturedAt || new Date().toISOString(),
        capturedBy: r.capturedBy ? String(r.capturedBy) : undefined,
      }));

    const communications = rawComms
      .filter((r) => r && typeof r === 'object')
      .map((r) => ({
        sourceSystem: platformName,
        sourceId: r.sourceId || r.id ? String(r.sourceId || r.id) : undefined,
        channel: ['email', 'sms', 'phone', 'note', 'chat', 'other'].includes(r.channel) ? r.channel : 'note',
        direction: ['inbound', 'outbound', 'internal'].includes(r.direction) ? r.direction : 'internal',
        jobId: r.jobId || r.workOrderId ? String(r.jobId || r.workOrderId) : undefined,
        customerId: r.customerId || r.clientId ? String(r.customerId || r.clientId) : undefined,
        subject: r.subject ? String(r.subject) : undefined,
        body: String(r.body || r.message || r.text || '').trim(),
        from: r.from ? String(r.from) : undefined,
        to: Array.isArray(r.to) ? r.to.map(String) : undefined,
        sentAt: r.sentAt || new Date().toISOString(),
        status: ['sent', 'delivered', 'failed', 'draft'].includes(r.status) ? r.status : 'sent',
      }))
      .filter((c) => Boolean(c.body));

    return { customers, jobs, forms, media, communications };
  };
}

const CONNECTOR_DEFINITIONS = [
  {
    id: 'jobber',
    name: 'Jobber',
    authType: 'OAuth 2.0',
    capabilities: ['Clients', 'Jobs', 'Quotes', 'Forms', 'Notes'],
    fieldMap: { clientId: 'customerId', jobNumber: 'number', photos: 'media' },
    prefix: 'JB',
  },
  {
    id: 'servicetitan',
    name: 'ServiceTitan',
    authType: 'OAuth 2.0 Client Credentials',
    capabilities: ['Customers', 'Jobs', 'Forms', 'Attachments', 'Calls'],
    fieldMap: { accountId: 'customerId', workOrderId: 'jobId', attachments: 'media' },
    prefix: 'ST',
  },
  {
    id: 'housecallpro',
    name: 'Housecall Pro',
    authType: 'OAuth 2.0 / API Key',
    capabilities: ['Customers', 'Jobs', 'Checklists', 'Photos', 'Messages'],
    fieldMap: { customerId: 'customerId', checklists: 'forms', messages: 'communications' },
    prefix: 'HCP',
  },
  {
    id: 'fieldedge',
    name: 'FieldEdge',
    authType: 'API Key',
    capabilities: ['Customers', 'Work Orders', 'Attachments', 'Notes'],
    fieldMap: { workOrders: 'jobs', attachments: 'media' },
    prefix: 'FE',
  },
  {
    id: 'servicefusion',
    name: 'Service Fusion',
    authType: 'OAuth 2.0',
    capabilities: ['Customers', 'Jobs', 'Docs', 'Notes'],
    fieldMap: { accounts: 'customers', workOrders: 'jobs' },
    prefix: 'SF',
  },
  {
    id: 'salesforce_fs',
    name: 'Salesforce Field Service',
    authType: 'OAuth 2.0 Connected App',
    capabilities: ['Accounts', 'Work Orders', 'Service Reports', 'Files'],
    fieldMap: { accounts: 'customers', workOrders: 'jobs', attachments: 'media' },
    prefix: 'SFS',
  },
  {
    id: 'dynamics_365_fs',
    name: 'Dynamics 365 Field Service',
    authType: 'OAuth 2.0 (Entra ID)',
    capabilities: ['Accounts', 'Work Orders', 'Inspections', 'Timeline'],
    fieldMap: { accounts: 'customers', workOrders: 'jobs', notes: 'communications' },
    prefix: 'D365',
  },
  {
    id: 'zoho_fsm',
    name: 'Zoho FSM',
    authType: 'OAuth 2.0',
    capabilities: ['Companies', 'Work Orders', 'Forms', 'Attachments'],
    fieldMap: { workOrders: 'jobs', checklists: 'forms' },
    prefix: 'ZF',
  },
];

const REGISTRY = new Map(
  CONNECTOR_DEFINITIONS.map((def) => [
    def.id,
    {
      ...def,
      credentialsConfigured: false,
      status: 'adapter_ready',
      syncMode: 'export_import',
      normalize: createFieldMapper(def.name, { prefix: def.prefix }),
    },
  ])
);

function listConnectors() {
  return Array.from(REGISTRY.values()).map(({ normalize, ...meta }) => meta);
}

function getConnector(id) {
  return REGISTRY.get(String(id || '').toLowerCase()) || null;
}

module.exports = { listConnectors, getConnector, createFieldMapper };
