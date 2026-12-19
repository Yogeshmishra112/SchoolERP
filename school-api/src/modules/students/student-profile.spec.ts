import { describe, expect, it } from 'vitest';
import { decodePhoto } from './student-profile.service.js';
import { mergeParents } from './students.service.js';

const png = (bytes: number) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(bytes - 4, 1)]).toString('base64')}`;

describe('decodePhoto', () => {
  it('accepts a real PNG', () => {
    const p = decodePhoto(png(100));
    expect(p.mime).toBe('image/png');
    expect(p.data.length).toBe(100);
  });

  it('refuses a file that only claims to be a JPG', () => {
    expect(() => decodePhoto(png(100).replace('image/png', 'image/jpeg'))).toThrow(/not a PNG or JPG/);
  });

  it('refuses more than 0.5 MB', () => {
    expect(() => decodePhoto(png(512 * 1024 + 1))).toThrow(/larger than 0.5 MB/);
  });

  it('accepts exactly 0.5 MB', () => {
    expect(decodePhoto(png(512 * 1024)).data.length).toBe(512 * 1024);
  });
});

describe('mergeParents', () => {
  const stored = { fatherAadhaar: '123412341234', fatherMobile: '9000000001', motherOccupation: 'Teacher' };

  it('keeps the stored Aadhaar when the masked value comes back', () => {
    expect(mergeParents(stored, { fatherAadhaar: 'XXXX-XXXX-1234', fatherMobile: '9000000002' })).toEqual({
      fatherAadhaar: '123412341234',
      fatherMobile: '9000000002',
      motherOccupation: 'Teacher',
    });
  });

  it('clears a key sent empty', () => {
    expect(mergeParents(stored, { motherOccupation: '' })).not.toHaveProperty('motherOccupation');
  });

  it('refuses an Aadhaar that is not 12 digits', () => {
    expect(() => mergeParents(stored, { motherAadhaar: '12345' })).toThrow(/12 digits/);
  });

  it('takes a new 12-digit Aadhaar', () => {
    expect(mergeParents(stored, { motherAadhaar: '999988887777' }).motherAadhaar).toBe('999988887777');
  });
});
