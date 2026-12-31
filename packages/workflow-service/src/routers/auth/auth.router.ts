import { OpenAPIHono, createRoute, z } from '@hono/zod-openapi';
import {
  authEnabled,
  authMiddleware,
  getAuthIdentity,
  getApiKeyRole,
  issueApiKey,
  jwtSecret,
  revokeApiKey,
  signJwt,
} from '../../middlewares/auth.middleware';
import type { AuthRole } from '../../middlewares/auth.middleware';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const authRouter = new OpenAPIHono();

interface BootstrapUser {
  username: string;
  passwordHash: string;
  salt: string;
  role: AuthRole;
  email?: string;
}

const bootstrapUsers = new Map<string, BootstrapUser>();

function hashPassword(password: string): { hash: string; salt: string } {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password: string, user: BootstrapUser): boolean {
  const actual = scryptSync(password, user.salt, 64);
  const expected = Buffer.from(user.passwordHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function hasConfiguredUsers(): boolean {
  return Boolean(
    process.env.AUTH_USERNAME?.trim() ||
    process.env.AUTH_USERS?.trim() ||
    bootstrapUsers.size,
  );
}

function parseBasic(
  value: string | undefined,
): { username: string; password: string } | null {
  if (!value?.startsWith('Basic ')) return null;
  try {
    const decoded = Buffer.from(value.slice(6), 'base64').toString('utf8');
    const colon = decoded.indexOf(':');
    if (colon < 0) return null;
    return {
      username: decoded.slice(0, colon),
      password: decoded.slice(colon + 1),
    };
  } catch {
    return null;
  }
}

function normalizeRole(value: unknown): AuthRole {
  const role = String(value || 'viewer').toLowerCase();
  return role === 'admin' ||
    role === 'operator' ||
    role === 'approver' ||
    role === 'viewer'
    ? role
    : 'viewer';
}

const tokenSchema = z.object({
  grant_type: z.string().optional(),
  apiKey: z.string().optional(),
  api_key: z.string().optional(),
  subject: z.string().optional(),
  email: z.string().email().optional(),
  role: z.enum(['admin', 'operator', 'approver', 'viewer']).optional(),
  expiresIn: z.number().int().positive().max(86400).optional(),
});

async function tokenHandler(c: any) {
  if (!authEnabled()) {
    const body = tokenSchema.safeParse(await c.req.json().catch(() => ({})));
    const value = body.success ? body.data : {};
    const role = normalizeRole(value.role);
    const subject = value.subject || value.email || 'development-user';
    return c.json({
      access_token: signJwt({ sub: subject, email: value.email, role }),
      token_type: 'Bearer',
      expires_in: value.expiresIn || 3600,
    });
  }

  const body = tokenSchema.safeParse(await c.req.json().catch(() => ({})));
  const value = body.success ? body.data : {};
  const basic = parseBasic(c.req.header('authorization'));

  const configuredKey =
    process.env.API_KEY?.trim() || process.env.AUTH_API_KEY?.trim();
  const candidateKey =
    c.req.header('x-api-key') || value.apiKey || value.api_key;
  const validKey =
    candidateKey &&
    (candidateKey === configuredKey ||
      Boolean(getApiKeyRole(candidateKey)) ||
      process.env.AUTH_API_KEYS?.split(',').some(
        (entry) => entry.trim().split(':')[0] === candidateKey,
      ));

  const username = basic?.username || process.env.AUTH_USERNAME;
  const password = basic?.password || process.env.AUTH_PASSWORD;
  const validUser =
    username &&
    password &&
    basic?.username === username &&
    basic?.password === password;

  if (!validKey && !validUser) {
    return c.json(
      {
        error: 'invalid_client',
        error_description: 'Invalid client credentials',
      },
      401,
    );
  }

  const subject = value.subject || basic?.username || 'oauth-client';
  const role = validKey
    ? getApiKeyRole(candidateKey as string) || 'viewer'
    : normalizeRole(value.role || 'operator');
  const expiresIn = value.expiresIn || 3600;
  return c.json({
    access_token: signJwt(
      { sub: subject, email: value.email, role },
      expiresIn,
    ),
    token_type: 'Bearer',
    expires_in: expiresIn,
  });
}

for (const path of ['/api/v1/auth/token', '/oauth/token', '/api/v1/auth/jwt']) {
  authRouter.post(path, tokenHandler as any);
}

const issueRoute = createRoute({
  method: 'post',
  path: '/api/v1/auth/api-keys',
  tags: ['Authentication'],
  summary: 'Issue an API key',
  request: {
    body: {
      content: {
        'application/json': {
          schema: z.object({
            role: z
              .enum(['admin', 'operator', 'approver', 'viewer'])
              .optional(),
          }),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'API key issued',
      content: {
        'application/json': {
          schema: z.object({
            success: z.boolean(),
            key: z.string(),
            role: z.string(),
          }),
        },
      },
    },
    403: { description: 'Forbidden' },
  },
});

authRouter.use('/api/v1/auth/api-keys', authMiddleware);
authRouter.openapi(issueRoute, async (c) => {
  const identity = getAuthIdentity(c);
  if (!identity || identity.role !== 'admin') {
    return c.json({ success: false, error: 'Admin role required' }, 403);
  }
  const body = (await c.req.json().catch(() => ({}))) as { role?: AuthRole };
  const issued = issueApiKey(normalizeRole(body.role));
  return c.json({ success: true, ...issued }, 200);
});

const revokeRoute = createRoute({
  method: 'delete',
  path: '/api/v1/auth/api-keys/{key}',
  tags: ['Authentication'],
  summary: 'Revoke an issued API key',
  request: { params: z.object({ key: z.string() }) },
  responses: {
    200: { description: 'API key revoked' },
    404: { description: 'API key not found' },
  },
});

authRouter.use('/api/v1/auth/api-keys/*', authMiddleware);
authRouter.openapi(revokeRoute, async (c) => {
  const identity = getAuthIdentity(c);
  if (!identity || identity.role !== 'admin') {
    return c.json({ success: false, error: 'Admin role required' }, 403);
  }
  const { key } = c.req.valid('param');
  if (!revokeApiKey(key))
    return c.json({ success: false, error: 'API key not found' }, 404);
  return c.json({ success: true, message: 'API key revoked' }, 200);
});

const setupSchema = z.object({
  username: z.string().trim().min(3).max(200),
  password: z.string().min(8).max(500),
  email: z.email(),
});

authRouter.post('/api/v1/auth/setup', async (c) => {
  if (!authEnabled()) {
    return c.json({ success: false, error: 'Authentication is disabled' }, 400);
  }
  if (hasConfiguredUsers()) {
    return c.json(
      { success: false, error: 'Initial setup is already complete' },
      409,
    );
  }

  const parsed = setupSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json(
      {
        success: false,
        error:
          'Username (3+ characters), password (8+ characters), and email are required',
      },
      400,
    );
  }

  const { hash, salt } = hashPassword(parsed.data.password);
  bootstrapUsers.set(parsed.data.username, {
    username: parsed.data.username,
    passwordHash: hash,
    salt,
    role: 'admin',
    email: parsed.data.email,
  });

  const expiresIn = 3600;
  const accessToken = signJwt(
    {
      sub: parsed.data.username,
      email: parsed.data.email,
      role: 'admin',
    },
    expiresIn,
  );

  return c.json({
    success: true,
    message: 'Initial admin account created',
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
  });
});

authRouter.get('/api/v1/auth/status', (c) => {
  return c.json({
    success: true,
    authenticationEnabled: authEnabled(),
    setupRequired: authEnabled() && !hasConfiguredUsers(),
  });
});

authRouter.use('/api/v1/auth/me', authMiddleware);
authRouter.get('/api/v1/auth/me', (c) => {
  const identity = getAuthIdentity(c);
  if (!identity) {
    return c.json({ success: false, error: 'Authentication required' }, 401);
  }
  return c.json({
    success: true,
    subject: identity.subject,
    email: identity.email,
    role: identity.role,
    source: identity.source,
  });
});

const loginSchema = z.object({
  username: z.string().min(1).max(200),
  password: z.string().min(1).max(500),
});

function getLoginUser(username: string): {
  username: string;
  password: string;
  role: AuthRole;
  email?: string;
} | null {
  const users =
    process.env.AUTH_USERS?.split(',')
      .map((entry) => entry.trim())
      .filter(Boolean) || [];
  for (const entry of users) {
    const [configuredUsername, password, role, email] = entry.split(':');
    if (configuredUsername === username) {
      return {
        username: configuredUsername,
        password,
        role: normalizeRole(role),
        email: email || undefined,
      };
    }
  }

  const fallbackUsername = process.env.AUTH_USERNAME?.trim();
  const fallbackPassword = process.env.AUTH_PASSWORD;
  if (fallbackUsername === username && fallbackPassword) {
    return {
      username,
      password: fallbackPassword,
      role: normalizeRole(process.env.AUTH_ROLE),
      email: process.env.AUTH_EMAIL?.trim() || undefined,
    };
  }
  return null;
}

authRouter.post('/api/v1/auth/login', async (c) => {
  if (!authEnabled()) {
    return c.json({ success: false, error: 'Authentication is disabled' }, 400);
  }
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json(
      { success: false, error: 'Username and password are required' },
      400,
    );
  }

  const bootstrapUser = bootstrapUsers.get(parsed.data.username);
  if (bootstrapUser && verifyPassword(parsed.data.password, bootstrapUser)) {
    const expiresIn = 3600;
    const accessToken = signJwt(
      {
        sub: bootstrapUser.username,
        email: bootstrapUser.email,
        role: bootstrapUser.role,
      },
      expiresIn,
    );
    return c.json({
      success: true,
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: expiresIn,
    });
  }

  const configuredUser = getLoginUser(parsed.data.username);
  if (!configuredUser || parsed.data.password !== configuredUser.password) {
    return c.json(
      { success: false, error: 'Invalid username or password' },
      401,
    );
  }

  const expiresIn = 3600;
  const accessToken = signJwt(
    {
      sub: configuredUser.username,
      email: configuredUser.email,
      role: configuredUser.role,
    },
    expiresIn,
  );

  return c.json({
    success: true,
    access_token: accessToken,
    token_type: 'Bearer',
    expires_in: expiresIn,
  });
});

const inviteSchema = z.object({
  username: z.string().trim().min(3).max(200),
  password: z.string().min(8).max(500),
  email: z.email(),
  role: z.enum(['admin', 'operator', 'approver', 'viewer']),
});

authRouter.post('/api/v1/auth/signup', async (c) => {
  return c.json(
    {
      success: false,
      error:
        'Public sign-up is disabled. Ask an administrator for an invitation.',
    },
    403,
  );
});

authRouter.use('/api/v1/auth/users', authMiddleware);

authRouter.get('/api/v1/auth/users', (c) => {
  const identity = getAuthIdentity(c);
  if (identity?.role !== 'admin') {
    return c.json({ success: false, error: 'Admin role required' }, 403);
  }

  const users = new Map<
    string,
    {
      username: string;
      email?: string;
      role: AuthRole;
      source: 'environment' | 'invitation';
    }
  >();

  for (const entry of process.env.AUTH_USERS?.split(',')
    .map((value) => value.trim())
    .filter(Boolean) || []) {
    const [username, , role, email] = entry.split(':');
    if (username)
      users.set(username, {
        username,
        email: email || undefined,
        role: normalizeRole(role),
        source: 'environment',
      });
  }

  const fallbackUsername = process.env.AUTH_USERNAME?.trim();
  if (fallbackUsername) {
    users.set(fallbackUsername, {
      username: fallbackUsername,
      email: process.env.AUTH_EMAIL?.trim() || undefined,
      role: normalizeRole(process.env.AUTH_ROLE),
      source: 'environment',
    });
  }

  for (const [username, user] of bootstrapUsers) {
    users.set(username, {
      username,
      email: user.email,
      role: user.role,
      source: 'invitation',
    });
  }

  return c.json({ success: true, users: [...users.values()] });
});

authRouter.post('/api/v1/auth/users/invite', async (c) => {
  const identity = getAuthIdentity(c);
  if (identity?.role !== 'admin') {
    return c.json({ success: false, error: 'Admin role required' }, 403);
  }

  const parsed = inviteSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json(
      {
        success: false,
        error: 'Username, password, email, and role are required',
      },
      400,
    );
  }
  if (
    bootstrapUsers.has(parsed.data.username) ||
    getLoginUser(parsed.data.username)
  ) {
    return c.json(
      { success: false, error: 'Username is already registered' },
      409,
    );
  }

  const { hash, salt } = hashPassword(parsed.data.password);
  bootstrapUsers.set(parsed.data.username, {
    username: parsed.data.username,
    passwordHash: hash,
    salt,
    role: parsed.data.role,
    email: parsed.data.email,
  });

  return c.json({
    success: true,
    message: `User ${parsed.data.username} invited as ${parsed.data.role}`,
  });
});
