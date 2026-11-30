import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  signInWithPopup,
  signOut,
  GoogleAuthProvider,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocFromServer,
  deleteDoc,
  collection,
  getDocs,
  query,
  orderBy,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AppState, DatabaseFileInfo } from '../types';

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Initial connection test as recommended by skill
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline or connection pending:', error.message);
    }
  }
}
void testConnection();

// Active profile storage key for offline/local switching
const ACTIVE_PROFILE_KEY = 'oponavarra_active_profile_id';
export function getActiveProfileId(): string {
  if (auth.currentUser) return auth.currentUser.uid;
  try {
    return window.localStorage.getItem(ACTIVE_PROFILE_KEY) || 'usuario-1';
  } catch {
    return 'usuario-1';
  }
}

export function setActiveProfileId(profileId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
  } catch {
    // ignore
  }
}

export async function saveStateToCloud(state: AppState, overrideUserId?: string): Promise<boolean> {
  const targetId = overrideUserId || auth.currentUser?.uid || getActiveProfileId();
  if (!targetId) return false;
  const path = `users/${targetId}`;
  try {
    const userDocRef = doc(db, 'users', targetId);
    await setDoc(userDocRef, {
      userId: targetId,
      userName: state.userName,
      specialty: state.tribunal.specialty,
      stateJson: JSON.stringify(state),
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return false;
  }
}

export async function loadStateFromCloud(overrideUserId?: string): Promise<AppState | null> {
  const targetId = overrideUserId || auth.currentUser?.uid || getActiveProfileId();
  if (!targetId) return null;
  const path = `users/${targetId}`;
  try {
    const userDocRef = doc(db, 'users', targetId);
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      const data = snap.data();
      if (data?.stateJson) {
        return JSON.parse(data.stateJson) as AppState;
      }
    }
    return null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

// Base64 chunk storage for binary files (PDFs)
const CHUNK_SIZE = 350000; // ~350KB chars of base64 fits safely within 1MB doc limit

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function base64ToBlob(base64: string, mimeType: string = 'application/pdf'): Blob {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
}

export async function saveFileToCloudDatabase(
  fileId: string,
  file: Blob,
  fileName?: string,
  topicId?: string
): Promise<boolean> {
  const userId = auth.currentUser?.uid || getActiveProfileId();
  if (!userId) return false;

  const basePath = `users/${userId}/files/${fileId}`;
  try {
    const base64 = await blobToBase64(file);
    const totalChunks = Math.max(1, Math.ceil(base64.length / CHUNK_SIZE));

    // Save metadata document
    await setDoc(doc(db, 'users', userId, 'files', fileId), {
      id: fileId,
      name: fileName || fileId,
      size: file.size,
      type: file.type || 'application/pdf',
      totalChunks,
      topicId: topicId || null,
      uploadedAt: new Date().toISOString(),
      userId,
    });

    // Save individual chunks
    for (let i = 0; i < totalChunks; i++) {
      const chunkData = base64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
      const chunkPath = `users/${userId}/files/${fileId}/chunks/${i}`;
      await setDoc(doc(db, 'users', userId, 'files', fileId, 'chunks', String(i)), {
        index: i,
        data: chunkData,
        fileId,
      });
    }

    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, basePath);
    return false;
  }
}

export async function getFileFromCloudDatabase(fileId: string): Promise<Blob | null> {
  const userId = auth.currentUser?.uid || getActiveProfileId();
  if (!userId) return null;

  const basePath = `users/${userId}/files/${fileId}`;
  try {
    const metaSnap = await getDoc(doc(db, 'users', userId, 'files', fileId));
    if (!metaSnap.exists()) return null;
    const meta = metaSnap.data() as DatabaseFileInfo;

    const chunksRef = collection(db, 'users', userId, 'files', fileId, 'chunks');
    const q = query(chunksRef, orderBy('index', 'asc'));
    const chunkSnaps = await getDocs(q);

    if (chunkSnaps.empty) return null;

    let fullBase64 = '';
    chunkSnaps.forEach((docSnap) => {
      const chunkData = docSnap.data() as { data?: string };
      if (chunkData.data) {
        fullBase64 += chunkData.data;
      }
    });

    return base64ToBlob(fullBase64, meta.type || 'application/pdf');
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, basePath);
    return null;
  }
}

export async function deleteFileFromCloudDatabase(fileId: string): Promise<boolean> {
  const userId = auth.currentUser?.uid || getActiveProfileId();
  if (!userId) return false;

  const basePath = `users/${userId}/files/${fileId}`;
  try {
    // Delete chunks
    const chunksRef = collection(db, 'users', userId, 'files', fileId, 'chunks');
    const chunkSnaps = await getDocs(chunksRef);
    for (const snap of chunkSnaps.docs) {
      await deleteDoc(snap.ref);
    }
    // Delete file metadata
    await deleteDoc(doc(db, 'users', userId, 'files', fileId));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, basePath);
    return false;
  }
}

export async function listUserDatabaseFiles(): Promise<DatabaseFileInfo[]> {
  const userId = auth.currentUser?.uid || getActiveProfileId();
  if (!userId) return [];

  const path = `users/${userId}/files`;
  try {
    const filesRef = collection(db, 'users', userId, 'files');
    const snaps = await getDocs(filesRef);
    const results: DatabaseFileInfo[] = [];
    snaps.forEach((docSnap) => {
      results.push(docSnap.data() as DatabaseFileInfo);
    });
    return results.sort((a, b) => (b.uploadedAt || '').localeCompare(a.uploadedAt || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

// Google Auth helpers
export async function signInWithGoogleAccount(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.addScope('https://www.googleapis.com/auth/drive.readonly');
  provider.addScope('https://www.googleapis.com/auth/drive.file');
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return result.user;
}

export async function signOutCurrentUser(): Promise<void> {
  await signOut(auth);
}

export function onAuthUserChanged(callback: (user: User | null) => void) {
  return onAuthStateChanged(auth, callback);
}

// JSON file export/import
export function exportStateAsJson(state: AppState) {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  downloadAnchor.setAttribute('download', `oponavarra_backup_${state.tribunal.specialty}_${new Date().toISOString().slice(0, 10)}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

export function importStateFromJsonFile(file: File): Promise<AppState> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target?.result ?? '{}')) as AppState;
        if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.topics)) {
          throw new Error('El archivo JSON no tiene un formato válido de OpoNavarra Studio.');
        }
        resolve(parsed);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsText(file);
  });
}
