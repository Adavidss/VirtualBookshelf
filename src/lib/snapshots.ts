import type { Library } from "@/types";

/**
 * Automatic restore points, held in IndexedDB.
 *
 * This is a second copy in a *different* storage bucket, which covers the
 * failure modes that actually happen day to day: a corrupted localStorage
 * value, a write that failed on a full quota, a bad import, or an accidental
 * Reset. If localStorage loses the library, the newest snapshot brings it back.
 *
 * It is explicitly NOT protection against the phone's website data being
 * cleared. IndexedDB is script-writable storage like localStorage, so Safari
 * discards both together — "Clear History and Website Data" takes this with it,
 * and so does Safari's eviction of storage for sites you have not opened in a
 * while. Only a file written out to Files or iCloud survives that, which is why
 * the UI puts the export first and describes this as a restore point rather
 * than a backup.
 */

const DB_NAME = "vb-backups";
const STORE = "snapshots";
const DB_VERSION = 1;
const MAX_SNAPSHOTS = 12;

export interface Snapshot {
  id: number;
  savedAt: string;
  books: number;
  library: Library;
}

const supported = () => typeof indexedDB !== "undefined";

const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("IndexedDB blocked"));
  });

const tx = async <T,>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = run(transaction.objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
};

export const listSnapshots = async (): Promise<Snapshot[]> => {
  if (!supported()) return [];
  try {
    const all = await tx<Snapshot[]>("readonly", (store) => store.getAll() as IDBRequest<Snapshot[]>);
    return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
};

export const latestSnapshot = async (): Promise<Snapshot | null> => {
  const all = await listSnapshots();
  return all[0] ?? null;
};

export const deleteSnapshot = async (id: number) => {
  if (!supported()) return;
  try {
    await tx("readwrite", (store) => store.delete(id));
  } catch {
    // A restore point that will not delete is not worth interrupting anyone for.
  }
};

/** A new restore point is only kept once an hour; inside that, the newest is replaced. */
const MIN_GAP_MS = 60 * 60 * 1000;

/**
 * Writes a snapshot and prunes the oldest beyond MAX_SNAPSHOTS. Returns false
 * when storage is unavailable, so the caller can tell the user that automatic
 * restore points are not running rather than quietly implying they are.
 *
 * Within an hour of the previous snapshot this replaces it instead of adding
 * one. The newest restore point therefore always matches what is on screen,
 * while the history stays roughly hourly — without that, a session of shelving
 * books would push every older restore point out of a 12-deep list within
 * minutes, and a whole library is a big thing to store twelve copies of.
 */
export const saveSnapshot = async (library: Library): Promise<boolean> => {
  if (!supported()) return false;
  try {
    const all = await listSnapshots();
    const newest = all[0];
    if (newest && Date.now() - Date.parse(newest.savedAt) < MIN_GAP_MS) {
      await deleteSnapshot(newest.id);
    }

    const books = Object.keys(library.books).length;
    await tx("readwrite", (store) =>
      store.add({ savedAt: new Date().toISOString(), books, library } as Omit<Snapshot, "id">)
    );

    for (const stale of (await listSnapshots()).slice(MAX_SNAPSHOTS)) await deleteSnapshot(stale.id);
    return true;
  } catch {
    return false;
  }
};

export const clearSnapshots = async () => {
  if (!supported()) return;
  try {
    await tx("readwrite", (store) => store.clear());
  } catch {
    // Ignore.
  }
};

/**
 * Asks the browser not to evict this origin's storage. Chrome grants it for
 * installed apps; Safari currently ignores it. Harmless either way, and it is
 * the only lever a page has over eviction.
 */
export const requestPersistence = async () => {
  try {
    if (navigator.storage?.persist) return await navigator.storage.persist();
  } catch {
    // Not supported.
  }
  return false;
};
