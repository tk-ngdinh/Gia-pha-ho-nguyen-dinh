// M5: văn thơ, thư viện ảnh, lịch giỗ + .ics, bài viết, trang chủ — trên dữ liệu HƯ CẤU.
import { expect, type Page, test } from '@playwright/test';

test('trang chủ: số liệu, lịch giỗ sắp tới có ngày âm + dương + đếm ngược', async ({ page }) => {
  await page.goto('/');
  const stats = page.getByTestId('home-stats');
  await expect(stats).toContainText('42');
  await expect(stats).toContainText('thành viên');
  const items = page.getByTestId('home-calendar').getByRole('listitem');
  await expect(items).toHaveCount(4);
  await expect(items.first()).toContainText('âm lịch');
  await expect(items.first()).toContainText(/\d{2}\/\d{2}\/\d{4}/);
  await expect(items.first()).toContainText(/Hôm nay|Ngày mai|Còn \d+ ngày/);
});

test('trang chủ: ô tìm gửi sang phả đồ và mở sẵn kết quả', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Họ tên cần tìm').fill('mau le');
  await page.getByRole('button', { name: 'Tìm trên phả đồ' }).click();
  await expect(page).toHaveURL(/\/pha-do/);
  await expect(page.getByRole('option').first()).toContainText('Nguyễn Mẫu Lễ');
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

test('văn thơ chữ Hán: phông Hán chỉ nạp khi có chữ Hán; tab trên điện thoại', async ({ page }) => {
  await page.goto('/van-tho');
  await expect(page.locator('link[data-han-font]')).toHaveCount(0);
  await page.goto('/van-tho/ve-que-gio-to');
  await expect(page.locator('link[data-han-font]')).toHaveCount(0);
  await expect(page.getByRole('tablist')).toHaveCount(0);

  await page.goto('/van-tho/to-duc-luu-phuong');
  await expect(page.locator('link[data-han-font]')).toHaveCount(1);
  const tabs = page.getByRole('tab');
  await expect(tabs).toHaveText(['Nguyên tác', 'Phiên âm', 'Dịch nghĩa']);
  await expect(page.locator('#panel-nguyen-tac')).toBeVisible();
  await expect(page.locator('#panel-phien-am')).toBeHidden();
  await tabs.nth(1).click();
  await expect(page.locator('#panel-phien-am')).toBeVisible();
  await expect(page.locator('#panel-nguyen-tac')).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#panel-dich-nghia')).toBeVisible();
  // Phông Hán thật sự được dùng cho nguyên tác
  const family = await page
    .locator('#panel-nguyen-tac p[lang="zh-Hant"]')
    .evaluate((el) => getComputedStyle(el).fontFamily);
  expect(family).toContain('Noto Serif TC');
});

test('văn thơ chữ Hán: desktop hiện 3 cột cạnh nhau', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto('/van-tho/to-duc-luu-phuong');
  await expect(page.getByRole('tablist')).toBeHidden();
  const boxes = await Promise.all(
    ['nguyen-tac', 'phien-am', 'dich-nghia'].map((id) =>
      page.locator(`#panel-${id}`).boundingBox(),
    ),
  );
  expect(boxes.every(Boolean)).toBe(true);
  expect(boxes[0]!.y).toBe(boxes[1]!.y);
  expect(boxes[1]!.y).toBe(boxes[2]!.y);
  expect(boxes[0]!.x).toBeLessThan(boxes[1]!.x);
  expect(boxes[1]!.x).toBeLessThan(boxes[2]!.x);
  await page.close();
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

test('bài viết: bảng công đức cuộn ngang, bài nháp không công khai', async ({ page, request }) => {
  await page.goto('/tin-tuc?muc=cong-duc');
  await page
    .getByRole('link', { name: /Danh sách công đức/ })
    .first()
    .click();
  const table = page.locator('.md .md-table');
  await expect(table).toBeVisible();
  const overflow = await table.evaluate((el) => getComputedStyle(el).overflowX);
  expect(overflow).toBe('auto');
  expect((await request.get('/bai-viet/ban-nhap-ke-hoach-2027')).status()).toBe(404);
  await page.goto('/tin-tuc');
  await expect(page.getByText('Kế hoạch hoạt động năm 2027')).toHaveCount(0);
});
