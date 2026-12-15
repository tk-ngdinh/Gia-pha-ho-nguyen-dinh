import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { transform } from 'esbuild';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { hashPassword, needsRehash, PBKDF2_ITERATIONS, verifyPassword } from './password';

describe('password (Node)', () => {
  it('tạo chuỗi đúng định dạng pbkdf2-sha256$100000$salt$hash', async () => {
    const stored = await hashPassword('mật khẩu bí mật');
    const parts = stored.split('$');
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe('pbkdf2-sha256');
    expect(parts[1]).toBe(String(PBKDF2_ITERATIONS));
    expect(needsRehash(stored)).toBe(false);
  });

  it('verify đúng / sai mật khẩu', async () => {
    const stored = await hashPassword('Uống nước nhớ nguồn');
    expect(await verifyPassword('Uống nước nhớ nguồn', stored)).toBe(true);
    expect(await verifyPassword('Uong nuoc nho nguon', stored)).toBe(false);
  });

  it('salt ngẫu nhiên: cùng mật khẩu cho hai chuỗi khác nhau', async () => {
    expect(await hashPassword('abc')).not.toBe(await hashPassword('abc'));
  });

  it('từ chối chuỗi lưu hỏng hoặc thuật toán lạ', async () => {
    expect(await verifyPassword('x', '')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$1$a$b')).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2-sha256$999999999$AAAA$AAAA')).toBe(false);
    expect(await verifyPassword('x', 'pbkdf2-sha256$1000$%%%$AAAA')).toBe(false);
  });

  it('verify được chuỗi có số vòng khác (nâng cấp tham số sau này)', async () => {
    const stored = await hashPassword('abc', 1000);
    expect(await verifyPassword('abc', stored)).toBe(true);
    expect(needsRehash(stored)).toBe(true);
  });

  it('từ chối số vòng vượt giới hạn Workers', async () => {
    await expect(hashPassword('abc', 100_001)).rejects.toThrow(RangeError);
  });
});

// Hash tạo trên Node phải verify được bằng chính module này chạy trong workerd.
describe('password (Node → Worker)', () => {
  let mf: Miniflare;

  beforeAll(async () => {
    const source = await readFile(fileURLToPath(new URL('./password.ts', import.meta.url)), 'utf8');
    const { code } = await transform(source, { loader: 'ts', format: 'esm', target: 'es2022' });
    mf = new Miniflare(
      convertV4MiniflareOptions({
        compatibilityDate: '2026-12-01',
        modules: [
          {
            type: 'ESModule',
            path: 'index.mjs',
            contents: `import { verifyPassword, hashPassword } from './password.mjs';
export default {
  async fetch(request) {
    const { op, password, stored } = await request.json();
    if (op === 'hash') return Response.json({ stored: await hashPassword(password) });
    return Response.json({ ok: await verifyPassword(password, stored) });
  },
};`,
          },
          { type: 'ESModule', path: 'password.mjs', contents: code },
        ],
      }),
    );
    await mf.ready;
  }, 60_000);

  afterAll(async () => {
    await mf?.dispose();
  });

  const call = async (body: unknown) => {
    const res = await mf.dispatchFetch('http://worker/', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return (await res.json()) as { ok?: boolean; stored?: string };
  };

  it('Worker verify được hash tạo trên Node', async () => {
    const stored = await hashPassword('Mật khẩu Hán Nôm 𡨸喃');
    expect((await call({ op: 'verify', password: 'Mật khẩu Hán Nôm 𡨸喃', stored })).ok).toBe(true);
    expect((await call({ op: 'verify', password: 'sai', stored })).ok).toBe(false);
  });

  it('Node verify được hash tạo trong Worker (100.000 vòng chạy được trên workerd)', async () => {
    const { stored } = await call({ op: 'hash', password: 'abc123' });
    expect(stored).toMatch(/^pbkdf2-sha256\$100000\$/);
    expect(await verifyPassword('abc123', stored!)).toBe(true);
  });
});
