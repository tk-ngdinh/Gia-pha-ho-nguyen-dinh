import { describe, expect, it } from 'vitest';

import type { persons } from '~/db/schema';

import {
  livingStatus,
  publicBirthDate,
  shouldGrayscale,
  shouldUseDefaultAvatar,
  toPublicPerson,
} from './person-display';

type Person = typeof persons.$inferSelect;
const base: Person = {
  id: 'p1',
  fullName: 'Nguyễn Mẫu An',
  tabooName: null,
  courtesyName: null,
  gender: 'male',
  generation: 5,
  branch: null,
  fatherId: null,
  motherId: null,
  fatherRelation: 'biological',
  motherRelation: 'biological',
  birthDateSolar: '1945-06-15',
  deathDateSolar: null,
  birthDateLunar: '1945-05-06',
  birthLunarLeap: false,
  deathDateLunar: null,
  deathLunarLeap: false,
  memorialLunarMonth: null,
  memorialLunarDay: null,
  isLiving: true,
  burialPlace: null,
  biography: null,
  photoKey: 'persons/p1.webp',
  birthOrder: 1,
  isInFamilyLine: true,
  showContact: false,
  phone: '0900000000',
  address: 'Địa chỉ mẫu',
  internalNote: 'ghi chú nội bộ',
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

describe('person-display', () => {
  it('trạng thái còn sống: null = chưa rõ', () => {
    expect(livingStatus(null)).toBe('unknown');
    expect(livingStatus(false)).toBe('deceased');
  });

  it('chỉ tô đen trắng người đã mất; chưa rõ dùng ảnh mặc định', () => {
    expect(shouldGrayscale(false)).toBe(true);
    expect(shouldGrayscale(null)).toBe(false);
    expect(shouldUseDefaultAvatar({ photoKey: 'x', isLiving: null })).toBe(true);
    expect(shouldUseDefaultAvatar({ photoKey: 'x', isLiving: false })).toBe(false);
  });

  it('người còn sống: chỉ năm sinh, ẩn liên lạc và ghi chú nội bộ', () => {
    const p = toPublicPerson(base);
    expect(p.birthDateSolar).toBe('1945');
    expect(p.birthDateLunar).toBeNull();
    expect(p.phone).toBeNull();
    expect(p.address).toBeNull();
    expect('internalNote' in p).toBe(false);
  });

  it('show_contact = true: hiện ngày sinh đầy đủ nhưng KHÔNG hiện liên lạc cho khách', () => {
    const p = toPublicPerson({ ...base, showContact: true });
    expect(p.birthDateSolar).toBe('1945-06-15');
    expect(p.phone).toBeNull();
    expect(p.address).toBeNull();
    expect('internalNote' in p).toBe(false);
  });

  it('người đã đăng nhập: thấy liên lạc, vẫn KHÔNG thấy ghi chú nội bộ', () => {
    const p = toPublicPerson(base, { viewerLoggedIn: true });
    expect(p.phone).toBe('0900000000');
    expect(p.address).toBe('Địa chỉ mẫu');
    expect('internalNote' in p).toBe(false);
  });

  it('người đã mất / chưa rõ: hiện ngày sinh đầy đủ', () => {
    expect(publicBirthDate({ ...base, isLiving: false })).toBe('1945-06-15');
    expect(publicBirthDate({ ...base, isLiving: null })).toBe('1945-06-15');
  });
});
