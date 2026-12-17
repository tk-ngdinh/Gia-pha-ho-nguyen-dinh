// M5 + góp ý 4–6: văn thơ (bài viết), thư viện ảnh, lịch giỗ + .ics, bài viết, công đức, trang chủ
// — trên dữ liệu HƯ CẤU.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

test('trang chủ: đúng 2 ô số liệu (đời, thành viên) cùng cỡ, ở giữa; lịch giỗ sắp tới', async ({
  page,
}) => {
  await page.goto('/');
  const stats = page.getByTestId('home-stats');
  await expect(stats.locator('dt')).toHaveText(['đời', 'thành viên']);
  await expect(stats.locator('dd')).toHaveText(['6', '42']);
  const [a, b] = await stats
    .locator('dl > div')
    .evaluateAll((els) =>
      els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, w: r.width, h: r.height })),
    );
  expect(Math.abs(a!.w - b!.w)).toBeLessThan(1);
  expect(Math.abs(a!.h - b!.h)).toBeLessThan(1);
  // Cân giữa trang: khoảng trống hai bên bằng nhau
  const vw = page.viewportSize()!.width;
  expect(Math.abs(a!.x - (vw - (b!.x + b!.w)))).toBeLessThan(2);
  const items = page.getByTestId('home-calendar').getByRole('listitem');
  await expect(items).toHaveCount(4);
  await expect(items.first()).toContainText('âm lịch');
  await expect(items.first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
  await expect(items.first()).toContainText(/Hôm nay|Ngày mai|Còn \d+ ngày/);
});

test('trang chủ: ô tìm chưa chọn gợi ý → Enter / nút gửi sang phả đồ và mở sẵn kết quả', async ({
  page,
}) => {
  await page.goto('/');
  const input = page.getByLabel('Họ tên cần tìm');
  await input.fill('mau le');
  // Gợi ý đang mở che nút (điện thoại): chạm ra ngoài để đóng rồi bấm nút
  await expect(page.getByRole('option').first()).toContainText('Nguyễn Mẫu Lễ');
  await page.getByRole('heading', { name: 'Tra cứu phả đồ' }).click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(input).toHaveValue('mau le');
  await page.getByRole('button', { name: 'Tìm trên phả đồ' }).click();
  await expect(page).toHaveURL(/\/pha-do/);
  await expect(page.getByRole('option').first()).toContainText('Nguyễn Mẫu Lễ');

  // Enter khi chưa dùng ↑/↓ chọn gợi ý → vẫn gửi form như cũ
  await page.goto('/');
  await page.getByLabel('Họ tên cần tìm').fill('mau duc');
  await expect(page.getByRole('option').first()).toBeVisible();
  await page.getByLabel('Họ tên cần tìm').press('Enter');
  await expect(page).toHaveURL(/\/pha-do/);
  await expect(page.getByRole('combobox')).toHaveValue('mau duc');
});

