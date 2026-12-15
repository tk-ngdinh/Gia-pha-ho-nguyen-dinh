// pnpm perf:tree [-- --url http://localhost:4321] — đo độ mượt phả đồ trên "điện thoại tầm trung":
// viewport 390×844, CPU chậm 4 lần (Emulation.setCPUThrottlingRate của DevTools Protocol).
// Dùng trình duyệt Edge/Chrome có sẵn trên máy (không tải trình duyệt). Chỉ in số liệu,
// không in họ tên (chạy được với dữ liệu thật trong D1 local).
import { chromium, type Page } from '@playwright/test';

const args = process.argv.slice(2);
const argOf = (name: string, fallback: string) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1]! : fallback;
};
const BASE = argOf('--url', 'http://localhost:4321');
const CHANNEL = argOf('--channel', process.platform === 'win32' ? 'msedge' : 'chrome');
const THROTTLE = Number(argOf('--cpu', '4'));

const stats = (frames: number[]) => {
  const sorted = [...frames].sort((a, b) => a - b);
  const p = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const avg = frames.reduce((s, x) => s + x, 0) / Math.max(1, frames.length);
  return {
    frames: frames.length,
    fps: Math.round(1000 / avg),
    p50: Math.round(p(0.5)),
    p95: Math.round(p(0.95)),
    max: Math.round(sorted[sorted.length - 1] ?? 0),
    over50ms: frames.filter((f) => f > 50).length,
  };
};

// Mã chạy trong trang viết dạng chuỗi: tsx/esbuild chèn helper `__name` vào hàm, trang không có.
const START_RECORDING = `(() => {
  window.__frames = []; window.__rec = true; window.__long = [];
  if (!window.__obs) {
    window.__obs = new PerformanceObserver((l) => { for (const e of l.getEntries()) if (window.__rec) window.__long.push(e.duration); });
    window.__obs.observe({ type: 'longtask', buffered: false });
  }
  let last = performance.now();
  const tick = (t) => { window.__frames.push(t - last); last = t; if (window.__rec) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
})()`;
const STOP_RECORDING = `(() => { window.__rec = false; return { frames: window.__frames.slice(1), long: window.__long }; })()`;

async function recordFrames(page: Page, action: () => Promise<void>) {
  await page.evaluate(START_RECORDING);
  await action();
  const r = (await page.evaluate(STOP_RECORDING)) as { frames: number[]; long: number[] };
  return Object.assign(r.frames, {
    longTasks: r.long.length,
    longTaskMs: Math.round(r.long.reduce((s, x) => s + x, 0)),
  });
}

// Ghi mốc thời gian (tính từ lúc bắt đầu điều hướng) khi thẻ đầu tiên của cây xuất hiện
const MARK_TREE = `(() => {
  const mark = () => { if (!window.__treeAt && document.querySelector('.tree-canvas [data-person]')) window.__treeAt = performance.now(); };
  new MutationObserver(mark).observe(document, { childList: true, subtree: true });
})()`;
const READ_TIMING = `(() => {
  const nav = performance.getEntriesByType('navigation')[0];
  return { ttfb: nav.responseStart, html: nav.responseEnd, dcl: nav.domContentLoadedEventEnd, tree: window.__treeAt };
})()`;
interface LoadTiming {
  ttfb: number;
  html: number;
  dcl: number;
  tree: number;
}

