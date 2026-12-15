import { describe, expect, it, vi } from 'vitest';

import { CONTACT_RATE } from './contact';
import { hashIp, windowStart } from './ip-hash';
import { MissingSecretError, resolveSecret } from './secret';

const SECRET = 'khoa-bi-mat-chi-dung-trong-test-0123456789';
const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

describe('hashIp (HMAC-SHA256)', () => {
  it('đúng HMAC-SHA256 chuẩn, 32 ký tự hex, không chứa IP thô', async () => {
    const h = await hashIp('203.0.113.9', SECRET, 'lien-he');
    expect(h).toMatch(/^[0-9a-f]{32}$/);
    expect(h).not.toContain('203');
    // So với HMAC tính độc lập
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign'],
    );
    const ref = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode('lien-he|203.0.113.9'),
    );
    expect(h).toBe(hex(ref).slice(0, 32));
  });

  it('không dò ngược được bằng SHA-256 với muối công khai (cách cũ)', async () => {
    const h = await hashIp('203.0.113.9', SECRET, 'lien-he');
    for (const salt of ['lien-he|2026-12-15|', 'lien-he|', '']) {
      const plain = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(`${salt}203.0.113.9`),
      );
      expect(hex(plain).slice(0, 32)).not.toBe(h);
    }
  });

  it('khác khoá → khác mã; khác mục đích → khác mã; khác IP → khác mã', async () => {
    const a = await hashIp('203.0.113.9', SECRET);
    expect(await hashIp('203.0.113.9', `${SECRET}x`)).not.toBe(a);
    expect(await hashIp('203.0.113.9', SECRET, 'dang-nhap')).not.toBe(a);
    expect(await hashIp('203.0.113.10', SECRET)).not.toBe(a);
    expect(await hashIp(' 2001:DB8::1 ', SECRET)).toBe(await hashIp('2001:db8::1', SECRET));
  });

  it('thiếu khoá → lỗi', async () => {
    await expect(hashIp('203.0.113.9', '')).rejects.toThrow();
  });
});

describe('cửa sổ trượt 10 phút, không reset lúc nửa đêm', () => {
  it('3 tin lúc 23:55–23:59 giờ VN vẫn chặn tin thứ 4 lúc 00:01 hôm sau', async () => {
    vi.useFakeTimers();
    try {
      const ip = '198.51.100.7';
      // 23:55, 23:57, 23:59 ngày 15/12 giờ VN (UTC+7)
      const sent = ['16:55', '16:57', '16:59'].map((t) => new Date(`2026-12-15T${t}:00Z`));
      const rows = await Promise.all(
        sent.map(async (createdAt) => {
          vi.setSystemTime(createdAt);
          return { ipHash: await hashIp(ip, SECRET), createdAt };
        }),
      );
      const recentCount = async (now: Date) => {
        vi.setSystemTime(now);
        const h = await hashIp(ip, SECRET);
        const since = windowStart(now, CONTACT_RATE.windowMs);
        return rows.filter((r) => r.ipHash === h && r.createdAt > since).length;
      };
      // 00:01 ngày 16 giờ VN: vẫn đủ 3 tin trong 10 phút → bị chặn
      expect(await recentCount(new Date('2026-12-15T17:01:00Z'))).toBe(CONTACT_RATE.max);
      // 00:06: tin 23:55 đã ra khỏi cửa sổ → gửi tiếp được
      expect(await recentCount(new Date('2026-12-15T17:06:00Z'))).toBe(2);
      // 00:08: chỉ còn tin 23:59; đúng 00:09 (tròn 10 phút): hết
      expect(await recentCount(new Date('2026-12-15T17:08:00Z'))).toBe(1);
      expect(await recentCount(new Date('2026-12-15T17:09:00Z'))).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('resolveSecret', () => {
  it('có giá trị đủ dài → dùng', () => {
    expect(resolveSecret('X', ` ${SECRET} `, { dev: false, devDefault: 'd' })).toBe(SECRET);
  });
  it('production thiếu hoặc quá ngắn → lỗi rõ ràng, nêu tên secret', () => {
    expect(() =>
      resolveSecret('IP_HASH_SECRET', undefined, { dev: false, devDefault: 'd' }),
    ).toThrow(MissingSecretError);
    expect(() => resolveSecret('IP_HASH_SECRET', 'ngan', { dev: false, devDefault: 'd' })).toThrow(
      /IP_HASH_SECRET/,
    );
  });
  it('dev thiếu → giá trị mặc định + cảnh báo một lần', () => {
    const warn = vi.fn();
    expect(
      resolveSecret('DEV_ONLY_A', undefined, { dev: true, devDefault: 'mac-dinh', warn }),
    ).toBe('mac-dinh');
    resolveSecret('DEV_ONLY_A', '', { dev: true, devDefault: 'mac-dinh', warn });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain('DEV_ONLY_A');
  });
});
