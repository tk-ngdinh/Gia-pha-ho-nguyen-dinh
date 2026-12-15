// JWT Cloudflare Access: khoá RSA sinh trong test, JWKS phục vụ bằng fetcher giả.
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { certsUrlFor, JwksCache, normalizeTeamDomain, verifyAccessJwt } from './cf-access';
import { DEV_AUTH_HEADER, resolveIdentity } from './identity';

const TEAM = 'nhom-thu.cloudflareaccess.com';
const AUD = 'aud-tag-thu-nghiem-0123456789';
const CFG = { teamDomain: TEAM, aud: AUD };
const NOW = Date.UTC(2026, 11, 15, 3, 0, 0);
const nowS = Math.floor(NOW / 1000);

const b64url = (bytes: Uint8Array | string) => {
  const bin = typeof bytes === 'string' ? bytes : String.fromCharCode(...bytes);
  return btoa(typeof bytes === 'string' ? unescape(encodeURIComponent(bin)) : bin)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

let keyA: CryptoKeyPair;
let keyB: CryptoKeyPair; // khoá lạ (kẻ giả mạo)
let jwks: unknown;

async function sign(
  payload: Record<string, unknown>,
  {
    kid = 'kid-a',
    alg = 'RS256',
    key = keyA.privateKey,
  }: { kid?: string; alg?: string; key?: CryptoKey } = {},
) {
  const h = b64url(JSON.stringify({ alg, kid, typ: 'JWT' }));
  const p = b64url(JSON.stringify(payload));
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${p}`)),
  );
  return `${h}.${p}.${b64url(sig)}`;
}

const goodPayload = (over: Record<string, unknown> = {}) => ({
  aud: [AUD],
  iss: `https://${TEAM}`,
  email: 'Quan-Tri@vi-du.test',
  sub: 'nguoi-1',
  iat: nowS - 10,
  nbf: nowS - 10,
  exp: nowS + 3600,
  ...over,
});

const newCache = () => {
  const fetcher = vi.fn(async (url: string) => {
    expect(url).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
    return new Response(JSON.stringify(jwks), { headers: { 'Content-Type': 'application/json' } });
  });
  return { cache: new JwksCache(fetcher), fetcher };
};

beforeAll(async () => {
  const gen = () =>
    crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify'],
    ) as Promise<CryptoKeyPair>;
  [keyA, keyB] = await Promise.all([gen(), gen()]);
  const pub = await crypto.subtle.exportKey('jwk', keyA.publicKey);
  jwks = { keys: [{ kid: 'kid-a', kty: 'RSA', alg: 'RS256', use: 'sig', n: pub.n, e: pub.e }] };
});

