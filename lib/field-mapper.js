/**
 * EXITRAMP FSM DATA VAULT — Automatic Schema Detection & Field Mapping Engine
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Inspects arbitrary vendor JSON exports, proposes canonical field mappings
 * across jobs, customers, forms, media, and communications, and transforms
 * incoming payloads according to user-approved mappings.
 */

const CANONICAL_FIELDS = {
  customers: ['sourceId', 'name', 'email', 'phone', 'city', 'state', 'country', 'notes'],
  jobs: ['sourceId', 'number', 'title', 'status', 'priority', 'customerId', 'description'],
  forms: ['sourceId', 'formTemplateName', 'jobId', 'customerId', 'status', 'submittedBy'],
  media: ['sourceId', 'filename', 'mimeType', 'sizeBytes', 'jobId', 'customerId', 'caption', 'capturedBy'],
  communications: ['sourceId', 'channel', 'direction', 'subject', 'body', 'jobId', 'customerId', 'from', 'status'],
};

const COLLECTION_ALIASES = {
  customers: ['customers', 'clients', 'accounts', 'contacts'],
  jobs: ['jobs', 'workOrders', 'work_orders', 'tickets', 'orders'],
  forms: ['forms', 'checklists', 'inspections'],
  media: ['media', 'photos', 'attachments', 'files'],
  communications: ['communications', 'messages', 'threads', 'notes', 'emails'],
};

const FIELD_SYNONYMS = {
  sourceId: ['sourceid', 'id', 'externalid', 'external_id', 'ref', 'uid'],
  name: ['name', 'companyname', 'company_name', 'customername', 'customer_name', 'fullname', 'full_name', 'displayname'],
  email: ['email', 'primaryemail', 'primary_email', 'emailaddress', 'email_address'],
  phone: ['phone', 'phonenumber', 'phone_number', 'primaryphone', 'mobile', 'tel'],
  city: ['city', 'town'],
  state: ['state', 'province', 'region'],
  country: ['country', 'nation'],
  notes: ['notes', 'note', 'memo', 'comment', 'comments'],
  number: ['number', 'jobnumber', 'job_number', 'workordernumber', 'wo_number', 'ticketnumber', 'code'],
  title: ['title', 'subject', 'summary', 'jobtitle', 'job_title', 'name'],
  status: ['status', 'state', 'stage'],
  priority: ['priority', 'urgency', 'severity'],
  customerId: ['customerid', 'customer_id', 'clientid', 'client_id', 'accountid', 'account_id'],
  description: ['description', 'details', 'scope', 'body'],
  formTemplateName: ['formtemplatename', 'templatename', 'template_name', 'formname', 'form_name', 'title', 'name'],
  jobId: ['jobid', 'job_id', 'workorderid', 'work_order_id', 'ticketid', 'orderid'],
  submittedBy: ['submittedby', 'submitted_by', 'author', 'tech', 'technician'],
  filename: ['filename', 'file_name', 'name', 'title'],
  mimeType: ['mimetype', 'mime_type', 'contenttype', 'content_type', 'type'],
  sizeBytes: ['sizebytes', 'size_bytes', 'size', 'bytes'],
  caption: ['caption', 'description', 'label', 'alt'],
  capturedBy: ['capturedby', 'captured_by', 'uploadedby', 'uploaded_by', 'author'],
  channel: ['channel', 'medium', 'type'],
  direction: ['direction', 'dir'],
  subject: ['subject', 'title', 'topic'],
  body: ['body', 'message', 'text', 'content'],
  from: ['from', 'sender', 'author'],
};

function findCollectionKey(payload, canonicalEntity) {
  const aliases = COLLECTION_ALIASES[canonicalEntity] || [canonicalEntity];
  for (const key of aliases) {
    if (Array.isArray(payload[key])) return key;
  }
  return null;
}

function suggestTargetField(sourceField, targetFields) {
  const norm = String(sourceField || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  for (const target of targetFields) {
    const syns = FIELD_SYNONYMS[target] || [target.toLowerCase()];
    if (syns.includes(norm) || target.toLowerCase() === norm) {
      return target;
    }
  }
  return '';
}

function detectAndSuggestMappings(payload) {
  const rootIsArray = Array.isArray(payload);
  const data = rootIsArray ? { jobs: payload } : payload && typeof payload === 'object' ? payload : {};
  const collections = [];

  for (const entity of Object.keys(CANONICAL_FIELDS)) {
    const sourceKey = findCollectionKey(data, entity);
    if (!sourceKey) continue;
    const rows = data[sourceKey];
    if (!Array.isArray(rows)) continue;

    const fieldSet = new Set();
    rows.slice(0, 10).forEach((row) => {
      if (row && typeof row === 'object' && !Array.isArray(row)) {
        Object.keys(row).forEach((k) => fieldSet.add(k));
      }
    });
    const sourceFields = Array.from(fieldSet);
    const targetFields = CANONICAL_FIELDS[entity];
    const fieldMap = {};
    for (const sf of sourceFields) {
      fieldMap[sf] = suggestTargetField(sf, targetFields);
    }

    collections.push({
      entity,
      sourceKey,
      recordCount: rows.length,
      sourceFields,
      targetFields,
      suggestedMap: fieldMap,
    });
  }

  return {
    rootIsArray,
    totalCollections: collections.length,
    totalRecords: collections.reduce((s, c) => s + c.recordCount, 0),
    collections,
  };
}

function applyFieldMapping(payload, mappingsByEntity, sourceSystem = 'Custom-FSM') {
  const rootIsArray = Array.isArray(payload);
  const data = rootIsArray ? { jobs: payload } : payload && typeof payload === 'object' ? payload : {};
  const result = { customers: [], jobs: [], forms: [], media: [], communications: [] };
  const maps = mappingsByEntity && typeof mappingsByEntity === 'object' ? mappingsByEntity : {};

  for (const entity of Object.keys(CANONICAL_FIELDS)) {
    const sourceKey = findCollectionKey(data, entity);
    if (!sourceKey) continue;
    const rows = data[sourceKey];
    if (!Array.isArray(rows)) continue;
    const allowedTargets = new Set(CANONICAL_FIELDS[entity]);
    const entityMap = maps[entity] && typeof maps[entity] === 'object' ? maps[entity] : null;

    for (const row of rows) {
      if (!row || typeof row !== 'object') continue;
      const mapped = { sourceSystem };
      for (const [srcField, value] of Object.entries(row)) {
        const target = entityMap
          ? entityMap[srcField]
          : suggestTargetField(srcField, CANONICAL_FIELDS[entity]);
        if (target && allowedTargets.has(target) && value !== undefined && value !== null && value !== '') {
          mapped[target] = value;
        }
      }
      if (entity === 'forms' && Array.isArray(row.fields)) {
        mapped.fields = row.fields;
      }
      if (Object.keys(mapped).length > 1) {
        result[entity].push(mapped);
      }
    }
  }

  return result;
}

module.exports = {
  CANONICAL_FIELDS,
  detectAndSuggestMappings,
  applyFieldMapping,
};
