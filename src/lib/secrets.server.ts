// Biến môi trường/bí mật của Worker (khai báo trong cloudflare.config.ts).
import { env } from 'cloudflare:workers';

import type { IdentitySettings } from './auth/identity';
import { resolveSecret } from './secret';

type SecretEnv = {
  IP_HASH_SECRET?: string;
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  DEV_AUTH_EMAIL?: string;
  CF_ACCESS_CERTS_URL?: string;
};

export function getIpHashSecret(): string {
  return resolveSecret('IP_HASH_SECRET', (env as SecretEnv).IP_HASH_SECRET, {
    dev: import.meta.env.DEV,
    devDefault: 'dev-only-ip-hash-secret-khong-dung-o-production',
  });
}

/**
 * Cấu hình xác thực Cloudflare Access. `import.meta.env.DEV` / `MODE` là hằng số lúc build:
 * bản `astro build` (production) loại bỏ hẳn nhánh đọc DEV_AUTH_EMAIL và CF_ACCESS_CERTS_URL.
 */
export function getIdentitySettings(): IdentitySettings {
  const e = env as SecretEnv;
  return {
    isDev: import.meta.env.DEV,
    teamDomain: e.CF_ACCESS_TEAM_DOMAIN ?? null,
    aud: e.CF_ACCESS_AUD ?? null,
    devEmail: import.meta.env.DEV ? (e.DEV_AUTH_EMAIL ?? null) : null,
    certsUrl: import.meta.env.MODE !== 'production' ? e.CF_ACCESS_CERTS_URL || null : null,
  };
}
