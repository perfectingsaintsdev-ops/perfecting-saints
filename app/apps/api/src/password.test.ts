import { afterEach, describe, expect, it, vi } from 'vitest';
import { newTempPassword, signAccess, validatePassword } from './lib/util.js';
import { requireAuth } from './middleware/auth.js';
import { User } from './models.js';

async function call(method: string, url: string, mustChange: boolean) {
  vi.spyOn(User, 'findById').mockResolvedValue({ status: 'member', mustChangePassword: mustChange } as never);
  const bearer = signAccess({ sub: 'u1', role: 'member', name: 'Test' });
  const next = vi.fn();
  await requireAuth({ method, originalUrl: url, headers: { authorization: `Bearer ${bearer}` } } as never, {} as never, next);
  return next.mock.calls[0]?.[0];
}

describe('temporary passwords', () => {
  afterEach(() => vi.restoreAllMocks());

  it('are 12 characters and pass the password rules', () => {
    for (let i = 0; i < 200; i++) {
      const temp = newTempPassword();
      expect(temp).toHaveLength(12);
      expect(validatePassword(temp)).toBeNull();
    }
  });

  it('block other routes until changed', async () => {
    const err = await call('GET', '/api/v1/me/events?x=1', true);
    expect(err.status).toBe(403);
    expect(err.code).toBe('password_change_required');
  });

  it('still allow reading the profile and changing the password', async () => {
    expect(await call('GET', '/api/v1/me', true)).toBeUndefined();
    expect(await call('POST', '/api/v1/me/password', true)).toBeUndefined();
  });

  it('do not affect other users', async () => {
    expect(await call('GET', '/api/v1/me/events', false)).toBeUndefined();
  });
});