describe('verifyAccessJwt', () => {
  it('token hợp lệ → email chữ thường', async () => {
    const { cache } = newCache();
    const r = await verifyAccessJwt(await sign(goodPayload()), CFG, { cache, now: NOW });
    expect(r).toEqual({ ok: true, email: 'quan-tri@vi-du.test', sub: 'nguoi-1', exp: nowS + 3600 });
  });

  it('aud dạng chuỗi cũng được; team domain ghi kèm https:// và / cuối', async () => {
    const { cache } = newCache();
    const r = await verifyAccessJwt(
      await sign(goodPayload({ aud: AUD })),
      { teamDomain: `https://${TEAM}/`, aud: AUD },
      { cache, now: NOW },
    );
    expect(r.ok).toBe(true);
    expect(normalizeTeamDomain('HTTPS://Nhom-Thu.CloudflareAccess.com/')).toBe(TEAM);
  });

  it.each([
    ['sai aud', { aud: ['aud-cua-ung-dung-khac'] }, 'aud'],
    ['thiếu aud', { aud: undefined }, 'aud'],
    ['sai iss', { iss: 'https://ke-gia.cloudflareaccess.com' }, 'iss'],
    ['hết hạn', { exp: nowS - 120 }, 'expired'],
    ['thiếu exp', { exp: undefined }, 'expired'],
    ['chưa tới nbf', { nbf: nowS + 600 }, 'not-yet-valid'],
    ['token dịch vụ (không email)', { email: undefined, common_name: 'dich-vu' }, 'no-email'],
  ])('%s → từ chối', async (_name, over, reason) => {
    const { cache } = newCache();
    const r = await verifyAccessJwt(await sign(goodPayload(over)), CFG, { cache, now: NOW });
    expect(r).toEqual({ ok: false, reason });
  });

  it('chữ ký của khoá lạ (cùng kid) → signature', async () => {
    const { cache } = newCache();
    const r = await verifyAccessJwt(await sign(goodPayload(), { key: keyB.privateKey }), CFG, {
      cache,
      now: NOW,
    });
    expect(r).toEqual({ ok: false, reason: 'signature' });
  });

  it('sửa payload sau khi ký → signature', async () => {
    const { cache } = newCache();
    const [h, , s] = (await sign(goodPayload())).split('.');
    const forged = `${h}.${b64url(JSON.stringify(goodPayload({ email: 'ke-gian@vi-du.test' })))}.${s}`;
    expect(await verifyAccessJwt(forged, CFG, { cache, now: NOW })).toEqual({
      ok: false,
      reason: 'signature',
    });
  });

  it('alg none / HS256 → alg; rác → malformed', async () => {
    const { cache } = newCache();
    const none = `${b64url(JSON.stringify({ alg: 'none', kid: 'kid-a' }))}.${b64url(JSON.stringify(goodPayload()))}.`;
    expect((await verifyAccessJwt(none, CFG, { cache, now: NOW })).ok).toBe(false);
    expect(await verifyAccessJwt(none, CFG, { cache, now: NOW })).toEqual({
      ok: false,
      reason: 'alg',
    });
    const hs = `${b64url(JSON.stringify({ alg: 'HS256', kid: 'kid-a' }))}.${b64url(JSON.stringify(goodPayload()))}.abc`;
    expect(await verifyAccessJwt(hs, CFG, { cache, now: NOW })).toEqual({
      ok: false,
      reason: 'alg',
    });
    for (const junk of ['', 'abc', 'a.b', 'a.b.c', '%%%.%%%.%%%', 'x'.repeat(20_000)]) {
      expect(await verifyAccessJwt(junk, CFG, { cache, now: NOW })).toEqual({
        ok: false,
        reason: 'malformed',
      });
    }
  });

  it('kid lạ → unknown-kid; JWKS lỗi → jwks-unavailable', async () => {
    const { cache } = newCache();
    expect(
      await verifyAccessJwt(await sign(goodPayload(), { kid: 'kid-khac' }), CFG, {
        cache,
        now: NOW,
      }),
    ).toEqual({ ok: false, reason: 'unknown-kid' });
    const broken = new JwksCache(async () => new Response('loi', { status: 500 }));
    expect(
      await verifyAccessJwt(await sign(goodPayload()), CFG, { cache: broken, now: NOW }),
    ).toEqual({ ok: false, reason: 'jwks-unavailable' });
  });

  it('cache khoá: nhiều request chỉ tải JWKS 1 lần; hết hạn 1 giờ thì tải lại; kid lạ tải lại tối đa 1 lần/30 giây', async () => {
    const { cache, fetcher } = newCache();
    const t = await sign(goodPayload());
    for (let i = 0; i < 5; i++)
      expect((await verifyAccessJwt(t, CFG, { cache, now: NOW + i * 1000 })).ok).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const odd = await sign(goodPayload(), { kid: 'kid-moi' });
    await verifyAccessJwt(odd, CFG, { cache, now: NOW + 10_000 });
    await verifyAccessJwt(odd, CFG, { cache, now: NOW + 11_000 });
    expect(fetcher).toHaveBeenCalledTimes(1); // trong 30 giây đầu: không tải lại
    await verifyAccessJwt(odd, CFG, { cache, now: NOW + 40_000 });
    expect(fetcher).toHaveBeenCalledTimes(2);
    await verifyAccessJwt(t, CFG, { cache, now: NOW + 2 * 3600_000 });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(certsUrlFor(CFG)).toBe(`https://${TEAM}/cdn-cgi/access/certs`);
  });
});

