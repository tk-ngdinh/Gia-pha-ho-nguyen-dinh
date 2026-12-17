// Xuất Excel danh sách thành viên (góp ý mục 11.3) — dễ nhìn nhất có thể, chạy được trong Worker
// (src/lib/xlsx.ts, không thư viện). Ba trang tính:
//  1. "Danh sách": mỗi người một dòng, theo đời; trong một đời theo thứ tự của cha/mẹ ở đời trên
//     rồi thứ tự con (nhìn như đọc cây từ trái sang phải), dâu/rể nằm ngay dưới vợ/chồng. Dòng tiêu
//     đề cố định + bộ lọc; nền xen kẽ theo đời; dâu/rể chữ nghiêng màu ngọc.
//  2. "Theo đời": mỗi đời một khối có tiêu đề "Đời N (x người)".
//  3. "Hướng dẫn": ý nghĩa các cột và ký hiệu.
// File có ghi chú nội bộ, ngày sinh người còn sống, liên lạc → chỉ xuất ở trang quản trị.
import type { marriages, persons } from '~/db/schema';
import { LIVING_STATUS_LABELS, livingStatus } from '~/lib/person-display';
import type { CellFormat, WorkbookCell, WorkbookRow, WorkbookSheet } from '~/lib/xlsx';

type Person = typeof persons.$inferSelect;
type Marriage = Pick<typeof marriages.$inferSelect, 'personAId' | 'personBId' | 'marriageOrder'>;

const GENDER = { male: 'Nam', female: 'Nữ', unknown: 'Chưa rõ' } as const;
const RELATION = { biological: '', adopted: ' (con nuôi)', step: ' (con riêng)' } as const;

// Màu theo theme trang (đỏ son, vàng nhạt, nền ngà, ngọc bích)
const SON = '96261D';
const BAND = 'FBF5E6';
const TITLE_FILL = 'F3E3C3';
const SUB_HEADER_FILL = 'EFE6D2';
const JADE = '36574F';

const HEADER: CellFormat = {
  bold: true,
  color: 'FFFFFF',
  fill: SON,
  wrap: true,
  border: true,
  align: 'center',
};

export const LIST_COLUMNS = [
  'STT',
  'Đời',
  'Họ và tên',
  'Tên huý',
  'Tên tự / hiệu',
  'Giới tính',
  'Con thứ',
  'Chi phái',
  'Cha',
  'Mẹ',
  'Vợ / Chồng',
  'Số con',
  'Năm / ngày sinh',
  'Tình trạng',
  'Ngày mất (dương)',
  'Ngày mất (âm)',
  'Ngày giỗ (âm)',
  'Nơi an táng',
  'Tiểu sử',
  'Ghi chú nội bộ',
  'Điện thoại',
  'Địa chỉ',
  'Trong họ / Dâu rể',
] as const;

/** Cột dài: rộng cố định, chữ xuống dòng */
const LONG = new Set(['Tiểu sử', 'Ghi chú nội bộ', 'Địa chỉ', 'Nơi an táng']);

const fullDate = (iso: string | null) => (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : null);

/**
 * Ngày dương: đủ ngày → ô ngày thật dd/mm/yyyy (lọc/sắp được). Excel không có ngày trước
 * 01/03/1900 → ngày cũ hơn ghi chữ cùng dạng dd/mm/yyyy. Chỉ năm / tháng năm → chữ.
 */
function solarCell(iso: string | null): WorkbookCell {
  if (!iso) return null;
  if (fullDate(iso))
    return iso >= '1900-03-01' ? { date: iso } : iso.split('-').reverse().join('/');
  const [y, m] = iso.split('-');
  return m ? `${m}/${y}` : (y ?? null);
}

