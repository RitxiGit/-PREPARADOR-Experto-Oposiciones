import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import type {
  AppState,
  BlankSheetSession,
  NormativaItem,
  TopicItem,
  TribunalConfig,
} from '../types';

const knownWorkspaces = new Set<string>();
const knownTopicsByUser = new Map<string, Set<string>>();

export async function signInWithGooglePopup(): Promise<User> {
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeId(raw: string, fallback: string): string {
  const cleaned = (raw || fallback).replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  return cleaned.length > 0 ? cleaned : fallback;
}

function clampInt(val: unknown, fallback: number, min: number, max: number): number {
  const num = typeof val === 'number' && Number.isFinite(val) ? Math.round(val) : fallback;
  return Math.max(min, Math.min(max, num));
}

function clampNonEmptyStr(val: unknown, maxLen: number, fallback: string): string {
  const s = typeof val === 'string' && val.trim().length > 0 ? val : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function sanitizeEditorFontSize(
  val: unknown
): '16px' | '18px' | '21px' | '24px' | undefined {
  return val === '16px' || val === '18px' || val === '21px' || val === '24px'
    ? val
    : undefined;
}

function stripUndefinedDeep<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (input && typeof input === 'object') {
    const proto = Object.getPrototypeOf(input);
    // Preserve non-plain objects such as Firestore FieldValue (serverTimestamp()), Date, Timestamp
    if (proto !== Object.prototype && proto !== null) {
      return input;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return input;
}

function serializeTribunal(t: TribunalConfig): Record<string, unknown> {
  const safe: Record<string, unknown> = {
    specialty: 'geografia-historia',
    totalTopics: clampInt(t.totalTopics, 72, 1, 200),
    ballsDrawn: t.ballsDrawn === 3 || t.ballsDrawn === 4 || t.ballsDrawn === 5 ? t.ballsDrawn : 5,
    targetTopics: clampInt(t.targetTopics, 28, 1, 200),
    daysUntilExam: clampInt(t.daysUntilExam, 180, 7, 1095),
    weeklyStudyHours: clampInt(t.weeklyStudyHours, 20, 1, 80),
    examTargetDate: t.examTargetDate ? clampStr(t.examTargetDate, 32) : null,
    uploadedGuideName: t.uploadedGuideName ? clampStr(t.uploadedGuideName, 300) : null,
    uploadedGuideSize: t.uploadedGuideSize ? clampStr(t.uploadedGuideSize, 40) : null,
    extractedEpigraphs: (t.extractedEpigraphs ?? [])
      .slice(0, 50)
      .map((ep) => clampStr(ep, 300)),
    extractedTopicsCount:
      typeof t.extractedTopicsCount === 'number' && Number.isFinite(t.extractedTopicsCount)
        ? clampInt(t.extractedTopicsCount, 0, 0, 250)
        : null,
  };
  return safe;
}

function serializeNormativaList(list: NormativaItem[]): Record<string, unknown>[] {
  return (list ?? []).slice(0, 35).map((item) =>
    stripUndefinedDeep({
      id: clampStr(item.id, 128),
      code: clampStr(item.code, 120),
      title: clampStr(item.title, 250),
      description: clampStr(item.description, 800),
      quote: clampStr(item.quote, 1200),
      verified: Boolean(item.verified),
      isUploaded: Boolean(item.isUploaded),
      fileId: item.fileId ? clampStr(item.fileId, 128) : undefined,
      fileName: item.fileName ? clampStr(item.fileName, 250) : undefined,
      fileSize: item.fileSize ? clampStr(item.fileSize, 40) : undefined,
      uploadedAt: item.uploadedAt ? clampStr(item.uploadedAt, 64) : undefined,
      specialtyScope: item.specialtyScope ?? 'geografia-historia',
      activeBySpecialty: item.activeBySpecialty,
    })
  );
}

function serializeBlankSheet(b: BlankSheetSession): Record<string, unknown> {
  return stripUndefinedDeep({
    topicId: sanitizeId(b.topicId, 'none'),
    titleText: clampStr(b.titleText, 400),
    recallText: clampStr(b.recallText, 120000),
    editorFontSize: sanitizeEditorFontSize(b.editorFontSize),
    remainingSeconds: clampInt(b.remainingSeconds, 1800, 0, 14400),
    initialSeconds: clampInt(b.initialSeconds, 1800, 60, 14400),
    isRunning: Boolean(b.isRunning),
    isComparing: Boolean(b.isComparing),
  });
}

function buildWorkspaceUpdateFields(
  user: User,
  state: AppState
): Record<string, unknown> {
  const milestonesObj: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(state.completedReviewMilestones ?? {}).slice(0, 300)) {
    milestonesObj[clampStr(k, 64)] = Boolean(v);
  }

  return {
    ...stripUndefinedDeep({
      displayName: clampStr(
        user.displayName || state.userName || user.email || 'Opositor',
        120
      ),
      photoURL: user.photoURL ? clampStr(user.photoURL, 1024) : null,
      activeScreen: clampInt(state.activeScreen, 1, 1, 5),
      activeTopicId: sanitizeId(state.activeTopicId, 'none'),
      tribunal: serializeTribunal(state.tribunal),
      normativa: serializeNormativaList(state.normativa),
      blankSheet: serializeBlankSheet(state.blankSheet),
      textSize: state.textSize === 'L' || state.textSize === 'XL' ? state.textSize : 'M',
      viewSize: state.viewSize === 'M' || state.viewSize === 'XL' ? state.viewSize : 'L',
      reviewSessionsCount: clampInt(state.reviewSessionsCount, 0, 0, 100000),
      streakDays: clampInt(state.streakDays, 0, 0, 10000),
      completedReviewMilestones: milestonesObj,
      dismissedMilestones: (state.dismissedMilestones ?? [])
        .slice(0, 50)
        .map((m) => clampStr(m, 128)),
    }),
    updatedAt: serverTimestamp(),
  };
}

function buildTopicMutableFields(topic: TopicItem): Record<string, unknown> {
  const versions = (topic.versions ?? []).slice(-2).map((v) =>
    stripUndefinedDeep({
      id: clampStr(v.id, 128),
      versionNumber: v.versionNumber,
      originLabel: v.originLabel ? clampStr(v.originLabel, 80) : undefined,
      label: clampStr(v.label, 120),
      createdAt: clampStr(v.createdAt, 64),
      intro: clampStr(v.intro, 40000),
      body: clampStr(v.body, 120000),
      conclusion: clampStr(v.conclusion, 40000),
      mnemonics: (v.mnemonics ?? []).slice(0, 30),
    })
  );

  return {
    ...stripUndefinedDeep({
      number: clampNonEmptyStr(topic.number, 12, '01'),
      title: clampNonEmptyStr(topic.title, 400, 'Tema'),
      block: clampStr(topic.block, 120, 'General'),
      status:
        topic.status === 'ready' || topic.status === 'drafting' || topic.status === 'pending'
          ? topic.status
          : 'pending',
      selected: Boolean(topic.selected),
      isNavarraSpecific: Boolean(topic.isNavarraSpecific),
      tanda:
        topic.tanda === 1 || topic.tanda === 2 || topic.tanda === 3 || topic.tanda === 4
          ? topic.tanda
          : 1,
      normativaCode: clampStr(topic.normativaCode, 200, 'DF 71/2022 · Navarra'),
      aulaApplication: clampStr(topic.aulaApplication, 4000),
      tribunalTip: clampStr(topic.tribunalTip, 4000),
      intro: clampStr(topic.intro, 40000),
      body: clampStr(topic.body, 120000),
      conclusion: clampStr(topic.conclusion, 40000),
      synergyWith: topic.synergyWith ? clampStr(topic.synergyWith, 200) : null,
      synergyLabel: topic.synergyLabel ? clampStr(topic.synergyLabel, 100) : null,
      jsonContent: topic.jsonContent ? clampStr(topic.jsonContent, 120000) : null,
      editorFontSize: sanitizeEditorFontSize(topic.editorFontSize),
      pdfStartPage:
        typeof topic.pdfStartPage === 'number' && Number.isFinite(topic.pdfStartPage)
          ? clampInt(topic.pdfStartPage, 1, 1, 5000)
          : null,
      pdfBookmark: topic.pdfBookmark ? clampStr(topic.pdfBookmark, 200) : null,
      versions,
      mnemonics: (topic.mnemonics ?? []).slice(0, 30),
      sources: (topic.sources ?? []).slice(0, 20),
      lastModified: clampStr(topic.lastModified, 80, 'ahora'),
      lastStudiedDaysAgo: clampInt(topic.lastStudiedDaysAgo, 0, 0, 3650),
      nextReviewStage:
        topic.nextReviewStage === 'R2' ||
        topic.nextReviewStage === 'R3' ||
        topic.nextReviewStage === 'R4'
          ? topic.nextReviewStage
          : 'R1',
    }),
    updatedAt: serverTimestamp(),
  };
}

export interface LoadedFirestoreWorkspace {
  exists: boolean;
  workspaceData: Partial<AppState> | null;
  topics: TopicItem[];
}

export async function loadUserWorkspaceFromFirestore(
  user: User
): Promise<LoadedFirestoreWorkspace> {
  const uid = user.uid;
  const userDocPath = `users/${uid}`;
  const topicsCollectionPath = `users/${uid}/topics`;

  let userSnap;
  try {
    userSnap = await getDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, userDocPath);
  }

  if (!userSnap.exists()) {
    knownWorkspaces.delete(uid);
    knownTopicsByUser.set(uid, new Set());
    return { exists: false, workspaceData: null, topics: [] };
  }

  knownWorkspaces.add(uid);
  const rawWorkspace = userSnap.data() as Record<string, unknown>;

  let topicsSnap;
  try {
    const q = query(
      collection(db, 'users', uid, 'topics'),
      where('ownerId', '==', uid),
      limit(120)
    );
    topicsSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, topicsCollectionPath);
  }

  const topicSet = new Set<string>();
  const loadedTopics: TopicItem[] = [];
  topicsSnap.forEach((docSnap) => {
    topicSet.add(docSnap.id);
    loadedTopics.push(docSnap.data() as unknown as TopicItem);
  });
  loadedTopics.sort((a, b) => Number(a.number) - Number(b.number));
  knownTopicsByUser.set(uid, topicSet);

  const workspaceData: Partial<AppState> = {
    userName:
      typeof rawWorkspace.displayName === 'string' && rawWorkspace.displayName.trim()
        ? rawWorkspace.displayName
        : user.displayName || user.email || 'Opositor',
    activeScreen: rawWorkspace.activeScreen as AppState['activeScreen'],
    activeTopicId: rawWorkspace.activeTopicId as string,
    tribunal: rawWorkspace.tribunal as TribunalConfig,
    normativa: Array.isArray(rawWorkspace.normativa)
      ? (rawWorkspace.normativa as NormativaItem[])
      : undefined,
    blankSheet: rawWorkspace.blankSheet as BlankSheetSession,
    textSize: rawWorkspace.textSize as AppState['textSize'],
    viewSize: rawWorkspace.viewSize as AppState['viewSize'],
    reviewSessionsCount: rawWorkspace.reviewSessionsCount as number,
    streakDays: rawWorkspace.streakDays as number,
    completedReviewMilestones:
      rawWorkspace.completedReviewMilestones as Record<string, boolean>,
    dismissedMilestones: Array.isArray(rawWorkspace.dismissedMilestones)
      ? (rawWorkspace.dismissedMilestones as string[])
      : undefined,
  };

  return {
    exists: true,
    workspaceData,
    topics: loadedTopics,
  };
}

