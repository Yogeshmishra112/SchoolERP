import { describe, expect, it } from 'vitest';
import { appName, cookieSuffix, groupFamilies, normalizeMobile, normalizeTemporaryPassword, TEMP_PASSWORD_LENGTH, temporaryPassword } from './parents.rules.js';

describe('normalizeMobile', () => {
  it('reads the common ways a number is written as the same 10 digits', () => {
    for (const v of ['9876543210', '+91 98765 43210', '91-9876543210', '09876543210', ' 98765-43210 ']) expect(normalizeMobile(v)).toBe('9876543210');
  });

  it('refuses what cannot be an Indian mobile number', () => {
    for (const v of [null, '', '12345', '5876543210', '0000000000', '9999999999', '98765432101234', 'abc']) expect(normalizeMobile(v)).toBeNull();
  });
});

describe('groupFamilies', () => {
  it('puts brothers and sisters with one number into one family and lists students without a number', () => {
    const { families, withoutMobile } = groupFamilies([
      { id: 'a', mobile: '9876543210' },
      { id: 'b', mobile: '+91 98765 43210' },
      { id: 'c', mobile: '9123456789' },
      { id: 'd', mobile: '' },
    ]);
    expect([...families.keys()].sort()).toEqual(['9123456789', '9876543210']);
    expect(families.get('9876543210')!.map((s) => s.id)).toEqual(['a', 'b']);
    expect(withoutMobile.map((s) => s.id)).toEqual(['d']);
  });
});

describe('temporary passwords', () => {
  it('are long enough and avoid look-alike characters', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const p = temporaryPassword();
      expect(p).toHaveLength(TEMP_PASSWORD_LENGTH);
      expect(p).toMatch(/^[A-HJKMNP-Z2-9]+$/);
      seen.add(p);
    }
    expect(seen.size).toBe(200);
  });

  it('ignore case, spaces and dashes when typed', () => {
    expect(normalizeTemporaryPassword('k7mp-4rqx')).toBe('K7MP4RQX');
    expect(normalizeTemporaryPassword('K7MP 4RQX')).toBe('K7MP4RQX');
  });
});

describe('cookieSuffix', () => {
  it('keeps only safe characters', () => {
    expect(cookieSuffix('KDCA-01')).toBe('kdca01');
    expect(cookieSuffix('***')).toBe('school');
  });
});

describe('appName', () => {
  it('uses the short name, else the initials of the school name', () => {
    expect(appName('KDCA', 'Kendriya Daksh Convent Academy')).toBe('KDCA');
    expect(appName('  ', 'Greenfield Public School')).toBe('GPS');
    expect(appName(null, 'School of the Arts and Sciences')).toBe('SAS');
  });
});
