// Nội dung mẫu HƯ CẤU: album, bài viết (cả văn thơ, bài soạn kiểu Word, công đức), sự kiện. Văn bản do dự án tự viết.
import type { AlbumOccasion, PostCategory } from '../../src/db/schema';

export interface SeedPost {
  slug: string;
  title: string;
  category: PostCategory;
  excerpt: string;
  body: string;
  isFeatured?: boolean;
  /** 'html' = soạn bằng trình soạn thảo kiểu Word (mặc định markdown — bài cũ) */
  bodyFormat?: 'markdown' | 'html';
  status: 'draft' | 'published';
  publishedAt?: string;
}

/** Bài văn thơ (từ góp ý mục 4 là bài viết chuyên mục `van-tho`; xuống dòng giữ nguyên). */
const poem = (sections: [string, string[]][], context?: string) =>
  [
    ...sections.map(([h, lines]) => `## ${h}\n\n${lines.join('\n')}`),
    ...(context ? [`## Hoàn cảnh sáng tác\n\n${context}`] : []),
  ].join('\n\n');

const SEED_POEM_POSTS: SeedPost[] = [
  {
    slug: 'gia-huan-ca-mau',
    title: 'Gia huấn ca (bài mẫu)',
    category: 'van-tho',
    isFeatured: true,
    status: 'published',
    publishedAt: '2024-04-10',
    excerpt: 'Gia huấn · 1838 · Cụ thủy tổ Nguyễn Mẫu Tổ',
    body: poem(
      [
        [
          'Nguyên tác',
          [
            'Con ơi nhớ lấy lời cha,',
            'Ở cho trên thuận dưới hòa mới nên.',
            'Cần cù giữ ruộng giữ đền,',
            'Học hành cho rộng, chớ quên cội nguồn.',
            '',
            'Anh em như thể chân tay,',
            'Đói no có nhau, đắng cay cùng chia.',
            'Giỗ ông nhớ đến sớm khuya,',
            'Hương đèn một nén, chớ lìa nếp xưa.',
          ],
        ],
      ],
      'Bài **mẫu** do dự án tự soạn để minh hoạ cách trình bày gia huấn.',
    ),
  },
  {
    slug: 'to-duc-luu-phuong',
    title: 'Tổ đức lưu phương (bài mẫu có chữ Hán)',
    category: 'van-tho',
    isFeatured: true,
    status: 'published',
    publishedAt: '2024-04-11',
    excerpt: 'Thơ · 1930',
    body: poem(
      [
        ['Nguyên tác', ['祖德流芳遠', '宗功啟後昆', '子孫思本源', '世代永長存']],
        [
          'Phiên âm',
          [
            'Tổ đức lưu phương viễn,',
            'Tông công khải hậu côn.',
            'Tử tôn tư bản nguyên,',
            'Thế đại vĩnh trường tồn.',
          ],
        ],
        [
          'Dịch nghĩa',
          [
            'Đức tổ tiên thơm lâu muôn thuở,',
            'Công ông cha mở lối cháu con.',
            'Cháu con nhớ cội nhớ nguồn,',
            'Đời đời nối tiếp mãi còn không phai.',
          ],
        ],
      ],
      'Bài **mẫu** do dự án tự soạn, dùng để kiểm tra hiển thị chữ Hán – Nôm.',
    ),
  },
  {
    slug: 'cau-doi-nha-tho-mau',
    title: 'Câu đối nhà thờ (bài mẫu)',
    category: 'van-tho',
    status: 'published',
    publishedAt: '2024-04-12',
    excerpt: 'Câu đối · Khuyết danh',
    body: poem(
      [
        ['Nguyên tác', ['祖宗功德千年盛', '子孝孫賢萬代榮']],
        ['Phiên âm', ['Tổ tông công đức thiên niên thịnh,', 'Tử hiếu tôn hiền vạn đại vinh.']],
        ['Dịch nghĩa', ['Công đức tổ tông nghìn năm thịnh,', 'Con hiếu cháu hiền muôn đời vinh.']],
      ],
      'Câu đối theo lối quen thuộc ở nhiều nhà thờ họ (mẫu).',
    ),
  },
  {
    slug: 've-que-gio-to',
    title: 'Về quê giỗ Tổ (bài mẫu)',
    category: 'van-tho',
    status: 'published',
    publishedAt: '2024-04-13',
    excerpt: 'Thơ · 2010',
    body: poem(
      [
        [
          'Bài thơ',
          [
            'Tháng Ba về lại làng xưa,',
            'Mái đình rêu phủ, hàng dừa vẫn xanh.',
            'Họ hàng xa gần quây quanh,',
            'Nén hương thắp tỏ ngọn ngành tổ tông.',
          ],
        ],
      ],
      'Bài **mẫu**, viết nhân dịp giỗ Tổ.',
    ),
  },
];

