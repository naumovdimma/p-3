import { afterEach, describe, expect, it, vi } from 'vitest';
import { filesApi } from './api';
import { resetBackendCheck } from './http-client';

describe('atomic contract upload API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetBackendCheck();
  });

  it('posts PDF, DOCX, target, and the idempotency fingerprint in one multipart request', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 'ok' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ request_id: 'ec346c27-19eb-4bbd-94f9-9df68cf9934e', files: [] }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await filesApi.uploadContractPair(
      { entityType: 'project', entityId: '42', projectId: '42' },
      [
        { blob: new Blob(['%PDF-test']), fileName: 'contract.pdf', mimeType: 'application/pdf' },
        { blob: new Blob(['PK\u0003\u0004']), fileName: 'contract.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
      ],
      'ec346c27-19eb-4bbd-94f9-9df68cf9934e',
      '{"contract":"unchanged"}',
    );

    const uploads = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(uploads).toHaveLength(1);
    expect(String(uploads[0][0])).toContain('/file/contract-pair');
    const body = uploads[0][1]?.body as FormData;
    expect(body.get('request_id')).toBe('ec346c27-19eb-4bbd-94f9-9df68cf9934e');
    expect(body.get('request_fingerprint')).toBe('{"contract":"unchanged"}');
    expect(body.get('entity_type')).toBe('project');
    expect(body.get('entity_id')).toBe('42');
    expect(body.get('project_id')).toBe('42');
    expect(body.get('pdf')).toBeInstanceOf(File);
    expect(body.get('docx')).toBeInstanceOf(File);
  });
});
