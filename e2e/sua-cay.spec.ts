// Góp ý mục 11 — trang "Sửa cây" (thay "Nhập / xuất"), trên dữ liệu HƯ CẤU:
//  - bấm một người trên cây → sửa tên → lưu → thấy ngay trên cây (giữ chỗ đang xem) và ở /pha-do;
//  - thêm con, vợ/chồng, cha theo quan hệ (đời tự điền), cây zoom tới người mới; xoá có hộp hỏi;
//  - xuất Excel rồi đọc lại file; người biên tập dùng được; link cũ 301; trên điện thoại khung
//    sửa phủ toàn màn hình; axe không lỗi.
// File này THÊM / XOÁ người nên chạy ở project riêng SAU các bài khác (playwright.config.ts):
// các bài kia đếm đúng 42 người của dữ liệu mẫu.
import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, request as pwRequest, test } from '@playwright/test';

import { SEED_ADMIN, SEED_EDITOR } from '../scripts/seed/accounts';
import { readWorkbook } from '../src/lib/xlsx';

const BASE = 'http://localhost:4321';
const RUN = Date.now().toString(36);

test.describe.configure({ mode: 'serial' });

async function editorPage(browser: Browser, width = 1280, email = SEED_EDITOR.email) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    extraHTTPHeaders: { 'X-Dev-Auth-Email': email },
  });
  return context.newPage();
}

const api = () =>
  pwRequest.newContext({
    baseURL: BASE,
    maxRedirects: 0,
    extraHTTPHeaders: {
      'X-Dev-Auth-Email': SEED_EDITOR.email,
      Origin: BASE,
      Accept: 'application/json',
    },
  });

const panel = (page: Page) => page.getByTestId('khung-sua-cay');
const stageTransform = (page: Page) =>
  page
    .locator('.tree-canvas > div')
    .first()
    .evaluate((el) => (el as HTMLElement).style.transform);

/** Đợi hiệu ứng zoom xong (transform không đổi sau 300 ms) rồi trả transform. */
async function settledTransform(page: Page) {
  let last = '';
  await expect
    .poll(async () => {
      const prev = last;
      await page.waitForTimeout(300);
      last = await stageTransform(page);
      return last === prev;
    })
    .toBe(true);
  return last;
}

async function openSuaCay(page: Page) {
  await page.goto('/quan-tri/sua-cay');
  // Cây là client:only → thẻ người hiện ra = đã hydrate. (CsvImport trong khung "nâng cao" đóng
  // sẵn là client:visible nên chưa nạp — đúng ý: không tải JS nhập CSV khi không dùng.)
  await expect(page.locator('.tree-canvas [data-person]').first()).toBeVisible();
}

async function pickOnTree(page: Page, query: string) {
  await page.getByPlaceholder(/Tìm nhanh theo tên/).fill(query);
  await page.getByRole('option').first().click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toContainText('Sửa:');
}

test('link cũ chuyển sang Sửa cây; menu ghi "Sửa cây"', async ({ browser }) => {
  const page = await editorPage(browser);
  for (const from of ['/quan-tri/nhap-csv', '/quan-tri/thanh-vien']) {
    const res = await page.request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(301);
    expect(res.headers().location, from).toBe('/quan-tri/sua-cay');
  }
  await openSuaCay(page);
  const nav = page.getByRole('navigation', { name: 'Mục quản trị' });
  await expect(nav.getByRole('link', { name: 'Sửa cây' })).toHaveAttribute('aria-current', 'page');
  // Nhập CSV / sao lưu: khung phụ, đóng sẵn, có cảnh báo
  const advanced = page.getByTestId('nhap-sao-luu');
  await expect(advanced).not.toHaveAttribute('open');
  await advanced.getByText('Nhập / sao lưu nâng cao').click();
  await expect(advanced).toContainText('thay toàn bộ');
  await expect(advanced.getByRole('link', { name: 'Sao lưu toàn bộ (JSON)' })).toBeVisible();
  await page.context().close();
});

