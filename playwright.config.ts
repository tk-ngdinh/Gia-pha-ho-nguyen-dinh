// Smoke test trình duyệt. Chạy với dữ liệu HƯ CẤU: `pnpm db:reset` rồi `pnpm test:e2e`.
// Mặc định dùng Edge (Windows) / Chrome có sẵn trên máy; đặt PW_CHANNEL=chromium nếu đã
// `playwright install chromium` (CI).
import { defineConfig, devices } from '@playwright/test';

const PORT = 4321;
const channel = process.env.PW_CHANNEL ?? (process.platform === 'win32' ? 'msedge' : 'chrome');

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'off', screenshot: 'off' },
  projects: [
    {
      name: 'mobile',
      testIgnore: 'sua-cay.spec.ts',
      use: {
        ...devices['Pixel 7'],
        ...(channel === 'chromium' ? {} : { channel }),
      },
    },
    // Thêm / xoá người trên cây: chạy SAU các bài trên (chúng đếm đúng 42 người của dữ liệu mẫu)
    {
      name: 'sua-cay',
      testMatch: 'sua-cay.spec.ts',
      dependencies: ['mobile'],
      use: {
        ...devices['Pixel 7'],
        ...(channel === 'chromium' ? {} : { channel }),
      },
    },
  ],
  webServer: {
    command: `pnpm dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