export interface SeedAlbum {
  slug: string;
  title: string;
  year: number;
  occasion: AlbumOccasion;
  dateSolar?: string;
  dateLunar?: string;
  location?: string;
  description?: string;
  /** Chú thích từng ảnh; ảnh là placeholder SVG */
  captions: string[];
  /** Hai màu nền gradient của placeholder */
  palette: [string, string];
}

export const SEED_ALBUMS: SeedAlbum[] = [
  {
    slug: 'gio-to-2025',
    title: 'Lễ Giỗ Tổ năm Ất Tỵ 2025 (mẫu)',
    year: 2025,
    occasion: 'gio-to',
    dateSolar: '2025-04-07',
    dateLunar: '2025-03-10',
    location: 'Nhà thờ họ (địa điểm mẫu)',
    description: 'Ảnh minh hoạ cho lễ Giỗ Tổ — dữ liệu mẫu.',
    captions: ['Dâng hương', 'Đọc văn tế', 'Con cháu về dự lễ', 'Mâm cỗ', 'Chụp ảnh lưu niệm'],
    palette: ['#8b1e1e', '#5b3a29'],
  },
  {
    slug: 'thanh-minh-2025',
    title: 'Tảo mộ Thanh Minh 2025 (mẫu)',
    year: 2025,
    occasion: 'thanh-minh',
    dateSolar: '2025-04-04',
    location: 'Nghĩa trang thôn Mẫu (địa điểm mẫu)',
    description: 'Con cháu sửa sang phần mộ tổ tiên — dữ liệu mẫu.',
    captions: ['Dọn cỏ', 'Thắp hương', 'Trồng hoa', 'Cả họ cùng làm'],
    palette: ['#3f6b3a', '#5b3a29'],
  },
  {
    slug: 'hop-ho-2024',
    title: 'Họp họ cuối năm 2024 (mẫu)',
    year: 2024,
    occasion: 'hop-ho',
    dateSolar: '2024-12-28',
    location: 'Nhà văn hoá thôn Mẫu (địa điểm mẫu)',
    description: 'Tổng kết hoạt động năm, trao thưởng khuyến học — dữ liệu mẫu.',
    captions: ['Báo cáo của Ban tộc biểu', 'Trao thưởng khuyến học', 'Liên hoan'],
    palette: ['#b8860b', '#8b1e1e'],
  },
];

