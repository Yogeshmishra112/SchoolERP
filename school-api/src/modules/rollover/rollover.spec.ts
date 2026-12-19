import { describe, expect, it } from 'vitest';
import { monthsOf, nextClassOf, placementFor, shiftMonth } from './rollover.service.js';

const defaults = { failed: 'repeat', compartment: 'wait', pending: 'wait' } as const;

describe('placementFor', () => {
  it('promotes a pass, and a student with no weighted exams', () => {
    expect(placementFor('Pass', defaults, true)).toBe('promote');
    expect(placementFor('NotSet', defaults, true)).toBe('promote');
  });
  it('passes the last class out', () => {
    expect(placementFor('Pass', defaults, false)).toBe('passOut');
  });
  it('keeps a failed student in the class, or leaves them to decide', () => {
    expect(placementFor('Fail', defaults, true)).toBe('repeat');
    expect(placementFor('Fail', { ...defaults, failed: 'wait' }, true)).toBe('waitFailed');
    expect(placementFor('Fail', defaults, false)).toBe('repeat');
  });
  it('holds compartment and pending unless told to promote', () => {
    expect(placementFor('Compartment', defaults, true)).toBe('waitCompartment');
    expect(placementFor('Compartment', { ...defaults, compartment: 'promote' }, true)).toBe('promote');
    expect(placementFor('Pending', defaults, true)).toBe('waitPending');
    expect(placementFor('Pending', { ...defaults, pending: 'promote' }, true)).toBe('promote');
  });
});

describe('session months', () => {
  it('moves months forward by years', () => {
    expect(shiftMonth('2026-11', 1)).toBe('2027-11');
  });
  it('lists April to March', () => {
    const m = monthsOf('2027-04-01', '2028-03-31');
    expect(m).toHaveLength(12);
    expect([m[0], m[9], m[11]]).toEqual(['2027-04', '2028-01', '2028-03']);
  });
});

describe('nextClassOf', () => {
  const cls = [
    { id: '9', name: '9th', stream: 'ALL' },
    { id: '10', name: '10th', stream: 'ALL' },
    { id: '11s', name: '11th', stream: 'Science' },
    { id: '11c', name: '11th', stream: 'Commerce' },
    { id: '12s', name: '12th', stream: 'Science' },
    { id: '12c', name: '12th', stream: 'Commerce' },
  ];
  it('goes to the next grade', () => {
    expect(nextClassOf(cls, 0)).toMatchObject({ id: '10' });
  });
  it('keeps the stream, never moving sideways to another stream of the same grade', () => {
    expect(nextClassOf(cls, 2)).toMatchObject({ id: '12s' });
    expect(nextClassOf(cls, 3)).toMatchObject({ id: '12c' });
  });
  it('asks for a stream when the next grade has several', () => {
    expect(nextClassOf(cls, 1)).toBe('choose');
  });
  it('takes the only class of the next grade whatever its stream', () => {
    expect(nextClassOf([cls[1]!, cls[2]!], 0)).toMatchObject({ id: '11s' });
  });
  it('ends after the last grade', () => {
    expect(nextClassOf(cls, 4)).toBeNull();
  });
});
