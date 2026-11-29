const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export class ApiClientError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', fieldErrors = undefined } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiRequest(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers || {})
  };

  let response;
  try {
    response = await fetch(url, {
      ...options,
      headers
    });
  } catch {
    throw new ApiClientError(
      'Unable to reach the ShopSense server. Please check that the backend is running.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    throw new ApiClientError('Received an unexpected response from the server.', {
      status: response.status,
      code: 'INVALID_RESPONSE'
    });
  }

  if (!response.ok || !payload?.success) {
    const err = payload?.error || {};
    throw new ApiClientError(err.message || 'Request failed.', {
      status: response.status,
      code: err.code || 'REQUEST_FAILED',
      fieldErrors: err.fieldErrors
    });
  }

  return payload;
}

export const healthApi = {
  check() {
    return apiRequest('/api/health');
  }
};