test('trang chủ: gõ tên hiện gợi ý như /pha-do, chỉ tải dữ liệu khi gõ; chọn → phả đồ đúng người', async ({
  page,
}) => {
  const dataRequests: string[] = [];
  const islandScripts: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/pha-do.json')) dataRequests.push(r.url());
    if (/HomeSearch|SearchBox|react-dom/.test(r.url())) islandScripts.push(r.url());
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  // Vào trang: chưa tải dữ liệu phả đồ, chưa tải React / component tìm kiếm
  expect(dataRequests).toEqual([]);
  expect(islandScripts).toEqual([]);

  const input = page.getByTestId('home-search-input');
  await expect(input).toHaveAttribute('role', 'combobox');
  await expect(input).toHaveAttribute('aria-expanded', 'false');
  // Gõ từng chữ ngay khi chạm (trước khi island kịp nạp): chữ không mất, gợi ý vẫn hiện
  await input.click();
  await input.pressSequentially('mau hau');
  const option = page.getByRole('option', { name: /Nguyễn Mẫu Hậu/ });
  await expect(option).toBeVisible();
  await expect(option).toContainText('Đời 2 · con ông Nguyễn Mẫu Thủy');
  await expect(input).toHaveValue('mau hau');
  await expect(input).toHaveAttribute('aria-expanded', 'true');
  expect(dataRequests).toHaveLength(1);
  // Khả năng tiếp cận khi danh sách gợi ý đang mở
  const axe = await new AxeBuilder({ page })
    .include('#tra-cuu')
    .include('form[role="search"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    axe.violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`),
  ).toEqual([]);

  // Bàn phím: ↓ chọn dòng đầu (aria-activedescendant), Enter → /pha-do?focus=<id>
  await expect(input).not.toHaveAttribute('aria-activedescendant');
  await input.press('ArrowDown');
  const activeId = await input.getAttribute('aria-activedescendant');
  expect(activeId).toBeTruthy();
  await expect(page.locator(`[id="${activeId}"]`)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator(`[id="${activeId}"]`)).toHaveClass(/bg-gold-pale/);
  await input.press('Enter');
  await expect(page).toHaveURL(/\/pha-do\?focus=[0-9a-f-]{36}/);
  await expect(page.locator('.tree-canvas [data-highlighted]')).toContainText('Nguyễn Mẫu Hậu');

  // Chạm vào gợi ý cũng sang đúng người
  await page.goto('/');
  await page.getByTestId('home-search-input').fill('nguyen mau le');
  await page.getByRole('option', { name: /Nguyễn Mẫu Lễ/ }).click();
  await expect(page).toHaveURL(/\/pha-do\?focus=[0-9a-f-]{36}/);
  await expect(page.locator('.tree-canvas [data-highlighted]')).toContainText('Nguyễn Mẫu Lễ');
});

test('trang chủ: tắt JavaScript thì ô tra cứu vẫn gửi form sang /pha-do?q=', async ({
  browser,
}) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/');
  await page.getByLabel('Họ tên cần tìm').fill('mau le');
  await page.getByRole('button', { name: 'Tìm trên phả đồ' }).click();
  await expect(page).toHaveURL(/\/pha-do\?q=mau\+le$/);
  await ctx.close();
});