async function loadOnce(page: Page, query: string): Promise<LoadTiming> {
  await page.goto(`${BASE}/pha-do${query}`, { waitUntil: 'load' });
  await page.locator('.tree-canvas [data-person]').first().waitFor({ timeout: 120_000 });
  const t = (await page.evaluate(READ_TIMING)) as LoadTiming;
  return {
    ttfb: Math.round(t.ttfb),
    html: Math.round(t.html),
    dcl: Math.round(t.dcl),
    tree: Math.round(t.tree),
  };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;

async function measure(page: Page, label: string, query: string) {
  // Đã làm nóng (JS, phông, cache trình duyệt, Worker): đo 5 lần, lấy trung vị
  const runs: LoadTiming[] = [];
  for (let i = 0; i < 5; i++) runs.push(await loadOnce(page, query));
  const warm = {
    ttfb: median(runs.map((r) => r.ttfb)),
    html: median(runs.map((r) => r.html)),
    dcl: median(runs.map((r) => r.dcl)),
    tree: median(runs.map((r) => r.tree)),
  };
  const cards = await page.locator('.tree-canvas [data-person]').count();
  const box = (await page.locator('.tree-canvas').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;

  const pan = await recordFrames(page, async () => {
    for (let round = 0; round < 3; round++) {
      await page.mouse.move(cx, cy);
      await page.mouse.down();
      for (let i = 1; i <= 30; i++) await page.mouse.move(cx - i * 6, cy - i * 4);
      await page.mouse.up();
    }
  });
  const zoomFrames = await recordFrames(page, async () => {
    for (let i = 0; i < 12; i++) {
      await page.mouse.move(cx, cy);
      await page.mouse.wheel(0, i < 6 ? -120 : 120);
      await page.waitForTimeout(30);
    }
  });

  console.log(`\n[${label}] ${query || '(mặc định)'}`);
  console.log(
    `  Đã làm nóng (trung vị 5 lần, ms từ lúc điều hướng): byte đầu ${warm.ttfb}, HTML xong ${warm.html}, DOMContentLoaded ${warm.dcl}, hiện cây ${warm.tree}; ${cards} thẻ`,
  );
  console.log(`    các lần hiện cây: ${runs.map((r) => r.tree).join(', ')}`);
  console.log('  Kéo (pan):', {
    ...stats(pan),
    longTasks: pan.longTasks,
    longTaskMs: pan.longTaskMs,
  });
  console.log('  Phóng to/thu nhỏ:', {
    ...stats(zoomFrames),
    longTasks: zoomFrames.longTasks,
    longTaskMs: zoomFrames.longTaskMs,
  });

  // Mở/đóng một nhánh (đo thời gian dựng lại bố cục + DOM)
  const toggle = page.locator('.tree-canvas button[aria-expanded]').first();
  if (await toggle.count()) {
    const t = Date.now();
    // dispatchEvent: nút có thể nằm ngoài khung nhìn của cây
    await toggle.dispatchEvent('click');
    await page.evaluate(
      'new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))',
    );
    console.log(`  Bấm mở/đóng nhánh → vẽ xong: ${Date.now() - t} ms`);
  }
}

const browser = await chromium.launch({ channel: CHANNEL });
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await context.addInitScript(MARK_TREE);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  console.log(`Trình duyệt: ${CHANNEL}, CPU chậm ${THROTTLE}x, viewport 390×844 @2x, ${BASE}`);

  // Lần tải lạnh: trình duyệt mới, chưa có JS/phông trong cache (Worker có thể đã nóng
  // hoặc chưa tuỳ lúc chạy — xem byte đầu). Đây là con số người dùng thấy ở lần đầu.
  const cold = await loadOnce(page, '');
  console.log(
    `\n[Lần đầu, chưa có cache] byte đầu ${cold.ttfb}, HTML xong ${cold.html}, DOMContentLoaded ${cold.dcl}, hiện cây ${cold.tree} ms`,
  );

  await measure(page, '3 đời mở sẵn', '');
  await measure(page, 'Mở toàn bộ', '?depth=all');
  await measure(page, 'Mở toàn bộ, ẩn con gái', '?depth=all&daughters=0');
} catch (error) {
  // Không in chi tiết lỗi của Playwright: nó mô tả phần tử (có thể chứa họ tên thật)
  console.error(`Đo thất bại: ${error instanceof Error ? error.name : 'lỗi không rõ'}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
