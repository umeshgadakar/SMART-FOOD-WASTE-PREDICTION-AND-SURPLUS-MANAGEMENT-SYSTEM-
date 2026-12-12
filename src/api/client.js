const BASE_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const REQUEST_TIMEOUT_MS = 60000;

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
  if (!BASE_URL) {
    throw new ApiError({
      message: 'VITE_API_URL is not configured. Check your frontend .env settings.',
      status: 0,
      code: 'config_error',
    });
  }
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
    timeoutMs = REQUEST_TIMEOUT_MS,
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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    const requestUrl = buildUrl(path, params);
    response = await fetch(requestUrl, {
      method,
      headers: requestHeaders,
      cache: 'no-store',
      signal: controller.signal,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err?.name === 'AbortError') {
      throw new ApiError({
        message: 'The server is waking up, please wait a moment and try again.',
        status: 408,
        code: 'timeout_error',
      });
    }
    throw new ApiError({
      message: 'Cannot reach the server. Please check that the backend is running.',
      status: 0,
      code: 'network_error',
    });
  } finally {
    clearTimeout(timeoutId);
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
    let fallbackDetail = response.statusText || `HTTP ${response.status} request failed.`;
    try {
      const rawText = await response.text();
      if (rawText) {
        try {
          payload = JSON.parse(rawText);
        } catch {
          if (!rawText.trim().startsWith('<')) {
            fallbackDetail = rawText.trim();
          }
        }
      }
    } catch {
      // ignore body read failure
    }

    throw new ApiError({
      message: payload.detail || payload.message || fallbackDetail,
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
