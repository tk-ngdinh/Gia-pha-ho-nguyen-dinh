// Thuộc tính cookie phiên do Better Auth sinh ra từ cấu hình của dự án (không cần DB).
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { describe, expect, it } from 'vitest';

import { authOptions, SESSION_EXPIRES_SECONDS } from './options';

async function sessionCookie(secure: boolean) {
  const auth = betterAuth(
    authOptions({
      database: drizzleAdapter({}, { provider: 'sqlite' }),
      secret: 'khoa-chi-dung-trong-unit-test-0123456789',
      baseURL: secure ? 'https://gia-pha.vi-du.test' : 'http://localhost:4321',
      secure,
    }),
  );
  const ctx = await auth.$context;
  return ctx.authCookies.sessionToken;
}

describe('cookie phiên', () => {
  it('production (https): Secure, HttpOnly, SameSite=Lax, tiền tố __Secure-', async () => {
    const c = await sessionCookie(true);
    expect(c.name.startsWith('__Secure-')).toBe(true);
    expect(c.attributes).toMatchObject({
      secure: true,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
  });

  it('dev (http): không Secure nhưng vẫn HttpOnly, SameSite=Lax', async () => {
    const c = await sessionCookie(false);
    expect(c.name.startsWith('__Secure-')).toBe(false);
    expect(c.attributes).toMatchObject({ secure: false, httpOnly: true, sameSite: 'lax' });
  });

  it('hết hạn sau 30 ngày không hoạt động', async () => {
    expect(SESSION_EXPIRES_SECONDS).toBe(30 * 24 * 60 * 60);
    expect((await sessionCookie(true)).attributes.maxAge).toBe(SESSION_EXPIRES_SECONDS);
  });
});
