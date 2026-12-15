import { describe, expect, it } from 'vitest';

import { CONTACT_LIMITS, HONEYPOT_FIELD, isContactStatus, parseContactForm } from './contact';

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

it('isContactStatus', () => {
  expect(isContactStatus('da-gui')).toBe(true);
  expect(isContactStatus('<script>')).toBe(false);
  expect(isContactStatus(null)).toBe(false);
});
