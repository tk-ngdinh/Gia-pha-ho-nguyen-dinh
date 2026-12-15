// Tuỳ chọn Better Auth dùng chung cho Worker (src/lib/auth/auth.server.ts) và CLI Better Auth
// (auth.config.ts → test so schema). KHÔNG import `cloudflare:workers` ở đây.
import type { BetterAuthOptions } from 'better-auth';
import { admin } from 'better-auth/plugins/admin';

import { hashPassword, verifyPassword } from '../password';

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;
/** Phiên hết hạn sau 30 ngày KHÔNG hoạt động: mỗi lần dùng (cách lần gia hạn trước ≥ 1 ngày) thì gia hạn lại 30 ngày */
export const SESSION_EXPIRES_SECONDS = 30 * 24 * 60 * 60;
export const SESSION_UPDATE_AGE_SECONDS = 24 * 60 * 60;

export function authOptions(opts: {
  database: BetterAuthOptions['database'];
  secret: string;
  baseURL: string;
  /** Cookie `Secure` (bật ở production; `astro dev` qua http thì tắt) */
  secure: boolean;
}) {
  return {
    appName: 'Gia phả họ Nguyễn Đình',
    database: opts.database,
    secret: opts.secret,
    baseURL: opts.baseURL,
    trustedOrigins: [opts.baseURL],
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      // Không có đăng ký công khai: chỉ admin tạo tài khoản
      disableSignUp: true,
      autoSignIn: false,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      // PBKDF2-SHA256 100.000 vòng qua Web Crypto (SPEC mục 3), không dùng scrypt mặc định
      password: {
        hash: (password: string) => hashPassword(password),
        verify: ({ hash, password }: { hash: string; password: string }) =>
          verifyPassword(password, hash),
      },
    },
    session: {
      expiresIn: SESSION_EXPIRES_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      // Không cache phiên trong cookie: khoá tài khoản / đổi mật khẩu có hiệu lực ngay lập tức
      cookieCache: { enabled: false },
    },
    user: {
      additionalFields: {
        mustChangePassword: {
          type: 'boolean',
          required: true,
          defaultValue: false,
          input: false,
        },
      },
    },
    advanced: {
      useSecureCookies: opts.secure,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', secure: opts.secure, path: '/' },
      database: { generateId: () => crypto.randomUUID() },
    },
    plugins: [admin({ defaultRole: 'editor', adminRoles: ['admin'] })],
  } satisfies BetterAuthOptions;
}
