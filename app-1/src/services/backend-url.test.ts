import { describe, expect, it } from 'vitest';
import { getBackendApiBaseUrl } from './backend-url';

describe('backend URL helpers', () => {
  it('keeps API requests on the same-origin /api path', () => {
    expect(getBackendApiBaseUrl()).toBe('/api');
  });
});
