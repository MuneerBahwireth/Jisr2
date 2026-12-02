const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

let memorySessionToken = null;

export function setSessionToken(token) {
  memorySessionToken = typeof token === 'string' && token.trim() ? token.trim() : null;
}

export function clearSessionToken() {
  memorySessionToken = null;
}

export async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'fetch',
      ...(memorySessionToken ? { Authorization: `Bearer ${memorySessionToken}` } : {}),
      ...options.headers,
    },
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('تعذّر الاتصال بالخادم. حاول مرة أخرى.');
  }

  if (!response.ok) {
    if (response.status === 401 && path !== '/auth/login') {
      memorySessionToken = null;
    }
    const err = new Error(data?.error || 'حدث خطأ غير متوقع.');
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const apiGet = (path) => apiRequest(path);
export const apiPost = (path, body = {}) =>
  apiRequest(path, { method: 'POST', body: JSON.stringify(body) });
export const apiPut = (path, body = {}) =>
  apiRequest(path, { method: 'PUT', body: JSON.stringify(body) });
export const apiPatch = (path, body = {}) =>
  apiRequest(path, { method: 'PATCH', body: JSON.stringify(body) });
