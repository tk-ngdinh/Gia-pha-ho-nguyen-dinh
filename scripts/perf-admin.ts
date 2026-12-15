// pnpm perf:admin [-- --n 60] — đo CPU của request quản trị khi xác thực bằng JWT Cloudflare Access,
// trên bản build gần production (`astro build --mode perf`) chạy bằng `astro preview` (workerd).
//
// Script tự làm hết:
//   1. Sinh cặp khoá RSA, mở máy chủ JWKS giả trên 127.0.0.1 (đóng vai team domain của Access).
//   2. Tạm ghi .dev.vars với CF_ACCESS_* trỏ vào JWKS giả (bản cũ được trả lại ngay khi preview
//      đã chạy, kể cả khi lỗi), rồi chạy `astro preview`. CF_ACCESS_CERTS_URL chỉ có ở bản build
//      không phải production (cloudflare.config.ts + code đều chặn).
//   3. Ký JWT như Access (RS256, aud, iss, exp, email của tài khoản mẫu hư cấu) và đo.
//
// Trong workerd, đồng hồ của Worker đứng yên khi đang tính toán nên không tự đo được từ bên trong.
// Cách đo: cộng thời gian CPU của MỌI tiến trình workerd (Windows: Get-Process) trước/sau N
// request mỗi loại, chia cho N. Số đo gồm cả D1 local (SQLite chạy trong workerd; trên Cloudflare
// thời gian D1 không tính vào CPU của Worker) → là CẬN TRÊN. Cần `pnpm db:reset` và
// `pnpm exec astro build --mode perf` trước; tắt dev server khác để số đo sạch.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

import { SEED_ADMIN } from './seed/accounts';

const args = process.argv.slice(2);
const argOf = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const N = Number(argOf('--n', '60'));
const PORT = Number(argOf('--port', '4393'));
const JWKS_PORT = 8789;
const BASE = `http://localhost:${PORT}`;
const TEAM = 'perf.vi-du.test';
const AUD = 'perf-aud-tag';

if (process.platform !== 'win32') throw new Error('Script đo CPU hiện chỉ hỗ trợ Windows.');

function workerdCpuSeconds(): number {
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

if (workerdCpuSeconds() > 0) {
  console.error(
    'Đang có tiến trình workerd khác (dev server?). Tắt đi rồi chạy lại để số đo sạch.',
  );
  process.exit(1);
}

// ---- 1. Khoá + JWKS giả ----
const keys = (await crypto.subtle.generateKey(
  {
    name: 'RSASSA-PKCS1-v1_5',
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: 'SHA-256',
  },
  true,
  ['sign', 'verify'],
)) as CryptoKeyPair;
const pub = await crypto.subtle.exportKey('jwk', keys.publicKey);
const jwks = JSON.stringify({
  keys: [{ kid: 'perf-kid', kty: 'RSA', alg: 'RS256', use: 'sig', n: pub.n, e: pub.e }],
});
let jwksHits = 0;
const jwksServer = createServer((req, res) => {
  jwksHits++;
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(jwks);
}).listen(JWKS_PORT, '127.0.0.1');

const b64url = (b: Uint8Array | string) => Buffer.from(b).toString('base64url');
async function signJwt(email: string) {
  const now = Math.floor(Date.now() / 1000);
  const h = b64url(JSON.stringify({ alg: 'RS256', kid: 'perf-kid', typ: 'JWT' }));
  const p = b64url(
    JSON.stringify({
      aud: [AUD],
      iss: `https://${TEAM}`,
      email,
      sub: 'perf',
      iat: now,
      nbf: now,
      exp: now + 3600,
    }),
  );
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    keys.privateKey,
    new TextEncoder().encode(`${h}.${p}`),
  );
  return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
}

// ---- 2. Preview với cấu hình đo ----
const DEV_VARS = '.dev.vars';
const original = existsSync(DEV_VARS) ? readFileSync(DEV_VARS, 'utf8') : null;
const keep = (original ?? '')
  .split(/\r?\n/)
  .filter((l) => l.trim() && !/^(CF_ACCESS_|DEV_AUTH_EMAIL)/.test(l));
