import { describe, expect, it } from 'vitest';

import { sanitizeDiff, changedFields } from '~/lib/audit.server';
import { routeAccess } from '~/lib/auth/access';
import { imageSize } from '~/lib/image-upload';

import { describeAudit } from './audit-view';
import { ADMIN_ROUTES } from './route-table';

describe('bảng route quản trị khớp quy tắc đường dẫn của middleware', () => {
  it('route role admin ⇔ middleware yêu cầu admin; còn lại ít nhất phải đăng nhập', () => {
    for (const [key, spec] of Object.entries(ADMIN_ROUTES)) {
      const access = routeAccess(`/api/quan-tri/${key}`);
      expect(access, key).toBe(spec.role === 'admin' ? 'admin' : 'user');
    }
  });

  it('biến thể đường dẫn (hoa/thường, gạch chéo thừa, mã hoá) không lách được', () => {
    for (const p of [
      '/API/Quan-Tri/Tai-Khoan/khoa',
      '/api//quan-tri/tai-khoan/khoa/',
      '/api/quan-tri/%74ai-khoan/khoa',
    ]) {
      expect(routeAccess(p), p).toBe('admin');
    }
  });
});

describe('nhật ký', () => {
  it('không ghi mật khẩu/token, cắt chuỗi quá dài', () => {
    const out = sanitizeDiff({
      email: 'a@vi-du.test',
      password: 'x',
      nested: { token: 't', ok: 1 },
      long: 'a'.repeat(3000),
    }) as Record<string, unknown>;
    expect(out.password).toBeUndefined();
    expect((out.nested as Record<string, unknown>).token).toBeUndefined();
    expect((out.long as string).length).toBeLessThan(2100);
  });

  it('changedFields chỉ giữ trường đổi giá trị', () => {
    expect(changedFields({ a: 1, b: null, updatedAt: 1 }, { a: 1, b: 'x', updatedAt: 2 })).toEqual({
      b: [null, 'x'],
    });
  });

  it('diễn giải dòng nhật ký: người thao tác hiện bằng email', () => {
    const base = { createdAt: new Date(Date.UTC(2026, 0, 1, 1, 2)) };
    expect(
      describeAudit({
        ...base,
        actorEmail: 'bien-tap@vi-du.test',
        entity: 'person',
        action: 'update',
        diff: '{"fullName":["A","B"]}',
      }),
    ).toMatch(/^08:02 01\/01\/2026 · bien-tap@vi-du\.test: sửa thành viên/);
    expect(
      describeAudit({
        ...base,
        actorEmail: 'la@vi-du.test',
        entity: 'auth',
        action: 'access_denied',
        diff: '{"path":"/quan-tri"}',
      }),
    ).toContain('la@vi-du.test: bị từ chối vào');
    expect(
      describeAudit({ ...base, actorEmail: null, entity: 'post', action: 'delete', diff: null }),
    ).toBe('08:02 01/01/2026 · Không rõ: xoá bài viết');
  });
});

describe('đọc kích thước ảnh từ byte', () => {
  it('PNG (IHDR)', () => {
    const b = new Uint8Array(33);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(b.buffer).setUint32(16, 640);
    new DataView(b.buffer).setUint32(20, 480);
    expect(imageSize(b)).toEqual({ width: 640, height: 480 });
  });

  it('JPEG (bỏ qua APP0, đọc SOF0)', () => {
    const app0 = [0xff, 0xe0, 0x00, 0x04, 0x00, 0x00];
    const sof0 = [0xff, 0xc0, 0x00, 0x11, 0x08, 0x02, 0x58, 0x03, 0x20];
    const b = new Uint8Array([0xff, 0xd8, ...app0, ...sof0, ...new Array(12).fill(0)]);
    expect(imageSize(b)).toEqual({ width: 800, height: 600 });
  });

  it('WebP VP8X', () => {
    const b = new Uint8Array(30);
    b.set(
      [...'RIFF'].map((c) => c.charCodeAt(0)),
      0,
    );
    b.set(
      [...'WEBPVP8X'].map((c) => c.charCodeAt(0)),
      8,
    );
    // rộng-1 = 1999, cao-1 = 1332 (3 byte little-endian)
    b.set([1999 & 255, 1999 >> 8, 0, 1332 & 255, 1332 >> 8, 0], 24);
    expect(imageSize(b)).toEqual({ width: 2000, height: 1333 });
  });

  it('byte rác → null', () => {
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