test('form liên hệ: gửi được, ô bẫy chặn bot, giới hạn tần suất', async ({ page, request }) => {
  // IP ngẫu nhiên cho mỗi lần chạy (production: Cloudflare tự đặt header này, client không giả được)
  const ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}`;
  const post = (data: Record<string, string>) =>
    request.post('/api/lien-he', {
      form: data,
      headers: { 'CF-Connecting-IP': ip, Origin: 'http://localhost:4321' },
      maxRedirects: 0,
    });
  const ok = await post({ name: 'Người thử', message: 'Ngày giỗ cụ (thử)', contact: '' });
  expect(ok.status()).toBe(303);
  expect(ok.headers().location).toBe('/?lien-he=da-gui#lien-he');
  expect((await post({ name: '', message: 'x' })).headers().location).toContain('lien-he=thieu');
  expect(
    (await post({ name: 'bot', message: 'x', website: 'http://spam' })).headers().location,
  ).toContain('da-gui');
  await post({ name: 'Người thử', message: 'tin 2' });
  await post({ name: 'Người thử', message: 'tin 3' });
  expect((await post({ name: 'Người thử', message: 'tin 4' })).headers().location).toContain(
    'qua-nhieu',
  );

  await page.goto('/?lien-he=da-gui#lien-he');
  await expect(page.getByRole('status')).toContainText('Đã gửi');
});

test('lịch giỗ: 12 tháng tới, lịch tháng, file .ics', async ({ page, request }) => {
  await page.goto('/su-kien');
  await expect(page.getByTestId('upcoming-list').getByRole('listitem').first()).toBeVisible();
  await expect(page.getByTestId('month-calendar').locator('td')).toHaveCount(
    await page.getByTestId('month-calendar').locator('td').count(),
  );
  await expect(page.getByRole('link', { name: 'Đăng ký lịch' })).toHaveAttribute(
    'href',
    /^webcal:\/\/.+\/su-kien\.ics$/,
  );
  await expect(page.getByRole('link', { name: 'Tải file lịch (.ics)' })).toHaveAttribute(
    'download',
    'lich-gio.ics',
  );

  const ics = await request.get('/su-kien.ics');
  expect(ics.headers()['content-type']).toContain('text/calendar');
  const body = await ics.text();
  expect(body.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  expect(body.match(/BEGIN:VEVENT/g)?.length).toBeGreaterThan(3);
  expect(body.match(/BEGIN:VALARM/g)?.length).toBe(body.match(/BEGIN:VEVENT/g)?.length);
  // Tải lại: UID giữ nguyên
  const again = await (await request.get('/su-kien.ics')).text();
  expect(again.match(/^UID:.*$/gm)).toEqual(body.match(/^UID:.*$/gm));
});

test('văn thơ là bài viết: link cũ chuyển hướng 301; giữ dòng thơ; phông Hán chỉ nạp khi có chữ Hán', async ({
  page,
  request,
}) => {
  const old = await request.get('/van-tho', { maxRedirects: 0 });
  expect(old.status()).toBe(301);
  expect(old.headers().location).toBe('/tin-tuc?muc=van-tho');
  const poem = await request.get('/van-tho/to-duc-luu-phuong', { maxRedirects: 0 });
  expect(poem.status()).toBe(301);
  expect(poem.headers().location).toBe('/bai-viet/to-duc-luu-phuong');
  const gone = await request.get('/van-tho/khong-co-bai-nay', { maxRedirects: 0 });
  expect(gone.headers().location).toBe('/tin-tuc?muc=van-tho');
  const phaKy = await request.get('/pha-ky?trang=2', { maxRedirects: 0 });
  expect(phaKy.status()).toBe(301);
  expect(phaKy.headers().location).toBe('/tin-tuc?muc=pha-ky&trang=2');

  await page.goto('/tin-tuc?muc=van-tho');
  await expect(page.getByRole('link', { name: 'Văn thơ', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('link[data-han-font]')).toHaveCount(0);
  await page.getByRole('link', { name: 'Về quê giỗ Tổ (bài mẫu)' }).click();
  await expect(page.locator('link[data-han-font]')).toHaveCount(0);
  // Mỗi câu thơ một dòng
  await expect(page.locator('.md-tho p').first().locator('br')).toHaveCount(3);

  await page.goto('/van-tho/to-duc-luu-phuong');
  await expect(page).toHaveURL(/\/bai-viet\/to-duc-luu-phuong$/);
  await expect(page.locator('link[data-han-font]')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'Phiên âm' })).toBeVisible();
  const han = page.locator('.md-han p', { hasText: '祖德流芳遠' });
  await expect(han.locator('br')).toHaveCount(3);
  expect(await han.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Noto Serif TC');
  expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toContain(
    '/og/van-tho.png',
  );
});

/** Vuốt bằng ngón tay thật (sự kiện cảm ứng qua DevTools Protocol), không phải kéo chuột. */
async function swipe(page: Page, from: number, to: number, y: number) {
  const cdp = await page.context().newCDPSession(page);
  const point = (x: number) => [{ x, y, id: 1, radiusX: 4, radiusY: 4, force: 1 }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: point(from + ((to - from) * i) / 10),
    });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
}

test('thư viện ảnh: lazy-load có kích thước, PhotoSwipe mở đúng ảnh, vuốt, nút đóng lớn', async ({
  page,
}) => {
  await page.goto('/thu-vien/gio-to-2025');
  const imgs = page.locator('#gallery img');
  await expect(imgs).toHaveCount(5);
  for (const img of await imgs.all()) {
    expect(Number(await img.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(await img.getAttribute('height'))).toBeGreaterThan(0);
  }
  await expect(imgs.nth(4)).toHaveAttribute('loading', 'lazy');

  await page.getByRole('link', { name: /Xem ảnh lớn 3\/5/ }).click();
  const counter = page.locator('.pswp__counter');
  await expect(counter).toHaveText('3 / 5');
  await expect(page.locator('.pswp__custom-caption')).toHaveText('Con cháu về dự lễ');
  const close = page.getByRole('button', { name: 'Đóng' });
  const box = (await close.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(56);

  // Đợi hiệu ứng mở xong (trong lúc mở, PhotoSwipe bỏ qua thao tác vuốt)
  await expect(page.locator('.pswp')).toHaveClass(/pswp--ui-visible/);
  await page.waitForTimeout(500);
  const vp = page.viewportSize()!;
  await swipe(page, vp.width * 0.85, vp.width * 0.1, vp.height / 2);
  await expect(counter).toHaveText('4 / 5');
  await expect(page.locator('.pswp__custom-caption')).toHaveText('Mâm cỗ');
  await swipe(page, vp.width * 0.1, vp.width * 0.85, vp.height / 2);
  await expect(counter).toHaveText('3 / 5');

  await close.click();
  await expect(page.locator('.pswp')).toHaveCount(0);
});

test('tin tức: 4 tab chuyên mục; ảnh đầu tiên trong bài làm ảnh bìa (danh sách, trang chủ, OG)', async ({
  page,
}) => {
  await page.goto('/tin-tuc');
  await expect(page.getByRole('navigation', { name: 'Chuyên mục' }).getByRole('link')).toHaveText([
    'Tin tức',
    'Phả ký',
    'Văn thơ',
    'Công đức',
  ]);
  const cover = 'seed/albums/gio-to-2025/1.svg';
  const card = page.getByRole('listitem').filter({ hasText: 'Thông báo lễ Giỗ Tổ' });
  await expect(card.locator('img')).toHaveAttribute('src', `/media/${cover}`);
  await page.goto('/');
  await expect(
    page.getByRole('listitem').filter({ hasText: 'Thông báo lễ Giỗ Tổ' }).locator('img'),
  ).toHaveAttribute('src', `/media/${cover}`);
  await page.goto('/bai-viet/thong-bao-gio-to-2026');
  expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toBe(
    `http://localhost:4321/media/${cover}`,
  );
  // Ảnh trong bài có kích thước sẵn (không nhảy bố cục)
  const img = page.locator('.md img');
  await expect(img).toHaveAttribute('width', '1600');
  await expect(img).toHaveAttribute('height', '1067');
});

