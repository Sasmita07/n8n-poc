import type { Context, MiddlewareHandler } from 'hono';
import { createHmac, timingSafeEqual, randomBytes } from 'node:crypto';

export type AuthRole = 'admin' | 'operator' | 'approver' | 'viewer';

export interface AuthIdentity {
  subject: string;
  role: AuthRole;
  email?: string;
  source: 'jwt' | 'api-key' | 'oauth' | 'disabled';
}

const issuedApiKeys = new Map<string, AuthRole>();

function env(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

export function authEnabled(): boolean {
  return (env('AUTH_ENABLED') || 'false').toLowerCase() === 'true';
}

export function jwtSecret(): string {
  return (
    env('JWT_SECRET') || env('AUTH_JWT_SECRET') || 'n8n-poc-development-secret'
  );
}

export function base64UrlEncode(value: string | Buffer): string {
  return Buffer.from(value).toString('base64url');
}

export function signJwt(
  claims: Record<string, unknown>,
  expiresInSeconds = 3600,
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const payload = base64UrlEncode(
    JSON.stringify({
      iat: now,
      exp: now + expiresInSeconds,
      iss: env('JWT_ISSUER'),
      aud: env('JWT_AUDIENCE'),
      ...claims,
    }),
  );
  const unsigned = `${header}.${payload}`;
  const signature = createHmac('sha256', jwtSecret())
    .update(unsigned)
    .digest('base64url');
  return `${unsigned}.${signature}`;
}

export function verifyJwt(token: string): Record<string, unknown> | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const unsigned = `${parts[0]}.${parts[1]}`;
  const expected = createHmac('sha256', jwtSecret())
    .update(unsigned)
    .digest('base64url');
  const actual = Buffer.from(parts[2]);
  const expectedBuffer = Buffer.from(expected);
  if (
    actual.length !== expectedBuffer.length ||
    !timingSafeEqual(actual, expectedBuffer)
  )
    return null;

  try {
    const claims = JSON.parse(
      Buffer.from(parts[1], 'base64url').toString('utf8'),
    ) as Record<string, unknown>;
    const now = Math.floor(Date.now() / 1000);
    if (typeof claims.exp === 'number' && claims.exp < now) return null;
    if (typeof claims.nbf === 'number' && claims.nbf > now) return null;
    if (env('JWT_ISSUER') && claims.iss !== env('JWT_ISSUER')) return null;
    if (env('JWT_AUDIENCE') && claims.aud !== env('JWT_AUDIENCE')) return null;
    return claims;
  } catch {
    return null;
  }
}

function normalizeRole(value: unknown): AuthRole {
  const role = String(value || '').toLowerCase();
  return role === 'admin' ||
    role === 'operator' ||
    role === 'approver' ||
    role === 'viewer'
    ? role
    : 'viewer';
}

function configureApiKeys(): Map<string, AuthRole> {
  const keys = new Map(issuedApiKeys);
  const configured = env('API_KEYS') || env('AUTH_API_KEYS') || '';
  for (const entry of configured.split(',')) {
    const [key, role] = entry.trim().split(':', 2);
    if (key) keys.set(key, normalizeRole(role));
  }
  const single = env('API_KEY') || env('AUTH_API_KEY');
  if (single)
    keys.set(
      single,
      normalizeRole(env('API_KEY_ROLE') || env('AUTH_API_KEY_ROLE') || 'admin'),
    );
  return keys;
}

export function issueApiKey(role: AuthRole = 'viewer'): {
  key: string;
  role: AuthRole;
} {
  const key = `n8n_${randomBytes(24).toString('base64url')}`;
  issuedApiKeys.set(key, role);
  return { key, role };
}

export function revokeApiKey(key: string): boolean {
  return issuedApiKeys.delete(key);
}

export function getApiKeyRole(key: string): AuthRole | undefined {
  return configureApiKeys().get(key);
}

