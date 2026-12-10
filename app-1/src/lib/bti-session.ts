import type { AgentDraft } from "./bti-agent";

export type SavedSheet = { jobId?: string; result?: AgentDraft; before?: AgentDraft; failed?: boolean };
export type BtiSession = { file: File; page: number; sheets: Record<number, SavedSheet> };

const STORE = "drafts";
let connection: Promise<IDBDatabase> | undefined;

function database() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("p3-bti-workspace", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = undefined; };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function readBtiSession(userId: number): Promise<BtiSession | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE).objectStore(STORE).get(userId);
    request.onsuccess = () => resolve(request.result as BtiSession | undefined);
    request.onerror = () => reject(request.error);
  });
}

export async function saveBtiSession(userId: number, session: BtiSession): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    transaction.objectStore(STORE).put(session, userId);
  });
}
