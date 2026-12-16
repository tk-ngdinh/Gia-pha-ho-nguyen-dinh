// Ảnh chèn trong bài viết (góp ý mục 5) — thuần, test được.
// - Tải lên qua nút "Chèn ảnh": R2 key `posts/<uuid>.<ext>` (cạnh dài ≤ 1600px) + bản vừa
//   `posts/<uuid>-vua.<ext>` (≤ 800px) cho ảnh bìa ở danh sách/trang chủ.
// - Ảnh bìa (`posts.cover_key`) = ảnh ĐẦU TIÊN trong nội dung nằm trên site (/media/…); tính lại mỗi
//   lần lưu. Ảnh ngoài site (https://…) không làm ảnh bìa.
import type { PostBodyFormat } from '~/db/schema';

import { imageSources } from './markdown';
import { isValidMediaKey, mediaUrl } from './media';
import { htmlImageSources, htmlMediaKeys, POST_FILE_KEY } from './rich-html';

const POST_KEY =
  /^posts\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(webp|jpg|png)$/;

/** "/media/posts/a.webp?w=1&h=2" → "posts/a.webp"; null nếu không phải ảnh trong site. */
export function mediaKeyFromSrc(src: string): string | null {
  if (!src.startsWith('/media/')) return null;
  const path = src.slice('/media/'.length).split(/[?#]/)[0]!;
  let key: string;
  try {
    key = path.split('/').map(decodeURIComponent).join('/');
  } catch {
    return null;
  }
  return isValidMediaKey(key) ? key : null;
}

const sourcesOf = (body: string | null | undefined, format: PostBodyFormat) =>
  format === 'html' ? htmlImageSources(body) : imageSources(body);

/** Ảnh bìa = ảnh trong site đầu tiên của bài (bài HTML: không tính ảnh trang PDF trong khung file). */
export function coverKeyFromBody(
  body: string | null | undefined,
  format: PostBodyFormat = 'markdown',
): string | null {
  for (const src of sourcesOf(body, format)) {
    const key = mediaKeyFromSrc(src);
    if (key) return key;
  }
  return null;
}

/**
 * Mọi file do trình soạn thảo tải lên có trong bài (ảnh + bản vừa, ảnh trang PDF, video, file
 * Word/Excel/PDF) — để dọn R2 khi xoá bài hoặc bỏ khỏi bài. Ảnh mẫu, ảnh album không tính.
 */
export function uploadedPostImageKeys(
  body: string | null | undefined,
  format: PostBodyFormat = 'markdown',
): string[] {
  const keys = new Set<string>();
  const found =
    format === 'html'
      ? htmlMediaKeys(body)
      : imageSources(body)
          .map(mediaKeyFromSrc)
          .filter((k): k is string => k !== null);
  for (const key of found) {
    if (POST_KEY.test(key)) {
      keys.add(key);
      keys.add(smallImageKey(key));
    } else if (POST_FILE_KEY.test(key)) keys.add(key);
  }
  return [...keys];
}

/** Bản vừa (800px) của ảnh tải lên qua bài viết; ảnh khác (ảnh mẫu, ảnh album) dùng chính nó. */
export function smallImageKey(key: string): string {
  const m = POST_KEY.exec(key);
  return m ? `posts/${m[1]}-vua.${m[2]}` : key;
}

/** Markdown chèn vào bài: kèm kích thước để trang bài viết không bị nhảy bố cục khi ảnh tải. */
export const imageMarkdown = (key: string, width: number, height: number, alt = '') =>
  `![${alt.replace(/[[\]]/g, '')}](${mediaUrl(key)}?w=${width}&h=${height})`;
