export type ErrorCauseClass = 'network' | 'permission' | 'not_found' | 'server' | 'unknown';

export interface SerializedApiError {
  message: string;
  status?: number;
  requestId?: string;
  causeClass: ErrorCauseClass;
  detail?: string;
}

export interface ApiErrorOptions {
  requestId?: string;
  causeClass?: ErrorCauseClass;
  detail?: string;
}

export function classifyHttpStatus(status: number): ErrorCauseClass {
  if (status === 401 || status === 403) {
    return 'permission';
  }
  if (status === 404) {
    return 'not_found';
  }
  if (status >= 500) {
    return 'server';
  }
  if (status === 0) {
    return 'network';
  }
  return 'unknown';
}

export class ApiError extends Error {
  status: number;
  requestId?: string;
  causeClass: ErrorCauseClass;
  detail?: string;

  constructor(status: number, message: string, options: ApiErrorOptions = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.requestId = options.requestId;
    this.causeClass = options.causeClass ?? classifyHttpStatus(status);
    this.detail = options.detail;
  }
}

export function serializeApiError(err: unknown): SerializedApiError {
  if (err instanceof ApiError) {
    return {
      message: err.message,
      status: err.status,
      requestId: err.requestId,
      causeClass: err.causeClass,
      detail: err.detail,
    };
  }
  if (err instanceof Error) {
    const msgLower = err.message.toLowerCase();
    const isNetwork =
      err instanceof TypeError ||
      msgLower.includes('failed to fetch') ||
      msgLower.includes('networkerror');
    return {
      message: err.message,
      causeClass: isNetwork ? 'network' : 'unknown',
    };
  }
  if (typeof err === 'string') {
    return {
      message: err,
      causeClass: 'unknown',
    };
  }
  if (err && typeof err === 'object') {
    const obj = err as Record<string, unknown>;
    const message = typeof obj.message === 'string' ? obj.message : 'Unknown error';
    const status = typeof obj.status === 'number' ? obj.status : undefined;
    const requestId = typeof obj.requestId === 'string' ? obj.requestId : undefined;
    const causeClass =
      obj.causeClass === 'network' ||
      obj.causeClass === 'permission' ||
      obj.causeClass === 'not_found' ||
      obj.causeClass === 'server' ||
      obj.causeClass === 'unknown'
        ? obj.causeClass
        : status !== undefined
          ? classifyHttpStatus(status)
          : 'unknown';
    const detail = typeof obj.detail === 'string' ? obj.detail : undefined;
    return { message, status, requestId, causeClass, detail };
  }
  return {
    message: 'Unknown error',
    causeClass: 'unknown',
  };
}

let activeApiTenantId: string | null = null;

export function setApiTenantId(tenantId: string | null): void {
  const normalized = typeof tenantId === 'string' ? tenantId.trim() : '';
  activeApiTenantId = normalized.length > 0 ? normalized : null;
}

export function getApiTenantId(): string | null {
  return activeApiTenantId;
}

export async function apiFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (activeApiTenantId && !headers.has('X-Tenant-ID')) {
    headers.set('X-Tenant-ID', activeApiTenantId);
  }
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(0, 'Unable to reach the server', {
      causeClass: 'network',
      detail: err instanceof Error ? err.message : String(err),
    });
  }

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    let requestId: string | undefined = response.headers.get('X-Request-ID') ?? undefined;
    try {
      const body = (await response.json()) as {
        request_id?: string;
        detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>;
      };
      if (!requestId && typeof body.request_id === 'string' && body.request_id) {
        requestId = body.request_id;
      }
      if (typeof body.detail === 'string' && body.detail) {
        detail = `${detail}: ${body.detail}`;
      } else if (Array.isArray(body.detail) && body.detail.length > 0) {
        const formatted = body.detail
          .map((item) => {
            const loc = Array.isArray(item.loc) ? item.loc.map(String).join('.') : '';
            const msg = item.msg ?? 'Validation error';
            return loc.length > 0 ? `${loc}: ${msg}` : msg;
          })
          .join('; ');
        if (formatted) {
          detail = `${detail}: ${formatted}`;
        }
      }
    } catch {
      // keep status-only detail when response is non-JSON
    }
    throw new ApiError(response.status, detail, {
      requestId,
      causeClass: classifyHttpStatus(response.status),
      detail,
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