export const SEED_POSTS: SeedPost[] = [
  ...SEED_POEM_POSTS,
  {
    slug: 'nguon-goc-dong-ho-mau',
    title: 'Nguồn gốc dòng họ (bài mẫu)',
    category: 'pha-ky',
    isFeatured: true,
    status: 'published',
    publishedAt: '2025-01-15',
    excerpt: 'Từ buổi cụ thủy tổ về khai hoang lập làng đến nay đã trải qua sáu đời.',
    body: [
      '## Buổi đầu lập nghiệp',
      '',
      'Theo lời truyền lại (nội dung **hư cấu** để minh hoạ), cụ thủy tổ về vùng đất ven sông khai hoang, dựng nhà, mở trường dạy chữ cho con em trong làng.',
      '',
      '## Các chi trong họ',
      '',
      '- **Chi Cả**: hậu duệ cụ Nguyễn Mẫu Trung.',
      '- **Chi Hai**: hậu duệ cụ Nguyễn Mẫu Hậu.',
      '',
      '> Uống nước nhớ nguồn — con cháu muôn đời ghi nhớ công đức tổ tiên.',
    ].join('\n'),
  },
  {
    slug: 'thong-bao-gio-to-2026',
    title: 'Thông báo lễ Giỗ Tổ năm Bính Ngọ 2026 (mẫu)',
    category: 'tin-tuc',
    status: 'published',
    publishedAt: '2026-03-01',
    excerpt: 'Ban tộc biểu kính mời con cháu về dự lễ Giỗ Tổ ngày 10 tháng 3 âm lịch.',
    // Ảnh đầu tiên trong bài làm ảnh bìa (góp ý mục 5) — ảnh mẫu SVG của album giỗ Tổ
    body: [
      'Ban tộc biểu kính báo: lễ Giỗ Tổ tổ chức ngày **10 tháng 3 âm lịch** tại nhà thờ họ. Đề nghị các chi cử người tham gia chuẩn bị. (Thông báo mẫu.)',
      '',
      '![Nhà thờ họ ngày giỗ Tổ năm trước (ảnh mẫu)](/media/seed/albums/gio-to-2025/1.svg?w=1600&h=1067)',
    ].join('\n'),
  },
  {
    slug: 'khuyen-hoc-2025',
    title: 'Lễ khuyến học năm 2025 (mẫu)',
    category: 'tin-tuc',
    status: 'published',
    publishedAt: '2025-08-20',
    excerpt: 'Trao thưởng cho các cháu học sinh giỏi và đỗ đại học.',
    body: 'Năm nay quỹ khuyến học đã trao thưởng cho **12 cháu** (số liệu mẫu). Xin chúc mừng các cháu và gia đình!',
  },
  {
    slug: 'cong-duc-xay-nha-tho-mau',
    title: 'Danh sách công đức tu bổ nhà thờ họ (mẫu)',
    category: 'cong-duc',
    status: 'published',
    publishedAt: '2025-05-05',
    excerpt: 'Ban tộc biểu xin ghi nhận tấm lòng của con cháu gần xa.',
    body: [
      'Ban tộc biểu xin trân trọng ghi nhận (dữ liệu **mẫu**):',
      '',
      '| STT | Họ tên | Chi | Số tiền (đồng) | Ghi chú |',
      '|---:|---|---|---:|---|',
      '| 1 | Nguyễn Mẫu An | Chi Cả | 5.000.000 | |',
      '| 2 | Nguyễn Mẫu Cường | Chi Cả | 3.000.000 | |',
      '| 3 | Nguyễn Mẫu Định | Chi Cả | 2.000.000 | Gửi từ xa |',
      '| 4 | Nguyễn Mẫu Hải | Chi Cả | 2.000.000 | |',
      '| 5 | Gia đình cụ Khang | Chi Hai | 1.500.000 | Công đức hiện vật: 2 bộ đỉnh đồng |',
      '',
      '**Tổng cộng:** 13.500.000 đồng.',
    ].join('\n'),
  },
  {
    slug: 'ban-nhap-ke-hoach-2027',
    title: 'Kế hoạch hoạt động năm 2027 (bản nháp mẫu)',
    category: 'tin-tuc',
    status: 'draft',
    excerpt: 'Bản nháp — không hiển thị công khai.',
    body: 'Nội dung đang soạn (bản nháp mẫu).',
  },
];

