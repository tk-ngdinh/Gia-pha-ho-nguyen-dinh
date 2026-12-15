// Chống dò mật khẩu: sai 5 lần (theo tài khoản HOẶC theo IP) trong 15 phút → khoá 15 phút.
// Logic thuần (test được); đọc/ghi D1 ở login-throttle.server.ts.

export const LOGIN_LOCK = {
  maxFailures: 5,
  windowMs: 15 * 60_000,
  lockMs: 15 * 60_000,
} as const;

export interface LockStatus {
  locked: boolean;
  /** Mở khoá lúc (ms), khi đang khoá */
  until?: number;
  /** Số lần sai trong cửa sổ hiện tại */
  failures: number;
}

/** Khoảng thời gian cần đọc lại các lần sai (cửa sổ đếm + thời gian khoá). */
export const LOOKBACK_MS = LOGIN_LOCK.windowMs + LOGIN_LOCK.lockMs;

/**
 * `failureTimes`: thời điểm (ms) các lần sai của MỘT khoá (email hoặc IP).
 * Lần sai thứ `maxFailures` nằm trong `windowMs` → khoá đủ `lockMs` tính từ lần sai đó.
 * Trong lúc khoá không ghi thêm lần sai (không kiểm tra mật khẩu) nên khoá không bị kéo dài mãi.
 */
export function lockStatus(failureTimes: number[], now: number, policy = LOGIN_LOCK): LockStatus {
  const times = failureTimes.filter((t) => t <= now).sort((a, b) => a - b);
  let until = 0;
  for (let i = policy.maxFailures - 1; i < times.length; i++) {
    if (times[i]! - times[i - policy.maxFailures + 1]! < policy.windowMs) {
      until = Math.max(until, times[i]! + policy.lockMs);
    }
  }
  const failures = times.filter((t) => t > now - policy.windowMs).length;
  return until > now ? { locked: true, until, failures } : { locked: false, failures };
}

/** Gộp trạng thái của khoá email và khoá IP: bị khoá nếu một trong hai bị khoá. */
export function combineLocks(...statuses: LockStatus[]): LockStatus {
  const locked = statuses.filter((s) => s.locked);
  if (locked.length === 0) {
    return { locked: false, failures: Math.max(0, ...statuses.map((s) => s.failures)) };
  }
  return {
    locked: true,
    until: Math.max(...locked.map((s) => s.until ?? 0)),
    failures: Math.max(...statuses.map((s) => s.failures)),
  };
}

/** Email chuẩn hoá để làm khoá (không phân biệt hoa thường, bỏ khoảng trắng). */
export const normalizeEmail = (email: string) => email.normalize('NFC').trim().toLowerCase();

/** Thông báo chung cho MỌI trường hợp sai (email không tồn tại hay sai mật khẩu). */
export const LOGIN_ERROR_MESSAGE = 'Email hoặc mật khẩu không đúng.';
export const LOGIN_LOCKED_MESSAGE =
  'Đăng nhập sai quá nhiều lần. Để bảo vệ tài khoản, xin đợi 15 phút rồi thử lại.';
