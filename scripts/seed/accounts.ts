// Tài khoản MẪU cho môi trường local và test (Playwright). Chỉ `pnpm db:seed` (D1 local) tạo các
// tài khoản này; production thêm email thật bằng `pnpm create-admin -- --remote …`.
// Không có mật khẩu: đăng nhập do Cloudflare Access lo; ở local giả lập bằng DEV_AUTH_EMAIL
// (hoặc header X-Dev-Auth-Email trong test). Email dùng đuôi `.test` (không tồn tại thật).
import type { UserRole } from '../../src/db/schema';

export interface SeedAccount {
  name: string;
  email: string;
  role: UserRole;
}

export const SEED_ADMIN: SeedAccount = {
  name: 'Quản trị mẫu',
  email: 'quan-tri@vi-du.test',
  role: 'admin',
};

export const SEED_EDITOR: SeedAccount = {
  name: 'Biên tập mẫu',
  email: 'bien-tap@vi-du.test',
  role: 'editor',
};

export const SEED_ACCOUNTS = [SEED_ADMIN, SEED_EDITOR];