/** Đợt công đức mẫu: lưới ô như đọc từ file Excel (đi qua đúng hàm kiểm tra của trang quản trị). */
/** Danh sách công đức mẫu — như một file Excel người soạn kéo vào bài Công đức. */
export const SEED_DONATION_SHEET: { name: string; rows: string[][] } = {
  name: 'cong-duc-tu-bo-2025-mau.xlsx',
  rows: [
    ['STT', 'Họ và tên', 'Chi/Địa chỉ', 'Số tiền (đồng)', 'Hiện vật', 'Ghi chú'],
    ['1', 'Nguyễn Mẫu An', 'Chi Cả', '5.000.000', '', ''],
    ['2', 'Nguyễn Mẫu Cường', 'Chi Cả', '3.000.000', '', ''],
    ['3', 'Nguyễn Mẫu Định', 'Chi Cả — Hà Nội', '2.000.000', '', 'Gửi từ xa'],
    ['4', 'Nguyễn Mẫu Hải', 'Chi Cả', '2.000.000', '', ''],
    ['5', 'Gia đình cụ Khang', 'Chi Hai', '1.500.000', '2 bộ đỉnh đồng', ''],
    ['6', 'Nguyễn Thị Mẫu Lan', 'Chi Hai — TP. Hồ Chí Minh', '', '100 viên ngói mũi hài', ''],
    ['', 'Tổng cộng', '', '13.500.000', '', ''],
  ],
};

/** Bài soạn bằng trình soạn thảo kiểu Word (HTML) — phần thân bài; khung Excel ghép ở db-seed. */
export const SEED_RICH_POSTS: (SeedPost & { donationSheet?: boolean })[] = [
  {
    slug: 'cong-duc-tu-bo-nha-tho-2025-mau',
    title: 'Công đức tu bổ nhà thờ họ 2025 (mẫu)',
    category: 'cong-duc',
    bodyFormat: 'html',
    status: 'published',
    publishedAt: '2025-05-05',
    excerpt: '',
    donationSheet: true,
    body:
      '<p style="text-align: center"><strong><span style="text-transform: uppercase">Danh sách công đức</span></strong></p>' +
      '<p>Ban tộc biểu trân trọng ghi nhận tấm lòng của con cháu gần xa đóng góp tu bổ nhà thờ họ (dữ liệu mẫu, hư cấu).</p>',
  },
  {
    slug: 'thu-moi-hop-ho-mau',
    title: 'Thư mời họp họ cuối năm (mẫu, soạn bằng trình soạn thảo mới)',
    category: 'tin-tuc',
    bodyFormat: 'html',
    status: 'published',
    publishedAt: '2025-12-01',
    excerpt: '',
    body:
      '<h2 style="text-align: center">THƯ MỜI</h2>' +
      '<p style="text-align: center"><em>(Bài mẫu hư cấu)</em></p>' +
      '<p style="text-align: justify">Kính gửi các cụ, các ông bà, cô chú và anh chị em trong dòng họ. Ban tộc biểu trân trọng kính mời về dự buổi <strong>họp họ cuối năm</strong> tại nhà thờ họ.</p>' +
      '<ul><li><p>Thời gian: 8 giờ sáng ngày 28 tháng 12</p></li><li><p>Địa điểm: nhà văn hoá thôn</p></li></ul>' +
      '<p style="text-align: right"><span style="font-family: Arial, Arimo, sans-serif; font-size: 14pt; color: #96261d">TM. Ban tộc biểu</span></p>',
  },
];

export const SEED_EVENTS = [
  {
    title: 'Giỗ Tổ (mẫu)',
    description: 'Lễ Giỗ Tổ hằng năm tại nhà thờ họ.',
    calendar: 'lunar' as const,
    month: 3,
    day: 10,
    year: null,
    location: 'Nhà thờ họ',
  },
  {
    title: 'Họp họ cuối năm (mẫu)',
    description: 'Tổng kết năm, bàn kế hoạch năm sau.',
    calendar: 'solar' as const,
    month: 12,
    day: 28,
    year: null,
    location: 'Nhà văn hoá thôn',
  },
  {
    title: 'Lễ khuyến học 2026 (mẫu)',
    description: 'Trao thưởng các cháu học giỏi.',
    calendar: 'solar' as const,
    month: 8,
    day: 22,
    year: 2026,
    location: 'Nhà thờ họ',
  },
];
