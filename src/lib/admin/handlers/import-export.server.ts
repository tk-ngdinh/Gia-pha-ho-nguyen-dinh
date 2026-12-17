// Nhập CSV (luôn qua bước xem trước), xuất CSV / JSON, tải bản sao lưu.
// Nhập đè khi đã có dữ liệu: TỰ sao lưu JSON vào R2 trước khi ghi và trả link tải về.
import type { BatchItem } from 'drizzle-orm/batch';
import { count } from 'drizzle-orm';

import { marriages, persons } from '~/db/schema';
import { replacePersonsStatements } from '~/db/write';
import { auditInsert } from '~/lib/audit.server';
import { formatCsvIssue, validatePersonCsv } from '~/lib/person-csv';
import { personsToCsv } from '~/lib/person-csv-export';
import { buildMemberWorkbook } from '~/lib/person-xlsx-export';
import { writeWorkbook } from '~/lib/xlsx';

import { backupKey, buildBackup, isBackupKey } from '../backup.server';
import type { AdminCtx, AdminHandler } from '../context.server';
import { fail, json } from '../respond';

const MAX_CSV_BYTES = 2 * 1024 * 1024;
const MAX_LISTED_ISSUES = 200;

async function readCsv(
  ctx: AdminCtx,
): Promise<{ ok: true; text: string; name: string } | { ok: false; res: Response }> {
  const file = (await ctx.form()).get('tep');
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, res: fail(ctx.request, 400, 'Chưa chọn file CSV.') };
  }
  if (file.size > MAX_CSV_BYTES)
    return { ok: false, res: fail(ctx.request, 400, 'File quá lớn (tối đa 2 MB).') };
  const bytes = new Uint8Array(await file.arrayBuffer());
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '');
  } catch {
    return {
      ok: false,
      res: fail(
        ctx.request,
        400,
        'File không phải UTF-8. Trong Excel chọn "Lưu dưới dạng" → "CSV UTF-8".',
      ),
    };
  }
  return {
    ok: true,
    text: text.replaceAll(String.fromCharCode(0), ''),
    name: file.name.slice(0, 200),
  };
}

async function existingCount(ctx: AdminCtx) {
  const [row] = await ctx.db.select({ n: count() }).from(persons);
  return row?.n ?? 0;
}

function summary(result: ReturnType<typeof validatePersonCsv>) {
  const generations = new Set(result.persons.map((p) => p.values.generation));
  return {
    persons: result.persons.length,
    generations: generations.size,
    marriages: result.marriages.length,
    inLaws: result.persons.filter((p) => !p.values.isInFamilyLine).length,
    unknownLiving: result.persons.filter((p) => p.values.isLiving === null).length,
    memorials: result.persons.filter((p) => p.values.memorialLunarMonth).length,
  };
}

/** Bước 1: kiểm tra file, KHÔNG ghi gì. */
const preview: AdminHandler = async (ctx) => {
  const csv = await readCsv(ctx);
  if (!csv.ok) return csv.res;
  const result = validatePersonCsv(csv.text);
  return json({
    ok: true,
    valid: result.ok,
    fileName: csv.name,
    existing: await existingCount(ctx),
    summary: summary(result),
    errors: result.errors.slice(0, MAX_LISTED_ISSUES).map(formatCsvIssue),
    errorCount: result.errors.length,
    warnings: result.warnings.slice(0, MAX_LISTED_ISSUES).map(formatCsvIssue),
    warningCount: result.warnings.length,
    sample: result.persons.slice(0, 15).map((p) => ({
      code: p.code,
      name: p.values.fullName,
      generation: p.values.generation,
      father: p.fatherCode,
    })),
  });
};

