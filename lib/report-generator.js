/**
 * EXITRAMP FSM DATA VAULT — Zero-Dependency DOCX & PDF Report Generator
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Generates genuine, openable Word (.docx OOXML) and PDF 1.4 reports from live
 * vault metrics, backup verification, readiness scoring, and audit logs.
 */

const zlib = require('zlib');

// ─── Minimal ZIP writer for OOXML DOCX ──────────────────────────────────────
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zipEntries(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const dataBuf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const crc = crc32(dataBuf);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    localParts.push(local, nameBuf, dataBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + dataBuf.length;
  }
  const cdSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdSize, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function xmlEscape(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildReportSections(reportData) {
  const counts = reportData.entityCounts || {};
  const readiness = reportData.readiness || { score: 0, maxScore: 100, factors: [] };
  const analytics = reportData.analytics || { totals: {}, integrity: {}, connectorsSummary: {} };
  const auditChain = reportData.auditChain || { valid: true, totalEvents: 0 };
  const connectors = reportData.connectors || [];

  return [
    {
      heading: '1. Executive Summary',
      lines: [
        `Product: EXITRAMP FSM DATA VAULT (Cloud Dynasty — Beyond Boundaries. Beyond Time.)`,
        `Schema Version: ${reportData.schemaVersion || '2024.12.exitramp.1'}`,
        `Generated: ${reportData.generatedAt}`,
        `Mission: Vendor-neutral continuous backup, media preservation, and one-click migration packages eliminating Field Service Management lock-in.`,
      ],
    },
    {
      heading: '2. Live Vault Inventory & Readiness',
      lines: [
        `Jobs / Work Orders: ${counts.jobs || 0}`,
        `Customers / Accounts: ${counts.customers || 0}`,
        `Forms & Checklists: ${counts.forms || 0}`,
        `Media Assets: ${counts.media || 0} (${analytics.totals.mediaBytes || 0} bytes)`,
        `Customer Communications: ${counts.communications || 0}`,
        `Migration Readiness Score: ${readiness.score} / ${readiness.maxScore}`,
        ...(readiness.factors || []).map((f) => `  - ${f.label}: ${f.points}/${f.weight} pts (${f.numerator}/${f.denominator})`),
      ],
    },
    {
      heading: '3. Backup, Integrity & Audit Status',
      lines: [
        `Stored Backup Snapshots: ${analytics.totals.backups || 0} (${analytics.totals.backupBytes || 0} bytes)`,
        `All Snapshots Verified (SHA-256): ${analytics.integrity.backupsAllValid ? 'YES' : 'NO'}`,
        `Migration Packages Built: ${analytics.totals.packages || 0}`,
        `Audit Log Chain Valid: ${auditChain.valid ? 'YES' : 'NO'} (${auditChain.totalEvents} event(s))`,
      ],
    },
    {
      heading: '4. Universal FSM Connector SDK Registry',
      lines: [
        `Total Modular Adapters: ${connectors.length}`,
        `Live Credentials Configured: ${connectors.filter((c) => c.credentialsConfigured).length}`,
        ...connectors.map((c) => `  - ${c.name} (${c.authType}) — Export normalization active; live API awaiting credentials.`),
      ],
    },
    {
      heading: '5. Security Safeguards & Roadmap',
      lines: [
        'Enforced runtime controls: path confinement, upload MIME/size allowlist, same-origin write guard, sliding-window rate limiting, CSV formula neutralization, SHA-256 hashed API keys, and hash-chained audit logging.',
        'Production roadmap: PostgreSQL multi-tenant schema (blueprint ready in docs/schema-postgresql.sql), S3/GCS object storage, Firebase Auth / SSO / RBAC / MFA, live vendor OAuth connectors, optional AI assistant with human approval, and commercial billing integration.',
      ],
    },
    {
      heading: '6. Automation, Mapping & Package Signing',
      lines: [
        `Automated Backup Scheduler: ${reportData.scheduler ? (reportData.scheduler.enabled ? `ACTIVE (every ${reportData.scheduler.intervalMinutes} min, ${reportData.scheduler.backupType})` : 'MANUAL MODE (configurable in Backup Center)') : 'Configured in Backup Center'}`,
        'Custom Field Mapper: Automatic alias detection and operator-editable source-to-target transformation active.',
        `Package Signing: Deterministic SHA-256 fingerprinting active (${reportData.signingSecretConfigured ? 'HMAC-SHA256 secret configured' : 'unsigned fingerprint mode'}).`,
        'System Health Diagnostics: Live Node runtime metrics, memory, storage, and subsystem checks exposed via /api/system/health.',
      ],
    },
  ];
}

function generateDocxBuffer(reportData) {
  const sections = buildReportSections(reportData);
  const paragraphs = [
    `<w:p><w:pPr><w:pStyle w:val="Title"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="C8A96B"/><w:sz w:val="44"/></w:rPr><w:t>EXITRAMP FSM DATA VAULT</w:t></w:r></w:p>`,
    `<w:p><w:r><w:rPr><w:color w:val="315D91"/><w:sz w:val="26"/></w:rPr><w:t>Cloud Dynasty — Master Enterprise Report</w:t></w:r></w:p>`,
    `<w:p><w:r><w:rPr><w:i/><w:color w:val="6550A0"/><w:sz w:val="20"/></w:rPr><w:t>Beyond Boundaries. Beyond Time.</w:t></w:r></w:p>`,
    `<w:p><w:r><w:t></w:t></w:r></w:p>`,
  ];

  for (const sec of sections) {
    paragraphs.push(
      `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/><w:color w:val="315D91"/><w:sz w:val="28"/></w:rPr><w:t>${xmlEscape(sec.heading)}</w:t></w:r></w:p>`
    );
    for (const line of sec.lines) {
      paragraphs.push(
        `<w:p><w:r><w:rPr><w:sz w:val="21"/></w:rPr><w:t xml:space="preserve">${xmlEscape(line)}</w:t></w:r></w:p>`
      );
    }
    paragraphs.push(`<w:p><w:r><w:t></w:t></w:r></w:p>`);
  }

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
  <w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/></w:style>
  <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/></w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n    ')}
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080"/></w:sectPr>
  </w:body>
</w:document>`;

  return zipEntries([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'word/_rels/document.xml.rels', data: docRels },
    { name: 'word/styles.xml', data: styles },
    { name: 'word/document.xml', data: documentXml },
  ]);
}

// ─── Minimal PDF 1.4 Writer ─────────────────────────────────────────────────
function pdfEscape(str) {
  return String(str ?? '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text, maxChars = 88) {
  const words = String(text ?? '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) current = w;
    else if (current.length + 1 + w.length <= maxChars) current += ' ' + w;
    else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function generatePdfBuffer(reportData) {
  const sections = buildReportSections(reportData);
  const lines = [];
  lines.push({ font: 'F2', size: 20, color: '0.78 0.66 0.42', text: 'EXITRAMP FSM DATA VAULT' });
  lines.push({ font: 'F1', size: 12, color: '0.19 0.36 0.57', text: 'Cloud Dynasty - Master Enterprise Report' });
  lines.push({ font: 'F1', size: 10, color: '0.40 0.31 0.63', text: 'Beyond Boundaries. Beyond Time.' });
  lines.push({ font: 'F1', size: 10, color: '0.2 0.2 0.2', text: '' });

  for (const sec of sections) {
    lines.push({ font: 'F2', size: 13, color: '0.19 0.36 0.57', text: sec.heading });
    for (const raw of sec.lines) {
      for (const wrapped of wrapText(raw, 90)) {
        lines.push({ font: 'F1', size: 10, color: '0.12 0.14 0.18', text: wrapped });
      }
    }
    lines.push({ font: 'F1', size: 8, color: '0.2 0.2 0.2', text: '' });
  }

  // Paginate lines (Letter 612 x 792 pt)
  const pages = [];
  let currentOps = [];
  let y = 740;
  for (const ln of lines) {
    const step = ln.size + 5;
    if (y - step < 54) {
      pages.push(currentOps.join('\n'));
      currentOps = [];
      y = 740;
    }
    if (ln.text) {
      currentOps.push(`BT /${ln.font} ${ln.size} Tf ${ln.color} rg 54 ${y} Td (${pdfEscape(ln.text)}) Tj ET`);
    }
    y -= step;
  }
  if (currentOps.length) pages.push(currentOps.join('\n'));

  const objects = [];
  const addObj = (body) => {
    objects.push(body);
    return objects.length;
  };

  const catalogId = addObj(''); // placeholder 1
  const pagesId = addObj(''); // placeholder 2
  const fontRegularId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const fontBoldId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');

  const pageIds = [];
  for (const streamBody of pages) {
    const streamLen = Buffer.byteLength(streamBody, 'utf8');
    const contentId = addObj(`<< /Length ${streamLen} >>\nstream\n${streamBody}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

module.exports = { generateDocxBuffer, generatePdfBuffer };
