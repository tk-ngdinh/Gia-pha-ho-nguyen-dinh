// Tài khoản MẪU cho môi trường local và test (Playwright). Chỉ `pnpm db:seed` (D1 local) tạo các
// tài khoản này; production tạo tài khoản thật bằng `pnpm create-admin -- --remote`.
// Email dùng đuôi `.test` (tên miền dành riêng cho thử nghiệm, không tồn tại thật).
import type { UserRole } from '../../src/db/schema';

export interface SeedAccount {
  name: string;
  email: string;
  role: UserRole;
  password: string;
}

export const SEED_ADMIN: SeedAccount = {
  name: 'Quản trị mẫu',
  email: 'quan-tri@vi-du.test',
  role: 'admin',
  password: 'mat-khau-mau-quan-tri',
};

export const SEED_EDITOR: SeedAccount = {
  name: 'Biên tập mẫu',
  email: 'bien-tap@vi-du.test',
  role: 'editor',
  password: 'mat-khau-mau-bien-tap',
};

export const SEED_ACCOUNTS = [SEED_ADMIN, SEED_EDITOR];
