// Quy tắc mật khẩu: tối thiểu 10 ký tự (SPEC M6), tối đa 128, khác mật khẩu cũ, không phải email.
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from './options';

/** Trả thông báo lỗi (tiếng Việt) hoặc null nếu hợp lệ. */
export function checkNewPassword(
  password: string,
  repeat: string | null,
  opts: { email?: string; current?: string } = {},
): string | null {
  const length = [...password].length;
  if (length < PASSWORD_MIN_LENGTH) return `Mật khẩu cần ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`;
  if (length > PASSWORD_MAX_LENGTH) return `Mật khẩu tối đa ${PASSWORD_MAX_LENGTH} ký tự.`;
  if (!password.trim()) return 'Mật khẩu không được chỉ có dấu cách.';
  if (repeat !== null && password !== repeat) return 'Hai lần nhập mật khẩu mới không giống nhau.';
  if (opts.email && password.trim().toLowerCase() === opts.email.trim().toLowerCase()) {
    return 'Không dùng email làm mật khẩu.';
  }
  if (opts.current !== undefined && password === opts.current) {
    return 'Mật khẩu mới phải khác mật khẩu hiện tại.';
  }
  return null;
}

/** Mật khẩu tạm ngẫu nhiên, dễ đọc (bỏ ký tự dễ nhầm 0/O, 1/l/I), 12 ký tự, 3 nhóm. */
export function randomTempPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  const chars: string[] = [];
  // Bỏ byte ≥ 248 (= 8 × 31) để mọi ký tự có xác suất như nhau
  while (chars.length < 12) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < 248 && chars.length < 12) chars.push(alphabet[b % alphabet.length]!);
    }
  }
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join('')).join('-');
}