test('bấm một người → sửa tên → lưu: cây vẽ lại tại chỗ, /pha-do thấy tên mới', async ({
  browser,
}) => {
  const page = await editorPage(browser);
  await openSuaCay(page);
  await page.locator('.tree-canvas [data-person]').first().click();
  const p = panel(page);
  await expect(p.getByRole('heading', { level: 2 })).toContainText('Sửa:');
  await pickOnTree(page, 'nguyen mau le');
  const id = new URL(page.url()).searchParams.get('nguoi')!;
  const nameInput = p.locator('input[name="ho_ten"]');
  const oldName = await nameInput.inputValue();
  const newName = `${oldName} ${RUN}`;

  const before = await settledTransform(page);
  await nameInput.fill(newName);
  await p.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(p.getByRole('status').filter({ hasText: 'Đã lưu.' })).toBeVisible();
  await expect(page.locator(`.tree-canvas [data-person="${id}"]`).first()).toContainText(RUN);
  expect(await settledTransform(page)).toBe(before);

  // Lỗi hiện ngay cạnh ô
  await nameInput.fill('');
  await p.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(nameInput).toHaveAttribute('aria-invalid', 'true');
  await expect(p).toContainText('Cần nhập họ tên.');
  await p.getByRole('button', { name: 'Huỷ' }).click();
  await expect(panel(page)).toHaveCount(0);

  const pub = await browser.newPage();
  await pub.goto(`/pha-do?focus=${id}`);
  await expect(pub.locator(`.tree-canvas [data-person="${id}"]`).first()).toContainText(RUN);
  await pub.close();

  // Trả lại tên cũ
  await pickOnTree(page, RUN);
  await panel(page).locator('input[name="ho_ten"]').fill(oldName);
  await panel(page).getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(panel(page).getByRole('status').filter({ hasText: 'Đã lưu.' })).toBeVisible();
  await page.context().close();
});

