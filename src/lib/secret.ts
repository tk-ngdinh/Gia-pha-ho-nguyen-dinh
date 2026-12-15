// Đọc biến bí mật: production thiếu thì báo lỗi rõ ràng; `astro dev` thiếu thì dùng giá trị mặc
// định kèm cảnh báo (để clone repo về chạy được ngay). Module thuần, test được.

const warned = new Set<string>();

export class MissingSecretError extends Error {
  constructor(name: string) {
    super(
      `Thiếu secret ${name}. Đặt bằng: pnpm exec cf workers secrets update ${name} --worker <tên-worker> --type secret_text --text "<giá trị>" (hoặc trong bảng điều khiển ` +
        `Cloudflare → Worker → Settings → Variables and Secrets). Khi chạy local: thêm vào .dev.vars.`,
    );
    this.name = 'MissingSecretError';
  }
}

export function resolveSecret(
  name: string,
  value: string | undefined,
  opts: { dev: boolean; devDefault: string; minLength?: number; warn?: (msg: string) => void },
): string {
  const v = value?.trim();
  // Giá trị mẫu chép nguyên từ .dev.vars.example coi như chưa đặt
  if (v && v.length >= (opts.minLength ?? 16) && !v.startsWith('thay-bang')) return v;
  if (!opts.dev) throw new MissingSecretError(name);
  if (!warned.has(name)) {
    warned.add(name);
    (opts.warn ?? console.warn)(
      `[secret] ${name} chưa đặt hoặc quá ngắn trong .dev.vars — dùng giá trị mặc định CHỈ cho dev.`,
    );
  }
  return opts.devDefault;
}
