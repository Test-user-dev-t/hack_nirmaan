import type { UpdateDraft } from "./update-draft";

const storeName = "updates";
let database: Promise<IDBDatabase> | undefined;

function openDrafts() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("nirman-field", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

export async function readDraft(key: string): Promise<UpdateDraft | undefined> {
  const db = await openDrafts();
  return new Promise((resolve, reject) => {
    const request = db.transaction(storeName).objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result as UpdateDraft | undefined);
    request.onerror = () => reject(request.error);
  });
}

export async function writeDraft(key: string, draft: UpdateDraft | null) {
  const db = await openDrafts();
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(storeName, "readwrite");
    const store = transaction.objectStore(storeName);
    if (draft) store.put(draft, key);
    else store.delete(key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
  });
}
