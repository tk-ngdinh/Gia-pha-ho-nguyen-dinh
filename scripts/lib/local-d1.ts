// Tiện ích cho script Node làm việc với D1/R2 LOCAL (cùng trạng thái mà `astro dev` dùng).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { drizzle } from 'drizzle-orm/d1';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';

import config, { LOCAL_D1_ID } from '../../cloudflare.config';
import * as schema from '../../src/db/schema';

export { LOCAL_D1_ID };

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
/** Thư mục trạng thái mà @cloudflare/vite-plugin và CLI `cf --local` dùng chung. */
export const STATE_DIR = resolve(ROOT, '.cloudflare/state/v3');

/** Tên bucket R2 trong cloudflare.config.ts (dev dùng tên này cho R2 local). */
async function mediaBucketName(): Promise<string> {
  const resolved =
    typeof config === 'function'
      ? await config({ mode: 'development', isPreview: false })
      : await config;
  const binding = (resolved as { worker: { env: { MEDIA: { name?: string } } } }).worker.env.MEDIA;
  if (!binding.name) throw new Error('Thiếu tên bucket R2 cho binding MEDIA');
  return binding.name;
}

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

export type LocalDb = Awaited<ReturnType<typeof openLocalDb>>['db'];

/** Mở D1 + R2 local qua Miniflare; nhớ gọi `dispose()` khi xong. */
export async function openLocalDb() {
  const mf = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default { fetch() { return new Response(null, { status: 404 }); } };',
      compatibilityDate: '2026-12-01',
      d1Databases: { DB: LOCAL_D1_ID },
      r2Buckets: { MEDIA: await mediaBucketName() },
      resourcePersistencePath: STATE_DIR,
    }),
  );
  const d1 = await mf.getD1Database('DB');
  const media = (await mf.getR2Bucket('MEDIA')) as unknown as R2Bucket;
  const db = drizzle(d1 as unknown as D1Database, { schema });
  return { db, media, dispose: () => mf.dispose() };
}
