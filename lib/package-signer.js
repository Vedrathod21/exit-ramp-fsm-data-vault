/**
 * EXITRAMP FSM DATA VAULT — Package Fingerprinting & Optional HMAC Signing
 * Cloud Dynasty · Beyond Boundaries. Beyond Time.
 *
 * Computes a deterministic SHA-256 package fingerprint across all checksummed
 * files and manifest metadata. Optionally signs with HMAC-SHA256 using an
 * environment-provided or caller-supplied secret (never hardcoded).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function computeManifestFingerprint(pkgDir) {
  const manifestPath = path.join(pkgDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error('manifest.json not found in package');
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const checksums = manifest.checksums || {};
  const sortedEntries = Object.keys(checksums)
    .sort()
    .map((rel) => `${rel}:${checksums[rel]}`);

  const canonical = JSON.stringify({
    packageId: manifest.packageId || null,
    schemaVersion: manifest.schemaVersion || null,
    sourceSystem: manifest.sourceSystem || null,
    entityCounts: manifest.entityCounts || {},
    checksums: sortedEntries,
  });

  const fingerprintSha256 = crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
  return { manifest, fingerprintSha256, fileCount: sortedEntries.length };
}

function signPackage(pkgDir, secretKey = process.env.EXITRAMP_SIGNING_SECRET) {
  const { manifest, fingerprintSha256, fileCount } = computeManifestFingerprint(pkgDir);
  const usesHmac = typeof secretKey === 'string' && secretKey.trim().length > 0;
  const algorithm = usesHmac ? 'HMAC-SHA256' : 'SHA-256-FINGERPRINT';
  const signature = usesHmac
    ? crypto.createHmac('sha256', secretKey).update(fingerprintSha256, 'utf8').digest('hex')
    : fingerprintSha256;

  const sigDoc = {
    packageId: manifest.packageId || path.basename(pkgDir),
    algorithm,
    fingerprintSha256,
    signature,
    fileCount,
    signedAt: new Date().toISOString(),
    keyConfigured: usesHmac,
  };

  fs.writeFileSync(path.join(pkgDir, 'signature.json'), JSON.stringify(sigDoc, null, 2));
  return sigDoc;
}

function verifyPackageSignature(pkgDir, secretKey = process.env.EXITRAMP_SIGNING_SECRET) {
  const sigPath = path.join(pkgDir, 'signature.json');
  if (!fs.existsSync(sigPath)) {
    return { signed: false, valid: false, reason: 'No signature.json found in package' };
  }
  let sigDoc;
  try {
    sigDoc = JSON.parse(fs.readFileSync(sigPath, 'utf8'));
  } catch {
    return { signed: true, valid: false, reason: 'Malformed signature.json' };
  }

  const { fingerprintSha256 } = computeManifestFingerprint(pkgDir);
  if (sigDoc.fingerprintSha256 !== fingerprintSha256) {
    return {
      signed: true,
      valid: false,
      algorithm: sigDoc.algorithm,
      expectedFingerprint: sigDoc.fingerprintSha256,
      actualFingerprint: fingerprintSha256,
      reason: 'Package manifest fingerprint mismatch — contents or manifest altered',
    };
  }

  if (sigDoc.algorithm === 'HMAC-SHA256') {
    if (!secretKey || !secretKey.trim()) {
      return {
        signed: true,
        valid: false,
        algorithm: sigDoc.algorithm,
        fingerprintMatch: true,
        reason: 'Fingerprint matches, but signing secret is required to verify HMAC signature',
      };
    }
    const expected = crypto.createHmac('sha256', secretKey).update(fingerprintSha256, 'utf8').digest('hex');
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(String(sigDoc.signature || ''), 'hex');
    const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
    return {
      signed: true,
      valid: ok,
      algorithm: sigDoc.algorithm,
      fingerprintSha256,
      signedAt: sigDoc.signedAt,
      reason: ok ? 'HMAC-SHA256 signature and fingerprint verified' : 'HMAC-SHA256 signature mismatch',
    };
  }

  return {
    signed: true,
    valid: sigDoc.signature === fingerprintSha256,
    algorithm: sigDoc.algorithm,
    fingerprintSha256,
    signedAt: sigDoc.signedAt,
    reason: 'Deterministic SHA-256 package fingerprint verified (unsigned key mode)',
  };
}

module.exports = { computeManifestFingerprint, signPackage, verifyPackageSignature };
