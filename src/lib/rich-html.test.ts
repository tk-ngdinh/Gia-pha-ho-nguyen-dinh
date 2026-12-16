// Bộ lọc HTML của trình soạn thảo kiểu Word: phải giữ định dạng hợp lệ, chặn mọi đường chèn mã.
import { describe, expect, it } from 'vitest';

import { coverKeyFromBody, uploadedPostImageKeys } from './post-images';
import {
  cleanStyle,
  embedUrl,
  htmlImageSources,
  htmlMediaKeys,
  htmlToPlainText,
  isBlankHtml,
  sanitizeRichHtml,
} from './rich-html';

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';
const U3 = '33333333-3333-4333-8333-333333333333';

describe('sanitizeRichHtml: giữ định dạng hợp lệ', () => {
  it('đoạn văn, căn lề, phông, cỡ chữ, màu, in hoa, đậm/nghiêng/gạch chân', () => {
    const html =
      '<p style="text-align: center"><span style="font-family: &quot;Times New Roman&quot;, Tinos, serif; font-size: 16pt; color: #96261D; text-transform: uppercase">Thư mời</span> <strong>đậm</strong> <em>nghiêng</em> <u>gạch</u> <s>ngang</s></p>';
    const out = sanitizeRichHtml(html);
    expect(out).toContain('<p style="text-align: center">');
    expect(out).toContain(
      'style="font-family: &quot;Times New Roman&quot;, Tinos, serif; font-size: 16pt; color: #96261d; text-transform: uppercase"',
    );
    expect(out).toContain('<strong>đậm</strong>');
    expect(out).toContain('<u>gạch</u>');
    expect(out).toContain('<s>ngang</s>');
  });

  it('phông lạ (Calibri dán từ Word) bị bỏ, phông trong danh sách chuẩn hoá', () => {
    expect(cleanStyle('font-family: Calibri, sans-serif')).toBe('');
    expect(cleanStyle("font-family: 'Arial'")).toBe('font-family: Arial, Arimo, sans-serif');
    expect(cleanStyle('font-size: 13pt; font-size: 200px; color: red')).toBe('font-size: 13pt');
  });

  it('tiêu đề, danh sách, trích dẫn, bảng, link trong site/ngoài site', () => {
    const out = sanitizeRichHtml(
      '<h2>Mục</h2><ul><li><p>a</p></li></ul><blockquote><p>trích</p></blockquote>' +
        '<table><tbody><tr><th colspan="2">T</th></tr><tr><td>1</td><td>2</td></tr></tbody></table>' +
        '<p><a href="/pha-do">phả đồ</a> <a href="https://vi.wikipedia.org">wiki</a></p>',
    );
    expect(out).toContain('<h2>Mục</h2>');
    expect(out).toContain('<th colspan="2">T</th>');
    expect(out).toContain('<a href="/pha-do">phả đồ</a>');
    expect(out).toContain(
      '<a href="https://vi.wikipedia.org" target="_blank" rel="noopener nofollow">wiki</a>',
    );
  });

  it('ảnh trong site có kích thước, căn lề; tải lười', () => {
    const out = sanitizeRichHtml(
      `<img src="/media/posts/${U1}.webp" width="1600" height="1067" alt="Lễ giỗ" class="anh-trai lop-la">`,
    );
    expect(out).toBe(
      `<img src="/media/posts/${U1}.webp" width="1600" height="1067" alt="Lễ giỗ" class="anh-trai" loading="lazy" decoding="async" />`,
    );
  });

  it('video tải lên + video YouTube nhúng (có sandbox)', () => {
    const out = sanitizeRichHtml(
      `<figure class="video"><video src="/media/posts/tep/${U2}.mp4" controls="" preload="auto" playsinline=""></video></figure>` +
        '<figure class="nhung"><div class="nhung-khung"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" title="Video" allowfullscreen=""></iframe></div></figure>',
    );
    expect(out).toContain(
      `<video src="/media/posts/tep/${U2}.mp4" controls preload="metadata" playsinline></video>`,
    );
    expect(out).toMatch(
      /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ" title="Video" allowfullscreen loading="lazy" sandbox="allow-scripts allow-same-origin allow-popups allow-presentation">/,
    );
  });

  it('khung file Excel giữ nguyên cấu trúc', () => {
    const fig =
      `<figure class="tep" data-tep="xlsx" data-key="posts/tep/${U3}.xlsx" data-ten="Công đức.xlsx" data-co="1234">` +
      '<figcaption class="tep-dau"><span class="tep-loai">Excel</span><span class="tep-ten">Công đức.xlsx</span>' +
      `<a class="tep-tai" href="/media/posts/tep/${U3}.xlsx" download>Tải file</a></figcaption>` +
      '<div class="tep-xem"><details class="tep-sheet" open><summary>Trang 1</summary>' +
      '<div class="tep-bang" role="region" aria-label="Trang 1" tabindex="0"><table><thead><tr><th scope="col">STT</th></tr></thead>' +
      '<tbody><tr><td style="text-align: right">1.000.000</td></tr></tbody></table></div></details>' +
      '<p class="tep-ghi-chu">ghi chú</p></div></figure>';
    expect(sanitizeRichHtml(fig)).toBe(fig.replace(' download>', ' download>'));
  });
});