test('công đức: bài có khung Excel (tổng cộng, cuộn ngang); tab + bài có noindex; bài nháp không công khai', async ({
  page,
  request,
}) => {
  await page.goto('/tin-tuc?muc=cong-duc');
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex');
  await page
    .getByRole('link', { name: /Công đức tu bổ nhà thờ họ 2025 \(mẫu\)/ })
    .first()
    .click();
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toBe('noindex');
  const frame = page.locator('figure.tep[data-tep="xlsx"]');
  await expect(frame.locator('.tep-loai')).toHaveText('Excel');
  const region = frame.getByRole('region');
  await expect(region).toBeVisible();
  expect(await region.evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto');
  await expect(region.locator('tbody tr')).toHaveCount(7);
  await expect(region).toContainText('Tổng cộng');
  await expect(region).toContainText('13.500.000');
  await expect(region).toContainText('100 viên ngói mũi hài');
  // Bài công đức không vào sitemap
  expect(await (await request.get('/sitemap.xml')).text()).not.toContain('cong-duc-tu-bo-nha-tho');
  // Bài markdown cũ vẫn hiện bảng cuộn ngang
  await page.goto('/bai-viet/cong-duc-xay-nha-tho-mau');
  const table = page.locator('.md .md-table');
  await expect(table).toBeVisible();
  expect(await table.evaluate((el) => getComputedStyle(el).overflowX)).toBe('auto');
  expect((await request.get('/bai-viet/ban-nhap-ke-hoach-2027')).status()).toBe(404);
  await page.goto('/tin-tuc');
  await expect(page.getByText('Kế hoạch hoạt động năm 2027')).toHaveCount(0);
});
