// Công đức nhập từ Excel (góp ý mục 5). Trình duyệt đọc file .xlsx (không đưa thư viện đọc Excel
// vào Worker), gửi lưới giá trị ô dạng JSON; server kiểm tra lại bằng ĐÚNG hàm của trình duyệt
// (src/lib/donations.ts) rồi ghi cả đợt trong MỘT db.batch (nguyên tử: lỗi thì không đổi gì).
// Sửa đợt = nhập lại file thay thế toàn bộ dòng; xoá đợt xoá luôn các dòng.
import { eq } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';

import { bulkInsertStatements } from '~/db/bulk';
import { donationBatches, donations } from '~/db/schema';
import {
  DONATION_TITLE_MAX,
  formatIssue,
  MAX_GRID_ROWS,
  validateDonationSheet,
} from '~/lib/donations';
import type { CellValue } from '~/lib/xlsx';

import type { AdminHandler } from '../context.server';
import { FieldErrors, id as idField, text } from '../form-utils';
import { done, fail } from '../respond';

const MAX_JSON_CHARS = 3_000_000;
const MAX_COLS = 50;
const MAX_CELL_CHARS = 2000;

/** Lưới gửi từ trình duyệt: mảng các hàng, mỗi ô là chuỗi/số/boolean/null. */
export function parseGrid(raw: unknown): CellValue[][] | null {
  if (typeof raw !== 'string' || raw.length > MAX_JSON_CHARS) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length > MAX_GRID_ROWS) return null;
  const grid: CellValue[][] = [];
  for (const row of data) {
    if (!Array.isArray(row) || row.length > MAX_COLS) return null;
    const cells: CellValue[] = [];
    for (const v of row) {
      if (v === null || typeof v === 'boolean') cells.push(v);
      else if (typeof v === 'number' && Number.isFinite(v)) cells.push(v);
      else if (typeof v === 'string' && v.length <= MAX_CELL_CHARS) cells.push(v);
      else return null;
    }
    grid.push(cells);
  }
  return grid;
}

const saveBatch: AdminHandler = async (ctx) => {
  const form = await ctx.form();
  const e = new FieldErrors();
  const existingId = idField(form, 'id');
  const title = text(form, 'tieu_de', e, {
    label: 'Tiêu đề đợt công đức',
    max: DONATION_TITLE_MAX,
    required: true,
  });
  const sourceFile = text(form, 'ten_tep', e, { label: 'Tên file', max: 200 });
  if (!e.ok) return fail(ctx.request, 400, e.message);
  const grid = parseGrid(form.get('du_lieu'));
  if (!grid) return fail(ctx.request, 400, 'Dữ liệu bảng không hợp lệ. Hãy chọn lại file Excel.');

  const sheet = validateDonationSheet(grid);
  if (!sheet.ok) {
    const lines = sheet.errors.slice(0, 20).map(formatIssue);
    const more = sheet.errors.length > 20 ? ` … và ${sheet.errors.length - 20} lỗi khác.` : '';
    return fail(ctx.request, 400, `Chưa lưu. ${lines.join(' ')}${more}`, {
      errors: sheet.errors.map(formatIssue),
    });
  }

  const [before] = existingId
    ? await ctx.db.select().from(donationBatches).where(eq(donationBatches.id, existingId))
    : [];
  if (existingId && !before) return fail(ctx.request, 404, 'Không tìm thấy đợt công đức.');
  const batchId = before?.id ?? crypto.randomUUID();
  const summary = {
    title: title ?? '',
    totalAmount: sheet.total,
    rowCount: sheet.rows.length,
    sourceFile,
  };
  const rows = sheet.rows.map((r, i) => ({
    batchId,
    position: i + 1,
    stt: r.stt,
    fullName: r.fullName,
    branch: r.branch,
    amount: r.amount,
    inKind: r.inKind,
    note: r.note,
  }));
  const statements: BatchItem<'sqlite'>[] = before
    ? [
        ctx.db.delete(donations).where(eq(donations.batchId, batchId)),
        ctx.db
          .update(donationBatches)
          .set({ ...summary, updatedAt: new Date() })
          .where(eq(donationBatches.id, batchId)),
      ]
    : [
        ctx.db
          .insert(donationBatches)
          .values({ ...summary, id: batchId, createdByUserId: ctx.user.id }),
      ];
  statements.push(...bulkInsertStatements(ctx.db, donations, rows));
  await ctx.db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);

  await ctx.audit({
    entity: 'donation_batch',
    entityId: batchId,
    action: before ? 'update' : 'import',
    diff: {
      ...summary,
      ...(before
        ? {
            previous: { title: before.title, rowCount: before.rowCount, total: before.totalAmount },
          }
        : {}),
    },
  });
  await ctx.refreshPublicCache();
  return done(ctx.request, `/quan-tri/cong-duc/${batchId}?tb=${before ? 'da-luu' : 'da-tao'}`, {
    rowCount: summary.rowCount,
    total: summary.totalAmount,
  });
};

const deleteBatch: AdminHandler = async (ctx) => {
  const batchId = idField(await ctx.form(), 'id');
  const [row] = batchId
    ? await ctx.db.select().from(donationBatches).where(eq(donationBatches.id, batchId))
    : [];
  if (!row) return fail(ctx.request, 404, 'Không tìm thấy đợt công đức.');
  await ctx.db.batch([
    ctx.db.delete(donations).where(eq(donations.batchId, row.id)),
    ctx.db.delete(donationBatches).where(eq(donationBatches.id, row.id)),
  ]);
  await ctx.audit({ entity: 'donation_batch', entityId: row.id, action: 'delete', diff: row });
  await ctx.refreshPublicCache();
  return done(ctx.request, '/quan-tri/cong-duc?tb=da-xoa');
};

export const donationHandlers = {
  'cong-duc/luu': saveBatch,
  'cong-duc/xoa': deleteBatch,
} satisfies Record<string, AdminHandler>;