test('thêm con, vợ/chồng, cha theo quan hệ; xoá có hộp hỏi', async ({ browser }) => {
  const page = await editorPage(browser);
  await openSuaCay(page);
  await pickOnTree(page, 'nguyen mau le');
  const p = panel(page);
  const parentId = new URL(page.url()).searchParams.get('nguoi')!;
  const parentGen = Number(await p.locator('input[name="doi"]').inputValue());

  // Con của
  await p.getByRole('button', { name: '+ Thêm con' }).click();
  await expect(p.getByRole('heading', { level: 2 })).toHaveText('Thêm thành viên');
  await expect(p.getByRole('radio', { name: 'Con của …' })).toBeChecked();
  await expect(p.locator('input[name="doi"]')).toHaveValue(String(parentGen + 1));
  await expect(p.locator('input[name="cha_id"]')).toHaveValue(parentId);
  await expect(p.locator('input[name="thu_tu_con"]')).not.toHaveValue('');
  await p.locator('input[name="ho_ten"]').fill(`E2E Con ${RUN}`);
  await p.locator('select[name="gioi_tinh"]').selectOption('male');
  await p.getByRole('button', { name: 'Thêm thành viên' }).click();
  await expect(p.getByRole('heading', { level: 2 })).toHaveText(`Sửa: E2E Con ${RUN}`);
  const childId = new URL(page.url()).searchParams.get('nguoi')!;
  await expect(page.locator('.tree-canvas [data-highlighted]')).toContainText(`E2E Con ${RUN}`);
  await expect(p.getByRole('button', { name: 'Thêm con cho người này' })).toBeVisible();

  // Vợ/chồng của người vừa thêm: cùng đời, dâu/rể, thứ tự 1
  await p.getByRole('button', { name: '+ Thêm vợ/chồng' }).click();
  await expect(p.getByRole('radio', { name: 'Vợ / chồng của …' })).toBeChecked();
  await expect(p.locator('input[name="doi"]')).toHaveValue(String(parentGen + 1));
  await expect(p.locator('input[name="trong_ho"]')).not.toBeChecked();
  await expect(p.locator('input[name="thu_tu_vo_chong"]')).toHaveValue('1');
  await p.locator('input[name="ho_ten"]').fill(`E2E Vợ ${RUN}`);
  await p.getByRole('button', { name: 'Thêm thành viên' }).click();
  await expect(p.getByRole('heading', { level: 2 })).toHaveText(`Sửa: E2E Vợ ${RUN}`);
  const wifeId = new URL(page.url()).searchParams.get('nguoi')!;
  await expect(p.getByRole('region', { name: 'Vợ / chồng' })).toContainText(`E2E Con ${RUN}`);

  // Cha của người vợ: đời = đời con − 1
  await p.getByRole('button', { name: '+ Thêm cha/mẹ' }).click();
  await p.locator('select[name="gioi_tinh"]').selectOption('male');
  await expect(p.locator('input[name="doi"]')).toHaveValue(String(parentGen));
  await p.locator('input[name="ho_ten"]').fill(`E2E Cha Vợ ${RUN}`);
  await p.getByRole('button', { name: 'Thêm thành viên' }).click();
  await expect(p.getByRole('heading', { level: 2 })).toHaveText(`Sửa: E2E Cha Vợ ${RUN}`);
  const fatherId = new URL(page.url()).searchParams.get('nguoi')!;

  const ed = await api();
  const tree = (await (await ed.get('/api/quan-tri/cay/du-lieu')).json()) as {
    data: {
      persons: { id: string; fatherId: string | null; generation: number }[];
      marriages: { a: string; b: string }[];
    };
  };
  const byId = new Map(tree.data.persons.map((x) => [x.id, x]));
  expect(byId.get(childId)?.fatherId).toBe(parentId);
  expect(byId.get(wifeId)?.fatherId).toBe(fatherId);
  expect(
    tree.data.marriages.some((m) => [m.a, m.b].includes(childId) && [m.a, m.b].includes(wifeId)),
  ).toBe(true);

  // Thêm cha lần nữa cho người đã có cha: bị chặn, báo rõ
  await pickOnTree(page, `E2E Vo ${RUN}`);
  await p.getByRole('button', { name: '+ Thêm cha/mẹ' }).click();
  await p.locator('select[name="gioi_tinh"]').selectOption('male');
  await p.locator('input[name="ho_ten"]').fill(`E2E Cha Thừa ${RUN}`);
  await p.getByRole('button', { name: 'Thêm thành viên' }).click();
  await expect(p).toContainText('đã có cha');
  await p.getByRole('button', { name: 'Huỷ' }).click();

  // Xoá: hộp hỏi nêu hậu quả, con trỏ ở "Huỷ"
  await pickOnTree(page, `E2E Cha Vo ${RUN}`);
  await p.getByRole('button', { name: 'Xoá thành viên' }).click();
  const dialog = page.getByRole('dialog', { name: `Xoá E2E Cha Vợ ${RUN}?` });
  await expect(dialog).toContainText('1 người con sẽ mất liên kết');
  await expect(dialog.getByRole('button', { name: 'Huỷ' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Xoá hẳn' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: `Đã xoá E2E Cha Vợ ${RUN}.` }),
  ).toBeVisible();
  await expect(page.locator(`.tree-canvas [data-person="${fatherId}"]`)).toHaveCount(0);

  for (const id of [wifeId, childId]) {
    expect((await ed.post('/api/quan-tri/thanh-vien/xoa', { form: { id } })).status()).toBe(200);
  }
  await ed.dispose();
  await page.context().close();
});

test('xuất Excel: tên file, 3 trang tính, đủ người; đọc lại được', async ({ browser }) => {
  const page = await editorPage(browser);
  await openSuaCay(page);
  const count = Number((await page.getByText(/\d+ người\./).textContent())!.match(/\d+/)![0]);
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Xuất Excel' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^gia-pha-nguyen-dinh-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const file = await download.path();
  const { readFile } = await import('node:fs/promises');
  const sheets = await readWorkbook(await readFile(file));
  expect(sheets.map((s) => s.name)).toEqual(['Danh sách', 'Theo đời', 'Hướng dẫn']);
  const list = sheets[0]!;
  expect(list.rows[0]).toContain('Họ và tên');
  expect(list.rows[0]).toContain('Ghi chú nội bộ');
  expect(list.rows.length - 1).toBe(count);
  expect(list.rows.slice(1).every((r) => r[2]!.length > 0)).toBe(true);
  expect(sheets[1]!.rows[0]![0]).toMatch(/^Đời 1 \(\d+ người\)$/);
  // Mỗi lần xuất đều ghi nhật ký
  const log = await page.request.get('/quan-tri/nhat-ky', {
    headers: { 'X-Dev-Auth-Email': SEED_ADMIN.email },
  });
  expect(await log.text()).toContain('xlsx');
  await page.context().close();
});

test('điện thoại: khung sửa phủ toàn màn hình, Escape đóng; axe không lỗi', async ({ browser }) => {
  const page = await editorPage(browser, 390, SEED_ADMIN.email);
  await openSuaCay(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.locator('.tree-canvas [data-person]').first().click();
  const p = panel(page);
  await expect(p.getByRole('heading', { level: 2 })).toBeFocused();
  const box = (await p.boundingBox())!;
  expect(box.x).toBe(0);
  expect(box.width).toBe(390);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(p).toHaveCount(0);
  await page.context().close();
});
