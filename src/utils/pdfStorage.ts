import {
  saveFileToCloudDatabase,
  getFileFromCloudDatabase,
  deleteFileFromCloudDatabase,
} from './cloudSync';

const DB_NAME = 'oponavarra_pdfs_db';
const STORE_NAME = 'pdf_blobs';
const DB_VERSION = 1;

const memoryFallback = new Map<string, Blob>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePdfBlob(
  key: string,
  file: Blob,
  fileName?: string,
  topicId?: string
): Promise<void> {
  memoryFallback.set(key, file);

  // 1. Save to local IndexedDB for instant offline capability and low latency
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(file, key);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  // 2. Persist to Firestore database in chunks under the user's isolated account
  try {
    await saveFileToCloudDatabase(key, file, fileName, topicId);
  } catch (cloudErr) {
    // If not currently logged into cloud or offline, file remains in local IndexedDB
    console.warn('Could not sync file to Firestore immediately (local copy preserved):', cloudErr);
  }
}

export async function getPdfBlob(key: string): Promise<Blob | null> {
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) ?? null;
  }

  // 1. Check local IndexedDB
  const db = await openDb();
  let localResult: Blob | null = null;
  if (db) {
    localResult = await new Promise<Blob | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const result = req.result instanceof Blob ? req.result : null;
          if (result) memoryFallback.set(key, result);
          db.close();
          resolve(result);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
  }

  if (localResult) {
    return localResult;
  }

  // 2. If not found locally (e.g., accessed from another device/browser), retrieve from Cloud Firestore
  try {
    const cloudBlob = await getFileFromCloudDatabase(key);
    if (cloudBlob) {
      memoryFallback.set(key, cloudBlob);
      // Cache in local IndexedDB for subsequent immediate loads
      const cacheDb = await openDb();
      if (cacheDb) {
        try {
          const tx = cacheDb.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(cloudBlob, key);
          tx.oncomplete = () => cacheDb.close();
          tx.onerror = () => cacheDb.close();
        } catch {
          cacheDb.close();
        }
      }
      return cloudBlob;
    }
  } catch (err) {
    console.warn('Could not fetch file from Firestore:', err);
  }

  return null;
}

export async function deletePdfBlob(key: string): Promise<void> {
  memoryFallback.delete(key);

  // 1. Delete from IndexedDB
  const db = await openDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  // 2. Delete from Firestore database
  try {
    await deleteFileFromCloudDatabase(key);
  } catch (err) {
    console.warn('Could not delete file from Firestore:', err);
  }
}