function lunarText(iso: string | null, leap: boolean): string | null {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}${leap ? ' nhuận' : ''}/${y}`;
}

const memorialText = (p: Person) =>
  p.memorialLunarMonth && p.memorialLunarDay
    ? `${String(p.memorialLunarDay).padStart(2, '0')}/${String(p.memorialLunarMonth).padStart(2, '0')}`
    : null;

const yearsText = (p: Person) => {
  const b = p.birthDateSolar?.slice(0, 4) ?? '';
  const d = p.isLiving === true ? '' : (p.deathDateSolar?.slice(0, 4) ?? '');
  return b || d ? `${b || '?'} – ${d || (p.isLiving === true ? 'nay' : '?')}` : '';
};

/**
 * Thứ tự dòng: theo đời; trong một đời, người trong họ theo vị trí cha (không có thì mẹ) ở đời trên,
 * rồi thứ tự con, năm sinh, tên; dâu/rể ngay sau vợ/chồng (theo thứ tự vợ/chồng). Người không nối
 * với ai đứng cuối đời của mình.
 */
export function orderPersons(people: Person[], marriageRows: Marriage[]): Person[] {
  const byId = new Map(people.map((p) => [p.id, p]));
  const spouses = new Map<string, { id: string; order: number }[]>();
  for (const m of marriageRows) {
    for (const [x, y] of [
      [m.personAId, m.personBId],
      [m.personBId, m.personAId],
    ] as const) {
      if (!spouses.has(x)) spouses.set(x, []);
      spouses.get(x)!.push({ id: y, order: m.marriageOrder });
    }
  }
  for (const list of spouses.values()) list.sort((a, b) => a.order - b.order);

  const rank = new Map<string, number>();
  const result: Person[] = [];
  const placed = new Set<string>();
  const generations = [...new Set(people.map((p) => p.generation))].sort((a, b) => a - b);
  for (const g of generations) {
    const inGen = people.filter((p) => p.generation === g);
    // Dâu/rể (ngoài họ, không cha mẹ trong phả hệ, có vợ/chồng) đi theo vợ/chồng
    const followsSpouse = (p: Person) =>
      !p.isInFamilyLine &&
      !(p.fatherId && byId.has(p.fatherId)) &&
      !(p.motherId && byId.has(p.motherId)) &&
      (spouses.get(p.id) ?? []).some((s) => byId.has(s.id));
    const parentRank = (p: Person) =>
      (p.fatherId ? rank.get(p.fatherId) : undefined) ??
      (p.motherId ? rank.get(p.motherId) : undefined) ??
      Infinity;
    const main = inGen
      .filter((p) => !followsSpouse(p))
      .sort(
        (a, b) =>
          parentRank(a) - parentRank(b) ||
          (a.birthOrder ?? 999) - (b.birthOrder ?? 999) ||
          (a.birthDateSolar ?? '9999').localeCompare(b.birthDateSolar ?? '9999') ||
          a.fullName.localeCompare(b.fullName, 'vi'),
      );
    for (const p of main) {
      if (placed.has(p.id)) continue;
      placed.add(p.id);
      rank.set(p.id, result.push(p));
      for (const s of spouses.get(p.id) ?? []) {
        const sp = byId.get(s.id);
        if (sp && !placed.has(sp.id) && followsSpouse(sp)) {
          placed.add(sp.id);
          rank.set(sp.id, result.push(sp));
        }
      }
    }
    // Dâu/rể mà vợ/chồng nằm ở đời khác (ghi đời lệch) — vẫn đưa vào đời của mình
    for (const p of inGen) {
      if (placed.has(p.id)) continue;
      placed.add(p.id);
      rank.set(p.id, result.push(p));
    }
  }
  return result;
}

const widthOf = (header: string, values: WorkbookCell[]) => {
  if (LONG.has(header)) return header === 'Tiểu sử' ? 50 : 34;
  const len = (v: WorkbookCell) =>
    v === null
      ? 0
      : typeof v === 'object'
        ? v.date
          ? 10
          : String(v.v ?? '').length
        : String(v).length;
  const max = Math.max(header.length, ...values.map(len));
  return Math.min(40, Math.max(6, max + 2));
};

export interface MemberWorkbookOptions {
  /** Ngày xuất `YYYY-MM-DD` (giờ Việt Nam) — ghi ở trang Hướng dẫn */
  exportedOn: string;
}

export function buildMemberWorkbook(
  people: Person[],
  marriageRows: Marriage[],
  options: MemberWorkbookOptions,
): WorkbookSheet[] {
  const ordered = orderPersons(people, marriageRows);
  const byId = new Map(people.map((p) => [p.id, p]));
  const spouseNames = new Map<string, string[]>();
  for (const m of [...marriageRows].sort((a, b) => a.marriageOrder - b.marriageOrder)) {
    const a = byId.get(m.personAId);
    const b = byId.get(m.personBId);
    if (!a || !b) continue;
    (spouseNames.get(a.id) ?? spouseNames.set(a.id, []).get(a.id)!).push(b.fullName);
    (spouseNames.get(b.id) ?? spouseNames.set(b.id, []).get(b.id)!).push(a.fullName);
  }
  const childCount = new Map<string, number>();
  for (const p of people)
    for (const parent of new Set([p.fatherId, p.motherId]))
      if (parent) childCount.set(parent, (childCount.get(parent) ?? 0) + 1);
  const nameOf = (id: string | null, relation: keyof typeof RELATION) => {
    const p = id ? byId.get(id) : undefined;
    return p ? `${p.fullName}${RELATION[relation]}` : null;
  };

  // ---- Trang 1: Danh sách
  const dataRows: WorkbookCell[][] = ordered.map((p, i) => [
    i + 1,
    p.generation,
    p.fullName,
    p.tabooName,
    p.courtesyName,
    GENDER[p.gender],
    p.birthOrder,
    p.branch,
    nameOf(p.fatherId, p.fatherRelation),
    nameOf(p.motherId, p.motherRelation),
    (spouseNames.get(p.id) ?? []).join('; ') || null,
    childCount.get(p.id) ?? 0,
    solarCell(p.birthDateSolar),
    LIVING_STATUS_LABELS[livingStatus(p.isLiving)],
    solarCell(p.deathDateSolar),
    lunarText(p.deathDateLunar, p.deathLunarLeap),
    memorialText(p),
    p.burialPlace,
    p.biography,
    p.internalNote,
    p.phone,
    p.address,
    p.isInFamilyLine ? 'Trong họ' : 'Dâu / rể',
  ]);
  const listRows: WorkbookRow[] = [
    { cells: [...LIST_COLUMNS], s: HEADER, height: 32 },
    ...ordered.map((p, i) => ({
      cells: dataRows[i]!,
      s: {
        border: true,
        wrap: true,
        ...(p.generation % 2 === 0 ? { fill: BAND } : {}),
        ...(p.isInFamilyLine ? {} : { italic: true, color: JADE }),
      },
    })),
  ];
  // Họ tên đậm cho dễ dò
  for (const row of listRows.slice(1)) {
    const v = row.cells[2];
    row.cells[2] = { v: typeof v === 'string' ? v : null, s: { bold: true } };
  }
  const list: WorkbookSheet = {
    name: 'Danh sách',
    rows: listRows,
    widths: LIST_COLUMNS.map((h, c) =>
      widthOf(
        h,
        dataRows.map((r) => r[c] ?? null),
      ),
    ),
    freeze: { rows: 1, cols: 3 },
    autoFilterRow: 0,
    printTitleRows: 1,
    landscape: true,
  };

  // ---- Trang 2: Theo đời
  const genCols = [
    'STT',
    'Họ và tên',
    'Cha',
    'Mẹ',
    'Vợ / Chồng',
    'Sinh – mất',
    'Chi phái',
    'Ghi chú',
  ];
  const byGen: WorkbookRow[] = [];
  const merges: string[] = [];
  const generations = [...new Set(ordered.map((p) => p.generation))];
  for (const g of generations) {
    const members = ordered.filter((p) => p.generation === g);
    if (byGen.length) byGen.push({ cells: [] });
    byGen.push({
      cells: [`Đời ${g} (${members.length} người)`],
      s: { bold: true, size: 13, fill: TITLE_FILL, color: SON },
      height: 22,
    });
    merges.push(`A${byGen.length}:H${byGen.length}`);
    byGen.push({ cells: genCols, s: { bold: true, fill: SUB_HEADER_FILL, border: true } });
    members.forEach((p, i) =>
      byGen.push({
        cells: [
          i + 1,
          { v: p.fullName, s: { bold: true } },
          nameOf(p.fatherId, p.fatherRelation),
          nameOf(p.motherId, p.motherRelation),
          (spouseNames.get(p.id) ?? []).join('; ') || null,
          yearsText(p) || null,
          p.branch,
          p.isInFamilyLine ? null : 'Dâu / rể',
        ],
        s: { border: true, wrap: true, ...(p.isInFamilyLine ? {} : { italic: true, color: JADE }) },
      }),
    );
  }
  const byGeneration: WorkbookSheet = {
    name: 'Theo đời',
    rows: byGen,
    widths: [6, 28, 26, 26, 30, 14, 16, 12],
    merges,
  };

  // ---- Trang 3: Hướng dẫn
  const explain: [string, string][] = [
    ['STT', 'Số thứ tự trong file (theo đời, rồi theo cây từ trái sang phải).'],
    ['Đời', 'Đời thứ mấy; cụ thủy tổ là đời 1.'],
    ['Họ và tên, Tên huý, Tên tự / hiệu', 'Như trong phả hệ.'],
    ['Con thứ', 'Thứ tự con trong gia đình (con trưởng = 1).'],
    ['Cha, Mẹ', 'Tên cha mẹ; "(con nuôi)", "(con riêng)" khi không phải con ruột.'],
    ['Vợ / Chồng', 'Theo thứ tự vợ/chồng (vợ cả trước), nhiều người cách nhau bằng dấu ";".'],
    ['Số con', 'Số người ghi người này là cha hoặc mẹ.'],
    [
      'Năm / ngày sinh, Ngày mất (dương)',
      'Đủ ngày thì là ô ngày dd/mm/yyyy; chỉ biết năm thì ghi năm.',
    ],
    ['Ngày mất (âm)', 'dd/mm/yyyy âm lịch; "nhuận" là tháng nhuận.'],
    ['Ngày giỗ (âm)', 'Ngày/tháng âm lịch làm giỗ hằng năm.'],
    ['Tình trạng', 'Còn sống / Đã mất / Chưa rõ.'],
    ['Ghi chú nội bộ, Điện thoại, Địa chỉ', 'CHỈ dành cho ban quản trị — không chia sẻ công khai.'],
    ['Trong họ / Dâu rể', 'Dâu / rể là người ngoài dòng họ kết hôn với người trong họ.'],
  ];
  const guide: WorkbookSheet = {
    name: 'Hướng dẫn',
    widths: [34, 90],
    rows: [
      {
        cells: ['Danh sách thành viên dòng họ Nguyễn Đình'],
        s: { bold: true, size: 14, color: SON },
        height: 24,
      },
      {
        cells: [
          `Xuất ngày ${options.exportedOn.split('-').reverse().join('/')} — ${people.length} người.`,
        ],
      },
      {
        cells: [
          'Lưu ý',
          'File có ghi chú nội bộ, ngày sinh người còn sống và thông tin liên lạc: cất giữ cẩn thận, không đăng công khai.',
        ],
        s: { bold: true, color: SON, wrap: true },
      },
      { cells: [] },
      { cells: ['Ký hiệu', ''], s: { bold: true, fill: SUB_HEADER_FILL, border: true } },
      {
        cells: ['Nền vàng nhạt xen kẽ', 'Đổi màu nền theo từng đời để dễ dò dòng.'],
        s: { border: true, wrap: true, fill: BAND },
      },
      {
        cells: ['Chữ nghiêng màu xanh', 'Dâu / rể (nằm ngay dưới vợ/chồng của mình).'],
        s: { border: true, wrap: true, italic: true, color: JADE },
      },
      {
        cells: [
          'Bộ lọc, dòng tiêu đề cố định',
          'Trang "Danh sách": bấm mũi tên ở dòng tiêu đề để lọc (ví dụ theo Đời, Chi phái). Ba cột đầu và dòng tiêu đề đứng yên khi cuộn.',
        ],
        s: { border: true, wrap: true },
      },
      { cells: [] },
      { cells: ['Cột', 'Ý nghĩa'], s: HEADER },
      ...explain.map(([a, b]) => ({ cells: [a, b], s: { border: true, wrap: true } })),
    ],
  };
  return [list, byGeneration, guide];
}
