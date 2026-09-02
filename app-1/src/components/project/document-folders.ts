export interface DocumentFolder {
  id: string;
  name: string;
}

export interface DocumentFolderState {
  folders: DocumentFolder[];
  assignments: Record<string, string>;
}

export function getFoldersStorageKey(projectId: string) {
  return `project-document-folders:${projectId}`;
}

export function readDocumentFolderState(projectId: string): DocumentFolderState {
  try {
    const raw = localStorage.getItem(getFoldersStorageKey(projectId));
    if (!raw) return { folders: [], assignments: {} };
    const parsed = JSON.parse(raw) as Partial<DocumentFolderState>;
    return {
      folders: Array.isArray(parsed.folders) ? parsed.folders.filter((folder) => folder?.id && folder?.name) : [],
      assignments: parsed.assignments && typeof parsed.assignments === 'object' ? parsed.assignments : {},
    };
  } catch {
    return { folders: [], assignments: {} };
  }
}

export function writeDocumentFolderState(projectId: string, state: DocumentFolderState) {
  localStorage.setItem(getFoldersStorageKey(projectId), JSON.stringify(state));
}
