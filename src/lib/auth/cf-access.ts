// Xác thực JWT do Cloudflare Access gắn vào request (header `Cf-Access-Jwt-Assertion`).
// Thuần Web Crypto — chạy trong Worker và trong Vitest. Kiểm tra:
//   - chữ ký RS256 bằng khoá công khai lấy từ JWKS của team domain (cache, có giới hạn tải lại)
//   - `aud` chứa Application Audience (AUD) Tag của ứng dụng Access
//   - `iss` = https://<team domain>
//   - `exp` (và `nbf`/`iat` nếu có) với độ lệch đồng hồ cho phép 60 giây
//   - có claim `email` (token dịch vụ không có email → không chấp nhận)
// Tài liệu: https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/

export interface AccessConfig {
  /** Ví dụ `ten-nhom.cloudflareaccess.com` (có hoặc không có https://) */
  teamDomain: string;
  /** Application Audience (AUD) Tag */
  aud: string;
  /** Chỉ để đo/thử local: thay URL lấy JWKS (code chặn ở bản production) */
  certsUrl?: string;
}

export type VerifyFailure =
  | 'malformed'
  | 'alg'
  | 'unknown-kid'
  | 'jwks-unavailable'
  | 'signature'
  | 'aud'
  | 'iss'
  | 'expired'
  | 'not-yet-valid'
  | 'no-email';

export type VerifyResult =
  | { ok: true; email: string; sub: string | null; exp: number }
  | { ok: false; reason: VerifyFailure };

export type Fetcher = (url: string) => Promise<Response>;

const CLOCK_SKEW_S = 60;
const MAX_TOKEN_LENGTH = 16_384;
const JWKS_TTL_MS = 60 * 60 * 1000;
/** Gặp `kid` lạ thì tải lại JWKS, nhưng không quá 1 lần mỗi 30 giây (chống bị lợi dụng). */
const JWKS_MIN_REFETCH_MS = 30 * 1000;

export function normalizeTeamDomain(value: string): string {
  return value
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export const issuerFor = (teamDomain: string) => `https://${normalizeTeamDomain(teamDomain)}`;
export const certsUrlFor = (cfg: AccessConfig) =>
  cfg.certsUrl ?? `${issuerFor(cfg.teamDomain)}/cdn-cgi/access/certs`;

function base64UrlToBytes(part: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(part)) throw new Error('base64url');
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (part.length % 4)) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const decodeJson = (part: string): unknown =>
  JSON.parse(new TextDecoder().decode(base64UrlToBytes(part)));

interface JwksEntry {
  keys: Map<string, CryptoKey>;
  fetchedAt: number;
}

/** Cache khoá công khai theo URL JWKS. Một instance dùng chung cho cả isolate. */
export class JwksCache {
  private entries = new Map<string, JwksEntry>();
  private inflight = new Map<string, Promise<JwksEntry | null>>();

  constructor(private readonly fetcher: Fetcher = (u) => fetch(u)) {}

  private async load(url: string, now: number): Promise<JwksEntry | null> {
    const running = this.inflight.get(url);
    if (running) return running;
    const p = (async () => {
      try {
        const res = await this.fetcher(url);
        if (!res.ok) return null;
        const body = (await res.json()) as { keys?: JsonWebKey[] & { kid?: string }[] };
        const keys = new Map<string, CryptoKey>();
        for (const jwk of body.keys ?? []) {
          const kid = (jwk as { kid?: unknown }).kid;
          if (typeof kid !== 'string' || jwk.kty !== 'RSA' || !jwk.n || !jwk.e) continue;
          keys.set(
            kid,
            await crypto.subtle.importKey(
              'jwk',
              { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
              { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
              false,
              ['verify'],
            ),
          );
        }
        const entry = { keys, fetchedAt: now };
        this.entries.set(url, entry);
        return entry;
      } catch {
        return null;
      } finally {
        this.inflight.delete(url);
      }
    })();
    this.inflight.set(url, p);
    return p;
  }

  /** Khoá theo `kid`; null = không có; undefined = không tải được JWKS. */
  async getKey(url: string, kid: string, now: number): Promise<CryptoKey | null | undefined> {
    let entry = this.entries.get(url);
    if (!entry || now - entry.fetchedAt > JWKS_TTL_MS) {
      entry = (await this.load(url, now)) ?? entry;
      if (!entry) return undefined;
    }
    const key = entry.keys.get(kid);
    if (key) return key;
    // Cloudflare xoay khoá định kỳ: kid lạ → tải lại (có giới hạn)
    if (now - entry.fetchedAt < JWKS_MIN_REFETCH_MS) return null;
    const fresh = await this.load(url, now);
    if (!fresh) return undefined;
    return fresh.keys.get(kid) ?? null;
  }
}

/** Cache mặc định của isolate (Worker giữ biến module giữa các request). */
export const defaultJwksCache = new JwksCache();

export async function verifyAccessJwt(
  token: string,
  cfg: AccessConfig,
  opts: { cache?: JwksCache; now?: number } = {},
): Promise<VerifyResult> {
  const cache = opts.cache ?? defaultJwksCache;
  const nowMs = opts.now ?? Date.now();
  const now = Math.floor(nowMs / 1000);
  if (token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'malformed' };
  const parts = token.split('.');
  if (parts.length !== 3) return { ok: false, reason: 'malformed' };
  const [h, p, s] = parts as [string, string, string];

  let header: { alg?: unknown; kid?: unknown };
  let payload: Record<string, unknown>;
  let signature: Uint8Array<ArrayBuffer>;
  try {
    header = decodeJson(h) as typeof header;
    payload = decodeJson(p) as Record<string, unknown>;
    signature = base64UrlToBytes(s);
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  if (!header || typeof header !== 'object' || !payload || typeof payload !== 'object') {
    return { ok: false, reason: 'malformed' };
  }
  // Chỉ RS256 (chặn "none", HS256 dùng khoá công khai làm bí mật…)
  if (header.alg !== 'RS256') return { ok: false, reason: 'alg' };
  if (typeof header.kid !== 'string' || !header.kid) return { ok: false, reason: 'unknown-kid' };

  const key = await cache.getKey(certsUrlFor(cfg), header.kid, nowMs);
  if (key === undefined) return { ok: false, reason: 'jwks-unavailable' };
  if (key === null) return { ok: false, reason: 'unknown-kid' };
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    signature,
    new TextEncoder().encode(`${h}.${p}`),
  );
  if (!valid) return { ok: false, reason: 'signature' };

  const aud = payload.aud;
  const audList = Array.isArray(aud) ? aud : [aud];
  if (!cfg.aud || !audList.includes(cfg.aud)) return { ok: false, reason: 'aud' };
  if (payload.iss !== issuerFor(cfg.teamDomain)) return { ok: false, reason: 'iss' };
  if (typeof payload.exp !== 'number' || payload.exp + CLOCK_SKEW_S < now) {
    return { ok: false, reason: 'expired' };
  }
  for (const claim of ['nbf', 'iat'] as const) {
    const v = payload[claim];
    if (v !== undefined && (typeof v !== 'number' || v - CLOCK_SKEW_S > now)) {
      return { ok: false, reason: 'not-yet-valid' };
    }
  }
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) return { ok: false, reason: 'no-email' };
  return {
    ok: true,
    email,
    sub: typeof payload.sub === 'string' ? payload.sub : null,
    exp: payload.exp,
  };
}
