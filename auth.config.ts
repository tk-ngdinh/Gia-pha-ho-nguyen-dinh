// Cấu hình cho CLI Better Auth (`pnpm exec auth generate`), chỉ dùng trong test so schema
// (src/lib/auth/schema.test.ts). Worker dùng src/lib/auth/auth.server.ts với cùng tuỳ chọn.
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';

import { authOptions } from './src/lib/auth/options';

export const auth = betterAuth(
  authOptions({
    // CLI chỉ đọc cấu hình để sinh schema, không kết nối DB
    database: drizzleAdapter({}, { provider: 'sqlite' }),
    secret: 'chi-dung-de-sinh-schema-khong-phai-secret-that',
    baseURL: 'http://localhost:4321',
    secure: false,
  }),
);
