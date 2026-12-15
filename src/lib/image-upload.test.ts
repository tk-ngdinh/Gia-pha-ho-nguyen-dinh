import { describe, expect, it } from 'vitest';

import { checkImage, MAX_IMAGE_BYTES, readImageField, sniffImageType } from './image-upload';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const WEBP = new TextEncoder().encode('RIFF$\u0000\u0000\u0000WEBPVP8 ');
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
const GIF = new TextEncoder().encode('GIF89a......');
const HTML = new TextEncoder().encode('<!doctype html><script>alert(1)</script>');

describe('sniffImageType (magic bytes)', () => {
  it('nhận JPEG, PNG, WebP', () => {
    expect(sniffImageType(JPEG)).toBe('image/jpeg');
    expect(sniffImageType(PNG)).toBe('image/png');
    expect(sniffImageType(WEBP)).toBe('image/webp');
  });
  it('không nhận SVG, GIF, HTML, RIFF không phải WEBP, tệp cụt', () => {
    expect(sniffImageType(SVG)).toBeNull();
    expect(sniffImageType(GIF)).toBeNull();
    expect(sniffImageType(HTML)).toBeNull();
    expect(sniffImageType(new TextEncoder().encode('RIFF\0\0\0\0WAVEfmt '))).toBeNull();
    expect(sniffImageType(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });
});

describe('checkImage: MIME khai báo + magic bytes phải khớp', () => {
  it('khớp → ok, Content-Type theo magic bytes', () => {
    expect(checkImage('image/jpeg', JPEG)).toEqual({
      ok: true,
      contentType: 'image/jpeg',
      ext: 'jpg',
    });
    expect(checkImage('image/jpg', JPEG)).toMatchObject({ ok: true, contentType: 'image/jpeg' });
    expect(checkImage('image/png', PNG)).toMatchObject({ ok: true, ext: 'png' });
    expect(checkImage('image/webp', WEBP)).toMatchObject({ ok: true, ext: 'webp' });
  });
  it('SVG bị từ chối dù khai báo gì', () => {
    expect(checkImage('image/svg+xml', SVG).ok).toBe(false);
    expect(checkImage('image/png', SVG).ok).toBe(false);
  });
  it('khai báo PNG nhưng nội dung JPEG → từ chối', () => {
    expect(checkImage('image/png', JPEG)).toMatchObject({ ok: false });
  });
  it('khai báo JPEG nhưng nội dung HTML → từ chối', () => {
    expect(checkImage('image/jpeg', HTML)).toMatchObject({ ok: false });
  });
  it('GIF, tệp rỗng, khai báo trống → từ chối', () => {
    expect(checkImage('image/gif', GIF).ok).toBe(false);
    expect(checkImage('image/jpeg', new Uint8Array()).ok).toBe(false);
    expect(checkImage('', JPEG).ok).toBe(false);
  });
  it('quá 10 MB → từ chối', () => {
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(JPEG);
    expect(checkImage('image/jpeg', big)).toMatchObject({
      ok: false,
      message: expect.stringContaining('10 MB'),
    });
  });
});

describe('readImageField', () => {
  it('đọc File trong FormData', async () => {
    const form = new FormData();
    form.set('anh', new File([JPEG], 'a.jpg', { type: 'image/jpeg' }));
    expect(await readImageField(form, 'anh')).toMatchObject({
      ok: true,
      contentType: 'image/jpeg',
    });
    form.set('anh', new File([SVG], 'a.png', { type: 'image/png' }));
    expect(await readImageField(form, 'anh')).toMatchObject({ ok: false });
    expect(await readImageField(new FormData(), 'anh')).toMatchObject({ ok: false });
  });
});
