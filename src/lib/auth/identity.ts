// Xác định "ai đang gọi" cho các đường dẫn quản trị. Thuần (không import Worker) để test được.
//
// Production: BẮT BUỘC có JWT hợp lệ của Cloudflare Access. Không có / sai → không xác định
// được (401) — kể cả khi request đi thẳng tới *.workers.dev (không qua Access nên không có JWT).
// Thiếu cấu hình CF_ACCESS_TEAM_DOMAIN / CF_ACCESS_AUD → lỗi cấu hình (500, báo rõ).
//
// Dev (`astro dev`): nếu có JWT thì vẫn xác thực như production; không có JWT thì giả lập người
// đăng nhập bằng DEV_AUTH_EMAIL, hoặc header `X-Dev-Auth-Email` (cho test; giá trị không có "@"
// nghĩa là "khách"). Hai cách giả lập này BỊ BỎ QUA hoàn toàn ở production.
import {
  type AccessConfig,
  type JwksCache,
  verifyAccessJwt,
  type VerifyFailure,
} from './cf-access';

export const ACCESS_JWT_HEADER = 'Cf-Access-Jwt-Assertion';
export const DEV_AUTH_HEADER = 'X-Dev-Auth-Email';

export interface IdentitySettings {
  /** true chỉ khi chạy `astro dev` (import.meta.env.DEV) */
  isDev: boolean;
  teamDomain?: string | null;
  aud?: string | null;
  certsUrl?: string | null;
  devEmail?: string | null;
}

export type Identity =
  | { kind: 'ok'; email: string; source: 'access' | 'dev' }
  | { kind: 'none' }
  | { kind: 'invalid'; reason: VerifyFailure | 'not-configured' }
  | { kind: 'misconfigured'; missing: string[] };

const EMAIL = /^[^\s@]+@[^\s@]+$/;
const cleanEmail = (v: string | null | undefined) => {
  const e = (v ?? '').trim().toLowerCase();
  return EMAIL.test(e) ? e : null;
};

export function accessConfigOf(s: IdentitySettings): AccessConfig | { missing: string[] } {
  const missing: string[] = [];
  if (!s.teamDomain?.trim()) missing.push('CF_ACCESS_TEAM_DOMAIN');
  if (!s.aud?.trim()) missing.push('CF_ACCESS_AUD');
  if (missing.length) return { missing };
  return {
    teamDomain: s.teamDomain!.trim(),
    aud: s.aud!.trim(),
    ...(s.certsUrl ? { certsUrl: s.certsUrl } : {}),
  };
}

export async function resolveIdentity(
  request: Request,
  settings: IdentitySettings,
  opts: { cache?: JwksCache; now?: number } = {},
): Promise<Identity> {
  const cfg = accessConfigOf(settings);
  const token = request.headers.get(ACCESS_JWT_HEADER)?.trim();

  if (!settings.isDev) {
    if ('missing' in cfg) return { kind: 'misconfigured', missing: cfg.missing };
    if (!token) return { kind: 'none' };
    const r = await verifyAccessJwt(token, cfg, opts);
    return r.ok
      ? { kind: 'ok', email: r.email, source: 'access' }
      : { kind: 'invalid', reason: r.reason };
  }

  // ---- Chỉ dev ----
  if (token) {
    if ('missing' in cfg) return { kind: 'invalid', reason: 'not-configured' };
    const r = await verifyAccessJwt(token, cfg, opts);
    return r.ok
      ? { kind: 'ok', email: r.email, source: 'access' }
      : { kind: 'invalid', reason: r.reason };
  }
  const override = request.headers.get(DEV_AUTH_HEADER);
  const email = override !== null ? cleanEmail(override) : cleanEmail(settings.devEmail);
  return email ? { kind: 'ok', email, source: 'dev' } : { kind: 'none' };
}
