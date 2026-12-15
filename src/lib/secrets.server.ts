// Biến bí mật của Worker (khai báo `bindings.secret()` trong cloudflare.config.ts).
import { env } from 'cloudflare:workers';

import { resolveSecret } from './secret';

type SecretEnv = { IP_HASH_SECRET?: string; BETTER_AUTH_SECRET?: string };

export function getIpHashSecret(): string {
  return resolveSecret('IP_HASH_SECRET', (env as SecretEnv).IP_HASH_SECRET, {
    dev: import.meta.env.DEV,
    devDefault: 'dev-only-ip-hash-secret-khong-dung-o-production',
  });
}

export function getAuthSecret(): string {
  return resolveSecret('BETTER_AUTH_SECRET', (env as SecretEnv).BETTER_AUTH_SECRET, {
    dev: import.meta.env.DEV,
    devDefault: 'dev-only-better-auth-secret-khong-dung-o-production',
    minLength: 32,
  });
}
