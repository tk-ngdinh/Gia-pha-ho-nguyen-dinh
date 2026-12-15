// pnpm create-admin — tạo tài khoản quản trị (role admin) đầu tiên. Hỏi tên, email, mật khẩu
// (gõ ẩn, nhập hai lần). Mật khẩu băm PBKDF2 bằng đúng module Worker dùng (src/lib/password.ts).
//
//   pnpm create-admin                                   # D1 local (.cloudflare/state)
//   pnpm create-admin -- --reset                        # local: đặt lại mật khẩu + quyền admin cho email đã có
//   pnpm create-admin -- --remote --database-id <uuid>  # D1 trên Cloudflare (cần `cf login`)
//
// Không in mật khẩu ra màn hình. Với --remote chỉ gửi chuỗi băm qua API của Cloudflare.
import { createInterface } from 'node:readline/promises';

import { eq } from 'drizzle-orm';

import { account, session, user } from '../src/db/schema';
import { checkNewPassword } from '../src/lib/auth/password-policy';
import { hashPassword } from '../src/lib/password';
import { openLocalDb, runCf } from './lib/local-d1';

const args = process.argv.slice(2);
const remote = args.includes('--remote');
const reset = args.includes('--reset');
const dbIdIndex = args.indexOf('--database-id');
const databaseId = dbIdIndex >= 0 ? args[dbIdIndex + 1] : undefined;

if (remote && !/^[0-9a-f-]{36}$/i.test(databaseId ?? '')) {
  console.error('Thiếu hoặc sai --database-id <uuid> (xem bằng: pnpm exec cf d1 list).');
  process.exit(1);
}

/** Đọc một dòng không hiện ký tự (mật khẩu). */
function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      reject(new Error('Cần chạy trong terminal để nhập mật khẩu.'));
      return;
    }
    process.stdout.write(question);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (ch === '\u0003') {
          process.stdout.write('\n');
          process.exit(130);
        }
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

if (!process.stdin.isTTY) {
  console.error('Cần chạy trong cửa sổ terminal (PowerShell) để nhập mật khẩu ẩn.');
  process.exit(1);
}
const rl = createInterface({ input: process.stdin, output: process.stdout });
const name = (await rl.question('Tên hiển thị (ví dụ: Ban tộc biểu): ')).trim() || 'Quản trị viên';
const email = (await rl.question('Email đăng nhập: ')).trim().toLowerCase();
rl.close();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('Email không đúng dạng.');
  process.exit(1);
}
const password = await askHidden('Mật khẩu (ít nhất 10 ký tự, không hiện khi gõ): ');
const repeat = await askHidden('Nhập lại mật khẩu: ');
const problem = checkNewPassword(password, repeat, { email });
if (problem) {
  console.error(problem);
  process.exit(1);
}

const hash = await hashPassword(password);
const userId = crypto.randomUUID();
const now = Date.now();

if (remote) {
  const batch = reset
    ? [
        {
          sql: 'UPDATE "user" SET role = ?, banned = 0, must_change_password = 0, name = ?, updated_at = ? WHERE email = ?',
          params: ['admin', name, String(now), email],
        },
        {
          sql: `UPDATE account SET password = ?, updated_at = ? WHERE provider_id = 'credential' AND user_id = (SELECT id FROM "user" WHERE email = ?)`,
          params: [hash, String(now), email],
        },
        {
          sql: 'DELETE FROM session WHERE user_id = (SELECT id FROM "user" WHERE email = ?)',
          params: [email],
        },
      ]
    : [
        {
          sql: 'INSERT INTO "user" (id, name, email, email_verified, role, banned, must_change_password, created_at, updated_at) VALUES (?, ?, ?, 1, ?, 0, 0, ?, ?)',
          params: [userId, name, email, 'admin', String(now), String(now)],
        },
        {
          sql: `INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (?, ?, 'credential', ?, ?, ?, ?)`,
          params: [crypto.randomUUID(), userId, userId, hash, String(now), String(now)],
        },
      ];
  console.log(`Ghi vào D1 trên Cloudflare (${reset ? 'đặt lại' : 'tạo mới'})…`);
  const code = runCf(['d1', 'query', databaseId!, '--batch', JSON.stringify(batch)]);
  if (code !== 0) {
    console.error('Không ghi được. Nếu email đã có, chạy lại với --reset.');
    process.exit(code);
  }
  console.log(`Xong: ${email} là quản trị viên.`);
  process.exit(0);
}

const { db, dispose } = await openLocalDb();
try {
  const [existing] = await db.select().from(user).where(eq(user.email, email));
  if (existing && !reset) {
    console.error('Email này đã có tài khoản. Muốn đặt lại mật khẩu và quyền admin: thêm --reset.');
    process.exitCode = 1;
  } else if (existing) {
    await db
      .update(user)
      .set({ role: 'admin', banned: false, banReason: null, mustChangePassword: false, name })
      .where(eq(user.id, existing.id));
    const [cred] = await db.select().from(account).where(eq(account.userId, existing.id));
    if (cred) await db.update(account).set({ password: hash }).where(eq(account.id, cred.id));
    else
      await db.insert(account).values({
        id: crypto.randomUUID(),
        accountId: existing.id,
        providerId: 'credential',
        userId: existing.id,
        password: hash,
      });
    await db.delete(session).where(eq(session.userId, existing.id));
    console.log(`Đã đặt lại mật khẩu và quyền admin cho ${email} (D1 local).`);
  } else {
    await db.insert(user).values({ id: userId, name, email, emailVerified: true, role: 'admin' });
    await db.insert(account).values({
      id: crypto.randomUUID(),
      accountId: userId,
      providerId: 'credential',
      userId,
      password: hash,
    });
    console.log(`Đã tạo quản trị viên ${email} (D1 local). Đăng nhập tại /dang-nhap.`);
  }
} catch (error) {
  console.error('Không ghi được. Đã chạy `pnpm db:migrate` chưa?');
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await dispose();
}
