import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { X } from 'lucide-react';
import { Header } from './components/Header';
import { MilestoneBanner, type MilestoneNotice } from './components/MilestoneBanner';
import { ScreenBlankSheet } from './components/ScreenBlankSheet';
import { ScreenDashboard } from './components/ScreenDashboard';
import { ScreenDiagnostic } from './components/ScreenDiagnostic';
import { ScreenPlanner } from './components/ScreenPlanner';
import { ScreenWorkspace } from './components/ScreenWorkspace';
import { WelcomeScreen, type WelcomeUserInfo } from './components/WelcomeScreen';
import {
  createEmptyUserAppState,
  createInitialAppState,
  DEFAULT_BLANK_SHEET_TEXT,
  INITIAL_NORMATIVA,
  SPECIALTIES,
} from './data/initialData';
import { auth } from './firebase';
import {
  loadUserWorkspaceFromFirestore,
  saveUserTopicsBatch,
  saveUserWorkspaceConfig,
  signInWithGooglePopup,
  signOutUser,
} from './services/userWorkspaceStore';
import type {
  AppState,
  BlankSheetSession,
  DisplayScaleSize,
  NormativaItem,
  ScreenId,
  SpecialtyId,
  TopicItem,
  TribunalConfig,
} from './types';
import { exportStateAsJson, importStateFromJsonFile } from './utils/localBackup';
import { deletePdfBlob, getPdfBlob, savePdfBlob } from './utils/pdfStorage';
import { computeSweetSpot, countWords } from './utils/probability';
import { stripHtmlToPlainText } from './utils/richText';
import {
  buildRecommendedSynergySelection,
  getTopicSynergyInfo,
} from './utils/synergyEngine';
import {
  parseTopicsJsonFile,
  parseUploadedLegislationFile,
  type ExtractedSyllabusTopic,
} from './utils/syllabusParser';
import {
  buildTopicVersion,
  ensureTopicVersions,
  formatExactTimestamp,
} from './utils/versionHistory';
import {
  cleanTopicContentArtifacts,
  deduplicateTopicBoxes,
  ensureLegislativeIntro,
  reorderIntroReusableFirst,
} from './utils/topicHelpers';

const LOCAL_STORAGE_KEY = 'oponavarra_studio_state_v1';
const LEGACY_PROFILE_STORAGE_KEY = 'oponavarra_studio_state_usuario-1';

function isTopicContentDifferent(
  a: { intro?: string; body?: string; conclusion?: string },
  b: { intro?: string; body?: string; conclusion?: string }
): boolean {
  const norm = (val?: string) => stripHtmlToPlainText(val ?? '').replace(/\s+/g, ' ').trim();
  return (
    norm(a.intro) !== norm(b.intro) ||
    norm(a.body) !== norm(b.body) ||
    norm(a.conclusion) !== norm(b.conclusion)
  );
}

function isNonDefaultDraft(topic: Partial<TopicItem>, fallbackByNumber: Map<string, TopicItem>): boolean {
  const num = topic.number ?? '';
  const fallback = fallbackByNumber.get(num);
  if (!fallback) {
    return Boolean(
      stripHtmlToPlainText(topic.intro ?? '').trim() ||
        stripHtmlToPlainText(topic.body ?? '').trim() ||
        stripHtmlToPlainText(topic.conclusion ?? '').trim()
    );
  }
  return isTopicContentDifferent(topic, fallback);
}

function isBaseVersionOnly(v: { originLabel?: string; label?: string }): boolean {
  const origin = (v.originLabel ?? '').trim();
  const label = (v.label ?? '').trim();
  return (
    origin === 'Base inicial' ||
    origin === 'Base JSON' ||
    label.includes('Base inicial') ||
    label.includes('Base JSON')
  );
}

function isAutoPlaceholderText(topic: TopicItem): boolean {
  const introPlain = stripHtmlToPlainText(topic.intro ?? '').trim();
  const bodyPlain = stripHtmlToPlainText(topic.body ?? '').trim();
  const concPlain = stripHtmlToPlainText(topic.conclusion ?? '').trim();

  if (!introPlain && !bodyPlain && !concPlain) return true;

  const looksLikeAutoIntro =
    !introPlain ||
    introPlain.startsWith('El estudio de "') ||
    introPlain.startsWith('Conforme al Decreto Foral 67/2022 y la LOMLOE, el desarrollo del bloque') ||
    introPlain.startsWith('Conforme al Decreto Foral 67/2022 de Navarra, el bloque') ||
    introPlain.startsWith('Conforme a la normativa vigente en la Comunidad Foral de Navarra, el bloque');
  const looksLikeAutoBody =
    !bodyPlain ||
    bodyPlain.startsWith('Desarrollo científico y base de conocimiento de "') ||
    bodyPlain.startsWith('1. MARCO CONCEPTUAL Y EPÍGRAFES OFICIALES\nDesarrollo de "') ||
    bodyPlain.startsWith('1. MARCO CONCEPTUAL Y CIENTÍFICO\nDesarrollo sistemático');
  const looksLikeAutoConc =
    !concPlain ||
    concPlain.startsWith('Conclusión y Situación de Aprendizaje') ||
    concPlain.startsWith('En el aula navarra (DF 67/2022 y OF 64/2022), este tema fundamenta');

  return looksLikeAutoIntro && looksLikeAutoBody && looksLikeAutoConc;
}

function mergeLegacyDraftsIntoState(state: AppState): AppState {
  try {
    const legacyPayloads: Array<{ key: string; parsed: Partial<AppState> }> = [];
    const seenRaw = new Set<string>();

    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (key === LOCAL_STORAGE_KEY) continue;
      if (
        !/^oponavarra/i.test(key) ||
        key === 'oponavarra_active_profile_id' ||
        key === 'oponavarra_firestore_quota_paused_day'
      ) {
        continue;
      }
      const raw = window.localStorage.getItem(key);
      if (!raw || seenRaw.has(raw)) continue;
      seenRaw.add(raw);
      try {
        const parsed = JSON.parse(raw) as Partial<AppState>;
        if (parsed && (Array.isArray(parsed.topics) || parsed.blankSheet)) {
          legacyPayloads.push({ key, parsed });
        }
      } catch {
        // Ignore non-JSON legacy keys
      }
    }

    if (legacyPayloads.length === 0) return state;

    const fallbackState = createInitialAppState('geografia-historia');
    const fallbackByNumber = new Map(fallbackState.topics.map((t) => [t.number, t]));

    let changed = false;
    const recoveredTopics = state.topics.map((topic) => {
      let currentVersions = ensureTopicVersions(topic);

      const pushIfUnique = (
        draft: {
          intro: string;
          body: string;
          conclusion: string;
          mnemonics?: TopicItem['mnemonics'];
          createdAt?: string;
          originLabel: string;
          id?: string;
        }
      ) => {
        const alreadyInVersions = currentVersions.some(
          (v) =>
            (draft.id && v.id === draft.id) || !isTopicContentDifferent(v, draft)
        );
        const matchesCurrentEditor = !isTopicContentDifferent(topic, draft);
        if (alreadyInVersions || matchesCurrentEditor) return;

        const nextVer = buildTopicVersion({
          versions: currentVersions,
          originLabel: draft.originLabel,
          createdAt: draft.createdAt,
          intro: draft.intro,
          body: draft.body,
          conclusion: draft.conclusion,
          mnemonics: draft.mnemonics,
          idPrefix: 'ver-rec',
        });
        currentVersions = [...currentVersions, nextVer];
        changed = true;
      };

      for (const { parsed } of legacyPayloads) {
        const legacyTopics = Array.isArray(parsed.topics) ? parsed.topics : [];
        const match = legacyTopics.find(
          (lt) => lt && (lt.id === topic.id || (lt.number && lt.number === topic.number))
        );
        if (match) {
          if (Array.isArray(match.versions)) {
            for (const lv of match.versions) {
              if (!lv || (!lv.intro && !lv.body && !lv.conclusion)) continue;
              pushIfUnique({
                id: lv.id,
                intro: lv.intro ?? '',
                body: lv.body ?? '',
                conclusion: lv.conclusion ?? '',
                mnemonics: lv.mnemonics,
                createdAt: lv.createdAt,
                originLabel: lv.originLabel ?? 'Historial recuperado',
              });
            }
          }
          if (isNonDefaultDraft(match, fallbackByNumber)) {
            pushIfUnique({
              intro: match.intro ?? '',
              body: match.body ?? '',
              conclusion: match.conclusion ?? '',
              mnemonics: match.mnemonics,
              originLabel: 'Borrador recuperado',
            });
          }
        }

        const legacyBlank = parsed.blankSheet;
        if (
          legacyBlank &&
          (legacyBlank.topicId === topic.id ||
            legacyBlank.topicId === `tema-${topic.number}`) &&
          legacyBlank.recallText &&
          stripHtmlToPlainText(legacyBlank.recallText).trim().length > 0 &&
          stripHtmlToPlainText(legacyBlank.recallText).trim() !==
            stripHtmlToPlainText(DEFAULT_BLANK_SHEET_TEXT).trim()
        ) {
          pushIfUnique({
            intro: topic.intro,
            body: legacyBlank.recallText,
            conclusion: topic.conclusion,
            originLabel: 'Borrador Folio en Blanco',
          });
        }
      }

      return { ...topic, versions: currentVersions };
    });

    return changed ? { ...state, topics: recoveredTopics } : state;
  } catch {
    return state;
  }
}

