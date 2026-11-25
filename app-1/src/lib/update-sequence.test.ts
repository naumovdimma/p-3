import { describe, expect, it } from 'vitest';
import { createLatestResponseGuard } from './update-sequence';

describe('createLatestResponseGuard', () => {
  it('accepts only the response of the latest save', () => {
    const guard = createLatestResponseGuard();
    const first = guard.next();
    const second = guard.next();

    expect(guard.isLatest(first)).toBe(false);
    expect(guard.isLatest(second)).toBe(true);
  });

  it('keeps accepting the last token until a newer save starts', () => {
    const guard = createLatestResponseGuard();
    const token = guard.next();

    expect(guard.isLatest(token)).toBe(true);
    expect(guard.isLatest(token)).toBe(true);
  });
});
