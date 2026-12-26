import type { components } from './schema';

export type Schemas = components['schemas'];

/** An error with a sentence for the user and a message for each wrong field. */
export class ApiError extends Error {
  readonly status: number;
  readonly fields: Record<string, string>;

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

function csrfToken(): string | undefined {
  const pair = document.cookie.split('; ').find((c) => c.startsWith('XSRF-TOKEN='));
  return pair && decodeURIComponent(pair.slice('XSRF-TOKEN='.length));
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  // The server hands out the token with any answer, so ask for one if it is missing.
  if (method !== 'GET' && !csrfToken()) await fetch('/api/auth/me').catch(() => undefined);
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrfToken() ?? '' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No connection. Nothing was saved. Check the internet and try again.');
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T;
  const problem = await response.json().catch(() => ({}));
  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    window.dispatchEvent(new Event('signed-out'));
  }
  throw new ApiError(
    response.status,
    problem.detail ?? (response.status === 403 ? 'You are not allowed to do this.' : 'Something went wrong. Please try again.'),
    problem.fields,
  );
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: (path: string) => request<void>('DELETE', path),
};