function writeStateToStorage(nextState: AppState): void {
  try {
    const payload: AppState = {
      ...nextState,
      lastUpdatedAt: nextState.lastUpdatedAt ?? Date.now(),
    };
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function asSafeString(val: unknown, fallback = ''): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  return fallback;
}

function asFiniteNumber(val: unknown, fallback: number, min?: number, max?: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  let result = num;
  if (typeof min === 'number') result = Math.max(min, result);
  if (typeof max === 'number') result = Math.min(max, result);
  return result;
}

function sanitizeNormativaItem(raw: unknown, idx: number): NormativaItem | null {
  if (!isPlainRecord(raw)) return null;
  const code = asSafeString(raw.code).trim();
  const title = asSafeString(raw.title).trim();
  const fileName = asSafeString(raw.fileName).trim();
  if (!code && !title && !fileName) return null;

  const activeBySpecRaw = isPlainRecord(raw.activeBySpecialty) ? raw.activeBySpecialty : undefined;
  const activeBySpecialty: Partial<Record<SpecialtyId, boolean>> | undefined = activeBySpecRaw
    ? {
        'geografia-historia': Boolean(activeBySpecRaw['geografia-historia']),
      }
    : undefined;

  return {
    id: asSafeString(raw.id).trim() || `norm-san-${idx}`,
    code: code || fileName || `Norma ${idx + 1}`,
    title: title || code || fileName || `Normativa ${idx + 1}`,
    description: asSafeString(raw.description),
    quote: asSafeString(raw.quote),
    verified: typeof raw.verified === 'boolean' ? raw.verified : true,
    isUploaded: Boolean(raw.isUploaded),
    fileId: typeof raw.fileId === 'string' ? raw.fileId : undefined,
    fileName: fileName || undefined,
    fileSize: typeof raw.fileSize === 'string' ? raw.fileSize : undefined,
    uploadedAt: typeof raw.uploadedAt === 'string' ? raw.uploadedAt : undefined,
    specialtyScope: 'geografia-historia',
    activeBySpecialty,
  };
}

function sanitizeTopicItem(
  raw: unknown,
  idx: number,
  fallbackByNumber: Map<string, TopicItem>
): TopicItem | null {
  if (!isPlainRecord(raw)) return null;

  const numStr = asSafeString(raw.number).trim() || String(idx + 1).padStart(2, '0');
  const fb = fallbackByNumber.get(numStr);

  const rawStatus = raw.status;
  const status: TopicItem['status'] =
    rawStatus === 'ready' || rawStatus === 'drafting' || rawStatus === 'pending'
      ? rawStatus
      : fb?.status ?? 'pending';

  const rawTanda = Number(raw.tanda);
  const tanda: 1 | 2 | 3 | 4 =
    rawTanda === 1 || rawTanda === 2 || rawTanda === 3 || rawTanda === 4
      ? rawTanda
      : fb?.tanda ?? 1;

  const rawReviewStage = raw.nextReviewStage;
  const nextReviewStage: TopicItem['nextReviewStage'] =
    rawReviewStage === 'R1' ||
    rawReviewStage === 'R2' ||
    rawReviewStage === 'R3' ||
    rawReviewStage === 'R4'
      ? rawReviewStage
      : fb?.nextReviewStage ?? 'R1';

  const sources = Array.isArray(raw.sources)
    ? raw.sources
        .filter((s): s is Record<string, unknown> => isPlainRecord(s))
        .map((s, sIdx) => ({
          id: asSafeString(s.id).trim() || `src-${idx}-${sIdx}`,
          name: asSafeString(s.name).trim() || 'Archivo adjunto',
          pages: asSafeString(s.pages).trim() || 'Pág 1',
          bookmark: typeof s.bookmark === 'string' ? s.bookmark : undefined,
          usesMasterGuide: typeof s.usesMasterGuide === 'boolean' ? s.usesMasterGuide : undefined,
          startPage:
            typeof s.startPage === 'number' && Number.isFinite(s.startPage)
              ? s.startPage
              : undefined,
          hasLocalFile: typeof s.hasLocalFile === 'boolean' ? s.hasLocalFile : undefined,
        }))
    : fb?.sources ?? [];

  const mnemonics = Array.isArray(raw.mnemonics)
    ? raw.mnemonics
        .filter((m): m is Record<string, unknown> => isPlainRecord(m))
        .map((m, mIdx) => ({
          id: asSafeString(m.id).trim() || `mn-${idx}-${mIdx}`,
          title: asSafeString(m.title).trim() || 'Regla',
          detail: asSafeString(m.detail),
        }))
    : fb?.mnemonics ?? [];

  const editorFontSize =
    raw.editorFontSize === '16px' ||
    raw.editorFontSize === '18px' ||
    raw.editorFontSize === '21px' ||
    raw.editorFontSize === '24px'
      ? raw.editorFontSize
      : fb?.editorFontSize;

  const resolvedTitle = asSafeString(raw.title).trim() || fb?.title || `Tema ${numStr}`;
  const resolvedBlock = asSafeString(raw.block).trim() || fb?.block || 'Bloque General';

  const safeTopic: TopicItem = {
    id: asSafeString(raw.id).trim() || fb?.id || `tema-${numStr}-${idx}`,
    number: numStr,
    title: resolvedTitle,
    block: resolvedBlock,
    status,
    synergyWith: typeof raw.synergyWith === 'string' ? raw.synergyWith : fb?.synergyWith ?? null,
    synergyLabel: typeof raw.synergyLabel === 'string' ? raw.synergyLabel : fb?.synergyLabel ?? null,
    isNavarraSpecific:
      typeof raw.isNavarraSpecific === 'boolean'
        ? raw.isNavarraSpecific
        : fb?.isNavarraSpecific ?? false,
    tanda,
    selected: typeof raw.selected === 'boolean' ? raw.selected : fb?.selected ?? false,
    normativaCode:
      asSafeString(raw.normativaCode).trim() || fb?.normativaCode || 'DF 67/2022 · Currículo CFN',
    aulaApplication: asSafeString(raw.aulaApplication, fb?.aulaApplication ?? ''),
    tribunalTip: asSafeString(raw.tribunalTip, fb?.tribunalTip ?? ''),
    ...(() => {
      const rawCombined = `${asSafeString(raw.intro)} ${asSafeString(raw.body)} ${asSafeString(raw.conclusion)}`;
      const rawWords = countWords(stripHtmlToPlainText(rawCombined).trim());
      const fbCombined = fb ? `${fb.intro ?? ''} ${fb.body ?? ''} ${fb.conclusion ?? ''}` : '';
      const fbWords = countWords(stripHtmlToPlainText(fbCombined).trim());
      const isShortObsoleteStub = rawWords < 160 && fbWords >= 300;

      const rawIntro = isShortObsoleteStub ? (fb?.intro ?? '') : asSafeString(raw.intro, fb?.intro ?? '');
      const rawBody = isShortObsoleteStub ? (fb?.body ?? '') : asSafeString(raw.body, fb?.body ?? '');
      const rawConclusion = isShortObsoleteStub ? (fb?.conclusion ?? '') : asSafeString(raw.conclusion, fb?.conclusion ?? '');

      const preDedup = deduplicateTopicBoxes({
        intro: cleanTopicContentArtifacts(rawIntro),
        body: cleanTopicContentArtifacts(rawBody),
        conclusion: cleanTopicContentArtifacts(rawConclusion),
      });
      const reorderedIntro = reorderIntroReusableFirst(preDedup.intro);
      const hasAnyDevelopedBody = Boolean(
        stripHtmlToPlainText(preDedup.body).trim() ||
          stripHtmlToPlainText(asSafeString(raw.jsonContent)).trim() ||
          stripHtmlToPlainText(preDedup.conclusion).trim()
      );
      const ensuredIntro = ensureLegislativeIntro(reorderedIntro, {
        number: numStr,
        title: resolvedTitle,
        block: resolvedBlock,
        hasBodyContent: hasAnyDevelopedBody,
      });
      const finalDedup = deduplicateTopicBoxes({
        intro: ensuredIntro,
        body: preDedup.body,
        conclusion: preDedup.conclusion,
      });
      const orderedIntro = finalDedup.intro;
      const safeBody = finalDedup.body;
      const safeConclusion = finalDedup.conclusion;

      const existingVersions = Array.isArray(raw.versions)
        ? ([...(raw.versions as NonNullable<TopicItem['versions']>)] as NonNullable<TopicItem['versions']>)
        : fb?.versions
          ? [...fb.versions]
          : [];

      if (isShortObsoleteStub && rawWords > 0) {
        const oldIntro = asSafeString(raw.intro);
        const oldBody = asSafeString(raw.body);
        const oldConc = asSafeString(raw.conclusion);
        if (!existingVersions.some((v) => v.body === oldBody)) {
          existingVersions.unshift(
            buildTopicVersion({
              versions: existingVersions,
              originLabel: 'Borrador inicial breve',
              createdAt: formatExactTimestamp(),
              intro: oldIntro,
              body: oldBody,
              conclusion: oldConc,
              mnemonics,
              idPrefix: 'ver-prev-stub',
            })
          );
        }
      }

      return {
        intro: orderedIntro,
        body: safeBody,
        conclusion: safeConclusion,
        versions: existingVersions.slice(-2),
      };
    })(),
    jsonContent: typeof raw.jsonContent === 'string' ? raw.jsonContent : fb?.jsonContent,
    mnemonics,
    sources,
    lastModified: asSafeString(raw.lastModified, fb?.lastModified ?? 'ahora'),
    lastStudiedDaysAgo: asFiniteNumber(
      raw.lastStudiedDaysAgo,
      fb?.lastStudiedDaysAgo ?? 0,
      0
    ),
    nextReviewStage,
    pdfStartPage:
      typeof raw.pdfStartPage === 'number' && Number.isFinite(raw.pdfStartPage)
        ? raw.pdfStartPage
        : fb?.pdfStartPage,
    editorFontSize,
  };

  return {
    ...safeTopic,
    versions: ensureTopicVersions(safeTopic),
  };
}

function matchBaseNormativa(base: NormativaItem, uploaded: NormativaItem): boolean {
  const normCode = (str: unknown) =>
    String(str ?? '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');
  const baseC = normCode(base?.code);
  const upC = normCode(uploaded?.code);
  const upF = normCode(uploaded?.fileName);
  const upT = normCode(uploaded?.title);

  const codeTokens = ['712022', '722022', '642022', '672022', '532023', '452023', '692023', '32020', '131982'];
  for (const tok of codeTokens) {
    if (baseC.includes(tok) && (upC.includes(tok) || upF.includes(tok) || upT.includes(tok))) {
      return true;
    }
  }
  return false;
}

function mergeNormativaWithUploaded(
  baseNormativa: NormativaItem[],
  uploadedNormativas: NormativaItem[],
  specialty: SpecialtyId
): NormativaItem[] {
  const officialOnly = baseNormativa.filter((n) => n && !n.isUploaded);
  const consumedUploadedIds = new Set<string>();

  // Attach uploaded PDF to base official decree if matched
  const mergedOfficial = officialOnly.map((base) => {
    const matched = uploadedNormativas.find(
      (up) => up && !consumedUploadedIds.has(up.id) && matchBaseNormativa(base, up)
    );
    if (matched) {
      consumedUploadedIds.add(matched.id);
      return {
        ...base,
        isUploaded: true,
        fileId: matched.fileId,
        fileName: matched.fileName,
        fileSize: matched.fileSize,
        verified: true,
      };
    }
    return base;
  });

  const remainingUploaded = uploadedNormativas
    .filter((item) => item && !consumedUploadedIds.has(item.id))
    .map((item) => ({
      ...item,
      verified: item.activeBySpecialty?.[specialty] ?? item.verified ?? true,
    }));

  return [...mergedOfficial, ...remainingUploaded];
}

function hydrateLoadedState(
  rawParsed: unknown,
  options?: { allowEmptyTopics?: boolean }
): AppState {
  const spec: SpecialtyId = 'geografia-historia';
  const allowEmpty = Boolean(options?.allowEmptyTopics);
  const fallback = allowEmpty ? createEmptyUserAppState() : createInitialAppState(spec);

  if (!isPlainRecord(rawParsed)) {
    return fallback;
  }

  const parsed = rawParsed as Partial<AppState>;
  const parsedTribunal = isPlainRecord(parsed.tribunal)
    ? (parsed.tribunal as Partial<TribunalConfig>)
    : {};

  // If old storage contained another specialty, migrate cleanly to Geografía e Historia
  if (
    typeof parsedTribunal.specialty === 'string' &&
    parsedTribunal.specialty !== 'geografia-historia'
  ) {
    return fallback;
  }

  const sanitizedParsedNormativa = Array.isArray(parsed.normativa)
    ? parsed.normativa
        .map((item, idx) => sanitizeNormativaItem(item, idx))
        .filter((item): item is NormativaItem => item !== null)
    : [];

  const uploaded = Array.isArray(parsed.uploadedNormativas)
    ? parsed.uploadedNormativas
        .map((item, idx) => sanitizeNormativaItem(item, idx))
        .filter((item): item is NormativaItem => item !== null)
    : sanitizedParsedNormativa.filter((n) => n.isUploaded);

  const savedById = new Map(sanitizedParsedNormativa.map((n) => [n.id, n]));
  const officialChecklist = fallback.normativa.map((base) => {
    const saved = savedById.get(base.id);
    return {
      ...base,
      verified: saved ? saved.verified : base.verified,
      activeBySpecialty: saved?.activeBySpecialty ?? base.activeBySpecialty,
    };
  });

  const mergedNormativa = mergeNormativaWithUploaded(
    officialChecklist,
    uploaded,
    spec
  );

  const validScreen: ScreenId =
    parsed.activeScreen === 1 ||
    parsed.activeScreen === 2 ||
    parsed.activeScreen === 3 ||
    parsed.activeScreen === 4 ||
    parsed.activeScreen === 5
      ? parsed.activeScreen
      : 1;

  const rawUserName = typeof parsed.userName === 'string' ? parsed.userName.trim() : '';
  const sanitizedUserName =
    rawUserName && !/^usuario\s*\d*$/i.test(rawUserName)
      ? rawUserName
      : fallback.userName;

  const fallbackByNumber = new Map(fallback.topics.map((t) => [t.number, t]));
  const normalizedTopicsRaw = Array.isArray(parsed.topics)
    ? parsed.topics
        .map((t, idx) => sanitizeTopicItem(t, idx, fallbackByNumber))
        .filter((t): t is TopicItem => t !== null)
    : [];

  const normalizedTopics =
    normalizedTopicsRaw.length > 0 || (allowEmpty && Array.isArray(parsed.topics))
      ? normalizedTopicsRaw
      : fallback.topics.map((t) => ({ ...t, versions: ensureTopicVersions(t) }));

  const safeTotalTopics = Math.round(
    asFiniteNumber(parsedTribunal.totalTopics, fallback.tribunal.totalTopics, 1, 200)
  );
  const rawBalls = Number(parsedTribunal.ballsDrawn);
  const safeBallsDrawn: 3 | 4 | 5 =
    rawBalls === 3 || rawBalls === 4 || rawBalls === 5
      ? rawBalls
      : fallback.tribunal.ballsDrawn;
  const safeTargetTopics = Math.round(
    asFiniteNumber(
      parsedTribunal.targetTopics,
      fallback.tribunal.targetTopics,
      1,
      safeTotalTopics
    )
  );

  const safeExtractedEpigraphs = Array.isArray(parsedTribunal.extractedEpigraphs)
    ? parsedTribunal.extractedEpigraphs.filter((ep): ep is string => typeof ep === 'string')
    : fallback.tribunal.extractedEpigraphs;

  const safeTribunal: TribunalConfig = {
    specialty: 'geografia-historia',
    totalTopics: safeTotalTopics,
    ballsDrawn: safeBallsDrawn,
    targetTopics: safeTargetTopics,
    daysUntilExam: Math.round(
      asFiniteNumber(
        parsedTribunal.daysUntilExam,
        fallback.tribunal.daysUntilExam ?? 180,
        7,
        1095
      )
    ),
    weeklyStudyHours: Math.round(
      asFiniteNumber(
        parsedTribunal.weeklyStudyHours,
        fallback.tribunal.weeklyStudyHours ?? 20,
        1,
        80
      )
    ),
    examTargetDate:
      typeof parsedTribunal.examTargetDate === 'string'
        ? parsedTribunal.examTargetDate
        : undefined,
    uploadedGuideName:
      typeof parsedTribunal.uploadedGuideName === 'string'
        ? parsedTribunal.uploadedGuideName
        : null,
    uploadedGuideSize:
      typeof parsedTribunal.uploadedGuideSize === 'string'
        ? parsedTribunal.uploadedGuideSize
        : null,
    extractedEpigraphs: safeExtractedEpigraphs,
    extractedTopicsCount:
      typeof parsedTribunal.extractedTopicsCount === 'number' &&
      Number.isFinite(parsedTribunal.extractedTopicsCount)
        ? parsedTribunal.extractedTopicsCount
        : undefined,
  };

  const requestedActiveId = typeof parsed.activeTopicId === 'string' ? parsed.activeTopicId : '';
  const safeActiveTopicId = normalizedTopics.some((t) => t.id === requestedActiveId)
    ? requestedActiveId
    : normalizedTopics[0]?.id ?? '';

  const parsedBlank = isPlainRecord(parsed.blankSheet)
    ? (parsed.blankSheet as Partial<BlankSheetSession>)
    : {};
  const blankTopicId =
    typeof parsedBlank.topicId === 'string' &&
    normalizedTopics.some((t) => t.id === parsedBlank.topicId)
      ? parsedBlank.topicId
      : safeActiveTopicId;
  const blankTopic = normalizedTopics.find((t) => t.id === blankTopicId) ?? normalizedTopics[0];
  const safeInitialSeconds = Math.round(
    asFiniteNumber(parsedBlank.initialSeconds, fallback.blankSheet.initialSeconds, 60, 14400)
  );
  const safeRemainingSeconds = Math.round(
    asFiniteNumber(
      parsedBlank.remainingSeconds,
      fallback.blankSheet.remainingSeconds,
      0,
      safeInitialSeconds
    )
  );
  const safeBlankFontSize =
    parsedBlank.editorFontSize === '16px' ||
    parsedBlank.editorFontSize === '18px' ||
    parsedBlank.editorFontSize === '21px' ||
    parsedBlank.editorFontSize === '24px'
      ? parsedBlank.editorFontSize
      : fallback.blankSheet.editorFontSize;

  const safeBlankSheet: BlankSheetSession = {
    topicId: blankTopicId,
    titleText:
      normalizedTopics.length === 0
        ? ''
        : typeof parsedBlank.titleText === 'string' && parsedBlank.titleText.trim()
          ? parsedBlank.titleText
          : blankTopic
            ? `Tema ${blankTopic.number}: ${blankTopic.title}`
            : '',
    recallText:
      normalizedTopics.length === 0
        ? ''
        : typeof parsedBlank.recallText === 'string'
          ? parsedBlank.recallText
          : fallback.blankSheet.recallText,
    editorFontSize: safeBlankFontSize,
    remainingSeconds: safeRemainingSeconds,
    initialSeconds: safeInitialSeconds,
    isRunning: false,
    isComparing: Boolean(parsedBlank.isComparing),
  };

  const safeCompletedMilestones: Record<string, boolean> = {};
  if (isPlainRecord(parsed.completedReviewMilestones)) {
    for (const [k, v] of Object.entries(parsed.completedReviewMilestones)) {
      safeCompletedMilestones[k] = Boolean(v);
    }
  } else {
    Object.assign(safeCompletedMilestones, fallback.completedReviewMilestones);
  }

  const safeTextSize: DisplayScaleSize =
    parsed.textSize === 'M' || parsed.textSize === 'L' || parsed.textSize === 'XL'
      ? parsed.textSize
      : 'M';
  const safeViewSize: DisplayScaleSize =
    parsed.viewSize === 'M' || parsed.viewSize === 'L' || parsed.viewSize === 'XL'
      ? parsed.viewSize
      : 'L';

  return {
    activeScreen: validScreen,
    userName: sanitizedUserName,
    tribunal: safeTribunal,
    normativa: mergedNormativa,
    uploadedNormativas: uploaded,
    topics: normalizedTopics,
    activeTopicId: safeActiveTopicId,
    blankSheet: safeBlankSheet,
    textSize: safeTextSize,
    viewSize: safeViewSize,
    reviewSessionsCount: Math.round(
      asFiniteNumber(parsed.reviewSessionsCount, fallback.reviewSessionsCount, 0)
    ),
    streakDays: Math.round(asFiniteNumber(parsed.streakDays, fallback.streakDays, 0)),
    completedReviewMilestones: safeCompletedMilestones,
    dismissedMilestones: Array.isArray(parsed.dismissedMilestones)
      ? parsed.dismissedMilestones.filter((m): m is string => typeof m === 'string')
      : fallback.dismissedMilestones,
    specialtyTopicsCache: {},
    specialtyNormativaCache: {},
    lastUpdatedAt:
      typeof parsed.lastUpdatedAt === 'number' && Number.isFinite(parsed.lastUpdatedAt)
        ? parsed.lastUpdatedAt
        : Date.now(),
  };
}

function loadSavedState(): AppState {
  try {
    const primaryRaw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    const legacyRaw = !primaryRaw
      ? window.localStorage.getItem(LEGACY_PROFILE_STORAGE_KEY)
      : null;
    const raw = primaryRaw || legacyRaw;
    if (!raw) {
      return createEmptyUserAppState();
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const baseState = hydrateLoadedState(parsed, {
      allowEmptyTopics: Array.isArray(parsed?.topics) && parsed.topics.length === 0,
    });
    return mergeLegacyDraftsIntoState(baseState);
  } catch {
    return createEmptyUserAppState();
  }
}

function computeConfigSignature(st: AppState): string {
  return JSON.stringify({
    userName: st.userName,
    activeScreen: st.activeScreen,
    activeTopicId: st.activeTopicId,
    tribunal: st.tribunal,
    normativa: st.normativa,
    blankSheet: st.blankSheet,
    textSize: st.textSize,
    viewSize: st.viewSize,
    reviewSessionsCount: st.reviewSessionsCount,
    streakDays: st.streakDays,
    completedReviewMilestones: st.completedReviewMilestones,
    dismissedMilestones: st.dismissedMilestones,
  });
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadSavedState());
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [milestoneNotice, setMilestoneNotice] = useState<MilestoneNotice | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [showInicio, setShowInicio] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isLoadingWorkspace, setIsLoadingWorkspace] = useState(false);
  const [isCloudSyncing, setIsCloudSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;
  const firebaseUserRef = useRef<User | null>(null);
  const isHydratingCloudRef = useRef(false);
  const syncedTopicRefMap = useRef<Map<string, TopicItem>>(new Map());
  const lastSyncedConfigSigRef = useRef<string>('');

  // Auto-dismiss global notices after 5 seconds
  useEffect(() => {
    if (!syncNotice) return;
    const timer = window.setTimeout(() => setSyncNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [syncNotice]);

  // Auto-dismiss milestone notices after 5 seconds
  useEffect(() => {
    if (!milestoneNotice) return;
    const timer = window.setTimeout(() => setMilestoneNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [milestoneNotice]);

  const activeTextSize: DisplayScaleSize = state.textSize ?? 'M';
  const activeViewSize: DisplayScaleSize = state.viewSize ?? 'L';

  useEffect(() => {
    document.documentElement.dataset.textSize = activeTextSize;
    document.documentElement.dataset.viewSize = activeViewSize;
  }, [activeTextSize, activeViewSize]);

  const flushCloudSave = useCallback(async (targetState: AppState) => {
    const user = firebaseUserRef.current;
    if (!user || isHydratingCloudRef.current) return;

    const nextSig = computeConfigSignature(targetState);
    const configChanged = nextSig !== lastSyncedConfigSigRef.current;
    const dirtyTopics = targetState.topics.filter(
      (t) => syncedTopicRefMap.current.get(t.id) !== t
    );

    if (!configChanged && dirtyTopics.length === 0) return;

    setIsCloudSyncing(true);
    try {
      if (configChanged) {
        await saveUserWorkspaceConfig(user, targetState);
        lastSyncedConfigSigRef.current = nextSig;
      }
      if (dirtyTopics.length > 0) {
        await saveUserTopicsBatch(user, dirtyTopics, targetState);
        for (const t of dirtyTopics) {
          syncedTopicRefMap.current.set(t.id, t);
        }
      }
    } catch (err) {
      console.error('Error syncing workspace to Firestore:', err);
    } finally {
      setIsCloudSyncing(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      firebaseUserRef.current = user;
      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        syncedTopicRefMap.current.clear();
        lastSyncedConfigSigRef.current = '';
        setIsLoadingWorkspace(false);
        setAuthReady(true);
        return;
      }

      setIsLoadingWorkspace(true);
      try {
        const loaded = await loadUserWorkspaceFromFirestore(user);
        isHydratingCloudRef.current = true;

        if (loaded.exists && loaded.workspaceData) {
          const resolvedName =
            user.displayName ||
            loaded.workspaceData.userName ||
            user.email ||
            'Opositor';
          const isLeftoverStaleSeedConfig =
            loaded.topics.length === 0 &&
            loaded.workspaceData.tribunal?.uploadedGuideName === 'BOE_226_Temarios_Oficiales_1993.pdf';

          const hydrated = isLeftoverStaleSeedConfig
            ? hydrateLoadedState(
                {
                  ...createEmptyUserAppState(resolvedName),
                  normativa: loaded.workspaceData.normativa ?? INITIAL_NORMATIVA,
                },
                { allowEmptyTopics: true }
              )
            : hydrateLoadedState(
                {
                  ...loaded.workspaceData,
                  userName: resolvedName,
                  topics: loaded.topics,
                },
                { allowEmptyTopics: true }
              );

          setState(hydrated);
          stateRef.current = hydrated;
          writeStateToStorage(hydrated);

          syncedTopicRefMap.current = new Map(
            hydrated.topics.map((t) => [t.id, t])
          );
          lastSyncedConfigSigRef.current = isLeftoverStaleSeedConfig
            ? ''
            : computeConfigSignature(hydrated);

          if (isLeftoverStaleSeedConfig) {
            await saveUserWorkspaceConfig(user, hydrated);
            lastSyncedConfigSigRef.current = computeConfigSignature(hydrated);
          }

          setShowInicio(false);
          setSyncNotice(
            hydrated.topics.length > 0
              ? `Temario de ${hydrated.userName} cargado desde la base de datos (${hydrated.topics.length} temas).`
              : `Sesión iniciada (${hydrated.userName}). Sube tu archivo JSON en Diagnóstico para cargar tu temario.`
          );
        } else {
          const emptyForUser = createEmptyUserAppState(
            user.displayName || user.email || 'Opositor'
          );
          await saveUserWorkspaceConfig(user, emptyForUser);
          setState(emptyForUser);
          stateRef.current = emptyForUser;
          writeStateToStorage(emptyForUser);

          syncedTopicRefMap.current = new Map();
          lastSyncedConfigSigRef.current = computeConfigSignature(emptyForUser);
          setShowInicio(false);
          setSyncNotice(
            'Perfil creado con el espacio vacío. Sube tu JSON en Diagnóstico para cargar tus temas.'
          );
        }
      } catch (err) {
        console.error('Error al cargar el temario desde Firestore:', err);
        setAuthError('No se pudo cargar tu temario desde la base de datos.');
      } finally {
        isHydratingCloudRef.current = false;
        setIsLoadingWorkspace(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const timestamped: AppState = { ...state, lastUpdatedAt: Date.now() };
    stateRef.current = timestamped;
    writeStateToStorage(timestamped);

    if (!firebaseUserRef.current || isHydratingCloudRef.current) return;
    const timer = window.setTimeout(() => {
      void flushCloudSave(stateRef.current);
    }, 1600);
    return () => window.clearTimeout(timer);
  }, [state, flushCloudSave]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      writeStateToStorage(stateRef.current);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  const handleSaveNow = useCallback(() => {
    const stamped = { ...stateRef.current, lastUpdatedAt: Date.now() };
    stateRef.current = stamped;
    writeStateToStorage(stamped);
    void flushCloudSave(stamped);
  }, [flushCloudSave]);

  const handleGoogleLogin = useCallback(async () => {
    setAuthError(null);
    setIsLoggingIn(true);
    try {
      await signInWithGooglePopup();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No se pudo iniciar sesión con Google. Inténtalo de nuevo.');
      }
    } finally {
      setIsLoggingIn(false);
    }
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await flushCloudSave(stateRef.current);
      await signOutUser();
      syncedTopicRefMap.current.clear();
      lastSyncedConfigSigRef.current = '';
      const cleanState = createEmptyUserAppState();
      setState(cleanState);
      stateRef.current = cleanState;
      writeStateToStorage(cleanState);
      setShowInicio(true);
      setSyncNotice('Sesión cerrada.');
    } catch {
      setAuthError('Error al cerrar sesión.');
    }
  }, [flushCloudSave]);

  const handleApplyExtractedSyllabus = useCallback(
    (extracted: ExtractedSyllabusTopic[], fileName: string, sizeLabel: string) => {
      if (!extracted || extracted.length === 0) return;

      setState((prev) => {
        const existingByNumber = new Map(prev.topics.map((t) => [t.number, t]));

        const mappedTopics: TopicItem[] = extracted.map((ext, idx) => {
          const existing = existingByNumber.get(ext.number);
          const tanda: 1 | 2 | 3 | 4 = idx < 7 ? 1 : idx < 14 ? 2 : idx < 21 ? 3 : 4;

          if (existing) {
            return {
              ...existing,
              title: ext.title,
              block: ext.block,
            };
          }

          return {
            id: `tema-${ext.number}-${idx}`,
            number: ext.number,
            title: ext.title,
            block: ext.block,
            status: 'pending',
            synergyWith: idx > 0 ? `Tema ${extracted[idx - 1].number}` : null,
            synergyLabel: idx % 3 === 0 ? 'Sinergia 2x1' : null,
            isNavarraSpecific: false,
            tanda,
            selected: idx < 26,
            normativaCode: 'DF 67/2022 · Currículo CFN',
            aulaApplication: `Situación de Aprendizaje en Navarra para "${ext.title}".`,
            tribunalTip:
              'Conecta los saberes básicos con el Decreto Foral 67/2022 y medidas DUA (DF 72/2021).',
            intro: `Conforme a la normativa vigente en la Comunidad Foral de Navarra, el bloque ${ext.block} articula los saberes esenciales de la programación didáctica. Dentro de este marco, el estudio de "${ext.title}" constituye un eje fundamental.`,
            body: `1. MARCO CONCEPTUAL Y EPÍGRAFES OFICIALES\nDesarrollo de "${ext.title}" según el índice del temario subido (${fileName}).\n\n2. PROYECCIÓN EN LA COMUNIDAD FORAL DE NAVARRA\nContextualización didáctica y práctica para el tribunal en Navarra.`,
            conclusion: `En el aula navarra (DF 67/2022 y OF 64/2022), este tema fundamenta una Situación de Aprendizaje inclusiva bajo el DF 72/2021.`,
            mnemonics: [],
            sources: [
              {
                id: 'master-guide',
                name: fileName,
                pages: 'Índice oficial',
                usesMasterGuide: true,
              },
            ],
            lastModified: 'ahora',
            lastStudiedDaysAgo: 0,
            nextReviewStage: 'R1',
          };
        });

        const nextTotal = mappedTopics.length;
        const nextSweet = computeSweetSpot(nextTotal, prev.tribunal.ballsDrawn).sweetTopics;
        const firstActive = mappedTopics.find((t) => t.id === prev.activeTopicId) ?? mappedTopics[0];

        const nextState: AppState = {
          ...prev,
          activeTopicId: firstActive?.id ?? prev.activeTopicId,
          topics: mappedTopics,
          specialtyTopicsCache: {},
          tribunal: {
            ...prev.tribunal,
            totalTopics: nextTotal,
            targetTopics: Math.min(nextTotal, nextSweet),
            uploadedGuideName: fileName,
            uploadedGuideSize: sizeLabel,
            extractedTopicsCount: nextTotal,
            extractedEpigraphs: extracted
              .slice(0, 5)
              .map((t) => `Tema ${t.number}: ${t.title} (${t.block})`),
          },
          blankSheet: firstActive
            ? {
                ...prev.blankSheet,
                topicId: firstActive.id,
                titleText: `Tema ${firstActive.number}: ${firstActive.title}`,
              }
            : prev.blankSheet,
        };

        stateRef.current = nextState;
        writeStateToStorage(nextState);
        return nextState;
      });

      setSyncNotice(
        `Cargados ${extracted.length} títulos de temas desde "${fileName}" en el Planificador, Dashboard y Editor.`
      );
    },
    []
  );

  const handleUploadLegislationFiles = useCallback(
    async (files: File[]) => {
      if (files.length === 0) return;

      const createdItems: NormativaItem[] = [];
      for (let i = 0; i < files.length; i += 1) {
        const file = files[i];
        const fileId = `law-${Date.now()}-${i}`;
        const sizeKb = Math.max(1, Math.round(file.size / 1024));
        const sizeLabel = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

        await savePdfBlob(fileId, file, file.name, 'normativa');
        const parsedEntries = await parseUploadedLegislationFile(file);

        parsedEntries.forEach((parsed, entryIdx) => {
          createdItems.push({
            id: `norm-${Date.now()}-${i}-${entryIdx}`,
            code: parsed.code,
            title: parsed.title,
            description: parsed.description,
            quote: parsed.quote,
            verified: false,
            isUploaded: true,
            fileId,
            fileName: file.name,
            fileSize: sizeLabel,
            uploadedAt: new Date().toISOString(),
            specialtyScope: 'geografia-historia',
            activeBySpecialty: {
              'geografia-historia': false,
            },
          });
        });
      }

      setState((prev) => {
        const specialty = prev.tribunal.specialty;
        const currentUploaded =
          prev.uploadedNormativas ?? prev.normativa.filter((n) => n.isUploaded);
        const nextUploaded = [...currentUploaded, ...createdItems];
        const nextNormativa = mergeNormativaWithUploaded(prev.normativa, nextUploaded, specialty);

        const nextState: AppState = {
          ...prev,
          uploadedNormativas: nextUploaded,
          normativa: nextNormativa,
        };
        stateRef.current = nextState;
        writeStateToStorage(nextState);
        return nextState;
      });
    },
    []
  );

  const handleDeleteNormativa = useCallback((id: string) => {
    setState((prev) => {
      const target = prev.normativa.find((n) => n.id === id);
      const currentUploaded =
        prev.uploadedNormativas ?? prev.normativa.filter((n) => n.isUploaded);
      const nextUploaded = currentUploaded.filter(
        (up) => up.id !== id && !(target && matchBaseNormativa(target, up))
      );

      const isBaseDecree = INITIAL_NORMATIVA.some((b) => b.id === id);

      const nextNormativa = isBaseDecree
        ? prev.normativa.map((n) =>
            n.id === id
              ? {
                  ...n,
                  isUploaded: false,
                  fileId: undefined,
                  fileName: undefined,
                  fileSize: undefined,
                }
              : n
          )
        : prev.normativa.filter((n) => n.id !== id);

      const nextState: AppState = {
        ...prev,
        uploadedNormativas: nextUploaded,
        normativa: nextNormativa,
      };
      stateRef.current = nextState;
      writeStateToStorage(nextState);
      return nextState;
    });
  }, []);

  const handleSelectScreen = useCallback((screen: ScreenId) => {
    setState((prev) => {
      const next = { ...prev, activeScreen: screen };
      writeStateToStorage(next);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleResetWorkspace = useCallback(() => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && /^oponavarra_/i.test(key)) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      // ignore
    }
    void deletePdfBlob('master-guide');
    const fresh: AppState = {
      ...createEmptyUserAppState(state.userName),
      lastUpdatedAt: Date.now(),
    };
    setState(fresh);
    stateRef.current = fresh;
    writeStateToStorage(fresh);
    setSyncNotice('Espacio vaciado correctamente. Sube tu JSON para cargar tus temas.');
  }, [state.userName]);

  const handleUpdateTribunal = useCallback((patch: Partial<TribunalConfig>) => {
    setState((prev) => ({
      ...prev,
      tribunal: { ...prev.tribunal, ...patch },
    }));
  }, []);

  const handleToggleNormativa = useCallback(
    (id: string) => {
      setState((prev) => {
        const specialty = prev.tribunal.specialty;
        const nextNormativa = prev.normativa.map((item) => {
          if (item.id !== id) return item;
          const nextVerified = !item.verified;
          return {
            ...item,
            verified: nextVerified,
            activeBySpecialty: {
              ...(item.activeBySpecialty ?? {}),
              [specialty]: nextVerified,
            },
          };
        });

        const nextUploaded = (prev.uploadedNormativas ?? []).map((item) => {
          if (item.id !== id) return item;
          const matching = nextNormativa.find((n) => n.id === id);
          const nextVerified = matching ? matching.verified : !item.verified;
          return {
            ...item,
            verified: nextVerified,
            activeBySpecialty: {
              ...(item.activeBySpecialty ?? {}),
              [specialty]: nextVerified,
            },
          };
        });

        const nextState: AppState = {
          ...prev,
          normativa: nextNormativa,
          uploadedNormativas: nextUploaded,
        };
        stateRef.current = nextState;
        writeStateToStorage(nextState);
        return nextState;
      });
    },
    []
  );

  const handleToggleTopicSelection = useCallback((topicId: string) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.map((t) =>
        t.id === topicId ? { ...t, selected: !t.selected } : t
      ),
    }));
  }, []);

  const handleBatchSetTopicsSelected = useCallback(
    (topicIds: string[], selected: boolean) => {
      if (topicIds.length === 0) return;
      const idSet = new Set(topicIds);
      setState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (idSet.has(t.id) ? { ...t, selected } : t)),
      }));
    },
    []
  );

  const handleToggleTopicStudied = useCallback((topicId: string) => {
    const prev = stateRef.current;
    const targetTopic = prev.topics.find((t) => t.id === topicId);
    if (!targetTopic) return;

    const safeTarget = Math.max(1, prev.tribunal.targetTopics || 1);
    const prevReadyCount = prev.topics.filter(
      (t) => t.selected && t.status === 'ready'
    ).length;

    const hasDraftText =
      stripHtmlToPlainText(
        `${targetTopic.intro}\n${targetTopic.body}\n${targetTopic.conclusion}`
      ).trim().length > 180;

    const nextStatus: TopicItem['status'] =
      targetTopic.status === 'ready'
        ? hasDraftText
          ? 'drafting'
          : 'pending'
        : 'ready';

    const nextTopics = prev.topics.map((t) =>
      t.id === topicId
        ? {
            ...t,
            status: nextStatus,
            lastStudiedDaysAgo: nextStatus === 'ready' ? 0 : t.lastStudiedDaysAgo,
            lastModified: 'ahora',
          }
        : t
    );

    const nextReadyCount = nextTopics.filter(
      (t) => t.selected && t.status === 'ready'
    ).length;

    const nextState: AppState = {
      ...prev,
      topics: nextTopics,
    };
    stateRef.current = nextState;
    writeStateToStorage(nextState);
    setState(nextState);

    if (nextStatus === 'ready' && nextReadyCount > prevReadyCount) {
      const prevExactPct = (prevReadyCount / safeTarget) * 100;
      const nextExactPct = (nextReadyCount / safeTarget) * 100;
      const roundedNextPct = Math.round(nextExactPct);
      const milestones: Array<25 | 50 | 75 | 100> = [100, 75, 50, 25];
      const reached = milestones.find(
        (m) => roundedNextPct === m || (prevExactPct < m && nextExactPct >= m)
      );
      if (reached) {
        setMilestoneNotice({
          id: `milestone-${reached}-${Date.now()}`,
          percent: reached,
          message:
            reached === 100
              ? `¡Objetivo alcanzado: 100 % completado (${nextReadyCount} de ${safeTarget} temas estudiados)!`
              : `¡Hito alcanzado: ${reached} % de tu objetivo completado (${nextReadyCount} de ${safeTarget} temas estudiados)!`,
        });
      }
    }
  }, []);

  const handleChangeTopicTanda = useCallback(
    (topicId: string, tanda: 1 | 2 | 3 | 4) => {
      setState((prev) => ({
        ...prev,
        topics: prev.topics.map((t) => (t.id === topicId ? { ...t, tanda } : t)),
      }));
    },
    []
  );

  const handleUpdateAulaApplication = useCallback((topicId: string, value: string) => {
    setState((prev) => ({
      ...prev,
      topics: prev.topics.map((t) =>
        t.id === topicId ? { ...t, aulaApplication: value } : t
      ),
    }));
  }, []);

  const handleToggleMilestone = useCallback((key: string) => {
    setState((prev) => ({
      ...prev,
      completedReviewMilestones: {
        ...prev.completedReviewMilestones,
        [key]: !prev.completedReviewMilestones[key],
      },
    }));
  }, []);

  const handleApplySynergySelection = useCallback(() => {
    setState((prev) => {
      const rec = buildRecommendedSynergySelection(
        prev.topics,
        prev.tribunal.targetTopics
      );
      const nextTopics = prev.topics.map((t) => {
        const syn = getTopicSynergyInfo(t, prev.topics);
        const isSel = rec.selectedIds.has(t.id);
        return {
          ...t,
          selected: isSel,
          tanda: isSel
            ? rec.recommendedTandas.get(t.id) ?? t.tanda
            : t.tanda,
          synergyWith:
            syn.connectedTopics.length > 0
              ? syn.connectedTopics.slice(0, 2).map((c) => `Tema ${c.number}`).join(' y ')
              : t.synergyWith,
          synergyLabel: syn.isSynergy2x1
            ? 'Sinergia 2x1'
            : t.isNavarraSpecific
              ? 'Navarra Específico'
              : null,
        };
      });
      const next = {
        ...prev,
        topics: nextTopics,
      };
      stateRef.current = next;
      writeStateToStorage(next);
      return next;
    });
  }, []);


  const handleOpenTopicWorkspace = useCallback((topicId: string) => {
    setState((prev) => ({
      ...prev,
      activeTopicId: topicId,
      activeScreen: 4,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleUpdateTopic = useCallback((topicId: string, patch: Partial<TopicItem>) => {
    setState((prev) => {
      const next = {
        ...prev,
        topics: prev.topics.map((t) => (t.id === topicId ? { ...t, ...patch } : t)),
      };
      stateRef.current = next;
      writeStateToStorage(next);
      return next;
    });
  }, []);

  const handleStartBlankSheet = useCallback((topicId: string) => {
    setState((prev) => {
      const target = prev.topics.find((t) => t.id === topicId) ?? prev.topics[0];
      if (!target) return prev;
      const keepExistingRecall = prev.blankSheet.topicId === topicId;
      const defaultRecall =
        target.id === 'tema-04' && target.title.toLowerCase().includes('relieve')
          ? DEFAULT_BLANK_SHEET_TEXT
          : '';

      const next = {
        ...prev,
        activeScreen: 5 as ScreenId,
        blankSheet: {
          topicId: target.id,
          titleText: `Tema ${target.number}: ${target.title}`,
          recallText: keepExistingRecall ? prev.blankSheet.recallText : defaultRecall,
          editorFontSize: keepExistingRecall
            ? prev.blankSheet.editorFontSize
            : target.editorFontSize,
          remainingSeconds: keepExistingRecall ? prev.blankSheet.remainingSeconds : 30 * 60,
          initialSeconds: 30 * 60,
          isRunning: true,
          isComparing: false,
        },
      };
      stateRef.current = next;
      writeStateToStorage(next);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleUpdateBlankSheet = useCallback((patch: Partial<BlankSheetSession>) => {
    setState((prev) => {
      const next = {
        ...prev,
        blankSheet: { ...prev.blankSheet, ...patch },
      };
      stateRef.current = next;
      writeStateToStorage(next);
      return next;
    });
  }, []);

  const handleSaveBlankSheetToTopic = useCallback(
    (topicId: string, titleText: string, recallHtml: string) => {
      const nowLabel = formatExactTimestamp();
      setState((prev) => {
        const nextTopics = prev.topics.map((t) => {
          if (t.id !== topicId) return t;
          const existingVersions = ensureTopicVersions(t);
          const newVersion = buildTopicVersion({
            versions: existingVersions,
            originLabel: 'Borrador Folio en Blanco',
            createdAt: nowLabel,
            intro: t.intro,
            body: recallHtml || `<p>${titleText}</p>`,
            conclusion: t.conclusion,
            mnemonics: t.mnemonics,
            idPrefix: 'ver-blank',
          });
          return {
            ...t,
            versions: [...existingVersions, newVersion].slice(-2),
            lastModified: 'ahora',
          };
        });
        const next = { ...prev, topics: nextTopics };
        stateRef.current = next;
        writeStateToStorage(next);
        return next;
      });
    },
    []
  );

  const handleSwitchBlankSheetTopic = useCallback((topicId: string) => {
    setState((prev) => {
      const target = prev.topics.find((t) => t.id === topicId) ?? prev.topics[0];
      if (!target) return prev;
      const defaultRecall =
        target.id === 'tema-04' && target.title.toLowerCase().includes('relieve')
          ? DEFAULT_BLANK_SHEET_TEXT
          : '';

      return {
        ...prev,
        blankSheet: {
          topicId: target.id,
          titleText: `Tema ${target.number}: ${target.title}`,
          recallText: defaultRecall,
          remainingSeconds: 30 * 60,
          initialSeconds: 30 * 60,
          isRunning: false,
          isComparing: false,
        },
      };
    });
  }, []);

  const handleCompleteReviewSession = useCallback(() => {
    setState((prev) => ({
      ...prev,
      reviewSessionsCount: prev.reviewSessionsCount + 1,
      topics: prev.topics.map((t) =>
        t.id === prev.blankSheet.topicId
          ? { ...t, lastStudiedDaysAgo: 0, lastModified: 'hoy' }
          : t
      ),
    }));
  }, []);

  const handleDismissMilestone = useCallback(() => {
    setMilestoneNotice(null);
  }, []);

  const handleOptimizeBlock = useCallback(
    (blockName: string) => {
      setState((prev) => {
        const blockTopics = prev.topics.filter(
          (t) => (t.block?.trim() || 'Bloque General') === blockName
        );
        if (blockTopics.length < 2) return prev;

        const referenceTopic = [...blockTopics].sort((a, b) => {
          const aReady = a.status === 'ready' ? 1 : 0;
          const bReady = b.status === 'ready' ? 1 : 0;
          if (aReady !== bReady) return bReady - aReady;
          const aLen = stripHtmlToPlainText(a.intro + a.conclusion).length;
          const bLen = stripHtmlToPlainText(b.intro + b.conclusion).length;
          return bLen - aLen;
        })[0];

        const nowLabel = new Date().toLocaleString('es-ES', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });

        const nextTopics = prev.topics.map((topic) => {
          if (
            (topic.block?.trim() || 'Bloque General') !== blockName ||
            topic.id === referenceTopic.id
          ) {
            return topic;
          }
          if (
            topic.intro === referenceTopic.intro &&
            topic.conclusion === referenceTopic.conclusion
          ) {
            return topic;
          }

          const versions = [...(topic.versions ?? [])];
          const hasPriorText =
            stripHtmlToPlainText(topic.intro).trim().length > 0 ||
            stripHtmlToPlainText(topic.body).trim().length > 0 ||
            stripHtmlToPlainText(topic.conclusion).trim().length > 0;
          const alreadySaved = versions.some(
            (v) =>
              v.intro === topic.intro &&
              v.body === topic.body &&
              v.conclusion === topic.conclusion
          );

          if (hasPriorText && !alreadySaved) {
            versions.push({
              id: `ver-block-prev-${Date.now()}-${topic.number}`,
              label: `v${versions.length + 1} · Borrador previo`,
              createdAt: nowLabel,
              intro: topic.intro,
              body: topic.body,
              conclusion: topic.conclusion,
            });
          }

          return {
            ...topic,
            intro: referenceTopic.intro,
            conclusion: referenceTopic.conclusion,
            synergyWith: `Tema ${referenceTopic.number}`,
            synergyLabel: `Bloque ${blockName}`,
            versions,
            lastModified: 'ahora',
          };
        });

        const next = { ...prev, topics: nextTopics };
        stateRef.current = next;
        writeStateToStorage(next);
        return next;
      });
    },
    []
  );

  const handleExportJson = useCallback(() => {
    exportStateAsJson(stateRef.current);
    setSyncNotice('Copia de seguridad en archivo JSON descargada con éxito.');
  }, []);

  const handleImportJson = useCallback(async (file: File) => {
    try {
      const imported = await importStateFromJsonFile(file);
      const hydrated = hydrateLoadedState(imported, { allowEmptyTopics: true });
      setState(hydrated);
      writeStateToStorage(hydrated);
      stateRef.current = hydrated;
      setSyncNotice('Copia de seguridad importada con éxito.');
    } catch (err: unknown) {
      setSyncNotice(err instanceof Error ? err.message : 'Error al importar archivo JSON.');
    }
  }, []);

  const handleLoadTopicsFromJson = useCallback(
    (importedTopics: TopicItem[], fileName: string, sizeLabel: string) => {
      if (!importedTopics || importedTopics.length === 0) return;
      const nowLabel = formatExactTimestamp();

      setState((prev) => {
        const prevByNumber = new Map(prev.topics.map((t) => [t.number, t]));
        const mergedImportedTopics: TopicItem[] = importedTopics.map((imp) => {
          const previous = prevByNumber.get(imp.number);
          if (!previous) {
            return {
              ...imp,
              versions:
                imp.status === 'pending' && !imp.intro && !imp.body && !imp.conclusion
                  ? []
                  : ensureTopicVersions(imp),
            };
          }

          const previousCustomVersions = (previous.versions ?? []).filter(
            (v) => !isBaseVersionOnly(v)
          );

          const hasUnsavedCustomDraft =
            previousCustomVersions.length > 0 &&
            !isAutoPlaceholderText(previous) &&
            isTopicContentDifferent(
              previous,
              previousCustomVersions[previousCustomVersions.length - 1]
            );

          const accumulatedVersions = [...previousCustomVersions];
          if (hasUnsavedCustomDraft) {
            accumulatedVersions.push(
              buildTopicVersion({
                versions: accumulatedVersions,
                originLabel: 'Borrador previo',
                createdAt: nowLabel,
                intro: previous.intro,
                body: previous.body,
                conclusion: previous.conclusion,
                mnemonics: previous.mnemonics,
                idPrefix: 'ver-prev',
              })
            );
          }

          const hasImportedBoxes = Boolean(
            imp.intro.trim() || imp.body.trim() || imp.conclusion.trim()
          );

          if (!hasImportedBoxes && imp.status === 'pending') {
            return {
              ...imp,
              versions: accumulatedVersions,
            };
          }

          const jsonBaseVersion = buildTopicVersion({
            versions: accumulatedVersions,
            originLabel: 'Base JSON',
            displayDetail: fileName,
            createdAt: nowLabel,
            intro: imp.intro,
            body: imp.body,
            conclusion: imp.conclusion,
            mnemonics: imp.mnemonics,
            idPrefix: 'ver-json',
          });

          return {
            ...imp,
            versions: [...accumulatedVersions, jsonBaseVersion],
          };
        });

        const total = mergedImportedTopics.length;
        const ballsDrawn = prev.tribunal.ballsDrawn || 5;
        const sweet = computeSweetSpot(total, ballsDrawn).sweetTopics;
        const currentActive = mergedImportedTopics.find(
          (t) => t.id === prev.activeTopicId || t.number === prev.topics.find((pt) => pt.id === prev.activeTopicId)?.number
        );
        const firstActive =
          currentActive ??
          mergedImportedTopics.find((t) => t.status === 'ready') ??
          mergedImportedTopics[0];

        const nextState: AppState = {
          ...prev,
          activeTopicId: firstActive?.id ?? prev.activeTopicId,
          topics: mergedImportedTopics,
          specialtyTopicsCache: {},
          tribunal: {
            ...prev.tribunal,
            specialty: 'geografia-historia',
            totalTopics: total,
            ballsDrawn,
            targetTopics: Math.min(total, Math.max(1, sweet)),
            uploadedGuideName: fileName,
            uploadedGuideSize: sizeLabel,
            extractedTopicsCount: total,
            extractedEpigraphs: mergedImportedTopics
              .slice(0, 5)
              .map((t) => `Tema ${t.number}: ${t.title} (${t.block})`),
          },
          blankSheet: firstActive
            ? {
                ...prev.blankSheet,
                topicId: firstActive.id,
                titleText: `Tema ${firstActive.number}: ${firstActive.title}`,
                recallText: '',
                remainingSeconds: 30 * 60,
                initialSeconds: 30 * 60,
                isRunning: false,
                isComparing: false,
              }
            : prev.blankSheet,
        };

        stateRef.current = nextState;
        writeStateToStorage(nextState);
        return nextState;
      });

      const developedCount = importedTopics.filter(
        (t) => t.status === 'ready' && (t.intro || t.body || t.conclusion)
      ).length;
      setSyncNotice(
        developedCount > 0
          ? `Cargados ${importedTopics.length} temas desde "${fileName}" (${developedCount} con esquema sintetizado en Cajas 1, 2 y 3).`
          : `Cargados ${importedTopics.length} temas desde "${fileName}" en toda la aplicación.`
      );
    },
    []
  );

  const syncStoredMasterJson = useCallback(
    async (options?: { silentIfUnchanged?: boolean }): Promise<number> => {
      const currentGuideName = stateRef.current.tribunal.uploadedGuideName;
      const isJsonGuide = Boolean(currentGuideName?.toLowerCase().endsWith('.json'));
      if (!currentGuideName || !isJsonGuide) return 0;

      let jsonText: string | null = null;
      const resolvedFileName = currentGuideName;

      const masterBlob = await getPdfBlob('master-guide');
      if (
        masterBlob &&
        (masterBlob.type === 'application/json' || isJsonGuide)
      ) {
        try {
          const txt = await masterBlob.text();
          if (txt.trim().startsWith('{') || txt.trim().startsWith('[')) {
            jsonText = txt;
          }
        } catch {
          // Ignore invalid blob read
        }
      }

      if (
        !jsonText &&
        isJsonGuide &&
        currentGuideName &&
        /temario.?geografia.?historia.?72/i.test(currentGuideName)
      ) {
        try {
          const resp = await fetch('/assets/aistudio/temario_geografia_historia_72_temas_024b18ab.json');
          if (resp.ok) {
            jsonText = await resp.text();
          }
        } catch {
          // Ignore network fallback failure
        }
      }

      if (!jsonText) return 0;

      const parsedTopics = parseTopicsJsonFile(
        jsonText,
        resolvedFileName,
        'Decreto Foral 67/2022'
      );
      if (!parsedTopics || parsedTopics.length === 0) return 0;

      const parsedByNumber = new Map(parsedTopics.map((p) => [p.number, p]));
      const nowLabel = formatExactTimestamp();
      let updatedBoxesCount = 0;
      let anyChanged = false;

      setState((prev) => {
        const prevByNumber = new Map(prev.topics.map((t) => [t.number, t]));

        const nextTopics: TopicItem[] = parsedTopics.map((imp) => {
          const existing = prevByNumber.get(imp.number);
          const hasImpContent = Boolean(
            imp.intro.trim() || imp.body.trim() || imp.conclusion.trim()
          );

          if (!existing) {
            anyChanged = true;
            if (hasImpContent) updatedBoxesCount += 1;
            return imp;
          }

          const customVersions = (existing.versions ?? []).filter(
            (v) => !isBaseVersionOnly(v)
          );
          const hasUserWork =
            customVersions.length > 0 ||
            (!isAutoPlaceholderText(existing) &&
              stripHtmlToPlainText(existing.body).trim().length > 0 &&
              existing.versions?.some((v) => !isBaseVersionOnly(v)));

          if (hasImpContent) {
            const alreadySynced =
              !isTopicContentDifferent(existing, imp) &&
              existing.status === 'ready' &&
              existing.title === imp.title;

            if (alreadySynced) {
              return existing;
            }

            if (hasUserWork) {
              return existing;
            }

            anyChanged = true;
            updatedBoxesCount += 1;

            const baseJsonVer = buildTopicVersion({
              versions: customVersions,
              originLabel: 'Base JSON',
              displayDetail: resolvedFileName,
              createdAt: nowLabel,
              intro: imp.intro,
              body: imp.body,
              conclusion: imp.conclusion,
              mnemonics: imp.mnemonics,
              idPrefix: 'ver-json',
            });

            return {
              ...existing,
              title: imp.title,
              block: imp.block,
              status: 'ready',
              intro: imp.intro,
              body: imp.body,
              conclusion: imp.conclusion,
              jsonContent: imp.jsonContent,
              versions: [...customVersions, baseJsonVer],
              lastModified: 'ahora',
            };
          }

          // Tema con esquema vacío []: limpiar textos placeholder si no hay trabajo del usuario
          if (
            !hasUserWork &&
            (stripHtmlToPlainText(existing.intro).trim().length > 0 ||
              stripHtmlToPlainText(existing.body).trim().length > 0 ||
              stripHtmlToPlainText(existing.conclusion).trim().length > 0 ||
              existing.title !== imp.title)
          ) {
            anyChanged = true;
            return {
              ...existing,
              title: imp.title,
              block: imp.block,
              status: 'pending',
              intro: '',
              body: '',
              conclusion: '',
              jsonContent: undefined,
              versions: [],
              lastModified: 'ahora',
            };
          }

          return existing;
        });

        // Conservar temas extra personalizados creados manualmente fuera del JSON
        for (const oldTopic of prev.topics) {
          if (!parsedByNumber.has(oldTopic.number)) {
            nextTopics.push(oldTopic);
          }
        }
        nextTopics.sort((a, b) => Number(a.number) - Number(b.number));

        if (!anyChanged) return prev;

        const nextTotal = nextTopics.length;
        const nextState: AppState = {
          ...prev,
          topics: nextTopics,
          tribunal: {
            ...prev.tribunal,
            totalTopics: nextTotal,
            extractedTopicsCount: parsedTopics.length,
            extractedEpigraphs: parsedTopics
              .slice(0, 5)
              .map((t) => `Tema ${t.number}: ${t.title} (${t.block})`),
          },
        };
        stateRef.current = nextState;
        writeStateToStorage(nextState);
        return nextState;
      });

      const developedTotal = parsedTopics.filter(
        (t) => t.status === 'ready' && (t.intro || t.body || t.conclusion)
      ).length;

      if (anyChanged || !options?.silentIfUnchanged) {
        setSyncNotice(
          `Sincronizados ${developedTotal} temas con esquema desde "${resolvedFileName}" en Cajas 1, 2 y 3.`
        );
      }

      return updatedBoxesCount > 0 ? updatedBoxesCount : developedTotal;
    },
    []
  );

  useEffect(() => {
    void syncStoredMasterJson({ silentIfUnchanged: true });
  }, [syncStoredMasterJson]);

  const activeTopic =
    state.topics.find((t) => t.id === state.activeTopicId) ?? state.topics[0];
  const activeSpecialtyLabel =
    SPECIALTIES.find((s) => s.id === state.tribunal.specialty)?.label ?? 'Geografía e Historia';

  const headerUserInfo: WelcomeUserInfo | null = firebaseUser
    ? {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName,
        email: firebaseUser.email,
        photoURL: firebaseUser.photoURL,
      }
    : null;

  if (showInicio) {
    return (
      <WelcomeScreen
        authReady={authReady}
        user={headerUserInfo}
        isLoggingIn={isLoggingIn}
        isLoadingWorkspace={isLoadingWorkspace}
        authError={authError}
        assignedTopicsCount={state.topics.length}
        specialtyLabel={activeSpecialtyLabel}
        onGoogleLogin={() => void handleGoogleLogin()}
        onLogout={() => void handleLogout()}
        onEnterWorkspace={() => setShowInicio(false)}
      />
    );
  }

  const mainContainerWidthClass =
    activeViewSize === 'M'
      ? 'max-w-[960px]'
      : activeViewSize === 'XL'
        ? 'max-w-none lg:px-8'
        : 'max-w-[1440px]';

  const mainSpacingClass =
    activeViewSize === 'M'
      ? 'space-y-3 py-3 sm:py-4'
      : activeViewSize === 'XL'
        ? 'space-y-5 py-5 sm:py-6'
        : 'space-y-4 py-4 sm:py-5';

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <Header
        activeScreen={state.activeScreen}
        specialty={state.tribunal.specialty}
        textSize={activeTextSize}
        viewSize={activeViewSize}
        currentUser={headerUserInfo}
        isCloudSyncing={isCloudSyncing}
        onOpenInicio={() => setShowInicio(true)}
        onLogout={() => void handleLogout()}
        onSelectScreen={handleSelectScreen}
        onChangeTextSize={(size) =>
          setState((prev) => ({ ...prev, textSize: size }))
        }
        onChangeViewSize={(size) =>
          setState((prev) => ({ ...prev, viewSize: size }))
        }
        onResetWorkspace={handleResetWorkspace}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <main className={`flex-1 ${mainContainerWidthClass} w-full mx-auto px-3 sm:px-6 ${mainSpacingClass} pb-10 md:pb-16 transition-all`}>
        {syncNotice && (
          <div className="no-print bg-salviaLight/80 border border-salvia/35 text-salvia rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="p-0.5 rounded hover:bg-white/60"
              aria-label="Cerrar aviso"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {milestoneNotice && (
          <div className="no-print">
            <MilestoneBanner
              notice={milestoneNotice}
              onDismiss={handleDismissMilestone}
            />
          </div>
        )}

        {state.activeScreen === 1 && (
          <ScreenDiagnostic
            tribunal={state.tribunal}
            normativa={state.normativa}
            topics={state.topics}
            reviewSessionsCount={state.reviewSessionsCount}
            streakDays={state.streakDays}
            onUpdateTribunal={handleUpdateTribunal}
            onApplyExtractedSyllabus={handleApplyExtractedSyllabus}
            onLoadTopicsFromJson={handleLoadTopicsFromJson}
            onSyncStoredJson={() => syncStoredMasterJson({ silentIfUnchanged: false })}
            onUploadLegislationFiles={handleUploadLegislationFiles}
            onDeleteNormativa={handleDeleteNormativa}
            onToggleNormativa={handleToggleNormativa}
            onResetWorkspace={handleResetWorkspace}
            onNextScreen={() => handleSelectScreen(2)}
            onGoToDashboard={() => handleSelectScreen(3)}
          />
        )}

        {state.activeScreen === 2 && (
          <ScreenPlanner
            topics={state.topics}
            targetTopics={state.tribunal.targetTopics}
            tribunal={state.tribunal}
            normativa={state.normativa}
            completedMilestones={state.completedReviewMilestones}
            onToggleTopicSelection={handleToggleTopicSelection}
            onBatchSetTopicsSelected={handleBatchSetTopicsSelected}
            onToggleTopicStudied={handleToggleTopicStudied}
            onChangeTopicTanda={handleChangeTopicTanda}
            onUpdateAulaApplication={handleUpdateAulaApplication}
            onToggleMilestone={handleToggleMilestone}
            onOpenTopicWorkspace={handleOpenTopicWorkspace}
            onBackToDiagnostic={() => handleSelectScreen(1)}
            onGoToDashboard={() => handleSelectScreen(3)}
            onApplySynergySelection={handleApplySynergySelection}
          />
        )}

        {state.activeScreen === 3 && (
          <ScreenDashboard
            topics={state.topics}
            tribunal={state.tribunal}
            reviewSessionsCount={state.reviewSessionsCount}
            streakDays={state.streakDays}
            onOpenTopic={handleOpenTopicWorkspace}
            onStartBlankSheet={handleStartBlankSheet}
            onToggleTopicSelection={handleToggleTopicSelection}
            onToggleTopicStudied={handleToggleTopicStudied}
            onOptimizeBlock={handleOptimizeBlock}
            onGoToDiagnostic={() => handleSelectScreen(1)}
          />
        )}

        {state.activeScreen === 4 &&
          ((activeTopic ?? state.topics[0]) ? (
            <ScreenWorkspace
              topic={activeTopic ?? state.topics[0]}
              allTopics={state.topics}
              specialty={state.tribunal.specialty}
              normativa={state.normativa}
              onSelectTopic={(topicId) =>
                setState((prev) => ({ ...prev, activeTopicId: topicId }))
              }
              onUpdateTopic={handleUpdateTopic}
              onSaveNow={handleSaveNow}
              onBackToDashboard={() => handleSelectScreen(3)}
              onGoToBlankSheet={handleStartBlankSheet}
            />
          ) : (
            <section className="bg-white rounded-xl border border-slate-200 p-6 text-center space-y-2.5 shadow-xs">
              <p className="text-sm font-bold text-ink">
                No hay temas cargados todavía en Espacio Tema.
              </p>
              <p className="text-xs text-inkMuted">
                Ve a 1. Diagnóstico para subir tu temario en JSON y cargar todos los temas.
              </p>
              <button
                type="button"
                onClick={() => handleSelectScreen(1)}
                className="px-3 py-1.5 rounded-md bg-slateBlue hover:bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                Ir a 1. Diagnóstico
              </button>
            </section>
          ))}

        {state.activeScreen === 5 && (
          <ScreenBlankSheet
            blankSheet={state.blankSheet}
            topics={state.topics}
            specialtyLabel={activeSpecialtyLabel}
            onUpdateBlankSheet={handleUpdateBlankSheet}
            onSaveNow={handleSaveNow}
            onSaveToTopicVersion={handleSaveBlankSheetToTopic}
            onSwitchBlankSheetTopic={handleSwitchBlankSheetTopic}
            onCompleteReviewSession={handleCompleteReviewSession}
            onGoToWorkspace={handleOpenTopicWorkspace}
          />
        )}
      </main>
    </div>
  );
}
