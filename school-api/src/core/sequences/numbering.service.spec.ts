import { describe, expect, it } from 'vitest';
import { detectPattern, expandPrefix, NUMBERING_DEFAULTS, renderNumber, sequenceKey } from './numbering.service.js';

describe('numbering', () => {
  it('keeps the old formats and sequence keys by default', () => {
    expect(renderNumber(NUMBERING_DEFAULTS.admission, 7, '2026-2027')).toBe('ADM/2026/0007');
    expect(renderNumber(NUMBERING_DEFAULTS.receipt, 65, '2026-2027')).toBe('R/2627/00065');
    expect(sequenceKey('admission', NUMBERING_DEFAULTS.admission, '2026-2027')).toBe('admission');
    expect(sequenceKey('receipt', NUMBERING_DEFAULTS.receipt, '2026-2027')).toBe('receipt:2026-2027');
  });

  it('expands session tokens', () => {
    expect(expandPrefix('{YYYY}/{YY}/{SS}-', '2026-2027')).toBe('2026/26/2627-');
    expect(expandPrefix('KDCA', '2026-2027')).toBe('KDCA');
  });

  it('renders without padding when digits is 0', () => {
    expect(renderNumber({ mode: 'auto', prefix: '', digits: 0, perSession: false }, 669, '2026-2027')).toBe('669');
    expect(renderNumber({ mode: 'auto', prefix: 'KDCA', digits: 0, perSession: false }, 1118, '2026-2027')).toBe('KDCA1118');
  });

  it('detects the commonest pattern and continues after the highest number', () => {
    expect(detectPattern(['KDCA1117', 'KDCA998', 'KDCA1005', 'OLD-7'])).toEqual({ prefix: 'KDCA', next: 1118, digits: 0, count: 3, example: 'KDCA1117' });
    expect(detectPattern(['669', '12', '700'])).toMatchObject({ prefix: '', next: 701, digits: 0 });
    expect(detectPattern(['ADM/2026/0009', 'ADM/2026/0010'])).toMatchObject({ prefix: 'ADM/2026/', next: 11, digits: 4 });
    expect(detectPattern(['no digits', ''])).toBeNull();
  });
});
