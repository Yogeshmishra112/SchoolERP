import { describe, expect, it } from 'vitest';
import { dedupe, e164, isPrivateAddress, personalize, pool, sign, smsParts, sniffFile, webhookHostProblem, webhookUrlProblem } from './communication.rules.js';

describe('personalize', () => {
  it('fills known placeholders and leaves unknown ones', () => {
    expect(personalize('Dear {father}, {name} of {class} was absent. {x}', { father: 'Mr Rao', name: 'Asha', class: '8th A' })).toBe('Dear Mr Rao, Asha of 8th A was absent. {x}');
    expect(personalize('Hi {name}', { name: null })).toBe('Hi ');
  });
});

describe('smsParts', () => {
  it('counts plain text in 160/153 parts', () => {
    expect(smsParts('a'.repeat(160))).toEqual({ unicode: false, length: 160, parts: 1 });
    expect(smsParts('a'.repeat(161)).parts).toBe(2);
    expect(smsParts('€').length).toBe(2);
  });
  it('counts Hindi in 70/67 parts', () => {
    const r = smsParts('नमस्ते'.repeat(12));
    expect(r.unicode).toBe(true);
    expect(r.parts).toBe(2);
  });
});

describe('webhookUrlProblem', () => {
  it('wants https, allows local http while developing', () => {
    expect(webhookUrlProblem('https://sms.example.com/send', true)).toBeNull();
    expect(webhookUrlProblem('http://sms.example.com/send', false)).toMatch(/https/);
    expect(webhookUrlProblem('http://localhost:4000/hook', false)).toBeNull();
    expect(webhookUrlProblem('http://localhost:4000/hook', true)).toMatch(/https/);
    expect(webhookUrlProblem('https://u:p@x.com', false)).toMatch(/password/);
    expect(webhookUrlProblem('nope', false)).toMatch(/full URL/);
  });
});

describe('helpers', () => {
  it('signs, formats and dedupes', () => {
    expect(sign('k', '{}')).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(e164('98765 43210')).toBe('+919876543210');
    expect(dedupe([{ mobile: '1', body: 'a' }, { mobile: '1', body: 'a' }, { mobile: '1', body: 'b' }])).toHaveLength(2);
  });
  it('pools with a limit and keeps order', async () => {
    let live = 0;
    let max = 0;
    const out = await pool([5, 1, 3, 2], 2, async (n) => {
      live++;
      max = Math.max(max, live);
      await new Promise((r) => setTimeout(r, n));
      live--;
      return n * 2;
    });
    expect(out).toEqual([10, 2, 6, 4]);
    expect(max).toBe(2);
  });
  it('sniffs files by content', () => {
    expect(sniffFile(Buffer.from('%PDF-1.7'))).toBe('application/pdf');
    expect(sniffFile(Buffer.from([0x89, 0x50, 0x4e, 0x47]))).toBe('image/png');
    expect(sniffFile(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffFile(Buffer.from('MZ'))).toBeNull();
  });
});

describe('isPrivateAddress', () => {
  it('flags local, private, link-local and metadata addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', 'not-an-ip'])
      expect(isPrivateAddress(ip), ip).toBe(true);
  });
  it('lets public addresses through', () => {
    for (const ip of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '::ffff:1.1.1.1']) expect(isPrivateAddress(ip), ip).toBe(false);
  });
});

describe('webhookHostProblem', () => {
  const dns = (map: Record<string, string[]>) => async (h: string) => {
    if (!map[h]) throw new Error('ENOTFOUND');
    return map[h];
  };
  it('does nothing outside production', async () => {
    expect(await webhookHostProblem('https://169.254.169.254/x', false)).toBeNull();
  });
  it('refuses a gateway that is or resolves to a private address', async () => {
    expect(await webhookHostProblem('https://169.254.169.254/latest', true)).toMatch(/public/);
    expect(await webhookHostProblem('https://[::1]/hook', true)).toMatch(/public/);
    expect(await webhookHostProblem('https://internal.example/hook', true, dns({ 'internal.example': ['10.0.0.8'] }))).toMatch(/public/);
    expect(await webhookHostProblem('https://mixed.example/hook', true, dns({ 'mixed.example': ['8.8.8.8', '192.168.0.2'] }))).toMatch(/public/);
  });
  it('accepts a public gateway and explains an unknown host', async () => {
    expect(await webhookHostProblem('https://sms.example.com/send', true, dns({ 'sms.example.com': ['93.184.216.34'] }))).toBeNull();
    expect(await webhookHostProblem('https://nowhere.example/send', true, dns({}))).toMatch(/Could not find/);
  });
});
