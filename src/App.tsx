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
import { UserAccountsModal } from './components/UserAccountsModal';
import { WelcomeScreen } from './components/WelcomeScreen';
import {
  ALL_INITIAL_TOPICS,
  ALL_SYSTEMS_TOPICS,
  createInitialAppState,
  DEFAULT_BLANK_SHEET_FP_TEXT,
  DEFAULT_BLANK_SHEET_TEXT,
  INITIAL_NORMATIVA,
  INITIAL_NORMATIVA_FP,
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
import {
  exportStateAsJson,
  getActiveProfileId,
  importStateFromJsonFile,
  loadStateFromCloud,
  onAuthUserChanged,
  saveStateToCloud,
  setActiveProfileId,
} from './utils/cloudSync';
import { signInWithGoogleDrive } from './utils/googleDrive';
import { savePdfBlob } from './utils/pdfStorage';
import { computeSweetSpot } from './utils/probability';
import { stripHtmlToPlainText } from './utils/richText';
import {
  parseUploadedLegislationFile,
  type ExtractedSyllabusTopic,
} from './utils/syllabusParser';

function getProfileStorageKey(profileId: string): string {
  return `oponavarra_studio_state_${profileId}`;
}

function writeStateToStorage(nextState: AppState, profileId: string = 'usuario-1'): void {
  try {
    window.localStorage.setItem(getProfileStorageKey(profileId), JSON.stringify(nextState));
    window.localStorage.setItem('oponavarra_studio_state_v1', JSON.stringify(nextState));
  } catch {
    // Ignore storage quota errors
  }
}

function mergeNormativaWithUploaded(
  baseNormativa: NormativaItem[],
  uploadedNormativas: NormativaItem[],
  specialty: SpecialtyId
): NormativaItem[] {
  const officialOnly = baseNormativa.filter((n) => !n.isUploaded);
  const uploadedForSpecialty = uploadedNormativas.map((item) => ({
    ...item,
    verified: item.activeBySpecialty?.[specialty] ?? item.verified ?? true,
  }));
  return [...officialOnly, ...uploadedForSpecialty];
}

function hydrateLoadedState(
  parsed: Partial<AppState>,
  profileId: string,
  defaultSpecialty?: SpecialtyId,
  profileName?: string
): AppState {
  const spec: SpecialtyId =
    parsed.tribunal?.specialty ||
    defaultSpecialty ||
    (profileId === 'usuario-2' ? 'sistemas-informaticos' : 'geografia-historia');
  const fallback = createInitialAppState(spec, profileName, profileId);
  const uploaded = Array.isArray(parsed.uploadedNormativas)
    ? parsed.uploadedNormativas
    : Array.isArray(parsed.normativa)
      ? parsed.normativa.filter((n) => n.isUploaded)
      : [];

  const rawNormativa =
    Array.isArray(parsed.normativa) && parsed.normativa.length > 0
      ? parsed.normativa
      : fallback.normativa;

  const mergedNormativa = mergeNormativaWithUploaded(rawNormativa, uploaded, spec);

  return {
    ...fallback,
    ...parsed,
    activeScreen: 1,
    currentUserProfileId: profileId,
    userName:
      typeof parsed.userName === 'string' && parsed.userName.trim()
        ? parsed.userName.trim()
        : fallback.userName,
    dismissedMilestones: Array.isArray(parsed.dismissedMilestones)
      ? parsed.dismissedMilestones
      : fallback.dismissedMilestones,
    tribunal: { ...fallback.tribunal, ...(parsed.tribunal ?? {}) },
    blankSheet: { ...fallback.blankSheet, ...(parsed.blankSheet ?? {}) },
    uploadedNormativas: uploaded,
    normativa: mergedNormativa,
    topics:
      Array.isArray(parsed.topics) && parsed.topics.length > 0
        ? parsed.topics
        : fallback.topics,
    specialtyTopicsCache: parsed.specialtyTopicsCache ?? {},
    specialtyNormativaCache: parsed.specialtyNormativaCache ?? {},
  };
}

function loadSavedStateForProfile(
  profileId: string = 'usuario-1',
  defaultSpecialty?: SpecialtyId,
  profileName?: string
): AppState {
  try {
    const raw =
      window.localStorage.getItem(getProfileStorageKey(profileId)) ||
      (profileId === 'usuario-1' ? window.localStorage.getItem('oponavarra_studio_state_v1') : null);
    const spec: SpecialtyId =
      defaultSpecialty || (profileId === 'usuario-2' ? 'sistemas-informaticos' : 'geografia-historia');
    const fallback = createInitialAppState(spec, profileName, profileId);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return hydrateLoadedState(parsed, profileId, spec, profileName);
  } catch {
    const spec: SpecialtyId =
      defaultSpecialty || (profileId === 'usuario-2' ? 'sistemas-informaticos' : 'geografia-historia');
    return createInitialAppState(spec, profileName, profileId);
  }
}

export default function App() {
  const [activeProfileId, setActiveProfileIdState] = useState<string>(() => getActiveProfileId());
  const [state, setState] = useState<AppState>(() => loadSavedStateForProfile(getActiveProfileId()));
  const [editingNameOpen, setEditingNameOpen] = useState(false);
  const [accountsModalOpen, setAccountsModalOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [pdfModalTarget, setPdfModalTarget] = useState<{
    topicId: string;
    sourceId?: string | null;
  } | null>(null);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  // Auto-dismiss global sync/download messages after 5 seconds
  useEffect(() => {
    if (!syncNotice) return;
    const timer = window.setTimeout(() => setSyncNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [syncNotice]);

  useEffect(() => {
    writeStateToStorage(state, activeProfileId);
  }, [state, activeProfileId]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      writeStateToStorage(stateRef.current, activeProfileId);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [activeProfileId]);

  // Initial cloud sync on mount for the active profile (e.g., usuario-1 / usuario-2)
  useEffect(() => {
    let cancelled = false;
    const initCloud = async () => {
      try {
        const cloudState = await loadStateFromCloud(activeProfileId);
        if (cancelled) return;
        if (cloudState) {
          const hydrated = hydrateLoadedState(cloudState, activeProfileId);
          setState(hydrated);
          stateRef.current = hydrated;
          writeStateToStorage(hydrated, activeProfileId);
        } else {
          await saveStateToCloud(stateRef.current, activeProfileId);
        }
      } catch {
        // Offline or network error; keep local state
      }
    };
    void initCloud();
    return () => {
      cancelled = true;
    };
  }, [activeProfileId]);

  useEffect(() => {
    const unsub = onAuthUserChanged(async (user) => {
      if (user) {
        setActiveProfileId(user.uid);
        setActiveProfileIdState(user.uid);
        try {
          const cloudState = await loadStateFromCloud(user.uid);
          if (cloudState) {
            const hydrated = hydrateLoadedState(cloudState, user.uid);
            setState(hydrated);
            stateRef.current = hydrated;
            setSyncNotice(
              `Datos sincronizados desde tu base de datos de Firebase (${user.email || user.displayName}).`
            );
          } else {
            await saveStateToCloud(stateRef.current, user.uid);
          }
        } catch {
          // ignore
        }
      }
    });
    return () => unsub();
  }, []);

  const handleSaveNow = useCallback(() => {
    writeStateToStorage(stateRef.current, activeProfileId);
    void saveStateToCloud(stateRef.current, activeProfileId);
  }, [activeProfileId]);

  const handleSwitchProfile = useCallback(
    async (profileId: string, profileName: string, specialty: SpecialtyId) => {
      writeStateToStorage(stateRef.current, activeProfileId);
      try {
        await saveStateToCloud(stateRef.current, activeProfileId);
      } catch {
        // ignore
      }

      setActiveProfileId(profileId);
      setActiveProfileIdState(profileId);

      let loaded: AppState | null = null;
      try {
        const rawCloud = await loadStateFromCloud(profileId);
        if (rawCloud) {
          loaded = hydrateLoadedState(rawCloud, profileId, specialty, profileName);
        }
      } catch {
        // ignore
      }

      if (!loaded) {
        loaded = loadSavedStateForProfile(profileId, specialty, profileName);
        void saveStateToCloud(loaded, profileId);
      }

      setState(loaded);
      stateRef.current = loaded;
      writeStateToStorage(loaded, profileId);

      setSyncNotice(
        `Cambiado a ${profileName} (${specialty === 'geografia-historia' ? 'Geografía e Historia' : 'Sistemas Informáticos'}). Temario y archivos guardados en base de datos.`
      );
    },
    [activeProfileId]
  );

  const handleChangeSpecialty = useCallback(
    (specialtyId: SpecialtyId) => {
      setState((prev) => {
        if (prev.tribunal.specialty === specialtyId) return prev;

        const prevSpec = prev.tribunal.specialty;
        const uploadedList = prev.uploadedNormativas ?? prev.normativa.filter((n) => n.isUploaded);

        const nextTopicsCache = {
          ...(prev.specialtyTopicsCache ?? {}),
          [prevSpec]: prev.topics,
        };
        const nextNormativaCache = {
          ...(prev.specialtyNormativaCache ?? {}),
          [prevSpec]: prev.normativa.filter((n) => !n.isUploaded),
        };

        const targetTopics =
          nextTopicsCache[specialtyId] && nextTopicsCache[specialtyId]!.length > 0
            ? nextTopicsCache[specialtyId]!
            : specialtyId === 'sistemas-informaticos'
              ? ALL_SYSTEMS_TOPICS
              : ALL_INITIAL_TOPICS;

        const targetBaseNormativa =
          nextNormativaCache[specialtyId] && nextNormativaCache[specialtyId]!.length > 0
            ? nextNormativaCache[specialtyId]!
            : specialtyId === 'sistemas-informaticos'
              ? INITIAL_NORMATIVA_FP
              : INITIAL_NORMATIVA;

        const mergedNormativa = mergeNormativaWithUploaded(
          targetBaseNormativa,
          uploadedList,
          specialtyId
        );

        const specOption = SPECIALTIES.find((s) => s.id === specialtyId);
        const totalTopics =
          nextTopicsCache[specialtyId]?.length ??
          specOption?.defaultTotalTopics ??
          targetTopics.length;
        const sweet = computeSweetSpot(totalTopics, prev.tribunal.ballsDrawn).sweetTopics;
        const firstTopic = targetTopics.find((t) => t.selected) ?? targetTopics[0];

        const nextState: AppState = {
          ...prev,
          activeTopicId: firstTopic?.id ?? prev.activeTopicId,
          topics: targetTopics,
          normativa: mergedNormativa,
          uploadedNormativas: uploadedList,
          specialtyTopicsCache: nextTopicsCache,
          specialtyNormativaCache: nextNormativaCache,
          tribunal: {
            ...prev.tribunal,
            specialty: specialtyId,
            totalTopics,
            targetTopics: sweet,
            extractedEpigraphs:
              specialtyId === 'sistemas-informaticos'
                ? [
                    'BOE núm. 226 · Orden de 9 de septiembre de 1993 (Oficial)',
                    `${totalTopics} temas oficiales de Técnico en Sistemas Informáticos`,
                    'Currículo FP Navarra: DF 39/2024, LO 3/2022 y DUA (DF 72/2021)',
                  ]
                : [
                    'BOE núm. 226 · Orden de 9 de septiembre de 1993 (Oficial)',
                    `${totalTopics} temas oficiales estructurados en 6 bloques canónicos`,
                    'Alineación autonómica CFN: DF 67/2022, OF 64/2022 y DUA (DF 72/2021)',
                  ],
          },
          blankSheet: firstTopic
            ? {
                ...prev.blankSheet,
                topicId: firstTopic.id,
                titleText: `Tema ${firstTopic.number}: ${firstTopic.title}`,
                recallText:
                  specialtyId === 'sistemas-informaticos'
                    ? DEFAULT_BLANK_SHEET_FP_TEXT
                    : DEFAULT_BLANK_SHEET_TEXT,
                isRunning: false,
                isComparing: false,
              }
            : prev.blankSheet,
        };

        stateRef.current = nextState;
        writeStateToStorage(nextState, activeProfileId);
        void saveStateToCloud(nextState, activeProfileId);
        return nextState;
      });
    },
    [activeProfileId]
  );

  const handleApplyExtractedSyllabus = useCallback(
    (extracted: ExtractedSyllabusTopic[], fileName: string, sizeLabel: string) => {
      if (!extracted || extracted.length === 0) return;

      setState((prev) => {
        const specialty = prev.tribunal.specialty;
        const existingByNumber = new Map(prev.topics.map((t) => [t.number, t]));
        const isFp = specialty === 'sistemas-informaticos';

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
            id: `${isFp ? 'tema-fp' : 'tema'}-${ext.number}-${idx}`,
            number: ext.number,
            title: ext.title,
            block: ext.block,
            status: 'pending',
            synergyWith: idx > 0 ? `Tema ${extracted[idx - 1].number}` : null,
            synergyLabel: idx % 3 === 0 ? 'Sinergia 2x1' : null,
            isNavarraSpecific: false,
            tanda,
            selected: idx < 28,
            normativaCode: isFp ? 'DF 39/2024 · FP Navarra' : 'DF 67/2022 · Currículo CFN',
            aulaApplication: `Situación de Aprendizaje en Navarra para "${ext.title}".`,
            tribunalTip: isFp
              ? 'En FP Navarra (DF 39/2024 y LO 3/2022), fundamenta con resultados de aprendizaje.'
              : 'Conecta los saberes básicos con el Decreto Foral 67/2022 y medidas DUA (DF 72/2021).',
            intro: `El estudio de "${ext.title}" constituye un eje esencial del bloque ${ext.block} conforme a la normativa vigente en la Comunidad Foral de Navarra.`,
            body: `1. MARCO CONCEPTUAL Y EPÍGRAFES OFICIALES\nDesarrollo de "${ext.title}" según el índice del temario subido (${fileName}).\n\n2. PROYECCIÓN EN LA COMUNIDAD FORAL DE NAVARRA\nContextualización didáctica y práctica para el tribunal en Navarra.`,
            conclusion: `En el aula navarra (${isFp ? 'DF 39/2024' : 'DF 67/2022 y OF 64/2022'}), este tema fundamenta una Situación de Aprendizaje inclusiva bajo el DF 72/2021.`,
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
          specialtyTopicsCache: {
            ...(prev.specialtyTopicsCache ?? {}),
            [specialty]: mappedTopics,
          },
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
        writeStateToStorage(nextState, activeProfileId);
        void saveStateToCloud(nextState, activeProfileId);
        return nextState;
      });

      setSyncNotice(
        `Cargados ${extracted.length} títulos de temas desde "${fileName}" en el Planificador, Dashboard y Editor.`
      );
    },
    [activeProfileId]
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
          const scope = parsed.specialtyScope;
          const activeGh = !scope || scope === 'all' || scope === 'geografia-historia';
          const activeFp = !scope || scope === 'all' || scope === 'sistemas-informaticos';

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
            specialtyScope: scope ?? 'all',
            activeBySpecialty: {
              'geografia-historia': activeGh,
              'sistemas-informaticos': activeFp,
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
        writeStateToStorage(nextState, activeProfileId);
        void saveStateToCloud(nextState, activeProfileId);
        return nextState;
      });
    },
    [activeProfileId]
  );

  const handleDeleteNormativa = useCallback(
    (id: string) => {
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
        writeStateToStorage(nextState, activeProfileId);
        void saveStateToCloud(nextState, activeProfileId);
        return nextState;
      });
    },
    [activeProfileId]
  );

  const handleSelectScreen = useCallback(
    (screen: ScreenId) => {
      setState((prev) => {
        const next = { ...prev, activeScreen: screen };
        writeStateToStorage(next, activeProfileId);
        return next;
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeProfileId]
  );

  const handleResetWorkspace = useCallback(() => {
    const fresh = createInitialAppState(state.tribunal.specialty, state.userName, activeProfileId);
    setState(fresh);
    writeStateToStorage(fresh, activeProfileId);
    void saveStateToCloud(fresh, activeProfileId);
  }, [state.tribunal.specialty, state.userName, activeProfileId]);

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
        writeStateToStorage(nextState, activeProfileId);
        void saveStateToCloud(nextState, activeProfileId);
        return nextState;
      });
    },
    [activeProfileId]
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

  const handleUpdateTopic = useCallback(
    (topicId: string, patch: Partial<TopicItem>) => {
      setState((prev) => {
        const next = {
          ...prev,
          topics: prev.topics.map((t) => (t.id === topicId ? { ...t, ...patch } : t)),
        };
        stateRef.current = next;
        writeStateToStorage(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const handleStartBlankSheet = useCallback(
    (topicId: string) => {
      setState((prev) => {
        const target = prev.topics.find((t) => t.id === topicId) ?? prev.topics[0];
        const keepExistingRecall = prev.blankSheet.topicId === topicId;
        const defaultRecall =
          prev.tribunal.specialty === 'sistemas-informaticos'
            ? target.number === '04'
              ? DEFAULT_BLANK_SHEET_FP_TEXT
              : ''
            : target.id === 'tema-04'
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
        writeStateToStorage(next, activeProfileId);
        return next;
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [activeProfileId]
  );

  const handleUpdateBlankSheet = useCallback(
    (patch: Partial<BlankSheetSession>) => {
      setState((prev) => {
        const next = {
          ...prev,
          blankSheet: { ...prev.blankSheet, ...patch },
        };
        stateRef.current = next;
        writeStateToStorage(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const handleSaveBlankSheetToTopic = useCallback(
    (topicId: string, titleText: string, recallHtml: string) => {
      const nowLabel = new Date().toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
      setState((prev) => {
        const nextTopics = prev.topics.map((t) => {
          if (t.id !== topicId) return t;
          const existingVersions = t.versions ?? [];
          const newVersion = {
            id: `ver-blank-${Date.now()}`,
            label: `v${existingVersions.length + 1} · Folio en Blanco`,
            createdAt: nowLabel,
            intro: t.intro,
            body: recallHtml || `<p>${titleText}</p>`,
            conclusion: t.conclusion,
          };
          return {
            ...t,
            versions: [...existingVersions, newVersion],
            lastModified: 'ahora',
          };
        });
        const next = { ...prev, topics: nextTopics };
        stateRef.current = next;
        writeStateToStorage(next, activeProfileId);
        void saveStateToCloud(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const handleSwitchBlankSheetTopic = useCallback((topicId: string) => {
    setState((prev) => {
      const target = prev.topics.find((t) => t.id === topicId) ?? prev.topics[0];
      const defaultRecall =
        prev.tribunal.specialty === 'sistemas-informaticos'
          ? target.number === '04'
            ? DEFAULT_BLANK_SHEET_FP_TEXT
            : ''
          : target.id === 'tema-04'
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
              selected: true,
              normativaCode: imp.normativaCode || existing.normativaCode,
              aulaApplication: imp.aulaApplication || existing.aulaApplication,
              tribunalTip: imp.tribunalTip || existing.tribunalTip,
              intro: imp.intro,
              body: imp.body,
              conclusion: imp.conclusion,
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
        const next = { ...prev, topics: nextTopics };
        stateRef.current = next;
        writeStateToStorage(next, activeProfileId);
        void saveStateToCloud(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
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
        writeStateToStorage(next, activeProfileId);
        return next;
      });
    },
    [activeProfileId]
  );

  const handleExportJson = useCallback(() => {
    exportStateAsJson(stateRef.current);
    setSyncNotice('Copia de seguridad en archivo JSON descargada con éxito.');
  }, []);

  const handleImportJson = useCallback(
    async (file: File) => {
      try {
        const imported = await importStateFromJsonFile(file);
        const hydrated = hydrateLoadedState(imported, activeProfileId);
        setState(hydrated);
        writeStateToStorage(hydrated, activeProfileId);
        stateRef.current = hydrated;
        setSyncNotice('Copia de seguridad importada con éxito.');
      } catch (err: unknown) {
        setSyncNotice(err instanceof Error ? err.message : 'Error al importar archivo JSON.');
      }
    },
    [activeProfileId]
  );

  const handleCloudSync = useCallback(async () => {
    setCloudSyncing(true);
    setSyncNotice(null);
    try {
      const result = await signInWithGoogleDrive();
      if (result) {
        const success = await saveStateToCloud(stateRef.current);
        if (success) {
          setSyncNotice('¡Sincronizado con tu base de datos en la nube de Firebase con éxito!');
        } else {
          setSyncNotice('No se pudo guardar en la nube de Firebase.');
        }
      }
    } catch (err: unknown) {
      setSyncNotice(err instanceof Error ? err.message : 'Error al conectar con Google/Firebase.');
    } finally {
      setCloudSyncing(false);
    }
  }, []);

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
        userName={state.userName}
        specialty={state.tribunal.specialty}
        cloudSyncing={cloudSyncing}
        onEditUserName={() => {
          setNameDraft(state.userName ?? '');
          setEditingNameOpen(true);
        }}
        onSelectScreen={handleSelectScreen}
        onResetWorkspace={handleResetWorkspace}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onCloudSync={handleCloudSync}
        onOpenAccountsModal={() => setAccountsModalOpen(true)}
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
              userName={state.userName}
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
            userName={state.userName}
            onUpdateTribunal={handleUpdateTribunal}
            onChangeSpecialty={handleChangeSpecialty}
            onApplyExtractedSyllabus={handleApplyExtractedSyllabus}
            onUploadLegislationFiles={handleUploadLegislationFiles}
            onDeleteNormativa={handleDeleteNormativa}
            onToggleNormativa={handleToggleNormativa}
            onNextScreen={() => handleSelectScreen(2)}
            onGoToDashboard={() => handleSelectScreen(3)}
          />
        )}

        {state.activeScreen === 2 && (
          <ScreenPlanner
            topics={state.topics}
            targetTopics={state.tribunal.targetTopics}
            completedMilestones={state.completedReviewMilestones}
            onToggleTopicSelection={handleToggleTopicSelection}
            onChangeTopicTanda={handleChangeTopicTanda}
            onUpdateAulaApplication={handleUpdateAulaApplication}
            onToggleMilestone={handleToggleMilestone}
            onOpenTopicWorkspace={handleOpenTopicWorkspace}
            onBackToDiagnostic={() => handleSelectScreen(1)}
            onGoToDashboard={() => handleSelectScreen(3)}
            onAddCustomTopic={handleAddCustomTopic}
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

      {editingNameOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = nameDraft.trim();
              if (!trimmed) return;
              setState((prev) => ({ ...prev, userName: trimmed }));
              setEditingNameOpen(false);
            }}
            className="w-full max-w-sm bg-white rounded-xl border border-slate-200 p-5 shadow-xl space-y-4"
          >
            <h2 className="text-sm font-bold text-ink">Cambiar nombre personal</h2>
            <input
              type="text"
              autoFocus
              required
              maxLength={40}
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="Tu nombre"
              className="w-full text-sm bg-paper border border-slate-300 rounded-lg px-3 py-2 text-ink focus:outline-none focus:border-slateBlue"
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setEditingNameOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-inkMuted hover:bg-paperDark font-semibold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-slateBlue hover:bg-blue-900 text-white font-semibold"
              >
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}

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

      <UserAccountsModal
        isOpen={accountsModalOpen}
        onClose={() => setAccountsModalOpen(false)}
        currentUserName={state.userName}
        currentSpecialty={state.tribunal.specialty}
        activeProfileId={activeProfileId}
        onSwitchProfile={handleSwitchProfile}
      />
    </div>
  );
}
