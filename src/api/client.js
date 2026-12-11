const BASE_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1'
).replace(/\/+$/, '');

export const TOKEN_STORAGE_KEY = 'fp_access_token';
export const USER_STORAGE_KEY = 'fp_user';

let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export function getStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor({ message, field = null, index = null, status = 500, code = 'error' }) {
    super(message);
    this.name = 'ApiError';
    this.field = field;
    this.index = index;
    this.status = status;
    this.code = code;
  }
}

function buildUrl(path, params) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${BASE_URL}${normalizedPath}`);
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    });
  }
  return url.toString();
}

export async function apiRequest(
  path,
  {
    method = 'GET',
    body,
    params,
    headers = {},
    responseType = 'json',
    skipAuthRedirect = false,
  } = {}
) {
  const token = getStoredToken();
  const requestHeaders = { ...headers };

  if (body !== undefined && !(body instanceof FormData) && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  if (token && !requestHeaders.Authorization) {
    requestHeaders.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(buildUrl(path, params), {
      method,
      headers: requestHeaders,
      cache: 'no-store',
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch {
    throw new ApiError({
      message: 'Cannot reach the server. Please check that the backend is running.',
      status: 0,
      code: 'network_error',
    });
  }

  if (response.status === 401) {
    let detail = 'Session expired, please log in again';
    try {
      const errData = await response.json();
      if (errData?.detail && skipAuthRedirect) {
        detail = errData.detail;
      }
    } catch {
      // ignore JSON parse failure
    }

    if (!skipAuthRedirect) {
      try {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
        sessionStorage.removeItem(USER_STORAGE_KEY);
      } catch {
        // ignore storage error
      }
      if (unauthorizedHandler) {
        unauthorizedHandler();
      }
    }

    throw new ApiError({
      message: detail,
      status: 401,
      code: 'unauthorized',
    });
  }

  if (!response.ok) {
    let payload = {};
    try {
      payload = await response.json();
    } catch {
      payload = { detail: response.statusText || 'Request failed' };
    }

    throw new ApiError({
      message: payload.detail || 'Something went wrong. Please try again.',
      field: payload.field ?? null,
      index: payload.index ?? null,
      status: response.status,
      code: payload.code || 'api_error',
    });
  }

  if (responseType === 'blob') {
    return response.blob();
  }

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export const apiClient = {
  get: (path, options = {}) => apiRequest(path, { ...options, method: 'GET' }),
  post: (path, body, options = {}) => apiRequest(path, { ...options, method: 'POST', body }),
  put: (path, body, options = {}) => apiRequest(path, { ...options, method: 'PUT', body }),
  delete: (path, options = {}) => apiRequest(path, { ...options, method: 'DELETE' }),
};
