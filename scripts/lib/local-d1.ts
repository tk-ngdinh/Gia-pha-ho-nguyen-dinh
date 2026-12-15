// Tiện ích cho script Node làm việc với D1 local (cùng trạng thái mà `astro dev` dùng).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/d1';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

import { LOCAL_D1_ID } from '../../cloudflare.config';
import * as schema from '../../src/db/schema';

export { LOCAL_D1_ID };

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** Thư mục trạng thái mà @cloudflare/vite-plugin và CLI `cf --local` dùng chung. */
export const STATE_DIR = resolve(ROOT, '.cloudflare/state/v3');

/** Chạy CLI `cf` (tắt telemetry), trả mã thoát. */
export function runCf(args: string[]): number {
  const require = createRequire(import.meta.url);
  const cfBin = resolve(dirname(require.resolve('cf/package.json')), 'bin/cf');
  if (!existsSync(cfBin)) throw new Error(`Không tìm thấy CLI cf tại ${cfBin}`);
  const result = spawnSync(process.execPath, [cfBin, ...args], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, CF_SEND_TELEMETRY: 'false' },
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

/** Mở D1 local qua Miniflare và trả về drizzle client; nhớ gọi `dispose()` khi xong. */
export async function openLocalDb() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null, { status: 404 }); } };',
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: LOCAL_D1_ID },
      resourcePersistencePath: STATE_DIR,
    }),
  );
  const d1 = await mf.getD1Database('DB');
  const db = drizzle(d1 as unknown as D1Database, { schema });
  return { db, d1, dispose: () => mf.dispose() };
}
