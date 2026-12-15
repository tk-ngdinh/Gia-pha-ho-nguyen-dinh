// Chữ Hán TRANG TRÍ cố định (đầu trang, menu, nhãn mục, ấn triện, chân trang, nhãn đời phả đồ).
// Phông subset `public/fonts/han-trang-tri-*.woff2` chỉ chứa đúng các chữ trong file này:
// thêm chữ mới ở đây rồi chạy lại `pnpm fonts:han` (xem scripts/han-subset.ts).
// Chữ Hán do người dùng nhập (câu đối trong Cài đặt, văn thơ) KHÔNG nằm ở đây: dùng phông Hán
// đầy đủ, chỉ nạp ở trang cần (Couplet.astro, HanFont.astro).

/** Ấn triện 阮氏家譜, đọc theo cột từ phải sang trái; xếp lưới 2×2 theo hàng: 家 阮 / 譜 氏 */
export const SEAL_GRID = ['家', '阮', '譜', '氏'] as const;

// Chữ Hán riêng của dòng họ (tên họ, tên nhà thờ) KHÔNG đặt cứng ở đây: lấy từ site_settings
// (clan_han_name, banner_han_text), để trống thì ẩn — chữ "Đình" có thể là 廷 hoặc 庭.
export const HAN = {
  footerMotto: '慎終追遠 · 祖德流芳',
  /** Ô thay ảnh của bài không có ảnh: "gia phả", không riêng dòng họ nào */
  noCover: '家譜',
  /** Câu đối mặc định (DEFAULT_SITE_SETTINGS) — có trong subset để chân trang không phải nạp phông đầy đủ */
  coupletFirst: '木出千枝由有本',
  coupletSecond: '水流萬派溯從源',
} as const;

/** Chữ Hán nhỏ dưới mỗi mục menu chính, theo href (src/lib/nav.ts) */
export const NAV_HAN: Record<string, string> = {
  '/': '首頁',
  '/pha-do': '世系',
  '/tin-tuc': '族誌',
  '/su-kien': '祭祀',
  '/thu-vien': '影集',
};

/** Nhãn chữ Hán phía trên tiêu đề mục / trong ấn triện viền của từng trang */
export const SECTION_HAN = {
  stats: { generations: '世代', members: '宗親' },
  intro: '家史',
  search: '尋譜',
  poems: '詩文傳世',
  calendar: '春秋祭祀',
  albums: '影集',
  news: '族誌',
  contact: '宗族書簡',
  tree: '世系長卷',
  calendarPage: '祭祀',
  library: '影集',
  newsPage: '族誌',
  chronicle: '譜記',
  poemsPage: '詩文',
  donations: '功德',
  article: '文章',
  profile: '宗親',
  notFound: '尋譜',
} as const;

const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

/** Số đời bằng chữ Hán: 1 → 一, 10 → 十, 12 → 十二, 23 → 二十三 (đủ cho phả hệ dưới 100 đời) */
export function hanNumber(n: number): string {
  if (!Number.isInteger(n) || n <= 0 || n >= 100) return String(n);
  if (n < 10) return DIGITS[n]!;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return `${tens === 1 ? '' : DIGITS[tens]}十${DIGITS[ones]}`;
}

/** Nhãn đời kiểu gia phả: 世一, 世二 … */
export function generationHan(generation: number): string {
  return `世${hanNumber(generation)}`;
}

/** Mọi chữ Hán cần có trong phông subset (bỏ trùng, giữ thứ tự xuất hiện). */
export function decorChars(): string {
  const parts: string[] = [
    ...SEAL_GRID,
    ...Object.values(HAN),
    ...Object.values(NAV_HAN),
    ...Object.values(SECTION_HAN).flatMap((v) => (typeof v === 'string' ? [v] : Object.values(v))),
    '世十',
    ...DIGITS,
    '配', // nhãn dâu/rể
  ];
  const chars = new Set<string>();
  for (const ch of parts.join('')) if (/\p{Script=Han}/u.test(ch)) chars.add(ch);
  return [...chars].join('');
}

/** Chữ dùng ở kiểu đậm (ấn triện đặc, ấn viền) — subset 700 chỉ cần các chữ này */
export function decorBoldChars(): string {
  const parts = [
    ...SEAL_GRID,
    ...Object.values(SECTION_HAN).flatMap((v) => (typeof v === 'string' ? [v] : [])),
  ];
  return [...new Set(parts.join(''))].filter((ch) => /\p{Script=Han}/u.test(ch)).join('');
}
