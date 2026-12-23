/**
 * Vercel Serverless Function Entry Point
 * Preserves the original /api/* request path across Vercel rewrites
 * and forwards to EXITRAMP FSM Data Vault server handler.
 */
const requestListener = require('../server');

const REWRITE_FILES = new Set(['/api/index.js', '/api/index', '/api', '/api/']);
const PARAM_KEYS = ['__p', '__exitramp_path', 'path'];

function isUninterpolatedPlaceholder(val) {
  return val.includes('$1') || val.includes(':path');
}

function normalizeApiPath(raw, ensureApiPrefix = false) {
  if (raw == null) return null;
  const str = Array.isArray(raw) ? raw.join('/') : String(raw);
  let trimmed = str.trim();
  if (!trimmed || trimmed.startsWith('//') || isUninterpolatedPlaceholder(trimmed)) return null;

  const qIdx = trimmed.indexOf('?');
  let pathname = qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed;
  const search = qIdx >= 0 ? trimmed.slice(qIdx + 1) : '';

  if (!pathname.startsWith('/')) {
    pathname = (ensureApiPrefix ? '/api/' : '/') + pathname;
  } else if (ensureApiPrefix && !pathname.startsWith('/api/')) {
    pathname = '/api' + pathname;
  }

  // Guard against accidental double /api/api/ prefix
  pathname = pathname.replace(/^\/api\/api(\/|$)/, '/api$1');

  if (REWRITE_FILES.has(pathname)) return null;
  return { pathname, search };
}

function mergeSearch(baseParams, extraSearch) {
  if (!extraSearch) return;
  const extra = new URLSearchParams(extraSearch);
  for (const [k, v] of extra.entries()) {
    if (!PARAM_KEYS.includes(k) && !baseParams.has(k)) {
      baseParams.append(k, v);
    }
  }
}

function buildFinalUrl(pathname, params) {
  for (const k of PARAM_KEYS) params.delete(k);
  const qs = params.toString();
  return pathname + (qs ? '?' + qs : '');
}

function extractFromRouteMatches(headerVal) {
  if (!headerVal || typeof headerVal !== 'string') return null;
  const params = new URLSearchParams(headerVal);
  for (const key of ['__p', 'path', '1', '0', 'nxtPpath']) {
    const val = params.get(key);
    if (val) {
      const normalized = normalizeApiPath(val, true);
      if (normalized) return normalized;
    }
  }
  return null;
}

function restoreOriginalUrl(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  const parsed = new URL(req.url || '/', `${proto}://${host}`);
  const params = new URLSearchParams(parsed.searchParams);

  // 1. If req.url already has a real non-index API path, keep it (cleaning any leftover rewrite params)
  if (!REWRITE_FILES.has(parsed.pathname)) {
    const cleanPath = parsed.pathname.replace(/^\/api\/api(\/|$)/, '/api$1');
    req.url = buildFinalUrl(cleanPath, params);
    return;
  }

  // 2. Check explicit rewrite query parameters on req.url (__p, __exitramp_path, path)
  for (const key of PARAM_KEYS) {
    const all = parsed.searchParams.getAll(key);
    if (all.length > 0) {
      const joined = all.length > 1 ? all.join('/') : all[0];
      const safe = normalizeApiPath(joined, key !== '__exitramp_path');
      if (safe) {
        mergeSearch(params, safe.search);
        req.url = buildFinalUrl(safe.pathname, params);
        return;
      }
    }
  }

  // 3. Check pre-parsed req.query injected by Vercel Node runtime
  if (req.query && typeof req.query === 'object') {
    for (const key of PARAM_KEYS) {
      if (req.query[key] != null) {
        const safe = normalizeApiPath(req.query[key], key !== '__exitramp_path');
        if (safe) {
          mergeSearch(params, safe.search);
          req.url = buildFinalUrl(safe.pathname, params);
          return;
        }
      }
    }
  }

  // 4. Check Vercel's x-now-route-matches header
  const routeMatchesHeader = req.headers['x-now-route-matches'];
  const fromMatches = extractFromRouteMatches(
    Array.isArray(routeMatchesHeader) ? routeMatchesHeader[0] : routeMatchesHeader
  );
  if (fromMatches) {
    mergeSearch(params, fromMatches.search);
    req.url = buildFinalUrl(fromMatches.pathname, params);
    return;
  }

  // 5. Check standard proxy original-path headers
  const headerCandidates = [
    req.headers['x-vercel-original-url'],
    req.headers['x-forwarded-uri'],
    req.headers['x-original-uri'],
    req.headers['x-invoke-path'],
    req.headers['x-matched-path'],
  ];
  for (const candidate of headerCandidates) {
    const val = Array.isArray(candidate) ? candidate[0] : candidate;
    const safe = normalizeApiPath(val, false);
    if (safe) {
      mergeSearch(params, safe.search);
      req.url = buildFinalUrl(safe.pathname, params);
      return;
    }
  }
}

module.exports = async (req, res) => {
  restoreOriginalUrl(req);
  return requestListener(req, res);
};
