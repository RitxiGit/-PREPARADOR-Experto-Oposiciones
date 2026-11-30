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
import {
  ALL_INITIAL_TOPICS,
  ALL_SYSTEMS_TOPICS,
  createInitialAppState,
  DEFAULT_BLANK_SHEET_FP_TEXT,
  DEFAULT_BLANK_SHEET_TEXT,
  INITIAL_NORMATIVA,
  INITIAL_NORMATIVA_FP,
} from './data/initialData';
import type { AppState, BlankSheetSession, ScreenId, SpecialtyId, TopicItem, TribunalConfig } from './types';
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
import { stripHtmlToPlainText } from './utils/richText';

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
      normativa:
        Array.isArray(parsed.normativa) && parsed.normativa.length > 0
          ? parsed.normativa
          : fallback.normativa,
      topics:
        Array.isArray(parsed.topics) && parsed.topics.length > 0
          ? parsed.topics
          : fallback.topics,
    };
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

  useEffect(() => {
    const unsub = onAuthUserChanged(async (user) => {
      if (user) {
        setActiveProfileId(user.uid);
        setActiveProfileIdState(user.uid);
        try {
          const cloudState = await loadStateFromCloud(user.uid);
          if (cloudState) {
            setState(cloudState);
            stateRef.current = cloudState;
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
    void saveStateToCloud(stateRef.current);
  }, [activeProfileId]);

  const handleSwitchProfile = useCallback(
    async (profileId: string, profileName: string, specialty: SpecialtyId) => {
      // 1. Guardar perfil actual
      writeStateToStorage(stateRef.current, activeProfileId);
      try {
        await saveStateToCloud(stateRef.current);
      } catch {
        // ignore
      }

      // 2. Cambiar ID activo
      setActiveProfileId(profileId);
      setActiveProfileIdState(profileId);

      // 3. Cargar desde la nube si existe, o desde almacenamiento local
      let loaded: AppState | null = null;
      try {
        loaded = await loadStateFromCloud(profileId);
      } catch {
        // ignore
      }

      if (!loaded) {
        loaded = loadSavedStateForProfile(profileId, specialty, profileName);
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

  const handleSelectScreen = useCallback((screen: ScreenId) => {
    setState((prev) => {
      const next = { ...prev, activeScreen: screen };
      writeStateToStorage(next, activeProfileId);
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeProfileId]);

  const handleResetWorkspace = useCallback(() => {
    const fresh = createInitialAppState(state.tribunal.specialty, state.userName, activeProfileId);
    setState(fresh);
    writeStateToStorage(fresh, activeProfileId);
  }, [state.tribunal.specialty, state.userName, activeProfileId]);

  const handleUpdateTribunal = useCallback((patch: Partial<TribunalConfig>) => {
    setState((prev) => ({
      ...prev,
      tribunal: { ...prev.tribunal, ...patch },
    }));
  }, []);

  const handleToggleNormativa = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      normativa: prev.normativa.map((item) =>
        item.id === id ? { ...item, verified: !item.verified } : item
      ),
    }));
  }, []);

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
      const next = {
        ...prev,
        activeScreen: 5 as ScreenId,
        blankSheet: {
          topicId: target.id,
          titleText: `Tema ${target.number}: ${target.title}`,
          recallText: keepExistingRecall
            ? prev.blankSheet.recallText
            : target.id === 'tema-04'
              ? DEFAULT_BLANK_SHEET_TEXT
              : '',
          editorFontSize: keepExistingRecall ? prev.blankSheet.editorFontSize : target.editorFontSize,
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

  const handleSwitchBlankSheetTopic = useCallback((topicId: string) => {
    setState((prev) => {
      const target = prev.topics.find((t) => t.id === topicId) ?? prev.topics[0];
      return {
        ...prev,
        blankSheet: {
          topicId: target.id,
          titleText: `Tema ${target.number}: ${target.title}`,
          recallText: target.id === 'tema-04' ? DEFAULT_BLANK_SHEET_TEXT : '',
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

  const handleUpsertTopicsFromPdf = useCallback((importedTopics: TopicItem[]) => {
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
      writeStateToStorage(next);
      return next;
    });
  }, []);

  const handleOptimizeBlock = useCallback((blockName: string) => {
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
  }, []);

  const handleExportJson = useCallback(() => {
    exportStateAsJson(stateRef.current);
    setSyncNotice('Copia de seguridad en archivo JSON descargada con éxito.');
  }, []);

  const handleImportJson = useCallback(async (file: File) => {
    try {
      const imported = await importStateFromJsonFile(file);
      setState(imported);
      writeStateToStorage(imported);
      stateRef.current = imported;
      setSyncNotice('Copia de seguridad importada con éxito.');
    } catch (err: unknown) {
      setSyncNotice(err instanceof Error ? err.message : 'Error al importar archivo JSON.');
    }
  }, []);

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

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-5 pb-16 space-y-4">
        {syncNotice && (
          <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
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
          <MilestoneBanner
            userName={state.userName}
            topics={state.topics}
            targetTopics={state.tribunal.targetTopics}
            streakDays={state.streakDays}
            dismissedMilestones={state.dismissedMilestones}
            onDismiss={handleDismissMilestone}
          />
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
            onUpdateBlankSheet={handleUpdateBlankSheet}
            onSaveNow={handleSaveNow}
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
