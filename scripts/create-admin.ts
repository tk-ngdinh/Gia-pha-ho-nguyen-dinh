// pnpm create-admin — cho một email quyền vào trang quản trị (thêm vào bảng users, hoặc cập nhật
// vai trò + mở khoá nếu email đã có). Không có mật khẩu: đăng nhập do Cloudflare Access lo (mã PIN
// gửi qua email). Email cũng phải nằm trong policy của ứng dụng Access (docs/DEPLOY.md).
//
//   pnpm create-admin -- ban-toc-bieu@example.com                 # D1 local, vai trò admin
//   pnpm create-admin -- ban@example.com --role editor --name "Tên hiển thị"
//   pnpm create-admin -- ban@example.com --remote --database-id <uuid>   # D1 trên Cloudflare
//
// Thiếu email thì hỏi trong terminal. Lấy database-id bằng: pnpm exec cf d1 list
import { createInterface } from 'node:readline/promises';

import { users, USER_ROLES, type UserRole } from '../src/db/schema';
import { openLocalDb, runCf } from './lib/local-d1';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2).filter((a) => a !== '--');
const flags = new Map<string, string | true>();
const positional: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i]!;
  if (a === '--remote') flags.set('remote', true);
  else if (a === '--role' || a === '--name' || a === '--database-id' || a === '--email') {
    const v = args[++i];
    if (v === undefined) fail(`Thiếu giá trị cho ${a}.`);
    flags.set(a.slice(2), v);
  } else if (a.startsWith('--')) fail(`Không hiểu tuỳ chọn ${a}.`);
  else positional.push(a);
}

const remote = flags.get('remote') === true;
const databaseId = flags.get('database-id');
if (remote && (typeof databaseId !== 'string' || !/^[0-9a-f-]{36}$/i.test(databaseId))) {
  fail('Thiếu hoặc sai --database-id <uuid> (xem bằng: pnpm exec cf d1 list).');
}
const roleArg = (flags.get('role') as string | undefined) ?? 'admin';
if (!(USER_ROLES as readonly string[]).includes(roleArg))
  fail('--role chỉ nhận admin hoặc editor.');
const role = roleArg as UserRole;
let name = ((flags.get('name') as string | undefined) ?? '').trim() || null;
let email = ((flags.get('email') as string | undefined) ?? positional[0] ?? '').trim();

if (!email) {
  if (!process.stdin.isTTY) fail('Thiếu email. Ví dụ: pnpm create-admin -- ten@example.com');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  email = (await rl.question('Email (đúng email nhận mã PIN của Cloudflare Access): ')).trim();
  if (!name) name = (await rl.question('Tên hiển thị (có thể bỏ trống): ')).trim() || null;
  rl.close();
}
email = email.toLowerCase();
if (!EMAIL.test(email) || email.length > 254) fail('Email không đúng dạng.');
if (name && name.length > 100) fail('Tên hiển thị tối đa 100 ký tự.');

const roleLabel = role === 'admin' ? 'quản trị viên' : 'biên tập viên';

if (remote) {
  const now = String(Date.now());
  const batch = [
    {
      sql:
        'INSERT INTO users (id, email, name, role, banned, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?) ' +
        'ON CONFLICT(email) DO UPDATE SET role = excluded.role, banned = 0, ' +
        'name = COALESCE(excluded.name, users.name), updated_at = excluded.updated_at',
      params: [crypto.randomUUID(), email, name, role, now, now],
    },
  ];
  console.log('Ghi vào D1 trên Cloudflare…');
  const code = runCf(['d1', 'query', databaseId as string, '--batch', JSON.stringify(batch)]);
  if (code !== 0)
    fail('Không ghi được. Đã chạy migration trên D1 remote chưa? (xem docs/DEPLOY.md)');
  console.log(`Xong: ${email} là ${roleLabel} (D1 trên Cloudflare).`);
  process.exit(0);
}

const { db, dispose } = await openLocalDb();
try {
  await db
    .insert(users)
    .values({ id: crypto.randomUUID(), email, name, role })
    .onConflictDoUpdate({
      target: users.email,
      set: { role, banned: false, updatedAt: new Date(), ...(name ? { name } : {}) },
    });
  console.log(`Xong: ${email} là ${roleLabel} (D1 local).`);
} catch (error) {
  console.error('Không ghi được. Đã chạy `pnpm db:migrate` chưa?');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await dispose();
}
