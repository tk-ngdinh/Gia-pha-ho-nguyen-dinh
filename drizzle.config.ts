import { defineConfig } from 'drizzle-kit';

// Chỉ dùng để sinh migration SQL (`pnpm db:generate`).
// Áp migration vào D1 bằng `pnpm db:migrate` (CLI `cf`, đọc thư mục ./migrations).
export default defineConfig({
  dialect: 'sqlite',
  schema: './src/db/schema.ts',
  out: './migrations',
});
