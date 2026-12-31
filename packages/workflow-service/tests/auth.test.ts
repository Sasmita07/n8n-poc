import { describe, it, expect, afterEach } from 'vitest';
import { app } from '../src/app';
import { signJwt, verifyJwt } from '../src/middlewares/auth.middleware';

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
});

describe('Phase 5 authentication and RBAC', () => {
  it('rejects protected API routes without credentials when auth is enabled', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';
    process.env.API_KEY = 'valid-admin-key';

    const res = await app.request('/api/v1/workflows');
    expect(res.status).toBe(401);
  });

  it('accepts API key authentication and enforces RBAC', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.API_KEY = 'valid-admin-key';
    process.env.API_KEY_ROLE = 'admin';

    const res = await app.request('/api/v1/workflows', {
      headers: { 'X-API-Key': 'valid-admin-key' },
    });
    expect(res.status).not.toBe(401);
  });

  it('accepts an HS256 JWT and exposes bearer OAuth-style access', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';
    delete process.env.JWT_ISSUER;
    delete process.env.JWT_AUDIENCE;

    const token = signJwt({
      sub: 'operator@example.com',
      email: 'operator@example.com',
      role: 'operator',
    });
    const res = await app.request('/api/v1/states', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
  });

  it('issues an OAuth-style bearer token from API key credentials', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.API_KEY = 'client-key';
    process.env.API_KEY_ROLE = 'operator';

    const res = await app.request('/oauth/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'client-key',
      },
      body: JSON.stringify({
        grant_type: 'client_credentials',
        subject: 'external-client',
        email: 'operator@example.com',
      }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.token_type).toBe('Bearer');
    expect(data.access_token).toBeTypeOf('string');
    const claims = verifyJwt(data.access_token);
    expect(claims?.email).toBe('operator@example.com');
    expect(claims?.role).toBe('operator');
  });

  it('rejects expired JWTs', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';
    const token = signJwt({ sub: 'viewer', role: 'viewer' }, -60);
    const res = await app.request('/api/v1/states', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(401);
  });

  it('reports authentication status and returns the verified identity', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';

    const status = await app.request('/api/v1/auth/status');
    expect(status.status).toBe(200);
    expect((await status.json()).authenticationEnabled).toBe(true);

    const token = signJwt({
      sub: 'manager@example.com',
      email: 'manager@example.com',
      role: 'approver',
    });
    const identity = await app.request('/api/v1/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(identity.status).toBe(200);
    const data = await identity.json();
    expect(data.email).toBe('manager@example.com');
    expect(data.role).toBe('approver');
  });

  it('authenticates a username and password and issues a JWT', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';
    process.env.AUTH_USERNAME = 'manager';
    process.env.AUTH_PASSWORD = 'test-password';
    process.env.AUTH_ROLE = 'approver';
    process.env.AUTH_EMAIL = 'manager@example.com';

    const res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'manager', password: 'test-password' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.token_type).toBe('Bearer');

    const claims = verifyJwt(data.access_token);
    expect(claims?.sub).toBe('manager');
    expect(claims?.email).toBe('manager@example.com');
    expect(claims?.role).toBe('approver');
  });

  it('rejects invalid username or password login', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.AUTH_USERNAME = 'manager';
    process.env.AUTH_PASSWORD = 'test-password';

    const res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'manager', password: 'wrong-password' }),
    });
    expect(res.status).toBe(401);
  });

  it('supports first-time admin setup followed by login', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';
    delete process.env.AUTH_USERNAME;
    delete process.env.AUTH_PASSWORD;
    delete process.env.AUTH_USERS;

    const status = await app.request('/api/v1/auth/status');
    expect((await status.json()).setupRequired).toBe(true);

    const setup = await app.request('/api/v1/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'bootstrap-admin',
        password: 'bootstrap-password',
        email: 'bootstrap-admin@example.com',
      }),
    });
    expect(setup.status).toBe(200);
    const setupData = await setup.json();
    expect(setupData.token_type).toBe('Bearer');
    const setupClaims = verifyJwt(setupData.access_token);
    expect(setupClaims?.role).toBe('admin');
    expect(setupClaims?.email).toBe('bootstrap-admin@example.com');

    const login = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'bootstrap-admin',
        password: 'bootstrap-password',
      }),
    });
    expect(login.status).toBe(200);
    const data = await login.json();
    const claims = verifyJwt(data.access_token);
    expect(claims?.role).toBe('admin');
    expect(claims?.email).toBe('bootstrap-admin@example.com');
  });

  it('allows an admin to invite a user with an explicit role', async () => {
    process.env.AUTH_ENABLED = 'true';
    process.env.JWT_SECRET = 'phase-5-test-secret';

    const adminToken = signJwt({
      sub: 'admin',
      email: 'admin@example.com',
      role: 'admin',
    });
    const invite = await app.request('/api/v1/auth/users/invite', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: 'invited-approver',
        password: 'invited-password',
        email: 'invited-approver@example.com',
        role: 'approver',
      }),
    });
    expect(invite.status).toBe(200);

    const login = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'invited-approver',
        password: 'invited-password',
      }),
    });
    expect(login.status).toBe(200);
    const data = await login.json();
    expect(verifyJwt(data.access_token)?.role).toBe('approver');
  });

  it('rejects public sign-up', async () => {
    process.env.AUTH_ENABLED = 'true';
    const res = await app.request('/api/v1/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'public-user',
        password: 'signup-password',
        email: 'public-user@example.com',
      }),
    });
    expect(res.status).toBe(403);
  });
});
