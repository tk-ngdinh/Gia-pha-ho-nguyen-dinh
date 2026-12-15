// Render markdown cho tiểu sử, bài viết, hoàn cảnh sáng tác (chạy được trên Workers: thuần JS).
// An toàn:
//  - `html: false`: mọi thẻ HTML thô trong markdown bị thoát thành chữ (<script>, <img onerror>…).
//  - Link/ảnh chỉ nhận http(s), mailto, tel, đường dẫn trong site (/…, #…); chặn javascript:,
//    vbscript:, data:, file: và các scheme lạ khác (kể cả khi viết hoa/chèn ký tự điều khiển).
//  - Link ra ngoài site: rel="noopener nofollow" + mở tab mới.
//  - Bảng bọc trong khung cuộn ngang (bảng công đức trên điện thoại).
import MarkdownIt from 'markdown-it';

const SAFE_URL = /^(?:https?:|mailto:|tel:|\/|#|\.\.?\/)/i;

/** URL được phép trong link/ảnh. Không có scheme (vd. "trang-khac") cũng coi là tương đối. */
export function isSafeUrl(raw: string): boolean {
  // Bỏ ký tự điều khiển/khoảng trắng mà trình duyệt bỏ qua khi phân tích scheme ("java\tscript:")
  // eslint-disable-next-line no-control-regex
  const url = raw.replace(/[\u0000- \u007f-\u009f]/g, '');
  if (url === '') return false;
  if (SAFE_URL.test(url)) return true;
  // Không có ':' trước '/', '?' hoặc '#' → đường dẫn tương đối, không có scheme
  return !/^[^/?#]*:/.test(url);
}

const isExternal = (href: string) => /^(?:https?:)?\/\//i.test(href);

/** Ảnh trong site có kèm kích thước `?w=1600&h=1067` (nút chèn ảnh tự thêm) → đặt width/height. */
const SIZE_QUERY = /^\/media\/[^?#]+\?(?:[^#]*&)?w=(\d{1,5})&h=(\d{1,5})(?:[&#]|$)/;

function createMd(breaks: boolean) {
  const md = new MarkdownIt({ html: false, linkify: true, typographer: false, breaks });
  md.validateLink = isSafeUrl;

  md.renderer.rules.link_open = (tokens, idx, options, _env, self) => {
    const token = tokens[idx]!;
    const href = String(token.attrGet('href') ?? '');
    if (isExternal(href)) {
      token.attrSet('rel', 'noopener nofollow');
      token.attrSet('target', '_blank');
    }
    return self.renderToken(tokens, idx, options);
  };

  md.renderer.rules.image = (tokens, idx, options, _env, self) => {
    const token = tokens[idx]!;
    const size = SIZE_QUERY.exec(String(token.attrGet('src') ?? ''));
    if (size) {
      token.attrSet('width', size[1]!);
      token.attrSet('height', size[2]!);
    }
    token.attrSet('loading', 'lazy');
    token.attrSet('decoding', 'async');
    return self.renderToken(tokens, idx, options);
  };

  md.renderer.rules.table_open = () =>
    '<div class="md-table" tabindex="0" role="region" aria-label="Bảng"><table>\n';
  md.renderer.rules.table_close = () => '</table></div>\n';
  return md;
}

const md = createMd(false);
/** Văn thơ: mỗi lần xuống dòng là một dòng thơ (không cần hai dấu cách cuối dòng). */
const mdBreaks = createMd(true);

export interface RenderOptions {
  /** Giữ nguyên xuống dòng (bài văn thơ) */
  breaks?: boolean;
}

/** Địa chỉ mọi ảnh trong markdown, theo thứ tự xuất hiện (bỏ ảnh trong khối mã). */
export function imageSources(source: string | null | undefined): string[] {
  if (!source?.trim()) return [];
  const out: string[] = [];
  const walk = (tokens: ReturnType<typeof md.parse>) => {
    for (const t of tokens) {
      if (t.type === 'image') out.push(String(t.attrGet('src') ?? ''));
      if (t.children) walk(t.children);
    }
  };
  walk(md.parse(source, {}));
  return out;
}

/** Markdown → HTML an toàn để chèn bằng `set:html`. */
export function renderMarkdown(
  source: string | null | undefined,
  options: RenderOptions = {},
): string {
  if (!source?.trim()) return '';
  return (options.breaks ? mdBreaks : md).render(source);
}

/** Văn bản thuần (bỏ cú pháp markdown) để làm đoạn trích/mô tả meta. */
export function markdownToPlainText(source: string | null | undefined, maxLength = 200): string {
  if (!source?.trim()) return '';
  const text = md
    .render(source)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trimEnd()}…` : text;
}