describe('resolveIdentity', () => {
  const req = (headers: Record<string, string> = {}) =>
    new Request('https://gia-pha.vi-du.test/quan-tri', { headers });
  const prod = { isDev: false, teamDomain: TEAM, aud: AUD };

  it('production: JWT hợp lệ → ok; không JWT (vd. gọi thẳng *.workers.dev) → none; JWT sai → invalid', async () => {
    const { cache } = newCache();
    const t = await sign(goodPayload());
    expect(
      await resolveIdentity(req({ 'Cf-Access-Jwt-Assertion': t }), prod, { cache, now: NOW }),
    ).toEqual({ kind: 'ok', email: 'quan-tri@vi-du.test', source: 'access' });
    expect(await resolveIdentity(req(), prod, { cache, now: NOW })).toEqual({ kind: 'none' });
    expect(
      (
        await resolveIdentity(req({ 'Cf-Access-Jwt-Assertion': 'gia.mao.token' }), prod, {
          cache,
          now: NOW,
        })
      ).kind,
    ).toBe('invalid');
  });

  it('production: DEV_AUTH_EMAIL và header giả lập bị BỎ QUA', async () => {
    const { cache } = newCache();
    const settings = { ...prod, devEmail: 'quan-tri@vi-du.test' };
    expect(await resolveIdentity(req(), settings, { cache, now: NOW })).toEqual({ kind: 'none' });
    expect(
      await resolveIdentity(req({ [DEV_AUTH_HEADER]: 'quan-tri@vi-du.test' }), settings, {
        cache,
        now: NOW,
      }),
    ).toEqual({ kind: 'none' });
  });

  it('production thiếu cấu hình → misconfigured (kể cả khi có DEV_AUTH_EMAIL)', async () => {
    expect(await resolveIdentity(req(), { isDev: false, devEmail: 'a@vi-du.test' })).toEqual({
      kind: 'misconfigured',
      missing: ['CF_ACCESS_TEAM_DOMAIN', 'CF_ACCESS_AUD'],
    });
    expect(await resolveIdentity(req(), { isDev: false, teamDomain: TEAM })).toEqual({
      kind: 'misconfigured',
      missing: ['CF_ACCESS_AUD'],
    });
  });

  it('dev: DEV_AUTH_EMAIL giả lập; header ghi đè; header không có "@" = khách; JWT vẫn được xác thực', async () => {
    const { cache } = newCache();
    const dev = { isDev: true, devEmail: ' Bien-Tap@vi-du.test ' };
    expect(await resolveIdentity(req(), dev)).toEqual({
      kind: 'ok',
      email: 'bien-tap@vi-du.test',
      source: 'dev',
    });
    expect(await resolveIdentity(req({ [DEV_AUTH_HEADER]: 'quan-tri@vi-du.test' }), dev)).toEqual({
      kind: 'ok',
      email: 'quan-tri@vi-du.test',
      source: 'dev',
    });
    expect(await resolveIdentity(req({ [DEV_AUTH_HEADER]: 'khach' }), dev)).toEqual({
      kind: 'none',
    });
    expect(await resolveIdentity(req(), { isDev: true })).toEqual({ kind: 'none' });
    expect(await resolveIdentity(req({ 'Cf-Access-Jwt-Assertion': 'gia.mao.token' }), dev)).toEqual(
      { kind: 'invalid', reason: 'not-configured' },
    );
    const t = await sign(goodPayload());
    expect(
      await resolveIdentity(
        req({ 'Cf-Access-Jwt-Assertion': t }),
        { ...dev, teamDomain: TEAM, aud: AUD },
        { cache, now: NOW },
      ),
    ).toEqual({ kind: 'ok', email: 'quan-tri@vi-du.test', source: 'access' });
  });
});
