import { useEffect, useState, useCallback } from 'react';
import { filesApi } from '@/services/api';

export interface ProjectFile {
  id: number | string;
  project_id?: number | string;
  task_id?: number | string | null;
  entity_type?: string;
  entity_id?: number | string;
  category?: string;
  original_name: string;
  path: string;
  mime_type?: string;
  size?: number;
  created_at?: string;
}

// Simple in-memory cache + listeners to avoid N requests when many FileAttachmentRows mount.
type CacheEntry = { files: ProjectFile[]; ts: number; loading: boolean };
const cache = new Map<string, CacheEntry>();
const listeners = new Map<string, Set<(files: ProjectFile[]) => void>>();
const TTL_MS = 15_000;

function notify(projectId: string, files: ProjectFile[]) {
  listeners.get(projectId)?.forEach((cb) => cb(files));
}

async function loadFiles(projectId: string, force = false): Promise<ProjectFile[]> {
  const entry = cache.get(projectId);
  if (!force && entry && !entry.loading && Date.now() - entry.ts < TTL_MS) {
    return entry.files;
  }
  if (entry?.loading) {
    // Wait briefly for in-flight load
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(cache.get(projectId)?.files ?? []), 1500);
      const unsub = subscribe(projectId, (files) => {
        clearTimeout(t);
        unsub();
        resolve(files);
      });
    });
  }
  cache.set(projectId, { files: entry?.files ?? [], ts: 0, loading: true });
  try {
    const data = (await filesApi.getByProject(projectId)) as ProjectFile[];
    cache.set(projectId, { files: data ?? [], ts: Date.now(), loading: false });
    notify(projectId, data ?? []);
    return data ?? [];
  } catch {
    cache.set(projectId, { files: entry?.files ?? [], ts: Date.now(), loading: false });
    return entry?.files ?? [];
  }
}

function subscribe(projectId: string, cb: (files: ProjectFile[]) => void) {
  if (!listeners.has(projectId)) listeners.set(projectId, new Set());
  listeners.get(projectId)!.add(cb);
  return () => listeners.get(projectId)?.delete(cb);
}

export function useProjectFiles(projectId?: string) {
  const [files, setFiles] = useState<ProjectFile[]>(
    projectId ? cache.get(projectId)?.files ?? [] : []
  );

  const refresh = useCallback(
    (force = true) => {
      if (!projectId) return;
      loadFiles(projectId, force).then(setFiles);
    },
    [projectId]
  );

  useEffect(() => {
    if (!projectId) return;
    const unsub = subscribe(projectId, setFiles);
    loadFiles(projectId).then(setFiles);
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (!detail || String(detail.projectId) === String(projectId)) {
        loadFiles(projectId, true).then(setFiles);
      }
    };
    window.addEventListener('project-files-changed', handler as EventListener);
    return () => {
      unsub();
      window.removeEventListener('project-files-changed', handler as EventListener);
    };
  }, [projectId]);

  return { files, refresh };
}

export function getExtFromName(name: string): string | undefined {
  const parts = name.split('.');
  if (parts.length < 2) return undefined;
  return parts[parts.length - 1].toLowerCase();
}
