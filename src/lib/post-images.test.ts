import { describe, expect, it } from 'vitest';

import { renderMarkdown } from './markdown';
import {
  coverKeyFromBody,
  imageMarkdown,
  mediaKeyFromSrc,
  smallImageKey,
  uploadedPostImageKeys,
} from './post-images';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';

describe('ảnh trong bài viết', () => {
  it('chèn ảnh có kích thước → trang bài viết có width/height, lazy', () => {
    const md = imageMarkdown(`posts/${U1}.webp`, 1600, 1067, 'Lễ [giỗ]');
    expect(md).toBe(`![Lễ giỗ](/media/posts/${U1}.webp?w=1600&h=1067)`);
    const html = renderMarkdown(md);
    expect(html).toContain('width="1600"');
    expect(html).toContain('height="1067"');
    expect(html).toContain('loading="lazy"');
    // Ảnh ngoài site không được gán kích thước theo query
    expect(renderMarkdown('![](https://x.test/a.jpg?w=1&h=2)')).not.toContain('width=');
  });

  it('ảnh bìa = ảnh trong site đầu tiên; bỏ ảnh ngoài site và ảnh trong khối mã', () => {
    const body = [
      '```',
      `![](/media/posts/${U2}.webp)`,
      '```',
      '![](https://example.com/a.jpg)',
      `Đoạn văn ![chú thích](/media/posts/${U1}.webp?w=10&h=20) giữa dòng.`,
      `![](/media/posts/${U2}.webp)`,
    ].join('\n');
    expect(coverKeyFromBody(body)).toBe(`posts/${U1}.webp`);
    expect(coverKeyFromBody('Không có ảnh')).toBeNull();
    expect(coverKeyFromBody('![](/media/private/backup.json)')).toBeNull();
    expect(uploadedPostImageKeys(body).sort()).toEqual(
      [
        `posts/${U1}.webp`,
        `posts/${U1}-vua.webp`,
        `posts/${U2}.webp`,
        `posts/${U2}-vua.webp`,
      ].sort(),
    );
  });

  it('key ảnh và bản vừa', () => {
    expect(mediaKeyFromSrc('/media/seed/a%20b.svg')).toBeNull(); // dấu cách không hợp lệ
    expect(mediaKeyFromSrc('/media/seed/albums/x/1.svg#a')).toBe('seed/albums/x/1.svg');
    expect(mediaKeyFromSrc('/media/../x')).toBeNull();
    expect(smallImageKey(`posts/${U1}.jpg`)).toBe(`posts/${U1}-vua.jpg`);
    expect(smallImageKey('seed/albums/x/1.svg')).toBe('seed/albums/x/1.svg');
  });

  it('văn thơ giữ xuống dòng; bài thường không', () => {
    expect(renderMarkdown('Dòng một\nDòng hai', { breaks: true })).toBe(
      '<p>Dòng một<br>\nDòng hai</p>\n',
    );
    expect(renderMarkdown('Dòng một\nDòng hai')).toBe('<p>Dòng một\nDòng hai</p>\n');
  });
});
