import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Header } from './components/Header';
import { MilestoneBanner } from './components/MilestoneBanner';
import { PdfBookmarkModal } from './components/PdfBookmarkModal';
import { ScreenBlankSheet } from './components/ScreenBlankSheet';
import { ScreenDashboard } from './components/ScreenDashboard';
import { ScreenDiagnostic } from './components/ScreenDiagnostic';
import { ScreenPlanner } from './components/ScreenPlanner';
import { ScreenWorkspace } from './components/ScreenWorkspace';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  createInitialAppState,
  DEFAULT_BLANK_SHEET_TEXT,
  SPECIALTIES,
} from './data/initialData';
import type {
  AppState,
  BlankSheetSession,
  NormativaItem,
  ScreenId,
  SpecialtyId,
  TopicItem,
  TribunalConfig,
} from './types';
import { exportStateAsJson, importStateFromJsonFile } from './utils/localBackup';
import { deletePdfBlob, savePdfBlob } from './utils/pdfStorage';
import { computeSweetSpot } from './utils/probability';
import { stripHtmlToPlainText } from './utils/richText';
import {
  buildRecommendedSynergySelection,
  getTopicSynergyInfo,
} from './utils/synergyEngine';
import {
  parseUploadedLegislationFile,
  type ExtractedSyllabusTopic,
} from './utils/syllabusParser';
import {
  buildTopicVersion,
  ensureTopicVersions,
  formatExactTimestamp,
} from './utils/versionHistory';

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

function matchBaseNormativa(base: NormativaItem, uploaded: NormativaItem): boolean {
  const normCode = (str: string) => str.toLowerCase().replace(/[^a-z0-9]/g, '');
  const baseC = normCode(base.code);
  const upC = normCode(uploaded.code);
  const upF = normCode(uploaded.fileName || '');
  const upT = normCode(uploaded.title || '');

  // 67/2022
  if (baseC.includes('672022') || base.id === 'df-67-2022') {
    return upC.includes('672022') || upF.includes('672022') || upF.includes('df67') || upT.includes('672022');
  }
  // 64/2022
  if (baseC.includes('642022') || base.id === 'of-64-2022') {
    return upC.includes('642022') || upF.includes('642022') || upF.includes('df64') || upF.includes('of64') || upT.includes('642022');
  }
  // 72/2021
  if (baseC.includes('722021') || base.id === 'df-72-2021') {
    return upC.includes('722021') || upF.includes('722021') || upF.includes('df72') || upT.includes('722021');
  }
  return false;
}

function mergeNormativaWithUploaded(
  baseNormativa: NormativaItem[],
  uploadedNormativas: NormativaItem[],
  specialty: SpecialtyId
): NormativaItem[] {
  const officialOnly = baseNormativa.filter((n) => !n.isUploaded);
  const consumedUploadedIds = new Set<string>();

  // Attach uploaded PDF to base official decree if matched
  const mergedOfficial = officialOnly.map((base) => {
    const matched = uploadedNormativas.find(
      (up) => !consumedUploadedIds.has(up.id) && matchBaseNormativa(base, up)
    );
    if (matched) {
      consumedUploadedIds.add(matched.id);
      return {
        ...base,
        isUploaded: true,
        fileId: matched.fileId,
        fileName: matched.fileName,
        fileSize: matched.fileSize,
        verified: matched.verified ?? base.verified,
      };
    }
    return base;
  });

  const remainingUploaded = uploadedNormativas
    .filter((item) => !consumedUploadedIds.has(item.id))
    .map((item) => ({
      ...item,
      verified: item.activeBySpecialty?.[specialty] ?? item.verified ?? true,
    }));

  return [...mergedOfficial, ...remainingUploaded];
}

