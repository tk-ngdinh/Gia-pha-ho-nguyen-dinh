// So schema Better Auth viết tay (src/db/schema.ts) với schema do CLI Better Auth (gói `auth`,
// cùng phiên bản với better-auth) sinh ra từ đúng tuỳ chọn mà Worker dùng (auth.config.ts).
// Nâng cấp better-auth hay thêm plugin mà quên sửa schema → test này đỏ.
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import { beforeAll, describe, expect, it } from 'vitest';

import * as ours from '../../db/schema';

const ROOT = resolve(import.meta.dirname, '../../..');
const OUT_DIR = resolve(ROOT, '.cache/better-auth');
const OUT_FILE = resolve(OUT_DIR, 'schema.generated.ts');
const TABLES = ['user', 'session', 'account', 'verification'] as const;

/**
 * Khác biệt được phép (bản viết tay CHẶT hơn bản sinh ra): NOT NULL + có giá trị mặc định.
 * Ghi rõ từng cột để không vô tình bỏ qua khác biệt mới.
 */
const STRICTER_NOT_NULL = new Set(['user.role', 'user.banned']);

let generated: Record<string, unknown>;

function describeTable(table: SQLiteTable) {
  const cfg = getTableConfig(table);
  return {
    name: cfg.name,
    columns: new Map(
      cfg.columns.map((c) => [
        c.name,
        {
          type: c.getSQLType(),
          primary: c.primary,
          notNull: c.notNull,
          unique: c.isUnique,
          hasDefault: c.hasDefault,
        },
      ]),
    ),
    foreignKeys: cfg.foreignKeys
      .map((fk) => {
        const ref = fk.reference();
        return `${ref.columns.map((c) => c.name).join(',')} -> ${getTableConfig(ref.foreignTable).name}(${ref.foreignColumns.map((c) => c.name).join(',')}) on delete ${fk.onDelete ?? 'no action'}`;
      })
      .sort(),
    indexes: cfg.indexes
      .map((i) => i.config.columns.map((c) => (c as { name: string }).name).join(','))
      .sort(),
  };
}

beforeAll(async () => {
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
  const run = spawnSync(
    'pnpm',
    ['exec', 'auth', 'generate', '--config', 'auth.config.ts', '--output', OUT_FILE, '--yes'],
    {
      cwd: ROOT,
      shell: process.platform === 'win32',
      encoding: 'utf8',
      env: { ...process.env, BETTER_AUTH_TELEMETRY: '0' },
    },
  );
  if (run.status !== 0) throw new Error(`CLI Better Auth lỗi:\n${run.stdout}\n${run.stderr}`);
  generated = await import(/* @vite-ignore */ pathToFileURL(OUT_FILE).href);
}, 120_000);

describe('schema Better Auth viết tay khớp schema CLI sinh ra', () => {
  it('CLI sinh đủ 4 bảng', () => {
    for (const t of TABLES) expect(generated[t], `bảng ${t}`).toBeDefined();
  });

  for (const t of TABLES) {
    it(`bảng ${t}: cùng cột, kiểu, khoá, ràng buộc, khoá ngoại, chỉ mục`, () => {
      const gen = describeTable(generated[t] as SQLiteTable);
      const mine = describeTable(ours[t] as SQLiteTable);
      expect(mine.name).toBe(gen.name);
      expect([...mine.columns.keys()].sort()).toEqual([...gen.columns.keys()].sort());
      for (const [col, g] of gen.columns) {
        const m = mine.columns.get(col)!;
        const where = `${t}.${col}`;
        expect(m.type, `${where} kiểu`).toBe(g.type);
        expect(m.primary, `${where} khoá chính`).toBe(g.primary);
        expect(m.unique, `${where} unique`).toBe(g.unique);
        if (STRICTER_NOT_NULL.has(where)) {
          expect(m.notNull && m.hasDefault, `${where} NOT NULL + mặc định`).toBe(true);
        } else {
          expect(m.notNull, `${where} NOT NULL`).toBe(g.notNull);
        }
        // Bản viết tay có thể có mặc định ở DB mà bản sinh ra đặt trong code, không ngược lại
        if (g.hasDefault) expect(m.hasDefault, `${where} mặc định`).toBe(true);
      }
      expect(mine.foreignKeys).toEqual(gen.foreignKeys);
      expect(mine.indexes).toEqual(gen.indexes);
    });
  }

  it('cột thêm (admin plugin + must_change_password) đúng tên trong DB', () => {
    const cols = getTableConfig(ours.user).columns.map((c) => c.name);
    expect(cols).toEqual(
      expect.arrayContaining([
        'role',
        'banned',
        'ban_reason',
        'ban_expires',
        'must_change_password',
      ]),
    );
  });
});
