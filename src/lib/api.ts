let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  const response = await fetch(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text || 'Unexpected response format' };
  }

  if (!response.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: string }).error)
        : `Request failed with status ${response.status}`;
    throw new Error(msg);
  }

  return data as T;
}

export interface SessionUser {
  id: number;
  email: string;
  full_name: string;
  phone?: string;
  role: 'super_admin' | 'society_admin' | 'resident' | 'security_guard' | 'staff';
  society_id: number | null;
  society_name?: string | null;
  resident_id: number | null;
  staff_id: number | null;
  avatar_url?: string | null;
  theme_preference?: 'dark' | 'light';
}