function hydrateLoadedState(parsed: Partial<AppState>): AppState {
  const spec: SpecialtyId = 'geografia-historia';
  const fallback = createInitialAppState(spec);

  // If old storage contained another specialty, migrate cleanly to Geografía e Historia
  if (parsed.tribunal?.specialty && (parsed.tribunal.specialty as string) !== 'geografia-historia') {
    return fallback;
  }

  const uploaded = Array.isArray(parsed.uploadedNormativas)
    ? parsed.uploadedNormativas
    : Array.isArray(parsed.normativa)
      ? parsed.normativa.filter((n) => n.isUploaded)
      : [];

  const rawNormativa =
    Array.isArray(parsed.normativa) && parsed.normativa.length > 0
      ? parsed.normativa.filter((n) => !n.isUploaded)
      : fallback.normativa;

  const mergedNormativa = mergeNormativaWithUploaded(
    rawNormativa.length > 0 ? rawNormativa : fallback.normativa,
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

  const rawTopics =
    Array.isArray(parsed.topics) && parsed.topics.length > 0
      ? parsed.topics
      : fallback.topics;

  const normalizedTopics = rawTopics.map((t) => ({
    ...t,
    versions: ensureTopicVersions(t),
  }));

  return {
    ...fallback,
    ...parsed,
    activeScreen: validScreen,
    userName: sanitizedUserName,
    dismissedMilestones: Array.isArray(parsed.dismissedMilestones)
      ? parsed.dismissedMilestones
      : fallback.dismissedMilestones,
    tribunal: {
      ...fallback.tribunal,
      ...(parsed.tribunal ?? {}),
      specialty: 'geografia-historia',
      daysUntilExam: parsed.tribunal?.daysUntilExam ?? fallback.tribunal.daysUntilExam ?? 180,
      weeklyStudyHours:
        parsed.tribunal?.weeklyStudyHours ?? fallback.tribunal.weeklyStudyHours ?? 20,
    },
    blankSheet: { ...fallback.blankSheet, ...(parsed.blankSheet ?? {}) },
    uploadedNormativas: uploaded,
    normativa: mergedNormativa,
    topics: normalizedTopics,
    specialtyTopicsCache: {},
    specialtyNormativaCache: {},
    lastUpdatedAt: typeof parsed.lastUpdatedAt === 'number' ? parsed.lastUpdatedAt : Date.now(),
  };
}

function loadSavedState(): AppState {
  try {
    const primaryRaw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    const legacyRaw = !primaryRaw
      ? window.localStorage.getItem(LEGACY_PROFILE_STORAGE_KEY)
      : null;
    const raw = primaryRaw || legacyRaw;
    const baseState = raw
      ? hydrateLoadedState(JSON.parse(raw) as Partial<AppState>)
      : hydrateLoadedState({});
    return mergeLegacyDraftsIntoState(baseState);
  } catch {
    return hydrateLoadedState({});
  }
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadSavedState());
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [pdfModalTarget, setPdfModalTarget] = useState<{
    topicId: string;
    sourceId?: string | null;
  } | null>(null);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  // Auto-dismiss global notices after 5 seconds
  useEffect(() => {
    if (!syncNotice) return;
    const timer = window.setTimeout(() => setSyncNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [syncNotice]);

  useEffect(() => {
    const timestamped: AppState = { ...state, lastUpdatedAt: Date.now() };
    stateRef.current = timestamped;
    writeStateToStorage(timestamped);
  }, [state]);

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
  }, []);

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
            intro: `El estudio de "${ext.title}" constituye un eje esencial del bloque ${ext.block} conforme a la normativa vigente en la Comunidad Foral de Navarra.`,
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
            verified: true,
            isUploaded: true,
            fileId,
            fileName: file.name,
            fileSize: sizeLabel,
            uploadedAt: new Date().toISOString(),
            specialtyScope: 'geografia-historia',
            activeBySpecialty: {
              'geografia-historia': true,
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
      const currentUploaded =
        prev.uploadedNormativas ?? prev.normativa.filter((n) => n.isUploaded);
      const nextUploaded = currentUploaded.filter((n) => n.id !== id);
      const nextNormativa = prev.normativa.filter((n) => n.id !== id);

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
    const fresh: AppState = hydrateLoadedState({
      ...createInitialAppState(state.tribunal.specialty, state.userName),
      lastUpdatedAt: Date.now(),
    });
    setState(fresh);
    stateRef.current = fresh;
    writeStateToStorage(fresh);
    setSyncNotice('Datos restaurados por defecto correctamente.');
  }, [state.tribunal.specialty, state.userName]);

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

  const handleAddCustomTopic = useCallback(
    (
      number: string,
      title: string,
      block: string,
      tanda: 1 | 2 | 3 | 4,
      isNavarra: boolean
    ) => {
      const paddedNumber = number.padStart(2, '0');
      const newTopic: TopicItem = {
        id: `tema-custom-${Date.now()}`,
        number: paddedNumber,
        title,
        block: block || 'Bloque General',
        status: 'drafting',
        synergyWith: null,
        synergyLabel: isNavarra ? 'Navarra Específico' : null,
        isNavarraSpecific: isNavarra,
        tanda,
        selected: true,
        normativaCode: 'DF 67/2022 · Currículo CFN',
        aulaApplication: `Situación de Aprendizaje en Navarra para ${title}.`,
        tribunalTip:
          'Conecta los saberes básicos con el Decreto Foral 67/2022 y medidas DUA (DF 72/2021).',
        intro: `El estudio de "${title}" resulta clave en la programación didáctica de Secundaria conforme al Decreto Foral 67/2022 de Navarra.`,
        body: `1. MARCO CONCEPTUAL Y CIENTÍFICO\nDesarrolla aquí los epígrafes centrales del tema.\n\n2. PROYECCIÓN EN LA COMUNIDAD FORAL DE NAVARRA\nEjemplos y referencias contextualizadas en el territorio navarro.`,
        conclusion: `En el aula navarra (DF 67/2022 y OF 64/2022), este tema fundamenta una Situación de Aprendizaje inclusiva bajo el DF 72/2021.`,
        mnemonics: [],
        sources: [],
        lastModified: 'ahora',
        lastStudiedDaysAgo: 0,
        nextReviewStage: 'R1',
      };

      setState((prev) => ({
        ...prev,
        topics: [...prev.topics, newTopic].sort((a, b) => Number(a.number) - Number(b.number)),
      }));
    },
    []
  );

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
            versions: [...existingVersions, newVersion],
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

  const handleDismissMilestone = useCallback((milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      dismissedMilestones: prev.dismissedMilestones.includes(milestoneId)
        ? prev.dismissedMilestones
        : [...prev.dismissedMilestones, milestoneId],
    }));
  }, []);

  const handleUpsertTopicsFromPdf = useCallback(
    (importedTopics: TopicItem[]) => {
      setState((prev) => {
        const nextTopics = [...prev.topics];

        for (const imp of importedTopics) {
          const existingIdx = nextTopics.findIndex((t) => t.number === imp.number);
          if (existingIdx >= 0) {
            const existing = nextTopics[existingIdx];
            const existingVersions = [...(existing.versions ?? [])];
            const hasPriorText =
              stripHtmlToPlainText(existing.intro).trim().length > 0 ||
              stripHtmlToPlainText(existing.body).trim().length > 0 ||
              stripHtmlToPlainText(existing.conclusion).trim().length > 0;
            const alreadySaved = existingVersions.some(
              (v) =>
                v.intro === existing.intro &&
                v.body === existing.body &&
                v.conclusion === existing.conclusion
            );

            if (hasPriorText && !alreadySaved) {
              existingVersions.push({
                id: `ver-prev-${Date.now()}-${existing.number}`,
                label: `v${existingVersions.length + 1} · Borrador previo`,
                createdAt: new Date().toLocaleString('es-ES', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                intro: existing.intro,
                body: existing.body,
                conclusion: existing.conclusion,
              });
            }

            const newAiVersions = (imp.versions ?? []).map((v, idx) => ({
              ...v,
              label: `v${existingVersions.length + idx + 1} · Resumen IA Normativa`,
            }));

            nextTopics[existingIdx] = {
              ...existing,
              title: imp.title || existing.title,
              block: imp.block || existing.block,
              status: imp.status,
              selected: importedTopics.length <= 5 ? true : existing.selected,
              normativaCode: imp.normativaCode || existing.normativaCode,
              aulaApplication: imp.aulaApplication || existing.aulaApplication,
              tribunalTip: imp.tribunalTip || existing.tribunalTip,
              intro: imp.intro,
              body: imp.body,
              conclusion: imp.conclusion,
              jsonContent: imp.jsonContent ?? existing.jsonContent,
              versions: [...existingVersions, ...newAiVersions],
              mnemonics: imp.mnemonics.length > 0 ? imp.mnemonics : existing.mnemonics,
              sources: [...imp.sources, ...existing.sources],
              pdfStartPage: imp.pdfStartPage ?? existing.pdfStartPage,
              lastModified: 'ahora',
            };
          } else {
            nextTopics.push(imp);
          }
        }

        nextTopics.sort((a, b) => Number(a.number) - Number(b.number));
        const nextTotal = Math.max(prev.tribunal.totalTopics, nextTopics.length);
        const next = {
          ...prev,
          topics: nextTopics,
          tribunal:
            nextTotal !== prev.tribunal.totalTopics
              ? { ...prev.tribunal, totalTopics: nextTotal }
              : prev.tribunal,
        };
        stateRef.current = next;
        writeStateToStorage(next);
        return next;
      });
    },
    []
  );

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
      const hydrated = hydrateLoadedState(imported);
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
            return { ...imp, versions: ensureTopicVersions(imp) };
          }

          const previousCustomVersions = (previous.versions ?? []).filter(
            (v) => v.originLabel !== 'Base inicial' && !v.label.includes('Base inicial')
          );

          const hasUnsavedCustomDraft =
            previousCustomVersions.length > 0 &&
            isTopicContentDifferent(previous, previousCustomVersions[previousCustomVersions.length - 1]);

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
        const firstActive = mergedImportedTopics[0];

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
      setSyncNotice(
        `¡Cargados ${importedTopics.length} temas con su título y contenido desde "${fileName}" en toda la aplicación!`
      );
    },
    []
  );

  const activeTopic =
    state.topics.find((t) => t.id === state.activeTopicId) ?? state.topics[0];
  const activeSpecialtyLabel =
    SPECIALTIES.find((s) => s.id === state.tribunal.specialty)?.label ?? 'Geografía e Historia';

  if (!state.userName) {
    return (
      <WelcomeScreen
        onSubmitName={(name) =>
          setState((prev) => ({
            ...prev,
            userName: name,
            activeScreen: 1,
          }))
        }
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-paper text-ink">
      <Header
        activeScreen={state.activeScreen}
        specialty={state.tribunal.specialty}
        onSelectScreen={handleSelectScreen}
        onResetWorkspace={handleResetWorkspace}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 pb-16 space-y-4">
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

        {(state.activeScreen === 1 || state.activeScreen === 2 || state.activeScreen === 3) && (
          <div className="no-print">
            <MilestoneBanner
              topics={state.topics}
              targetTopics={state.tribunal.targetTopics}
              streakDays={state.streakDays}
              dismissedMilestones={state.dismissedMilestones}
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
            onChangeTopicTanda={handleChangeTopicTanda}
            onUpdateAulaApplication={handleUpdateAulaApplication}
            onToggleMilestone={handleToggleMilestone}
            onOpenTopicWorkspace={handleOpenTopicWorkspace}
            onBackToDiagnostic={() => handleSelectScreen(1)}
            onGoToDashboard={() => handleSelectScreen(3)}
            onAddCustomTopic={handleAddCustomTopic}
            onApplySynergySelection={handleApplySynergySelection}
          />
        )}

        {state.activeScreen === 3 && (
          <ScreenDashboard
            topics={state.topics}
            tribunal={state.tribunal}
            normativa={state.normativa}
            reviewSessionsCount={state.reviewSessionsCount}
            streakDays={state.streakDays}
            onOpenTopic={handleOpenTopicWorkspace}
            onStartBlankSheet={handleStartBlankSheet}
            onOpenPdfModal={(topicId, sourceId) =>
              setPdfModalTarget({ topicId, sourceId })
            }
            onUpsertTopicsFromPdf={handleUpsertTopicsFromPdf}
            onLoadTopicsFromJson={handleLoadTopicsFromJson}
            onToggleTopicSelection={handleToggleTopicSelection}
            onOptimizeBlock={handleOptimizeBlock}
          />
        )}

        {state.activeScreen === 4 && activeTopic && (
          <ScreenWorkspace
            topic={activeTopic}
            allTopics={state.topics}
            specialty={state.tribunal.specialty}
            normativa={state.normativa}
            uploadedGuideName={state.tribunal.uploadedGuideName}
            uploadedGuideSize={state.tribunal.uploadedGuideSize}
            onSelectTopic={(topicId) =>
              setState((prev) => ({ ...prev, activeTopicId: topicId }))
            }
            onUpdateTopic={handleUpdateTopic}
            onSaveNow={handleSaveNow}
            onOpenPdfModal={(topicId, sourceId) =>
              setPdfModalTarget({ topicId, sourceId })
            }
            onBackToDashboard={() => handleSelectScreen(3)}
            onGoToBlankSheet={handleStartBlankSheet}
          />
        )}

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

      {pdfModalTarget && (() => {
        const modalTopic = state.topics.find((t) => t.id === pdfModalTarget.topicId);
        if (!modalTopic) return null;
        return (
          <PdfBookmarkModal
            topic={modalTopic}
            initialSourceId={pdfModalTarget.sourceId}
            masterGuideName={state.tribunal.uploadedGuideName}
            onUpdateTopic={handleUpdateTopic}
            onClose={() => setPdfModalTarget(null)}
          />
        );
      })()}
    </div>
  );
}
