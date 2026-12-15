import { describe, expect, it } from 'vitest';

import {
  CONTACT_LIMITS,
  hashIp,
  HONEYPOT_FIELD,
  isContactStatus,
  parseContactForm,
} from './contact';

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe('parseContactForm', () => {
  it('hợp lệ: cắt khoảng trắng, liên lạc trống → null', () => {
    expect(
      parseContactForm(form({ name: '  Nguyễn Mẫu A ', message: 'Ngày giỗ cụ…', contact: '' })),
    ).toEqual({
      kind: 'ok',
      value: { name: 'Nguyễn Mẫu A', contact: null, message: 'Ngày giỗ cụ…' },
    });
  });
  it('ô bẫy có chữ → spam', () => {
    expect(
      parseContactForm(form({ name: 'x', message: 'y', [HONEYPOT_FIELD]: 'http://spam' })),
    ).toEqual({
      kind: 'spam',
    });
  });
  it('thiếu tên/nội dung, quá dài', () => {
    expect(parseContactForm(form({ name: '', message: 'y' }))).toMatchObject({ status: 'thieu' });
    expect(parseContactForm(form({ name: 'x', message: '   ' }))).toMatchObject({
      status: 'thieu',
    });
    expect(
      parseContactForm(form({ name: 'x', message: 'y'.repeat(CONTACT_LIMITS.message + 1) })),
    ).toMatchObject({ status: 'qua-dai' });
  });
  it('bỏ ký tự điều khiển, giữ xuống dòng', () => {
    const r = parseContactForm(form({ name: 'A\u0000B', message: 'dòng 1\ndòng 2\u0007' }));
    expect(r).toMatchObject({ value: { name: 'AB', message: 'dòng 1\ndòng 2' } });
  });
});

describe('hashIp', () => {
  it('không chứa IP thô, ổn định trong ngày, đổi theo ngày', async () => {
    const d1 = new Date('2026-12-15T03:00:00Z');
    const a = await hashIp('203.0.113.9', d1);
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toContain('203');
    expect(await hashIp('203.0.113.9', new Date('2026-12-15T15:00:00Z'))).toBe(a);
    expect(await hashIp('203.0.113.9', new Date('2026-12-15T18:00:00Z'))).not.toBe(a); // sang ngày 16 giờ VN
    expect(await hashIp('203.0.113.10', d1)).not.toBe(a);
  });
});

it('isContactStatus', () => {
  expect(isContactStatus('da-gui')).toBe(true);
  expect(isContactStatus('<script>')).toBe(false);
  expect(isContactStatus(null)).toBe(false);
});
