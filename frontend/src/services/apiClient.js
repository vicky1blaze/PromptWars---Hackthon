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
    response = await fetch(url, { ...options, headers });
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

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      qs.set(key, String(value));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const shopsenseApi = {
  health: () => apiRequest('/api/health'),
  getDashboard: () => apiRequest('/api/dashboard'),
  getSettings: () => apiRequest('/api/settings'),
  updateSettings: (body) =>
    apiRequest('/api/settings', { method: 'PATCH', body: JSON.stringify(body) }),
  listProducts: (params) => apiRequest(`/api/products${buildQuery(params)}`),
  getProductDetail: (id) => apiRequest(`/api/products/${encodeURIComponent(id)}`),
  createProduct: (body) =>
    apiRequest('/api/products', { method: 'POST', body: JSON.stringify(body) }),
  updateProduct: (id, body) =>
    apiRequest(`/api/products/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  receiveBatch: (productId, body) =>
    apiRequest(`/api/products/${encodeURIComponent(productId)}/batches`, {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listSales: (params) => apiRequest(`/api/sales${buildQuery(params)}`),
  recordSale: (body) =>
    apiRequest('/api/sales', { method: 'POST', body: JSON.stringify(body) }),
  listMovements: (params) => apiRequest(`/api/stock-movements${buildQuery(params)}`),
  recordAdjustment: (body) =>
    apiRequest('/api/stock-movements/adjustments', {
      method: 'POST',
      body: JSON.stringify(body)
    }),
  listAlerts: (params) => apiRequest(`/api/alerts${buildQuery(params)}`),
  updateAlertStatus: (id, body) =>
    apiRequest(`/api/alerts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    }),
  recalculateIntelligence: () =>
    apiRequest('/api/intelligence/recalculate', { method: 'POST' }),
  generatePromotion: (body) =>
    apiRequest('/api/promotions/generate', { method: 'POST', body: JSON.stringify(body) }),
  savePromotion: (body) =>
    apiRequest('/api/promotions', { method: 'POST', body: JSON.stringify(body) }),
  listPromotions: (params) => apiRequest(`/api/promotions${buildQuery(params)}`),
  resetDemo: () =>
    apiRequest('/api/demo/reset', { method: 'POST', body: JSON.stringify({ confirm: true }) })
};
