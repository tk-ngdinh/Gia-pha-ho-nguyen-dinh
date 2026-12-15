import { describe, expect, it } from 'vitest';

import { validatePersonCsv } from '../../src/lib/person-csv';
import { seedPersonsCsv } from './persons';

describe('seed phả hệ hư cấu', () => {
  const r = validatePersonCsv(seedPersonsCsv());
  const by = new Map(r.persons.map((p) => [p.code, p]));

  it('hợp lệ, không lỗi, không cảnh báo', () => {
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('đủ các trường hợp SPEC M2 yêu cầu', () => {
    expect(r.persons.length).toBeGreaterThanOrEqual(40);
    expect(new Set(r.persons.map((p) => p.values.generation)).size).toBe(6);
    // Một người hai vợ
    const wivesOf = r.marriages.filter((m) => m.personACode === '1.1.1');
    expect(wivesOf.map((m) => m.marriageOrder)).toEqual([1, 2]);
    // Con nuôi
    expect(r.persons.some((p) => p.values.fatherRelation === 'adopted')).toBe(true);
    // Thiếu năm sinh
    expect(by.get('1.2')!.values.birthDateSolar).toBeNull();
    // Chưa rõ còn sống
    expect(r.persons.some((p) => p.values.isLiving === null)).toBe(true);
    // Mất trong tháng nhuận, giỗ theo tháng thường
    expect(by.get('1.1.1')!.values).toMatchObject({ deathLunarLeap: true, memorialLunarMonth: 7 });
    // Dâu ngoài dòng họ
    expect(by.get('1.1.1.v2')!.values.isInFamilyLine).toBe(false);
  });
});
