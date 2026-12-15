// pnpm perf:login [-- --url http://localhost:4393 --n 40] — đo thời gian CPU của request đăng nhập
// trong workerd (bản build `astro build --mode perf` chạy bằng `pnpm preview`).
//
// Trong workerd, đồng hồ của Worker đứng yên khi đang tính toán (chống Spectre) nên không tự đo
// từ bên trong được. Cách đo: cộng thời gian CPU của MỌI tiến trình workerd trên máy (Windows:
// Get-Process) trước/sau N request mỗi loại, chia cho N:
//   A. đăng nhập ĐÚNG (PBKDF2 100.000 vòng + kiểm tra khoá + tạo phiên + ghi nhật ký)
//   B. đăng nhập với email sai dạng (kiểm tra khoá + ghi lần sai + nhật ký, KHÔNG băm)
//   A − B ≈ phần PBKDF2.
// Số đo gồm cả D1 local (SQLite chạy trong workerd), trên Cloudflare thời gian D1 không tính vào
// CPU của Worker → con số A là CẬN TRÊN. Chỉ dùng tài khoản mẫu hư cấu (pnpm db:reset).
import { execFileSync } from 'node:child_process';

import { SEED_ADMIN } from './seed/accounts';

const args = process.argv.slice(2);
const argOf = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const BASE = argOf('--url', 'http://localhost:4393');
const N = Number(argOf('--n', '40'));

function workerdCpuSeconds(): number {
  if (process.platform !== 'win32') throw new Error('Script đo CPU hiện chỉ hỗ trợ Windows.');
  const out = execFileSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      '(Get-Process workerd -ErrorAction SilentlyContinue | Measure-Object -Property CPU -Sum).Sum',
    ],
    { encoding: 'utf8' },
  );
  return Number(out.trim().replace(',', '.')) || 0;
}

let ipSeq = Math.floor(Math.random() * 50_000);
const nextIp = () => {
  const n = ipSeq++ % 65_536;
  return `198.19.${n >> 8}.${n & 255}`;
};

async function loginRequest(email: string, password: string) {
  const res = await fetch(`${BASE}/api/auth/dang-nhap`, {
    method: 'POST',
    headers: {
      Origin: BASE,
      Accept: 'application/json',
      'CF-Connecting-IP': nextIp(),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ email, password }),
  });
  await res.arrayBuffer();
  return res.status;
}

async function measure(label: string, run: (i: number) => Promise<number>, expected: number) {
  // Làm nóng (JIT, kết nối D1)
  for (let i = 0; i < 3; i++) await run(-1 - i);
  const before = workerdCpuSeconds();
  const t0 = performance.now();
  for (let i = 0; i < N; i++) {
    const status = await run(i);
    if (status !== expected)
      throw new Error(`${label}: lần ${i} trả ${status}, mong đợi ${expected}`);
  }
  const wall = (performance.now() - t0) / N;
  const cpu = ((workerdCpuSeconds() - before) * 1000) / N;
  console.log(
    `${label}: CPU workerd ${cpu.toFixed(1)} ms/request, thời gian phản hồi ${wall.toFixed(1)} ms/request (N=${N})`,
  );
  return cpu;
}

async function nodePbkdf2Ms() {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode('mat-khau-thu-nghiem'),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const t0 = performance.now();
  for (let i = 0; i < 10; i++) {
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
      key,
      256,
    );
  }
  return (performance.now() - t0) / 10;
}

if (workerdCpuSeconds() === 0) {
  console.error(
    'Không thấy tiến trình workerd nào. Chạy trước: pnpm exec astro build --mode perf; pnpm preview --port 4393',
  );
  process.exit(1);
}
console.log(
  `Đo ${BASE} — CPU tổng các tiến trình workerd trên máy (tắt dev server khác để số đo sạch).`,
);
const a = await measure(
  'A. Đăng nhập đúng',
  () => loginRequest(SEED_ADMIN.email, SEED_ADMIN.password),
  200,
);
const b = await measure(
  'B. Email sai dạng (không băm)',
  (i) => loginRequest(`khong-hop-le-${Date.now()}-${i}`, 'x'),
  401,
);
console.log(`A − B ≈ PBKDF2 100.000 vòng trong workerd: ${(a - b).toFixed(1)} ms`);
console.log(
  `Tham chiếu Node (cùng máy, Web Crypto): ${(await nodePbkdf2Ms()).toFixed(1)} ms mỗi lần PBKDF2`,
);
console.log('Gói Workers Free: 10 ms CPU mỗi request; gói Paid: mặc định 30 s.');
