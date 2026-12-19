import { BadRequestException, HttpException, NotFoundException, PayloadTooLargeException } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { describe, expect, it, vi } from 'vitest';
import { AllExceptionsFilter } from './all-exceptions.filter.js';
import { RuleViolation } from './app-error.js';

vi.mock('../../core/health/alerts.js', () => ({ sendErrorAlert: vi.fn() }));

function run(exception: unknown) {
  const json = vi.fn();
  const status = vi.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({ getRequest: () => ({ method: 'POST', originalUrl: '/api/v1/x?y=1' }), getResponse: () => ({ status }) }),
  };
  new AllExceptionsFilter().catch(exception, host as never);
  return { code: (status.mock.calls[0] as unknown[])[0], body: json.mock.calls[0]![0] as { code: string; message: string; details: unknown[]; path: string } };
}

describe('AllExceptionsFilter', () => {
  it('keeps business-rule errors as they are', () => {
    const { code, body } = run(RuleViolation('Fees are due'));
    expect(code).toBe(422);
    expect(body).toMatchObject({ code: 'BUSINESS_RULE', message: 'Fees are due', path: '/api/v1/x' });
  });

  it('explains a body that is not JSON without the parser internals', () => {
    const { code, body } = run(new BadRequestException("Expected property name or '}' in JSON at position 1"));
    expect(code).toBe(400);
    expect(body).toMatchObject({ code: 'BAD_REQUEST', message: 'The request could not be read (invalid JSON).', details: [] });
  });

  it('says a too-large body plainly', () => {
    const { code, body } = run(new PayloadTooLargeException('request entity too large'));
    expect(code).toBe(413);
    expect(body.message).toMatch(/too large/);
    expect(body.message).not.toMatch(/entity/);
  });

  it('maps other HTTP errors and validation failures', () => {
    expect(run(new NotFoundException('Student not found')).body).toMatchObject({ code: 'NOT_FOUND', message: 'Student not found' });
    expect(run(new BadRequestException(['name is required'])).body).toMatchObject({ code: 'VALIDATION_FAILED', details: ['name is required'] });
    expect(run(new HttpException('slow down', 429)).code).toBe(429);
  });

  it('turns database errors into safe messages, never SQL', () => {
    const dup = new QueryFailedError('INSERT ...', [], Object.assign(new Error('dup'), { code: '23505' }));
    expect(run(dup)).toMatchObject({ code: 409, body: { code: 'CONFLICT' } });
    const other = run(new QueryFailedError('SELECT secret FROM t', [], new Error('boom')));
    expect(other.code).toBe(500);
    expect(JSON.stringify(other.body)).not.toMatch(/SELECT|secret|boom/);
  });

  it('hides unexpected errors behind a generic 500', () => {
    const { code, body } = run(new TypeError("Cannot read properties of undefined (reading 'id')"));
    expect(code).toBe(500);
    expect(body).toMatchObject({ code: 'INTERNAL', message: 'Something went wrong. Try again.' });
  });
});
