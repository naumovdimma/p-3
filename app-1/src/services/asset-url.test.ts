import { describe, expect, it } from 'vitest';
import { resolveBackendAssetUrl } from './asset-url';

describe('resolveBackendAssetUrl', () => {
  it('resolves relative backend paths and preserves usable URLs', () => {
    expect(resolveBackendAssetUrl('/uploads/chat/file.pdf')).toMatch(/^https?:\/\/[^/]+\/uploads\/chat\/file\.pdf$/);
    expect(resolveBackendAssetUrl('https://files.example.test/file.pdf')).toBe('https://files.example.test/file.pdf');
    expect(resolveBackendAssetUrl('blob:http://localhost/file')).toBe('blob:http://localhost/file');
  });
});
