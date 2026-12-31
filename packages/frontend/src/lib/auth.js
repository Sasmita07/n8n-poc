export const AUTH_STORAGE_KEY = 'n8n-poc-auth';

export function saveAuthSession(session) {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
}

export function getAuthSession() {
  try {
    const stored = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!stored) return null;
    const session = JSON.parse(stored);
    if (session.expiresAt && Date.now() >= session.expiresAt) {
      clearAuthSession();
      return null;
    }
    if (session.accessToken) {
      const claims = decodeJwt(session.accessToken);
      if (claims.exp && Date.now() >= claims.exp * 1000) {
        clearAuthSession();
        return null;
      }
    }
    return session;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  localStorage.removeItem(AUTH_STORAGE_KEY);
}

export function decodeJwt(token) {
  try {
    const payload = token.split('.')[1];
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(window.atob(normalized));
  } catch {
    return {};
  }
}

export function getAuthHeaders(contentType) {
  const session = getAuthSession();
  const headers = {};
  if (contentType) headers['Content-Type'] = contentType;
  if (session?.accessToken)
    headers.Authorization = `Bearer ${session.accessToken}`;
  else if (session?.apiKey) headers['X-API-Key'] = session.apiKey;
  return headers;
}

export function notifyAuthenticationRequired() {
  clearAuthSession();
  window.dispatchEvent(new CustomEvent('n8n-auth-required'));
}

export async function getServerIdentity() {
  const session = getAuthSession();
  if (!session?.accessToken) return null;
  const response = await fetch('http://localhost:3000/api/v1/auth/me', {
    headers: { Authorization: `Bearer ${session.accessToken}` },
  });
  if (!response.ok) return null;
  return response.json();
}
