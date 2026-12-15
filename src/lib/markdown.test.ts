import { describe, expect, it } from 'vitest';

import { isSafeUrl, markdownToPlainText, renderMarkdown } from './markdown';

const ALLOWED_TAGS = new Set(
  'p,a,img,strong,em,code,pre,blockquote,ul,ol,li,h1,h2,h3,h4,h5,h6,hr,br,table,thead,tbody,tr,th,td,div,s'.split(
    ',',
  ),
);
const ALLOWED_ATTRS = new Set(
  'href,src,alt,title,rel,target,loading,decoding,style,class,tabindex,role,aria-label,start,width,height'.split(
    ',',
  ),
);

/**
 * Phân tích từng thẻ THẬT trong HTML đầu ra (giá trị thuộc tính markdown-it luôn đặt trong "…"
 * và đã thoát `"`), rồi kiểm tra: chỉ thẻ/thuộc tính trong danh sách cho phép, không có on*,
 * href/src không mang scheme nguy hiểm.
 */
function expectNoActiveContent(html: string) {
  for (const [, name, attrs] of html.matchAll(
    /<([a-z0-9]+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>/gi,
  )) {
    expect(ALLOWED_TAGS.has(name!.toLowerCase()), `thẻ <${name}>`).toBe(true);
    for (const [, attr, value = ''] of attrs!.matchAll(/\s([\w-]+)(?:="([^"]*)")?/g)) {
      expect(ALLOWED_ATTRS.has(attr!.toLowerCase()), `thuộc tính ${attr}`).toBe(true);
      if (attr === 'href' || attr === 'src') {
        expect(value).not.toMatch(/^\s*(?:javascript|vbscript|data|file):/i);
      }
      if (attr === 'style') expect(value).toMatch(/^text-align:(?:left|right|center)$/);
    }
  }
  // Mọi "<" còn lại đều đã thoát thành &lt; — không có thẻ nào lọt qua phân tích ở trên
  expect(html.replace(/<\/?[a-z0-9]+(?:\s+[\w-]+(?:="[^"]*")?)*\s*\/?>/gi, '')).not.toContain('<');
}

describe('renderMarkdown — chặn XSS', () => {
  it('<script> trong markdown bị thoát thành chữ', () => {
    const html = renderMarkdown('Xin chào <script>alert(1)</script>');
    expectNoActiveContent(html);
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('thẻ có onerror= bị thoát, không thành thẻ thật', () => {
    for (const src of [
      '<img src=x onerror=alert(1)>',
      '<svg onload=alert(1)></svg>',
      '<a href="#" onclick="alert(1)">bấm</a>',
      '<iframe src="https://evil.example"></iframe>',
      '<div style="background:url(javascript:alert(1))">x</div>',
    ]) {
      const html = renderMarkdown(src);
      expectNoActiveContent(html);
      expect(html).toContain('&lt;');
    }
  });

  it('khối HTML nhiều dòng cũng bị thoát', () => {
    const html = renderMarkdown('<div>\n<script>alert(1)</script>\n</div>\n\nĐoạn sau');
    expectNoActiveContent(html);
    expect(html).toContain('<p>Đoạn sau</p>');
  });

  it('link javascript:/vbscript:/data: không ra thẻ <a>', () => {
    for (const src of [
      '[bấm](javascript:alert(1))',
      '[bấm](JaVaScRiPt:alert(1))',
      '[bấm](javascript&colon;alert(1))',
      '[bấm](java\tscript:alert(1))',
      '[bấm]( javascript:alert(1))',
      '[bấm](vbscript:msgbox(1))',
      '[bấm](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)',
      '<javascript:alert(1)>',
      '[bấm][x]\n\n[x]: javascript:alert(1)',
    ]) {
      const html = renderMarkdown(src);
      expectNoActiveContent(html);
      expect(html).not.toMatch(/<a\s/);
    }
  });

  it('ảnh với src javascript:/data: bị chặn; thuộc tính onerror trong alt/title không thành thuộc tính', () => {
    expectNoActiveContent(renderMarkdown('![x](javascript:alert(1))'));
    expectNoActiveContent(renderMarkdown('![x](data:image/svg+xml;base64,PHN2Zz4=)'));
    const html = renderMarkdown('![" onerror="alert(1)](/media/a.jpg "x\\" onerror=\\"alert(1)")');
    expectNoActiveContent(html);
    expect(html).toContain('<img src="/media/a.jpg"');
    expect(html).toContain('loading="lazy"');
  });

  it('link ngoài có rel="noopener nofollow", link trong site thì không', () => {
    const ext = renderMarkdown('[báo](https://example.com/bai) và https://example.org');
    expect(ext).toContain(
      '<a href="https://example.com/bai" rel="noopener nofollow" target="_blank">báo</a>',
    );
    expect(ext).toContain('href="https://example.org" rel="noopener nofollow"');
    const internal = renderMarkdown('[phả đồ](/pha-do) [mục](#tieu-su)');
    expect(internal).toContain('<a href="/pha-do">phả đồ</a>');
    expect(internal).not.toContain('nofollow');
  });

  it('bảng có khung cuộn ngang', () => {
    const html = renderMarkdown('| A | B |\n|---|---:|\n| 1 | 2 |');
    expect(html).toMatch(/^<div class="md-table"[^>]*><table>/);
    expect(html).toContain('<td style="text-align:right">2</td>');
  });

  it('chuỗi rỗng → ""', () => {
    expect(renderMarkdown(null)).toBe('');
    expect(renderMarkdown('   ')).toBe('');
  });
});

describe('isSafeUrl', () => {
  it.each([
    ['https://a.vn', true],
    ['http://a.vn', true],
    ['mailto:x@a.vn', true],
    ['tel:0900000000', true],
    ['/pha-do', true],
    ['#muc', true],
    ['trang-khac', true],
    ['//example.com/x', true], // link ngoài không ghi scheme: được, gắn nofollow
    ['javascript:alert(1)', false],
    [' JAVASCRIPT:alert(1)', false],
    ['java\nscript:alert(1)', false],
    ['data:text/html,x', false],
    ['file:///etc/passwd', false],
    ['', false],
  ])('%j → %s', (url, ok) => expect(isSafeUrl(url)).toBe(ok));
});

describe('markdownToPlainText', () => {
  it('bỏ cú pháp, cắt độ dài', () => {
    expect(markdownToPlainText('## Tiêu đề\n\nCó **đậm** & <b>thẻ</b>')).toBe(
      'Tiêu đề Có đậm & <b>thẻ</b>',
    );
    expect(markdownToPlainText('a'.repeat(50), 10)).toBe(`${'a'.repeat(9)}…`);
  });
});