export async function saveUserWorkspaceConfig(
  user: User,
  state: AppState
): Promise<void> {
  const uid = user.uid;
  const userDocRef = doc(db, 'users', uid);
  const path = `users/${uid}`;
  const mutableFields = buildWorkspaceUpdateFields(user, state);

  if (knownWorkspaces.has(uid)) {
    try {
      await updateDoc(userDocRef, mutableFields);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
    return;
  }

  try {
    await setDoc(userDocRef, {
      uid,
      email: clampStr(user.email || `${uid}@opositor.local`, 320),
      ...mutableFields,
      createdAt: serverTimestamp(),
    });
    knownWorkspaces.add(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveUserTopicsBatch(
  user: User,
  topics: TopicItem[],
  ensureWorkspaceExistsFirst?: AppState
): Promise<void> {
  if (topics.length === 0) return;
  const uid = user.uid;

  if (!knownWorkspaces.has(uid) && ensureWorkspaceExistsFirst) {
    await saveUserWorkspaceConfig(user, ensureWorkspaceExistsFirst);
  }

  let knownSet = knownTopicsByUser.get(uid);
  if (!knownSet) {
    knownSet = new Set<string>();
    knownTopicsByUser.set(uid, knownSet);
  }

  const chunkSize = 8;
  for (let i = 0; i < topics.length; i += chunkSize) {
    const chunk = topics.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    const newlyCreatedIds: string[] = [];

    for (const topic of chunk) {
      const safeTopicId = sanitizeId(topic.id, `tema-${topic.number}`);
      const topicRef = doc(db, 'users', uid, 'topics', safeTopicId);
      const mutable = buildTopicMutableFields(topic);

      if (knownSet.has(safeTopicId)) {
        batch.update(topicRef, mutable);
      } else {
        batch.set(topicRef, {
          id: safeTopicId,
          ownerId: uid,
          ...mutable,
          createdAt: serverTimestamp(),
        });
        newlyCreatedIds.push(safeTopicId);
      }
    }

    try {
      await batch.commit();
      for (const id of newlyCreatedIds) {
        knownSet.add(id);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}/topics`);
    }
  }
}
