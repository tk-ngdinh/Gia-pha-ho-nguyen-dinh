import { describe, expect, it } from 'vitest';

import { decideAccess, hasRole, isSameOriginWrite, normalizePath, routeAccess } from './access';

describe('routeAccess + decideAccess', () => {
  const editor = { role: 'editor', banned: false };
  const admin = { role: 'admin', banned: false };
  it('phân loại đường dẫn, không phân biệt hoa thường / dấu / thừa', () => {
    expect(routeAccess('/')).toBe('public');
    expect(routeAccess('/pha-do')).toBe('public');
    expect(routeAccess('/api/lien-he')).toBe('public');
    expect(routeAccess('/quan-tri')).toBe('user');
    expect(routeAccess('/QUAN-TRI/thanh-vien/')).toBe('user');
    expect(routeAccess('/quan-tri/tai-khoan')).toBe('admin');
    expect(routeAccess('/api/quan-tri//tai-khoan/tao')).toBe('admin');
    expect(routeAccess('/api/quan-tri/%74ai-khoan/khoa')).toBe('admin');
    expect(routeAccess('/quan-tri-gia')).toBe('public');
  });
  it('không có danh tính Access → unauthenticated (401)', () => {
    expect(decideAccess('user', false, null)).toBe('unauthenticated');
    expect(decideAccess('admin', false, admin)).toBe('unauthenticated');
  });
  it('email hợp lệ nhưng không có trong bảng users, hoặc bị khoá → not-registered (403)', () => {
    expect(decideAccess('user', true, null)).toBe('not-registered');
    expect(decideAccess('user', true, { ...admin, banned: true })).toBe('not-registered');
  });
  it('editor vào khu admin → forbidden; vai trò lạ → forbidden', () => {
    expect(decideAccess('admin', true, editor)).toBe('forbidden');
    expect(decideAccess('admin', true, admin)).toBe('ok');
    expect(decideAccess('user', true, editor)).toBe('ok');
    expect(decideAccess('user', true, { role: 'user' })).toBe('forbidden');
    expect(decideAccess('public', false, null)).toBe('ok');
  });
  it('hasRole', () => {
    expect(hasRole(admin, 'admin')).toBe(true);
    expect(hasRole(editor, 'editor')).toBe(true);
    expect(hasRole(editor, 'admin')).toBe(false);
    expect(hasRole({ ...admin, banned: true }, 'editor')).toBe(false);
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
