/**
 * Thin fetch wrapper for the PHP REST API.
 *
 * - sends session cookies (credentials: 'include')
 * - keeps the CSRF token and retries once after a 419
 * - unwraps { success, data } envelopes
 * - normalises failures into ApiError so pages can show messages and field
 *   level validation errors
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';
const CSRF_STORAGE_KEY = 'lab-manager-csrf';

let csrfToken = '';
try {
  csrfToken = sessionStorage.getItem(CSRF_STORAGE_KEY) || '';
} catch {
  csrfToken = '';
}

export class ApiError extends Error {
  constructor(message, status = 0, details = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details || {};
  }
}

function setCsrfToken(token) {
  csrfToken = token || '';
  try {
    if (csrfToken) sessionStorage.setItem(CSRF_STORAGE_KEY, csrfToken);
    else sessionStorage.removeItem(CSRF_STORAGE_KEY);
  } catch {
    /* storage can be unavailable in private modes; the token still lives in memory */
  }
}

async function refreshCsrfToken() {
  const response = await fetch(`${BASE_URL}/auth/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new ApiError('Could not reach the server. Please try again.', response.status);
  }

  const payload = await response.json().catch(() => null);
  setCsrfToken(payload?.data?.csrf_token);
}

async function request(method, path, body, retryOnCsrfFailure = true) {
  const headers = { Accept: 'application/json' };
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  if (body !== undefined && !isFormData) {
    headers['Content-Type'] = 'application/json';
  }
  if (csrfToken && method !== 'GET') {
    headers['X-CSRF-Token'] = csrfToken;
  }

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Network error. Check that the API server is running.', 0);
  }

  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  // Expired session token: ask for a fresh one and retry exactly once.
  if (response.status === 419 && retryOnCsrfFailure) {
    await refreshCsrfToken();
    return request(method, path, body, false);
  }

  if (!response.ok) {
    throw new ApiError(
      payload?.message || `Request failed with status ${response.status}.`,
      response.status,
      payload?.errors
    );
  }

  return payload?.data ?? null;
}

export const api = {
  /** Make sure a CSRF token is available before a mutating request. */
  ensureCsrf: async () => {
    if (!csrfToken) await refreshCsrfToken();
    return csrfToken;
  },
  setCsrf: setCsrfToken,
  clearCsrf: () => setCsrfToken(''),
  get: (path) => request('GET', path),
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body = {}) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};