writeFileSync(
  DEV_VARS,
  [
    ...keep,
    `CF_ACCESS_TEAM_DOMAIN=${TEAM}`,
    `CF_ACCESS_AUD=${AUD}`,
    `CF_ACCESS_CERTS_URL=http://127.0.0.1:${JWKS_PORT}/certs`,
    'DEV_AUTH_EMAIL=',
    '',
  ].join('\n'),
);
const restore = () => {
  if (original === null) return;
  writeFileSync(DEV_VARS, original);
};

let preview: ChildProcess | null = null;
const stopPreview = () => {
  if (preview?.pid) {
    try {
      execFileSync('taskkill', ['/PID', String(preview.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      // đã dừng
    }
  }
};

try {
  preview = spawn('cmd.exe', ['/c', 'pnpm', 'exec', 'astro', 'preview', '--port', String(PORT)], {
    stdio: 'ignore',
  });
  let ready = false;
  for (let i = 0; i < 120 && !ready; i++) {
    await new Promise((r) => setTimeout(r, 500));
    ready = await fetch(`${BASE}/`).then(
      (r) => r.ok,
      () => false,
    );
  }
  restore();
  if (!ready) throw new Error('Preview không chạy. Đã `pnpm exec astro build --mode perf` chưa?');

  // ---- 3. Đo ----
  const token = await signJwt(SEED_ADMIN.email);
  const get = async (path: string, headers: Record<string, string> = {}) => {
    const res = await fetch(`${BASE}${path}`, {
      headers: { Accept: 'application/json', ...headers },
    });
    await res.arrayBuffer();
    return res.status;
  };
  const withJwt = { 'Cf-Access-Jwt-Assertion': token };

  async function measure(label: string, run: () => Promise<number>, expected: number) {
    for (let i = 0; i < 5; i++) await run(); // làm nóng (JIT, kết nối D1, cache JWKS)
    const before = workerdCpuSeconds();
    const t0 = performance.now();
    for (let i = 0; i < N; i++) {
      const status = await run();
      if (status !== expected) throw new Error(`${label}: trả ${status}, mong đợi ${expected}`);
    }
    const wall = (performance.now() - t0) / N;
    const cpu = ((workerdCpuSeconds() - before) * 1000) / N;
    console.log(
      `${label}: CPU workerd ${cpu.toFixed(1)} ms/request, phản hồi ${wall.toFixed(1)} ms (N=${N})`,
    );
    return cpu;
  }

  console.log(`Đo ${BASE} (build --mode perf) — CPU tổng các tiến trình workerd.`);
  await measure('0. Trang công khai / (tham chiếu)', () => get('/'), 200);
  await measure(
    'A. API quản trị, KHÔNG có JWT → 401',
    () => get('/api/quan-tri/thanh-vien/tim?q=a'),
    401,
  );
  await measure(
    'B. API quản trị, JWT hợp lệ (xác thực + tra users + tìm thành viên)',
    () => get('/api/quan-tri/thanh-vien/tim?q=a', withJwt),
    200,
  );
  await measure(
    'C. Trang /quan-tri, JWT hợp lệ (tổng quan: 7 truy vấn)',
    () => get('/quan-tri', withJwt),
    200,
  );
  await measure(
    'D. JWT sai chữ ký → 401 (vẫn chạy RSA verify)',
    () =>
      get('/api/quan-tri/thanh-vien/tim?q=a', {
        'Cf-Access-Jwt-Assertion': `${token.slice(0, -4)}AAAA`,
      }),
    401,
  );
  console.log(`JWKS được tải ${jwksHits} lần trong cả phiên đo (cache khoá trong isolate).`);
  console.log('Gói Workers Free: 10 ms CPU mỗi request; gói Paid: mặc định 30 s.');
} finally {
  restore();
  stopPreview();
  jwksServer.close();
}