/** Bước 2: ghi (thay toàn bộ phả hệ). Đã có dữ liệu → bắt buộc xác nhận + sao lưu trước. */
const commit: AdminHandler = async (ctx) => {
  const csv = await readCsv(ctx);
  if (!csv.ok) return csv.res;
  const result = validatePersonCsv(csv.text);
  if (!result.ok)
    return fail(ctx.request, 400, 'File còn lỗi, không ghi gì. Xin xem trước để biết dòng lỗi.');
  const existing = await existingCount(ctx);
  const form = await ctx.form();
  if (existing > 0 && form.get('xac_nhan_ghi_de') !== '1') {
    return fail(ctx.request, 409, `Phả hệ đang có ${existing} người. Cần xác nhận ghi đè.`);
  }

  let backup: string | null = null;
  if (existing > 0) {
    const data = await buildBackup(ctx.db, 'truoc-nhap-csv');
    backup = backupKey('truoc-nhap-csv');
    await ctx.media.put(backup, JSON.stringify(data), {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
  }

  const { rows, statements } = replacePersonsStatements(ctx.db, result);
  // Ghi + nhật ký trong cùng một batch (giao dịch của D1)
  const all: BatchItem<'sqlite'>[] = [
    ...statements,
    auditInsert(ctx.db, {
      userId: ctx.user.id,
      actorEmail: ctx.user.email,
      entity: 'person',
      action: 'import',
      diff: { file: csv.name, replaced: existing, ...summary(result), backup },
    }),
  ];
  await ctx.db.batch(all as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
  await ctx.refreshPublicCache();
  return json({
    ok: true,
    persons: rows.persons.length,
    marriages: rows.marriages.length,
    replaced: existing,
    backupUrl: backup ? `/api/quan-tri/sao-luu/tai?key=${encodeURIComponent(backup)}` : null,
  });
};

const attachment = (body: BodyInit, type: string, filename: string) =>
  new Response(body, {
    headers: {
      'Content-Type': type,
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

const exportCsv: AdminHandler = async (ctx) => {
  const [people, marriageRows] = await ctx.db.batch([
    ctx.db.select().from(persons),
    ctx.db.select().from(marriages),
  ]);
  await ctx.audit({
    entity: 'person',
    action: 'export',
    diff: { format: 'csv', persons: people.length },
  });
  return attachment(
    personsToCsv(people, marriageRows),
    'text/csv; charset=utf-8',
    `pha-he-${today()}.csv`,
  );
};

/** Excel danh sách thành viên dễ đọc (3 trang tính) — có thông tin nội bộ, chỉ quản trị tải được. */
const exportXlsx: AdminHandler = async (ctx) => {
  const [people, marriageRows] = await ctx.db.batch([
    ctx.db.select().from(persons),
    ctx.db.select().from(marriages),
  ]);
  const day = today();
  const file = writeWorkbook(buildMemberWorkbook(people, marriageRows, { exportedOn: day }));
  await ctx.audit({
    entity: 'person',
    action: 'export',
    diff: { format: 'xlsx', persons: people.length },
  });
  return attachment(
    file as BodyInit,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    `gia-pha-nguyen-dinh-${day}.xlsx`,
  );
};

const exportJson: AdminHandler = async (ctx) => {
  const data = await buildBackup(ctx.db, 'xuat-thu-cong');
  await ctx.audit({
    entity: 'database',
    action: 'export',
    diff: { format: 'json', counts: data.counts },
  });
  return attachment(
    JSON.stringify(data, null, 1),
    'application/json; charset=utf-8',
    `sao-luu-gia-pha-${today()}.json`,
  );
};

const downloadBackup: AdminHandler = async (ctx) => {
  const key = ctx.url.searchParams.get('key') ?? '';
  if (!isBackupKey(key)) return fail(ctx.request, 400, 'Tên bản sao lưu không hợp lệ.');
  const obj = await ctx.media.get(key);
  if (!obj) return fail(ctx.request, 404, 'Không tìm thấy bản sao lưu.');
  await ctx.audit({ entity: 'database', action: 'export', diff: { backup: key } });
  return attachment(
    obj.body,
    'application/json; charset=utf-8',
    key.slice(key.lastIndexOf('/') + 1),
  );
};

export const importExportHandlers = {
  'nhap-csv/xem-truoc': preview,
  'nhap-csv/ghi': commit,
  'xuat/thanh-vien.csv': exportCsv,
  'xuat/thanh-vien.xlsx': exportXlsx,
  'xuat/sao-luu.json': exportJson,
  'sao-luu/tai': downloadBackup,
} satisfies Record<string, AdminHandler>;