describe('sanitizeRichHtml: chặn mã độc', () => {
  const evil = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<img src="javascript:alert(1)">',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href="java\tscript:alert(1)">x</a>',
    '<a href="data:text/html,<script>alert(1)</script>">x</a>',
    '<iframe src="https://evil.example/"></iframe>',
    '<iframe src="https://www.youtube-nocookie.com/embed/abcdefgh" srcdoc="<script>alert(1)</script>"></iframe>',
    '<video src="https://evil.example/a.mp4"></video>',
    '<p style="background:url(javascript:alert(1))">x</p>',
    '<p style="color: expression(alert(1))">x</p>',
    '<svg><script>alert(1)</script></svg>',
    '<style>body{display:none}</style>',
    '<form action="/x"><input name=a></form>',
    '<p onclick="alert(1)">x</p>',
    '<object data="x"></object><embed src="x">',
    '<math><mi xlink:href="javascript:alert(1)">x</mi></math>',
    '<div class="x" data-x="1" id="y">z</div>',
  ];
  it.each(evil)('%s', (input) => {
    const out = sanitizeRichHtml(input);
    expect(out).not.toMatch(
      /<script|onerror|onclick|javascript:|<iframe(?![^>]*youtube-nocookie)|srcdoc|<svg|<style|<form|<input|<object|<embed|url\(|expression|evil\.example|data:text|\sid=|data-x/i,
    );
  });

  it('ảnh / file ngoài site hoặc key riêng tư bị bỏ thuộc tính', () => {
    expect(sanitizeRichHtml('<img src="/media/private/sao-luu/a.json">')).not.toContain('private');
    expect(
      sanitizeRichHtml('<figure data-tep="xlsx" data-key="private/x.xlsx"></figure>'),
    ).not.toContain('data-key');
  });
});

describe('trích xuất từ HTML', () => {
  const body =
    `<p>Mở đầu <strong>bài</strong></p><figure class="tep" data-tep="pdf" data-key="posts/tep/${U3}.pdf"><div class="tep-xem"><img class="tep-trang" src="/media/posts/${U2}.webp"></div></figure>` +
    `<img src="/media/posts/${U1}.webp" width="10" height="10"><figure class="video"><video src="/media/posts/tep/${U3}.mp4"></video></figure>`;

  it('ảnh bìa = ảnh đầu tiên của nội dung chính (không tính trang PDF)', () => {
    expect(htmlImageSources(body)).toEqual([`/media/posts/${U1}.webp`]);
    expect(coverKeyFromBody(body, 'html')).toBe(`posts/${U1}.webp`);
  });

  it('mọi file tải lên để dọn R2 (ảnh + bản vừa, trang PDF, file gốc, video)', () => {
    expect(htmlMediaKeys(body).sort()).toEqual(
      [`posts/${U1}.webp`, `posts/${U2}.webp`, `posts/tep/${U3}.mp4`, `posts/tep/${U3}.pdf`].sort(),
    );
    expect(uploadedPostImageKeys(body, 'html').sort()).toEqual(
      [
        `posts/${U1}.webp`,
        `posts/${U1}-vua.webp`,
        `posts/${U2}.webp`,
        `posts/${U2}-vua.webp`,
        `posts/tep/${U3}.mp4`,
        `posts/tep/${U3}.pdf`,
      ].sort(),
    );
  });

  it('tóm tắt chữ thuần, bỏ phần xem trước của khung file', () => {
    expect(htmlToPlainText(body)).toBe('Mở đầu bài');
    expect(htmlToPlainText('<p>a &amp; b</p><p>c</p>')).toBe('a & b c');
    expect(isBlankHtml('<p></p><p><br></p>')).toBe(true);
    expect(isBlankHtml(`<p></p><img src="/media/posts/${U1}.webp">`)).toBe(false);
  });
});

describe('link video nhúng', () => {
  it('YouTube các kiểu link → youtube-nocookie', () => {
    for (const url of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ&feature=share',
      'https://www.youtube.com/shorts/dQw4w9WgXcQ',
    ]) {
      expect(embedUrl(url)).toEqual({
        kind: 'youtube',
        src: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
      });
    }
    expect(embedUrl('https://youtu.be/dQw4w9WgXcQ?t=90')?.src).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?start=90',
    );
  });

  it('Facebook → plugin video; link lạ → null', () => {
    const fb = embedUrl('https://www.facebook.com/nhatho.vidu/videos/1234567890/');
    expect(fb?.kind).toBe('facebook');
    expect(sanitizeRichHtml(`<iframe src="${fb!.src.replace(/&/g, '&amp;')}"></iframe>`)).toContain(
      'facebook.com/plugins/video.php',
    );
    expect(embedUrl('https://evil.example/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(embedUrl('javascript:alert(1)')).toBeNull();
    expect(embedUrl('khong phai link')).toBeNull();
  });
});