function extractApiKey(c: Context): string | undefined {
  const xApiKey = c.req.header('x-api-key')?.trim();
  if (xApiKey) return xApiKey;
  const n8nKey = c.req.header('x-n8n-api-key')?.trim();
  if (n8nKey) return n8nKey;
  const queryApiKey = c.req.query('api_key')?.trim();
  if (queryApiKey) return queryApiKey;
  const authorization = c.req.header('authorization')?.trim();
  if (!authorization) return undefined;
  if (/^ApiKey\s+/i.test(authorization))
    return authorization.replace(/^ApiKey\s+/i, '').trim();
  return undefined;
}

export function getAuthIdentity(c: Context): AuthIdentity | undefined {
  return c.get('auth') as AuthIdentity | undefined;
}

export function requireRoles(...roles: AuthRole[]): MiddlewareHandler {
  return async (c, next) => {
    if (!authEnabled()) return next();
    const identity = getAuthIdentity(c);
    if (!identity)
      return c.json({ success: false, error: 'Authentication required' }, 401);
    if (!roles.includes(identity.role)) {
      return c.json(
        { success: false, error: 'Insufficient role permissions' },
        403,
      );
    }
    await next();
  };
}

export const authMiddleware: MiddlewareHandler = async (c, next) => {
  if (
    c.req.path === '/oauth/token' ||
    c.req.path === '/api/v1/auth/token' ||
    c.req.path === '/api/v1/auth/jwt' ||
    c.req.path === '/api/v1/auth/login' ||
    c.req.path === '/api/v1/auth/setup' ||
    c.req.path === '/api/v1/auth/signup' ||
    c.req.path === '/api/v1/auth/status'
  ) {
    c.set('auth', {
      subject: 'anonymous',
      role: 'viewer',
      source: 'disabled',
    } satisfies AuthIdentity);
    return next();
  }
  if (!authEnabled()) {
    c.set('auth', {
      subject: 'anonymous',
      role: 'admin',
      source: 'disabled',
    } satisfies AuthIdentity);
    return next();
  }

  const apiKey = extractApiKey(c);
  if (apiKey) {
    const role = configureApiKeys().get(apiKey);
    if (role) {
      c.set('auth', {
        subject: 'api-key',
        role,
        source: 'api-key',
      } satisfies AuthIdentity);
      return next();
    }
  }

  const authorization = c.req.header('authorization')?.trim();
  const bearerToken =
    authorization && /^Bearer\s+/i.test(authorization)
      ? authorization.replace(/^Bearer\s+/i, '').trim()
      : c.req.query('access_token')?.trim();
  if (bearerToken) {
    const claims = verifyJwt(bearerToken);
    if (claims) {
      const role = normalizeRole(claims.role);
      const subject = String(
        claims.sub || claims.subject || claims.email || 'oauth-user',
      );
      c.set('auth', {
        subject,
        email: typeof claims.email === 'string' ? claims.email : undefined,
        role,
        source: 'oauth',
      } satisfies AuthIdentity);
      return next();
    }
  }

  return c.json(
    { success: false, error: 'Authentication required or invalid credentials' },
    401,
  );
};

export const rbacMiddleware: MiddlewareHandler = async (c, next) => {
  if (!authEnabled()) return next();

  const method = c.req.method.toUpperCase();
  const path = c.req.path;
  if (path.startsWith('/api/v1/auth/') || path === '/oauth/token')
    return next();

  let allowed: AuthRole[];
  if (method === 'GET') {
    allowed = ['admin', 'operator', 'approver', 'viewer'];
  } else if (path.includes('/approvals/') && path.endsWith('/decision')) {
    allowed = ['admin', 'approver', 'operator'];
  } else if (path.includes('/approvals')) {
    allowed = ['admin', 'operator', 'approver'];
  } else if (
    path.startsWith('/api/v1/setup') ||
    path.includes('/activate') ||
    path.startsWith('/api/v1/workflows') ||
    path.startsWith('/api/v1/ai') ||
    path.startsWith('/api/v1/email')
  ) {
    allowed = ['admin', 'operator'];
  } else {
    allowed = ['admin', 'operator'];
  }

  return requireRoles(...allowed)(c, next);
};
