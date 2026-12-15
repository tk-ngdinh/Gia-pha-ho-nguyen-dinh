// Ảnh chèn trong bài viết (góp ý mục 5) — thuần, test được.
// - Tải lên qua nút "Chèn ảnh": R2 key `posts/<uuid>.<ext>` (cạnh dài ≤ 1600px) + bản vừa
//   `posts/<uuid>-vua.<ext>` (≤ 800px) cho ảnh bìa ở danh sách/trang chủ.
// - Ảnh bìa (`posts.cover_key`) = ảnh ĐẦU TIÊN trong nội dung nằm trên site (/media/…); tính lại mỗi
//   lần lưu. Ảnh ngoài site (https://…) không làm ảnh bìa.
import { imageSources } from './markdown';
import { isValidMediaKey, mediaUrl } from './media';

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

/** Ảnh bìa = ảnh trong site đầu tiên của bài. */
export function coverKeyFromBody(body: string | null | undefined): string | null {
  for (const src of imageSources(body)) {
    const key = mediaKeyFromSrc(src);
    if (key) return key;
  }
  return null;
}

/** Mọi ảnh do nút "Chèn ảnh" tải lên có trong bài (kể cả bản vừa) — để dọn R2 khi xoá bài. */
export function uploadedPostImageKeys(body: string | null | undefined): string[] {
  const keys = new Set<string>();
  for (const src of imageSources(body)) {
    const key = mediaKeyFromSrc(src);
    if (key && POST_KEY.test(key)) {
      keys.add(key);
      keys.add(smallImageKey(key));
    }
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
