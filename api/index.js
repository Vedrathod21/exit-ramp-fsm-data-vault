/**
 * Vercel Serverless Function Entry Point
 * Preserves the original /api/* request path across Vercel rewrites
 * and forwards to EXITRAMP FSM Data Vault server handler.
 */
const requestListener = require('../server');

function extractSafePath(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//')) return null;
  const qIdx = trimmed.indexOf('?');
  const pathname = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
  if (pathname === '/api/index.js' || pathname === '/api/index') return null;
  return {
    pathname,
    search: qIdx >= 0 ? trimmed.slice(qIdx + 1) : '',
  };
}

function restoreOriginalUrl(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const parsed = new URL(req.url || '/', `${proto}://${host}`);

  const isRewriteTarget = parsed.pathname === '/api/index.js' || parsed.pathname === '/api/index';
  const explicitPath = parsed.searchParams.get('__exitramp_path');

  if (explicitPath) {
    const safe = extractSafePath(explicitPath);
    parsed.searchParams.delete('__exitramp_path');
    if (safe) {
      if (safe.search) {
        const extra = new URLSearchParams(safe.search);
        for (const [k, v] of extra.entries()) {
          if (!parsed.searchParams.has(k)) parsed.searchParams.append(k, v);
        }
      }
      const qs = parsed.searchParams.toString();
      req.url = safe.pathname + (qs ? '?' + qs : '');
      return;
    }
  }

  if (isRewriteTarget) {
    const candidates = [
      req.headers['x-vercel-original-url'],
      req.headers['x-forwarded-uri'],
      req.headers['x-original-uri'],
      req.headers['x-invoke-path'],
      req.headers['x-matched-path'],
    ];
    for (const candidate of candidates) {
      const value = Array.isArray(candidate) ? candidate[0] : candidate;
      const safe = extractSafePath(value);
      if (safe) {
        const merged = new URLSearchParams(parsed.searchParams);
        merged.delete('__exitramp_path');
        if (safe.search) {
          const extra = new URLSearchParams(safe.search);
          for (const [k, v] of extra.entries()) {
            if (!merged.has(k)) merged.append(k, v);
          }
        }
        const qs = merged.toString();
        req.url = safe.pathname + (qs ? '?' + qs : '');
        return;
      }
    }
  }
}

module.exports = async (req, res) => {
  restoreOriginalUrl(req);
  return requestListener(req, res);
};
