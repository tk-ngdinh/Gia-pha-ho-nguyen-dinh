import { describe, expect, it } from 'vitest';

import {
  decideAccess,
  hasRole,
  isSameOriginWrite,
  normalizePath,
  routeAccess,
  safeNextPath,
} from './access';
import { combineLocks, LOGIN_LOCK, lockStatus, normalizeEmail } from './login-throttle';

const MIN = 60_000;

describe('lockStatus: sai 5 lần → khoá 15 phút', () => {
  const t0 = Date.UTC(2026, 11, 15, 2, 0);
  it('4 lần sai chưa khoá, lần thứ 5 thì khoá', () => {
    const four = [0, 1, 2, 3].map((i) => t0 + i * MIN);
    expect(lockStatus(four, t0 + 4 * MIN)).toEqual({ locked: false, failures: 4 });
    const five = [...four, t0 + 4 * MIN];
    expect(lockStatus(five, t0 + 4 * MIN + 1000)).toMatchObject({
      locked: true,
      until: t0 + 4 * MIN + LOGIN_LOCK.lockMs,
    });
  });
  it('mở khoá đúng 15 phút sau lần sai cuối, rồi được thử lại 5 lần', () => {
    const five = [0, 1, 2, 3, 4].map((i) => t0 + i * MIN);
    expect(lockStatus(five, t0 + 18 * MIN).locked).toBe(true);
    expect(lockStatus(five, t0 + 19 * MIN)).toEqual({ locked: false, failures: 0 });
  });
  it('lần sai cũ hơn 15 phút không tính', () => {
    const spread = [0, 10, 20, 30, 40].map((i) => t0 + i * MIN);
    expect(lockStatus(spread, t0 + 40 * MIN).locked).toBe(false);
  });
  it('combineLocks: một trong hai (email/IP) khoá là khoá', () => {
    const open = { locked: false, failures: 2 };
    const shut = { locked: true, until: 123, failures: 5 };
    expect(combineLocks(open, shut)).toEqual({ locked: true, until: 123, failures: 5 });
    expect(combineLocks(open, open)).toEqual({ locked: false, failures: 2 });
  });
  it('normalizeEmail', () => {
    expect(normalizeEmail('  Ban.Toc@Vi-Du.TEST ')).toBe('ban.toc@vi-du.test');
  });
});

describe('routeAccess + decideAccess', () => {
  const editor = { role: 'editor', banned: false, mustChangePassword: false };
  const admin = { role: 'admin', banned: false, mustChangePassword: false };
  it('phân loại đường dẫn, không phân biệt hoa thường / dấu / thừa', () => {
    expect(routeAccess('/')).toBe('public');
    expect(routeAccess('/pha-do')).toBe('public');
    expect(routeAccess('/api/lien-he')).toBe('public');
    expect(routeAccess('/dang-nhap')).toBe('optional');
    expect(routeAccess('/api/auth/dang-nhap')).toBe('optional');
    expect(routeAccess('/api/auth/dang-xuat')).toBe('user');
    expect(routeAccess('/quan-tri')).toBe('user');
    expect(routeAccess('/QUAN-TRI/thanh-vien/')).toBe('user');
    expect(routeAccess('/quan-tri/tai-khoan')).toBe('admin');
    expect(routeAccess('/api/quan-tri//tai-khoan/tao')).toBe('admin');
    expect(routeAccess('/api/quan-tri/%74ai-khoan/khoa')).toBe('admin');
    expect(routeAccess('/quan-tri-gia')).toBe('public');
  });
  it('chưa đăng nhập → unauthenticated; editor vào khu admin → forbidden', () => {
    expect(decideAccess('user', null, '/quan-tri')).toBe('unauthenticated');
    expect(decideAccess('admin', editor, '/api/quan-tri/tai-khoan/tao')).toBe('forbidden');
    expect(decideAccess('admin', admin, '/api/quan-tri/tai-khoan/tao')).toBe('ok');
    expect(decideAccess('user', editor, '/quan-tri')).toBe('ok');
  });
  it('tài khoản bị khoá coi như chưa đăng nhập; vai trò lạ → forbidden', () => {
    expect(decideAccess('user', { ...admin, banned: true }, '/quan-tri')).toBe('unauthenticated');
    expect(decideAccess('user', { role: 'user' }, '/quan-tri')).toBe('forbidden');
  });
  it('buộc đổi mật khẩu: chỉ được trang đổi mật khẩu và đăng xuất', () => {
    const u = { ...admin, mustChangePassword: true };
    expect(decideAccess('user', u, '/quan-tri')).toBe('must-change-password');
    expect(decideAccess('admin', u, '/api/quan-tri/tai-khoan/tao')).toBe('must-change-password');
    expect(decideAccess('user', u, '/quan-tri/doi-mat-khau')).toBe('ok');
    expect(decideAccess('user', u, '/api/auth/doi-mat-khau')).toBe('ok');
    expect(decideAccess('user', u, '/api/auth/dang-xuat')).toBe('ok');
  });
  it('hasRole', () => {
    expect(hasRole(admin, 'admin')).toBe(true);
    expect(hasRole(editor, 'editor')).toBe(true);
    expect(hasRole(editor, 'admin')).toBe(false);
    expect(hasRole(null, 'editor')).toBe(false);
  });
  it('normalizePath', () => {
    expect(normalizePath('/Quan-Tri//Thanh-Vien/')).toBe('/quan-tri/thanh-vien');
  });
});

describe('CSRF: isSameOriginWrite', () => {
  const req = (method: string, headers: Record<string, string>) =>
    new Request('https://gia-pha.example.workers.dev/api/quan-tri/thanh-vien/luu', {
      method,
      headers,
    });
  it('GET/HEAD luôn qua', () => {
    expect(isSameOriginWrite(req('GET', { Origin: 'https://evil.example' }))).toBe(true);
  });
  it('POST/PUT/PATCH/DELETE: Origin phải trùng site', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(isSameOriginWrite(req(m, { Origin: 'https://gia-pha.example.workers.dev' }))).toBe(
        true,
      );
      expect(isSameOriginWrite(req(m, { Origin: 'https://evil.example' }))).toBe(false);
      expect(isSameOriginWrite(req(m, { Origin: 'http://gia-pha.example.workers.dev' }))).toBe(
        false,
      );
      expect(isSameOriginWrite(req(m, { Origin: 'null' }))).toBe(false);
    }
  });
  it('thiếu Origin: chỉ nhận Sec-Fetch-Site same-origin', () => {
    expect(isSameOriginWrite(req('POST', {}))).toBe(false);
    expect(isSameOriginWrite(req('POST', { 'Sec-Fetch-Site': 'cross-site' }))).toBe(false);
    expect(isSameOriginWrite(req('POST', { 'Sec-Fetch-Site': 'same-origin' }))).toBe(true);
  });
});

describe('safeNextPath (chống open redirect)', () => {
  it.each([
    ['/quan-tri/thanh-vien?doi=3', '/quan-tri/thanh-vien?doi=3'],
    ['https://evil.example', '/quan-tri'],
    ['//evil.example', '/quan-tri'],
    ['/\\evil.example', '/quan-tri'],
    ['javascript:alert(1)', '/quan-tri'],
    ['', '/quan-tri'],
    [null, '/quan-tri'],
  ])('%s → %s', (input, out) => {
    expect(safeNextPath(input)).toBe(out);
  });
});
