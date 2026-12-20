import { JwtService } from '@nestjs/jwt';
import { describe, expect, it } from 'vitest';
import { TokenService } from './token.service.js';

const jwt = new JwtService({
  secret: 'x'.repeat(48),
  signOptions: { algorithm: 'HS256', expiresIn: 60, issuer: 'school-api', audience: 'school-ui' },
  verifyOptions: { algorithms: ['HS256'], issuer: 'school-api', audience: 'school-ui' },
});
const tokens = new TokenService(jwt);

describe('TokenService', () => {
  it('keeps parent and staff tokens apart', () => {
    const parent = tokens.signParent({ sub: 'p1', tid: 's1' }).accessToken;
    const staff = tokens.sign({ sub: 'u1', tid: 's1' }).accessToken;
    expect(tokens.verifyParent(parent)).toMatchObject({ sub: 'p1', tid: 's1', typ: 'parent' });
    expect(tokens.verify(staff)).toMatchObject({ sub: 'u1', typ: 'access' });
    // A parent token never opens a staff route, nor a staff token a parent route.
    expect(() => tokens.verify(parent)).toThrow();
    expect(() => tokens.verifyParent(staff)).toThrow();
  });
});
