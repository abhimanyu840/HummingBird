export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiFetch<T>(
  path: string,
  token: string,
  init: RequestInit = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(path, {
    ...init,
    headers,
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const body = (await response.json()) as {
        detail?: string | Array<{ loc?: Array<string | number>; msg?: string }>;
      };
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
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
