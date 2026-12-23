/**
 * Sample FSM dataset for EXITRAMP demonstration
 * Cloud Dynasty
 */

const { uuid } = require('./vault');

function createSampleDataset() {
  const now = new Date().toISOString();
  const dayAgo = new Date(Date.now() - 86400000).toISOString();
  const twoDaysAgo = new Date(Date.now() - 2 * 86400000).toISOString();

  const customer1Id = uuid();
  const customer2Id = uuid();
  const job1Id = uuid();
  const job2Id = uuid();
  const form1Id = uuid();
  const media1Id = uuid();
  const media2Id = uuid();
  const comm1Id = uuid();
  const comm2Id = uuid();

  const customers = [
    {
      id: customer1Id,
      type: 'customer',
      vaultVersion: '1.0.0',
      createdAt: twoDaysAgo,
      updatedAt: now,
      sourceSystem: 'LegacyFSM-Pro',
      sourceId: 'CUST-1001',
      name: 'Aether Industrial Solutions',
      email: 'ops@aether-industrial.example',
      phone: '+1-555-0101',
      addresses: [
        {
          line1: '1200 Horizon Parkway',
          city: 'Austin',
          state: 'TX',
          postalCode: '78701',
          country: 'US',
          lat: 30.2672,
          lng: -97.7431,
        },
      ],
      notes: 'Preferred morning appointments. Key account.',
    },
    {
      id: customer2Id,
      type: 'customer',
      vaultVersion: '1.0.0',
      createdAt: twoDaysAgo,
      updatedAt: dayAgo,
      sourceSystem: 'LegacyFSM-Pro',
      sourceId: 'CUST-1042',
      name: 'Nebula Logistics LLC',
      email: 'fleet@nebula-logistics.example',
      phone: '+1-555-0199',
      addresses: [
        {
          line1: '88 Celestial Drive',
          city: 'Denver',
          state: 'CO',
          postalCode: '80202',
          country: 'US',
        },
      ],
    },
  ];

  const jobs = [
    {
      id: job1Id,
      type: 'job',
      vaultVersion: '1.0.0',
      createdAt: dayAgo,
      updatedAt: now,
      sourceSystem: 'LegacyFSM-Pro',
      sourceId: 'WO-77821',
      number: 'WO-77821',
      title: 'HVAC Preventive Maintenance — Building A',
      status: 'completed',
      priority: 'medium',
      description:
        'Quarterly PM on rooftop units 1–4. Replace filters, check refrigerant levels.',
      customerId: customer1Id,
      location: customers[0].addresses[0],
      scheduledStart: dayAgo,
      scheduledEnd: dayAgo,
      actualStart: dayAgo,
      actualEnd: now,
      formIds: [form1Id],
      mediaIds: [media1Id, media2Id],
      communicationIds: [comm1Id],
      customFields: {
        equipmentIds: ['RTU-01', 'RTU-02', 'RTU-03', 'RTU-04'],
        contractId: 'SVC-2024-Aether',
      },
    },
    {
      id: job2Id,
      type: 'job',
      vaultVersion: '1.0.0',
      createdAt: now,
      updatedAt: now,
      sourceSystem: 'LegacyFSM-Pro',
      sourceId: 'WO-77890',
      number: 'WO-77890',
      title: 'Emergency Generator Inspection',
      status: 'scheduled',
      priority: 'high',
      description: 'Load bank test and fuel system inspection.',
      customerId: customer2Id,
      scheduledStart: new Date(Date.now() + 86400000).toISOString(),
      scheduledEnd: new Date(Date.now() + 86400000 + 4 * 3600000).toISOString(),
      customFields: { equipmentIds: ['GEN-MAIN-01'] },
    },
  ];

  const forms = [
    {
      id: form1Id,
      type: 'form',
      vaultVersion: '1.0.0',
      createdAt: dayAgo,
      updatedAt: now,
      sourceSystem: 'LegacyFSM-Pro',
      formTemplateName: 'HVAC PM Checklist v3',
      jobId: job1Id,
      customerId: customer1Id,
      status: 'submitted',
      submittedAt: now,
      submittedBy: 'tech.jordan@field.example',
      fields: [
        {
          key: 'filter_condition',
          label: 'Filter Condition',
          type: 'select',
          value: 'Good',
          required: true,
        },
        {
          key: 'refrigerant_ok',
          label: 'Refrigerant Levels OK',
          type: 'boolean',
          value: true,
          required: true,
        },
        {
          key: 'notes',
          label: 'Technician Notes',
          type: 'text',
          value:
            'All units within spec. Minor vibration on RTU-03 noted for next visit.',
          required: false,
        },
        {
          key: 'signature',
          label: 'Customer Signature',
          type: 'signature',
          value: 'base64-placeholder-signature',
          required: true,
        },
      ],
    },
  ];

  const media = [
    {
      id: media1Id,
      type: 'media',
      vaultVersion: '1.0.0',
      createdAt: dayAgo,
      updatedAt: dayAgo,
      sourceSystem: 'LegacyFSM-Pro',
      jobId: job1Id,
      filename: 'rtu-01-before.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2456789,
      packagePath: '',
      caption: 'RTU-01 before filter change',
      capturedAt: dayAgo,
      capturedBy: 'tech.jordan@field.example',
    },
    {
      id: media2Id,
      type: 'media',
      vaultVersion: '1.0.0',
      createdAt: now,
      updatedAt: now,
      sourceSystem: 'LegacyFSM-Pro',
      jobId: job1Id,
      formId: form1Id,
      filename: 'rtu-01-after.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 2234567,
      packagePath: '',
      caption: 'RTU-01 after filter change',
      capturedAt: now,
      capturedBy: 'tech.jordan@field.example',
    },
  ];

  const communications = [
    {
      id: comm1Id,
      type: 'communication',
      vaultVersion: '1.0.0',
      createdAt: dayAgo,
      updatedAt: dayAgo,
      sourceSystem: 'LegacyFSM-Pro',
      channel: 'email',
      direction: 'outbound',
      jobId: job1Id,
      customerId: customer1Id,
      subject: 'Scheduled: HVAC PM — Building A (WO-77821)',
      body:
        'Dear Aether team,\n\nThis confirms our technician will arrive tomorrow between 08:00–12:00 for quarterly HVAC preventive maintenance on Building A rooftop units.\n\nPlease ensure roof access is available.\n\nRegards,\nField Operations',
      from: 'ops@service-provider.example',
      to: ['ops@aether-industrial.example'],
      sentAt: dayAgo,
      status: 'delivered',
    },
    {
      id: comm2Id,
      type: 'communication',
      vaultVersion: '1.0.0',
      createdAt: now,
      updatedAt: now,
      sourceSystem: 'LegacyFSM-Pro',
      channel: 'note',
      direction: 'internal',
      jobId: job1Id,
      customerId: customer1Id,
      body: 'Customer requested digital copy of completed checklist. Form submitted and photos attached.',
      sentAt: now,
      status: 'sent',
    },
  ];

  return { customers, jobs, forms, media, communications };
}

module.exports = { createSampleDataset };
