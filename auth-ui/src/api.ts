export interface AuthUser {
  id: number;
  user_id: string;
  full_name: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  district: string;
  is_verified: boolean;
  created_at: string;
  updated_at: string;
}

export interface SessionInfo {
  session_id: string;
  expires_at: string;
}

export interface DevPreview {
  verification_token?: string;
  verification_url?: string;
  reset_token?: string;
  otp?: string;
  reset_url?: string;
  expires_at?: string;
  note?: string;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function authFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const resp = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...((options.headers as Record<string, string>) || {}),
    },
    ...options,
  });
  const data = resp.headers.get('content-type')?.includes('application/json')
    ? await resp.json()
    : null;
  if (!resp.ok) {
    throw new ApiError(String(data?.detail || resp.statusText || 'Request failed'), resp.status);
  }
  return data as T;
}

export const authApi = {
  register: (payload: {
    full_name: string;
    email: string;
    password: string;
    confirm_password: string;
  }) =>
    authFetch<{ message: string; user: AuthUser; dev_preview?: DevPreview }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyEmail: (token: string) =>
    authFetch<{ message: string; user: AuthUser }>('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }),

  resendVerification: (email: string) =>
    authFetch<{ message: string; dev_preview?: DevPreview }>('/api/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  login: (email: string, password: string) =>
    authFetch<{ access_token: string; session_id: string; expires_at: string; user: AuthUser }>(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
    ),

  forgotPassword: (email: string) =>
    authFetch<{ message: string; dev_preview?: DevPreview }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (payload: {
    token?: string;
    email?: string;
    otp?: string;
    new_password: string;
    confirm_password: string;
  }) =>
    authFetch<{ message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    authFetch<{ message: string; session_revoked: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  me: () => authFetch<{ user: AuthUser; session: SessionInfo }>('/api/auth/me'),
};
