import {describe, expect, it} from 'vitest';

import {errorMessage} from '@/lib/errors';

describe('errorMessage', () => {
  it('reads strings, errors and error-like objects', () => {
    expect(errorMessage(' bad ')).toBe('bad');
    expect(errorMessage(new Error('boom'))).toBe('boom');
    expect(errorMessage({message: 'from message'})).toBe('from message');
    expect(errorMessage({error: 'invalid_token'})).toBe('invalid_token');
    expect(errorMessage(42)).toBe('42');
  });

  it('falls back when nothing readable is there', () => {
    expect(errorMessage(new Error())).toBe('Unknown error');
    expect(errorMessage({code: 1}, 'fallback')).toBe('fallback');
    expect(errorMessage(null, 'fallback')).toBe('fallback');
  });
});
