import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ChevronDown,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Headphones,
  History,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Sparkles,
  Trash2,
  Volume2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import { NormativaViewerModal } from './NormativaViewerModal';
import { TopicPrintPreviewModal } from './TopicPrintPreviewModal';
import { AudioPlayerBar, DictationStatusBar, MobileVoiceDock } from './VoiceControlsBar';
import { SPECIALTIES } from '../data/initialData';
import type {
  AiFeedbackResult,
  NormativaAuditResult,
  NormativaItem,
  SpecialtyId,
  TopicItem,
  TopicStatus,
  TopicVersion,
} from '../types';
import { downloadBoxTextAsDocx, downloadBoxTextAsTxt, downloadTopicAsDocx } from '../utils/exporters';
import { deletePdfBlob, getPdfBlob, savePdfBlob } from '../utils/pdfStorage';
import {
  auditTopicNormativaWithAi,
  extractPdfSingleBoxWithAi,
  overwriteTopicWithAi,
  preparePdfFilePayload,
  requestAiFeedback,
  requestAiMnemonic,
  summarizeTopicContentWithAi,
} from '../utils/pdfSummarize';
import { countWords } from '../utils/probability';
import { RichTextEditor, SafeRichTextView, stripHtmlToPlainText } from '../utils/richText';
import { parseTopicsJsonFile } from '../utils/syllabusParser';
import {
  buildTopicVersion,
  ensureTopicVersions,
  formatExactTimestamp,
  parseVersionMeta,
} from '../utils/versionHistory';
import {
  appendDictatedContentToEditorValue,
  type SpeechRate,
  type SpeechSegment,
  useSpeechDictation,
  useSpeechReader,
} from '../utils/voiceEngine';
import { useWakeLock } from '../utils/wakeLock';
import { InfoButton } from './InfoButton';

interface ScreenWorkspaceProps {
  topic: TopicItem;
  allTopics: TopicItem[];
  specialty: SpecialtyId;
  normativa: NormativaItem[];
  uploadedGuideName?: string | null;
  uploadedGuideSize?: string | null;
  onSelectTopic: (topicId: string) => void;
  onUpdateTopic: (topicId: string, patch: Partial<TopicItem>) => void;
  onSaveNow: () => void;
  onOpenPdfModal: (topicId: string, sourceId?: string | null) => void;
  onBackToDashboard: () => void;
  onGoToBlankSheet: (topicId: string) => void;
}

export const ScreenWorkspace: React.FC<ScreenWorkspaceProps> = ({
  topic,
  allTopics,
  specialty,
  normativa,
  uploadedGuideName,
  uploadedGuideSize,
  onSelectTopic,
  onUpdateTopic,
  onSaveNow,
  onOpenPdfModal,
  onBackToDashboard,
  onGoToBlankSheet,
}) => {
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const summarizePdfInputRef = useRef<HTMLInputElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiFeedbackResult | null>(null);
  const [mnemonicLoading, setMnemonicLoading] = useState(false);
  const [overwritingAi, setOverwritingAi] = useState(false);
  const [confirmOverwriteAi, setConfirmOverwriteAi] = useState(false);
  const [summarizingContentAi, setSummarizingContentAi] = useState(false);
  const [summarySheetResult, setSummarySheetResult] = useState<{
    summaryText: string;
    wordCount: number;
    backupVersionId: string;
    backupVersionLabel: string;
  } | null>(null);
  const [summarySheetOpen, setSummarySheetOpen] = useState(true);
  const [pdfSummarizing, setPdfSummarizing] = useState(false);
  const [pdfStepLabel, setPdfStepLabel] = useState<string | null>(null);
  const [globalSavedToast, setGlobalSavedToast] = useState(false);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);
  const [sourcesNotice, setSourcesNotice] = useState<string | null>(null);

  const [showAddMnemonic, setShowAddMnemonic] = useState(false);
  const [newMnemonicTitle, setNewMnemonicTitle] = useState('');
  const [newMnemonicDetail, setNewMnemonicDetail] = useState('');

  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [docxExporting, setDocxExporting] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [auditLoadingId, setAuditLoadingId] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [normativaAudit, setNormativaAudit] = useState<NormativaAuditResult | null>(null);
  const [selectedAuditInsertBox, setSelectedAuditInsertBox] = useState<'intro' | 'body' | 'conclusion'>('conclusion');
  const [expandedEditor, setExpandedEditor] = useState(false);
  const [viewingNormativa, setViewingNormativa] = useState<NormativaItem | null>(null);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [activeVoiceBox, setActiveVoiceBox] = useState<'intro' | 'body' | 'conclusion'>('body');

  const topicRef = useRef(topic);
  topicRef.current = topic;

  const speechDictation = useSpeechDictation();
  const speechReader = useSpeechReader();

  useWakeLock(speechDictation.isListening || speechReader.status === 'playing');

  useEffect(() => {
    if (!downloadNotice) return;
    const timer = window.setTimeout(() => setDownloadNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [downloadNotice]);

  useEffect(() => {
    if (!versionNotice) return;
    const timer = window.setTimeout(() => setVersionNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [versionNotice]);

  useEffect(() => {
    if (!sourcesNotice) return;
    const timer = window.setTimeout(() => setSourcesNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [sourcesNotice]);

  useEffect(() => {
    setConfirmOverwriteAi(false);
    setSummarySheetResult(null);
    setNormativaAudit(null);
    setAuditError(null);
    setAuditLoadingId(null);
    setViewingNormativa(null);
    setMobileToolsOpen(false);
    speechReader.stop();
    if (speechDictation.isListening) {
      void speechDictation.stopDictation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setExportMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen]);

  const safeSources = Array.isArray(topic.sources) ? topic.sources : [];
  const safeMnemonics = Array.isArray(topic.mnemonics) ? topic.mnemonics : [];
  const safeNormativa = Array.isArray(normativa) ? normativa : [];
  const safeAllTopics = Array.isArray(allTopics) ? allTopics : [topic];

  const jsonContent = typeof topic.jsonContent === 'string' ? topic.jsonContent.trim() : '';
  const isEmptyOrPlaceholderBody = (bodyHtml: string): boolean => {
    const plain = stripHtmlToPlainText(bodyHtml).trim();
    if (!plain) return true;
    return (
      plain.startsWith('1. MARCO CONCEPTUAL Y CIENTÍFICO\nDesarrollo sistemático y fundamentado de los epígrafes clave') ||
      plain.startsWith('1. MARCO CONCEPTUAL Y EPÍGRAFES OFICIALES\nDesarrollo de "') ||
      plain.startsWith('Desarrollo científico y base de conocimiento de "')
    );
  };

  useEffect(() => {
    if (!jsonContent) return;
    if (isEmptyOrPlaceholderBody(topic.body)) {
      onUpdateTopic(topic.id, {
        body: jsonContent,
        status: topic.status === 'pending' ? 'drafting' : topic.status,
        lastModified: 'ahora',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id, jsonContent]);

  const specialtyObj = SPECIALTIES.find((s) => s.id === specialty) ?? SPECIALTIES[0];
  const visibleNormativa = safeNormativa.filter((n) => n && n.verified);

  const introWords = countWords(topic.intro);
  const bodyWords = countWords(topic.body);
  const conclusionWords = countWords(topic.conclusion);
  const totalWords = introWords + bodyWords + conclusionWords;
  const targetWords = 750;
  const ratioPercent = Math.min(100, Number(((totalWords / targetWords) * 100).toFixed(1)));

  const extensionStatus =
    totalWords >= 650 && totalWords <= 850
      ? { label: `${ratioPercent}% ÓPTIMO`, cls: 'text-salvia bg-salviaLight border-salvia/30', bar: 'bg-salvia' }
      : totalWords > 850
        ? { label: `${ratioPercent}% DENSO`, cls: 'text-amberAlert bg-amberLight border-amberAlert/30', bar: 'bg-amberAlert' }
        : { label: `${ratioPercent}% EN CURSO`, cls: 'text-slateBlue bg-slateBlueLight border-slateBlue/30', bar: 'bg-slateBlue' };

  const handleLoadJsonContentIntoBox2 = () => {
    if (!jsonContent) return;
    const existingVersions = ensureTopicVersions(topic);
    const plainCurrentBody = stripHtmlToPlainText(topic.body).trim();
    const shouldSnapshot =
      plainCurrentBody.length > 0 &&
      !isEmptyOrPlaceholderBody(topic.body) &&
      plainCurrentBody !== stripHtmlToPlainText(jsonContent).trim();

    const nextVersions = shouldSnapshot
      ? [
          ...existingVersions,
          buildTopicVersion({
            versions: existingVersions,
            originLabel: 'Borrador previo',
            createdAt: formatExactTimestamp(),
            intro: topic.intro,
            body: topic.body,
            conclusion: topic.conclusion,
            mnemonics: topic.mnemonics,
            idPrefix: 'ver-prev',
          }),
        ]
      : existingVersions;

    onUpdateTopic(topic.id, {
      body: jsonContent,
      status: topic.status === 'pending' ? 'drafting' : topic.status,
      versions: nextVersions,
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice('Contenido del JSON volcado en la Caja 2 como punto de partida.');
  };

  const handleGlobalSave = () => {
    onSaveNow();
    setGlobalSavedToast(true);
    window.setTimeout(() => setGlobalSavedToast(false), 5000);
  };

  const handleSaveAndDownloadBox = (
    boxTitle: string,
    htmlValue: string,
    prefix: string,
    format: 'docx' | 'txt'
  ) => {
    onSaveNow();
    const safeTopic = topic.number.replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `Tema_${safeTopic}_${prefix}`;
    if (format === 'docx') {
      void downloadBoxTextAsDocx(boxTitle, htmlValue, fileName);
    } else {
      downloadBoxTextAsTxt(boxTitle, htmlValue, fileName);
    }
    setGlobalSavedToast(true);
    window.setTimeout(() => setGlobalSavedToast(false), 4000);
  };

  const handleRequestAiFeedback = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const data = await requestAiFeedback({
        topicNumber: topic.number,
        topicTitle: topic.title,
        specialty: specialtyObj.label,
        intro: stripHtmlToPlainText(topic.intro),
        body: stripHtmlToPlainText(topic.body),
        conclusion: stripHtmlToPlainText(topic.conclusion),
        normativaList: visibleNormativa.map((n) => n.code),
      });
      setAiFeedback(data);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Error al solicitar feedback IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleSuggestMnemonic = async () => {
    setMnemonicLoading(true);
    setAiError(null);
    try {
      const data = await requestAiMnemonic({
        topicNumber: topic.number,
        topicTitle: topic.title,
        specialty: specialtyObj.label,
        body: stripHtmlToPlainText(topic.body),
      });
      const generated = Array.isArray(data.mnemonics) ? data.mnemonics : [];
      if (generated.length > 0) {
        const added = generated.map(
          (item: { title: string; detail: string }, idx: number) => ({
            id: `mn-ai-${Date.now()}-${idx}`,
            title: item.title,
            detail: item.detail,
          })
        );
        onUpdateTopic(topic.id, {
          mnemonics: [...topic.mnemonics, ...added],
          lastModified: 'ahora',
        });
      }
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Error al generar mnemotecnia.');
    } finally {
      setMnemonicLoading(false);
    }
  };

  const handleAddPdfSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const newId = `src-${Date.now()}`;
    await savePdfBlob(newId, file, file.name, topic.id);
    onUpdateTopic(topic.id, {
      sources: [
        ...topic.sources,
        {
          id: newId,
          name: file.name,
          pages: file.name.toLowerCase().endsWith('.json')
            ? 'JSON'
            : file.name.toLowerCase().endsWith('.txt') || file.name.toLowerCase().endsWith('.md')
              ? 'TXT'
              : `Pág ${topic.pdfStartPage ?? 1}`,
          startPage: topic.pdfStartPage ?? 1,
          hasLocalFile: true,
        },
      ],
      lastModified: 'ahora',
    });
    onSaveNow();
    setSourcesNotice(`Archivo "${file.name}" añadido a Fuentes & Archivos Cargados.`);
    e.target.value = '';
  };

  const handleExecuteOverwriteWithAi = async () => {
    setConfirmOverwriteAi(false);
    setOverwritingAi(true);
    setAiError(null);
    setVersionNotice(null);

    try {
      let jsonBaseText = jsonContent;
      const attachedFiles: Array<{ fileName: string; blob: Blob }> = [];
      const seenBlobKeys = new Set<string>();

      for (const src of topic.sources) {
        if (!src.hasLocalFile && !src.usesMasterGuide) continue;
        const key = src.usesMasterGuide ? 'master-guide' : src.id;
        if (seenBlobKeys.has(key)) continue;
        seenBlobKeys.add(key);

        const blob = await getPdfBlob(key);
        if (!blob) continue;

        const lowerName = src.name.toLowerCase();
        if (lowerName.endsWith('.json') || blob.type === 'application/json') {
          if (!jsonBaseText) {
            const rawJson = await blob.text();
            const parsed = parseTopicsJsonFile(rawJson, src.name, topic.normativaCode);
            const matched = parsed?.find((p) => p.number === topic.number) ?? parsed?.[0];
            if (matched) {
              jsonBaseText = matched.jsonContent || matched.body;
            }
          }
        } else {
          attachedFiles.push({ fileName: src.name, blob });
        }
      }

      if (!seenBlobKeys.has('master-guide') && uploadedGuideName) {
        const masterBlob = await getPdfBlob('master-guide');
        if (masterBlob) {
          const lowerMaster = uploadedGuideName.toLowerCase();
          if (lowerMaster.endsWith('.json') || masterBlob.type === 'application/json') {
            if (!jsonBaseText) {
              const rawJson = await masterBlob.text();
              const parsed = parseTopicsJsonFile(rawJson, uploadedGuideName, topic.normativaCode);
              const matched = parsed?.find((p) => p.number === topic.number) ?? parsed?.[0];
              if (matched) {
                jsonBaseText = matched.jsonContent || matched.body;
              }
            }
          } else {
            attachedFiles.push({ fileName: uploadedGuideName, blob: masterBlob });
          }
        }
      }

      for (const norm of visibleNormativa) {
        if (!norm.isUploaded || !norm.fileId || seenBlobKeys.has(norm.fileId)) continue;
        seenBlobKeys.add(norm.fileId);
        const normBlob = await getPdfBlob(norm.fileId);
        if (normBlob && norm.fileName) {
          attachedFiles.push({ fileName: norm.fileName, blob: normBlob });
        }
      }

      const generated = await overwriteTopicWithAi({
        topicNumber: topic.number,
        topicTitle: topic.title,
        block: topic.block,
        normativaDetails: visibleNormativa.map((n) => ({
          code: n.code,
          title: n.title,
          quote: n.quote,
        })),
        jsonBaseText: jsonBaseText || undefined,
        attachedFiles,
      });

      const existingVersions = ensureTopicVersions(topic);
      const nextVersions = [...existingVersions];

      const hasCurrentText =
        stripHtmlToPlainText(topic.intro).trim().length > 0 ||
        stripHtmlToPlainText(topic.body).trim().length > 0 ||
        stripHtmlToPlainText(topic.conclusion).trim().length > 0;

      const matchesAnySaved = existingVersions.some(
        (v) =>
          v.intro === topic.intro &&
          v.body === topic.body &&
          v.conclusion === topic.conclusion
      );

      if (hasCurrentText && !matchesAnySaved) {
        nextVersions.push(
          buildTopicVersion({
            versions: nextVersions,
            originLabel: 'Borrador previo',
            createdAt: formatExactTimestamp(),
            intro: topic.intro,
            body: topic.body,
            conclusion: topic.conclusion,
            mnemonics: topic.mnemonics,
            idPrefix: 'ver-prev',
          })
        );
      }

      const nextMnemonics =
        Array.isArray(generated.mnemonics) && generated.mnemonics.length > 0
          ? generated.mnemonics.map((m, idx) => ({
              id: `mn-ai-gen-${Date.now()}-${idx}`,
              title: m.title,
              detail: m.detail,
            }))
          : topic.mnemonics;

      const aiVersion = buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Desarrollo IA',
        createdAt: formatExactTimestamp(),
        intro: generated.intro,
        body: generated.body,
        conclusion: generated.conclusion,
        mnemonics: nextMnemonics,
        idPrefix: 'ver-ai-overwrite',
      });
      nextVersions.push(aiVersion);

      onUpdateTopic(topic.id, {
        intro: generated.intro,
        body: generated.body,
        conclusion: generated.conclusion,
        mnemonics: nextMnemonics,
        aulaApplication: generated.aulaApplication || topic.aulaApplication,
        tribunalTip: generated.tribunalTip || topic.tribunalTip,
        versions: nextVersions,
        status: 'ready',
        lastModified: 'ahora',
      });
      setVersionNotice(
        `Cajas 1–4 sobrescritas con IA y guardadas en localStorage (${aiVersion.label}). Puedes descargar el JSON actualizado con "Exportar Copia".`
      );
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar el desarrollo completo con IA.'
      );
    } finally {
      setOverwritingAi(false);
    }
  };

  const handleRequestOverwriteWithAi = () => {
    const hasExistingText =
      stripHtmlToPlainText(topic.intro).trim().length > 0 ||
      stripHtmlToPlainText(topic.body).trim().length > 0 ||
      stripHtmlToPlainText(topic.conclusion).trim().length > 0;
    if (hasExistingText) {
      setConfirmOverwriteAi(true);
    } else {
      void handleExecuteOverwriteWithAi();
    }
  };

  const handleExecuteSummarizeContentAi = async () => {
    const fullIntro = stripHtmlToPlainText(topic.intro).trim();
    const rawBodyPlain = stripHtmlToPlainText(topic.body).trim();
    const rawJsonPlain = stripHtmlToPlainText(jsonContent).trim();
    const fullBody =
      rawJsonPlain.length > rawBodyPlain.length + 120 ? rawJsonPlain : rawBodyPlain;
    const fullConclusion = stripHtmlToPlainText(topic.conclusion).trim();

    if (!fullIntro && !fullBody && !fullConclusion) {
      setAiError(
        'No hay contenido suficiente en las cajas para resumir. Redacta o genera primero el desarrollo del tema.'
      );
      return;
    }

    setSummarizingContentAi(true);
    setAiError(null);
    setVersionNotice(null);

    try {
      const condensed = await summarizeTopicContentWithAi({
        topicNumber: topic.number,
        topicTitle: topic.title,
        block: topic.block,
        intro: fullIntro,
        body: fullBody,
        conclusion: fullConclusion,
        mnemonics: topic.mnemonics.map((m) => ({ title: m.title, detail: m.detail })),
        normativaDetails: visibleNormativa.map((n) => ({
          code: n.code,
          title: n.title,
          quote: n.quote,
        })),
      });

      const existingVersions = ensureTopicVersions(topic);
      const nextVersions = [...existingVersions];

      // Guardar copia de seguridad previa en el historial de versiones antes de condensar
      const backupVersion = buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Copia antes de resumen IA',
        createdAt: formatExactTimestamp(),
        intro: topic.intro,
        body: topic.body,
        conclusion: topic.conclusion,
        mnemonics: topic.mnemonics,
        idPrefix: 'ver-backup-sum',
      });
      nextVersions.push(backupVersion);

      const nextMnemonics =
        Array.isArray(condensed.mnemonics) && condensed.mnemonics.length > 0
          ? condensed.mnemonics.map((m, idx) => ({
              id: `mn-sum-${Date.now()}-${idx}`,
              title: m.title,
              detail: m.detail,
            }))
          : topic.mnemonics;

      const condensedVersion = buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Resumen IA (650–750 p.)',
        createdAt: formatExactTimestamp(),
        intro: condensed.intro,
        body: condensed.body,
        conclusion: condensed.conclusion,
        mnemonics: nextMnemonics,
        idPrefix: 'ver-ai-sum',
      });
      nextVersions.push(condensedVersion);

      const condensedWords =
        countWords(condensed.intro) +
        countWords(condensed.body) +
        countWords(condensed.conclusion);

      onUpdateTopic(topic.id, {
        intro: condensed.intro,
        body: condensed.body,
        conclusion: condensed.conclusion,
        mnemonics: nextMnemonics,
        versions: nextVersions,
        status: 'ready',
        lastModified: 'ahora',
      });
      onSaveNow();

      setSummarySheetResult({
        summaryText:
          condensed.resumenFicha ||
          `Síntesis experta en viñetas (${condensedWords} palabras en Cajas 1–3) integrando la normativa foral activa.`,
        wordCount: condensedWords,
        backupVersionId: backupVersion.id,
        backupVersionLabel: backupVersion.label,
      });
      setSummarySheetOpen(true);
      setVersionNotice(
        `Síntesis experta (${condensedWords} palabras en viñetas Cajas 1–4) aplicada. Se guardó copia previa ("${backupVersion.label}").`
      );
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar el resumen condensado con IA.'
      );
    } finally {
      setSummarizingContentAi(false);
    }
  };

  const handleAddManualMnemonic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMnemonicTitle.trim() || !newMnemonicDetail.trim()) return;
    onUpdateTopic(topic.id, {
      mnemonics: [
        ...topic.mnemonics,
        {
          id: `mn-${Date.now()}`,
          title: newMnemonicTitle.trim(),
          detail: newMnemonicDetail.trim(),
        },
      ],
      lastModified: 'ahora',
    });
    onSaveNow();
    setNewMnemonicTitle('');
    setNewMnemonicDetail('');
    setShowAddMnemonic(false);
  };

  const handleExportDocx = async () => {
    setDocxExporting(true);
    try {
      await downloadTopicAsDocx(topic, specialtyObj.shortLabel);
      setDownloadNotice(`Archivo Word (.docx) del Tema ${topic.number} descargado correctamente.`);
    } finally {
      setDocxExporting(false);
    }
  };

  const formatTimestamp = () => formatExactTimestamp();

  const runSummarizeOnBlob = async (file: Blob, fileName: string, newSourceId?: string) => {
    setPdfSummarizing(true);
    setPdfStepLabel('Preparando archivo...');
    setAiError(null);
    setVersionNotice(null);
    try {
      const normativaCodes =
        visibleNormativa.length > 0
          ? visibleNormativa.map((n) => n.code)
          : ['DF 67/2022', 'OF 64/2022', 'DF 72/2021'];

      if (fileName.toLowerCase().endsWith('.json') || file.type === 'application/json') {
        const jsonText = await file.text();
        const parsedList = parseTopicsJsonFile(jsonText, fileName, topic.normativaCode);
        const match =
          parsedList?.find((p) => p.number === topic.number) ?? parsedList?.[0];
        if (match) {
          if (!match.intro.trim() && !match.body.trim() && !match.conclusion.trim()) {
            setAiError(
              `El archivo "${fileName}" no contiene esquema desarrollado para el Tema ${topic.number}. Selecciona el PDF del tema para volcarlo en las Cajas 1–4.`
            );
            return;
          }
          const existingVersions = ensureTopicVersions(topic);
          const nextVersions = [...existingVersions];
          const nextMnemonics = match.mnemonics.length > 0 ? match.mnemonics : topic.mnemonics;
          const jsonVer = buildTopicVersion({
            versions: nextVersions,
            originLabel: 'Base JSON',
            displayDetail: fileName,
            createdAt: formatTimestamp(),
            intro: match.intro,
            body: match.body,
            conclusion: match.conclusion,
            mnemonics: nextMnemonics,
            idPrefix: 'ver-json',
          });
          nextVersions.push(jsonVer);

          onUpdateTopic(topic.id, {
            intro: match.intro,
            body: match.body,
            conclusion: match.conclusion,
            jsonContent: match.jsonContent ?? match.body,
            mnemonics: nextMnemonics,
            normativaCode: match.normativaCode || topic.normativaCode,
            aulaApplication: match.aulaApplication || topic.aulaApplication,
            tribunalTip: match.tribunalTip || topic.tribunalTip,
            versions: nextVersions,
            sources: newSourceId
              ? [
                  ...topic.sources,
                  { id: newSourceId, name: fileName, pages: 'JSON', hasLocalFile: true },
                ]
              : topic.sources,
            status: 'ready',
            lastModified: 'ahora',
          });
          onSaveNow();
          setVersionNotice(
            `Cajas 1–4 completadas desde el archivo JSON "${fileName}".`
          );
          return;
        }
      }

      const existingVersions = ensureTopicVersions(topic);
      const nextVersions = [...existingVersions];

      // Guardar copia de seguridad previa antes de empezar el relleno secuencial
      const hasCurrentText =
        stripHtmlToPlainText(topic.intro).trim().length > 0 ||
        stripHtmlToPlainText(topic.body).trim().length > 0 ||
        stripHtmlToPlainText(topic.conclusion).trim().length > 0;

      const matchesAnySaved = existingVersions.some(
        (v) =>
          v.intro === topic.intro &&
          v.body === topic.body &&
          v.conclusion === topic.conclusion
      );

      if (hasCurrentText && !matchesAnySaved) {
        nextVersions.push(
          buildTopicVersion({
            versions: nextVersions,
            originLabel: 'Borrador previo',
            createdAt: formatTimestamp(),
            intro: topic.intro,
            body: topic.body,
            conclusion: topic.conclusion,
            mnemonics: topic.mnemonics,
            idPrefix: 'ver-prev',
          })
        );
      }

      const { pdfBase64, plainText } = await preparePdfFilePayload(file, fileName);
      const basePayload = {
        fileName,
        pdfBase64,
        plainText,
        specialty: specialtyObj.label,
        normativaList: normativaCodes,
        fallbackNumber: topic.number,
      };

      const nextSources = newSourceId
        ? [
            ...topic.sources,
            {
              id: newSourceId,
              name: fileName,
              pages: `Pág ${topic.pdfStartPage ?? 1}`,
              startPage: topic.pdfStartPage ?? 1,
              hasLocalFile: true,
            },
          ]
        : topic.sources;

      // 1. Caja 1 (secuencial)
      setPdfStepLabel('Rellenando Caja 1/4 (Introducción)...');
      const resIntro = await extractPdfSingleBoxWithAi({ ...basePayload, box: 'intro' });
      const extractedIntro = resIntro.content ?? '';
      onUpdateTopic(topic.id, {
        intro: extractedIntro,
        jsonContent: undefined,
        normativaCode: resIntro.normativaCode || topic.normativaCode,
        versions: nextVersions,
        sources: nextSources,
        status: 'drafting',
        lastModified: 'ahora',
      });

      // 2. Caja 2 (secuencial tras Caja 1)
      setPdfStepLabel('Rellenando Caja 2/4 (Desarrollo)...');
      const resBody = await extractPdfSingleBoxWithAi({ ...basePayload, box: 'body' });
      const extractedBody = resBody.content ?? '';
      onUpdateTopic(topic.id, {
        body: extractedBody,
        jsonContent: undefined,
        lastModified: 'ahora',
      });

      // 3. Caja 3 (secuencial tras Caja 2)
      setPdfStepLabel('Rellenando Caja 3/4 (Conclusión)...');
      const resConclusion = await extractPdfSingleBoxWithAi({ ...basePayload, box: 'conclusion' });
      const extractedConclusion = resConclusion.content ?? '';
      onUpdateTopic(topic.id, {
        conclusion: extractedConclusion,
        jsonContent: undefined,
        lastModified: 'ahora',
      });

      // 4. Caja 4 (secuencial tras Caja 3)
      setPdfStepLabel('Rellenando Caja 4/4 (Mnemotecnias)...');
      const resMnemonics = await extractPdfSingleBoxWithAi({ ...basePayload, box: 'mnemonics' });
      const newMnemonics = (resMnemonics.mnemonics ?? []).map((m, idx) => ({
        id: `mn-ai-pdf-${Date.now()}-${idx}`,
        title: m.title,
        detail: m.detail,
      }));
      const finalMnemonics = newMnemonics.length > 0 ? newMnemonics : topic.mnemonics;

      const aiVersion = buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Contenido íntegro PDF',
        createdAt: formatTimestamp(),
        intro: extractedIntro,
        body: extractedBody,
        conclusion: extractedConclusion,
        mnemonics: finalMnemonics,
        idPrefix: 'ver-pdf-full',
      });
      nextVersions.push(aiVersion);

      onUpdateTopic(topic.id, {
        mnemonics: finalMnemonics,
        normativaCode: resMnemonics.normativaCode || resIntro.normativaCode || topic.normativaCode,
        aulaApplication: resMnemonics.aulaApplication || topic.aulaApplication,
        tribunalTip: resMnemonics.tribunalTip || topic.tribunalTip,
        versions: nextVersions,
        sources: nextSources,
        status: 'ready',
        lastModified: 'ahora',
      });
      onSaveNow();
      setVersionNotice(
        `Contenido íntegro de "${fileName}" volcado secuencialmente en Cajas 1–4 ("${aiVersion.label}"). Usa el botón verde "Resumir contenido con IA" arriba cuando quieras sintetizarlo.`
      );
    } catch (err: unknown) {
      setAiError(
        err instanceof Error ? err.message : 'No se pudo procesar el archivo.'
      );
    } finally {
      setPdfSummarizing(false);
      setPdfStepLabel(null);
    }
  };

  const handleAutoSummarizeFromExistingOrUpload = () => {
    setAiError(null);
    summarizePdfInputRef.current?.click();
  };

  const handlePickPdfAndSummarize = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const srcId = `src-${Date.now()}`;
    await savePdfBlob(srcId, file, file.name, topic.id);
    await runSummarizeOnBlob(file, file.name, srcId);
  };

  const handleSaveNewVersion = () => {
    const existing = ensureTopicVersions(topic);
    const newVer = buildTopicVersion({
      versions: existing,
      originLabel: 'Guardado manual',
      createdAt: formatTimestamp(),
      intro: topic.intro,
      body: topic.body,
      conclusion: topic.conclusion,
      mnemonics: topic.mnemonics,
      idPrefix: 'ver',
    });
    onUpdateTopic(topic.id, {
      versions: [...existing, newVer],
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(`Versión "${newVer.label}" guardada correctamente.`);
  };

  const handleRestoreVersion = (version: TopicVersion) => {
    onUpdateTopic(topic.id, {
      intro: version.intro,
      body: version.body,
      conclusion: version.conclusion,
      mnemonics:
        Array.isArray(version.mnemonics) && version.mnemonics.length > 0
          ? version.mnemonics.map((m) => ({ ...m }))
          : topic.mnemonics,
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(`Versión "${version.label}" cargada en las Cajas 1 a 4.`);
  };

  const handleDeleteVersion = (version: TopicVersion) => {
    const existing = ensureTopicVersions(topic);
    if (existing.length <= 1) {
      setVersionNotice('Se conserva al menos la versión base del tema.');
      return;
    }
    const filtered = existing.filter((v) => v.id !== version.id);
    onUpdateTopic(topic.id, {
      versions: filtered,
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(`Versión "${version.label}" eliminada del historial.`);
  };

  const effectiveNormativaForAudit =
    visibleNormativa.length > 0 ? visibleNormativa : normativa;

  const handleAuditAgainstNormativa = async (target: 'current' | TopicVersion) => {
    const targetId = target === 'current' ? 'current' : target.id;
    const versionLabel =
      target === 'current' ? 'Borrador actual (en editor)' : target.label;

    setAuditLoadingId(targetId);
    setAuditError(null);
    try {
      const enrichedNormativas = await Promise.all(
        effectiveNormativaForAudit.map(async (item) => {
          const uploadedBlob =
            item.isUploaded && item.fileId ? await getPdfBlob(item.fileId) : null;
          return {
            code: item.code,
            title: item.title,
            description: item.description,
            quote: item.quote,
            uploadedFileName: item.fileName,
            uploadedBlob,
          };
        })
      );

      const result = await auditTopicNormativaWithAi({
        topicNumber: topic.number,
        topicTitle: topic.title,
        block: topic.block,
        versionLabel,
        intro: stripHtmlToPlainText(target === 'current' ? topic.intro : target.intro),
        body: stripHtmlToPlainText(target === 'current' ? topic.body : target.body),
        conclusion: stripHtmlToPlainText(
          target === 'current' ? topic.conclusion : target.conclusion
        ),
        activeNormativas: enrichedNormativas,
      });

      setNormativaAudit(result);
      setSelectedAuditInsertBox(result.targetBox);
    } catch (err: unknown) {
      setAuditError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar la auditoría normativa.'
      );
    } finally {
      setAuditLoadingId(null);
    }
  };

  const handleInsertAuditProposal = () => {
    if (!normativaAudit?.propuestaParaInsertar.trim()) return;
    const paragraph = normativaAudit.propuestaParaInsertar.trim();
    const currentBoxValue = topic[selectedAuditInsertBox] ?? '';
    const usesHtml = /<[a-z][\s\S]*>/i.test(currentBoxValue);
    const updatedBoxValue = currentBoxValue.trim()
      ? usesHtml
        ? `${currentBoxValue}<p>${paragraph}</p>`
        : `${currentBoxValue.trim()}\n\n${paragraph}`
      : usesHtml
        ? `<p>${paragraph}</p>`
        : paragraph;

    const boxLabels: Record<'intro' | 'body' | 'conclusion', string> = {
      intro: 'Caja 1 (Introducción)',
      body: 'Caja 2 (Desarrollo)',
      conclusion: 'Caja 3 (Conclusión)',
    };

    onUpdateTopic(topic.id, {
      [selectedAuditInsertBox]: updatedBoxValue,
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(
      `Propuesta normativa insertada en ${boxLabels[selectedAuditInsertBox]} sin borrar tu texto anterior.`
    );
  };

  const baseFontSize =
    topic.editorFontSize === '12px' ||
    topic.editorFontSize === '14px' ||
    topic.editorFontSize === '16px' ||
    topic.editorFontSize === '19px'
      ? topic.editorFontSize
      : '14px';

  const boxMetaLabels: Record<'intro' | 'body' | 'conclusion', string> = {
    intro: 'Caja 1 · Introducción',
    body: 'Caja 2 · Desarrollo',
    conclusion: 'Caja 3 · Conclusión',
  };

  const handleToggleBoxDictation = (boxKey: 'intro' | 'body' | 'conclusion') => {
    setActiveVoiceBox(boxKey);
    if (speechReader.status === 'playing') {
      speechReader.pause();
    }
    speechDictation.startDictation({
      targetId: boxKey,
      targetLabel: boxMetaLabels[boxKey],
      mode: speechDictation.dictationMode,
      topicContext: {
        topicNumber: topicRef.current.number,
        topicTitle: topicRef.current.title,
        block: topicRef.current.block,
      },
      onAppendText: (text, isHtml) => {
        const latest = topicRef.current;
        const currentVal = latest[boxKey] ?? '';
        const nextVal = appendDictatedContentToEditorValue(currentVal, text, isHtml);
        onUpdateTopic(latest.id, {
          [boxKey]: nextVal,
          lastModified: 'ahora',
        });
        onSaveNow();
      },
    });
  };

  const buildFullTopicSegments = (): SpeechSegment[] => {
    const segs: SpeechSegment[] = [];
    segs.push({
      id: 'title',
      label: `Tema ${topic.number} · Título oficial`,
      text: `Tema ${topic.number}. ${topic.title}.`,
    });

    const introText = stripHtmlToPlainText(topic.intro).trim();
    if (introText) {
      segs.push({
        id: 'intro',
        label: 'Caja 1 · Introducción fija',
        text: `Introducción. ${introText}`,
      });
    }

    const bodyText = stripHtmlToPlainText(topic.body).trim() || stripHtmlToPlainText(jsonContent).trim();
    if (bodyText) {
      segs.push({
        id: 'body',
        label: 'Caja 2 · Desarrollo y núcleo científico',
        text: `Desarrollo científico. ${bodyText}`,
      });
    }

    const conclusionText = stripHtmlToPlainText(topic.conclusion).trim();
    if (conclusionText) {
      segs.push({
        id: 'conclusion',
        label: 'Caja 3 · Conclusión y trasposición didáctica en Navarra',
        text: `Conclusión y trasposición didáctica en Navarra. ${conclusionText}`,
      });
    }

    if (safeMnemonics.length > 0) {
      const mnemonicsText = safeMnemonics
        .map((m) => `${m.title}. ${m.detail}`)
        .join('. ');
      segs.push({
        id: 'mnemonics',
        label: 'Caja 4 · Reglas mnemotécnicas',
        text: `Reglas mnemotécnicas. ${mnemonicsText}`,
      });
    }

    return segs;
  };

  const handleListenFullTopic = () => {
    if (speechReader.status === 'playing' || speechReader.status === 'paused') {
      speechReader.togglePlayPause();
      return;
    }
    const segs = buildFullTopicSegments();
    if (segs.length === 0) return;
    speechReader.playSegments(segs);
  };

  const handleListenSingleBox = (
    boxId: 'intro' | 'body' | 'conclusion' | 'mnemonics',
    label: string,
    text: string
  ) => {
    if (speechReader.currentSegmentId === boxId && speechReader.status !== 'idle') {
      speechReader.togglePlayPause();
      return;
    }
    const clean = text.trim();
    if (!clean) return;
    speechReader.playSegments([{ id: boxId, label, text: clean }]);
  };

  const cycleSpeechRate = () => {
    const rates: SpeechRate[] = [1, 1.25, 1.5, 1.75];
    const idx = rates.indexOf(speechReader.rate);
    speechReader.setRate(rates[(idx + 1) % rates.length]);
  };

  return (
    <>
      <section className="no-print space-y-3 pb-24 md:pb-0">
        {/* Barra Superior de Herramientas del Tema */}
        <div className="bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 shadow-xs space-y-3">
          {/* Fila 1: Navegación, Título Oficial del Tema y Selector de Temas */}
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => {
                onSaveNow();
                onBackToDashboard();
              }}
              className="p-2 rounded-lg hover:bg-slate-100 text-inkMuted hover:text-ink transition-colors shrink-0 cursor-pointer mt-0.5"
              aria-label="Volver al Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold bg-slateBlue text-white px-2 py-0.5 rounded whitespace-nowrap">
                  TEMA {topic.number}
                </span>
                <span className="text-[11px] font-semibold text-slateBlue bg-slateBlueLight px-2 py-0.5 rounded whitespace-nowrap">
                  {topic.block}
                </span>
                <span className="text-[11px] text-inkMuted">
                  Geografía e Historia (Secundaria · Navarra)
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-ink leading-snug">
                {topic.title}
              </h1>
              <div className="pt-0.5">
                <select
                  value={topic.id}
                  onChange={(e) => {
                    onSaveNow();
                    setAiFeedback(null);
                    setAiError(null);
                    onSelectTopic(e.target.value);
                  }}
                  aria-label="Cambiar tema activo"
                  className="text-xs font-medium text-ink bg-paper border border-slate-200 rounded-lg px-2.5 py-1.5 hover:border-slate-300 focus:border-slateBlue focus:outline-none w-full max-w-2xl cursor-pointer"
                >
                  {safeAllTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      Tema {t.number} — {t.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Fila 2: Barra de Acciones y Herramientas (compacta/menú en móvil, completa en escritorio) */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Grupo Izquierdo: Estado, Guardar y Escuchar tema */}
              <div className="flex items-center gap-2 flex-wrap">
                <select
                  value={topic.status}
                  onChange={(e) => {
                    onUpdateTopic(topic.id, {
                      status: e.target.value as TopicStatus,
                      lastModified: 'ahora',
                    });
                    onSaveNow();
                  }}
                  aria-label="Estado del tema"
                  className={`min-h-[40px] md:min-h-0 px-2.5 py-1.5 rounded-lg border text-xs font-semibold focus:outline-none cursor-pointer ${
                    topic.status === 'ready'
                      ? 'bg-salviaLight text-salvia border-salvia/30'
                      : topic.status === 'drafting'
                        ? 'bg-amberLight text-amberAlert border-amber-300'
                        : 'bg-paperDark text-inkMuted border-slate-200'
                  }`}
                >
                  <option value="ready">Listo (100%)</option>
                  <option value="drafting">Redactando</option>
                  <option value="pending">Pendiente</option>
                </select>

                <button
                  type="button"
                  onClick={handleGlobalSave}
                  className="min-h-[40px] md:min-h-0 px-3 py-1.5 rounded-lg bg-salvia text-white hover:bg-emerald-800 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
                >
                  {globalSavedToast ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Tema guardado</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3.5 h-3.5 shrink-0" />
                      <span>Guardar tema</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!speechReader.isSupported}
                  onClick={handleListenFullTopic}
                  title="Escuchar el tema completo en voz alta (Cajas 1 a 4 en español)"
                  className={`min-h-[40px] md:min-h-0 px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs cursor-pointer disabled:opacity-50 ${
                    speechReader.status === 'playing'
                      ? 'bg-salvia text-white hover:bg-emerald-800'
                      : speechReader.status === 'paused'
                        ? 'bg-amberAlert text-white hover:bg-amber-600'
                        : 'bg-slateBlueLight text-slateBlue border border-slateBlue/35 hover:bg-blue-100'
                  }`}
                >
                  {speechReader.status === 'playing' ? (
                    <Pause className="w-3.5 h-3.5 shrink-0" />
                  ) : speechReader.status === 'paused' ? (
                    <Play className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Headphones className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {speechReader.status === 'playing'
                      ? 'Pausar audio'
                      : speechReader.status === 'paused'
                        ? 'Reanudar tema'
                        : 'Escuchar tema'}
                  </span>
                </button>
              </div>

              {/* Botón de Menú Agrupado solo en móvil (< 768px) */}
              <button
                type="button"
                onClick={() => setMobileToolsOpen((v) => !v)}
                aria-expanded={mobileToolsOpen}
                className="md:hidden min-h-[40px] px-3 py-1.5 rounded-lg bg-paperDark border border-slate-300 text-ink font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <MoreHorizontal className="w-4 h-4 text-slateBlue shrink-0" />
                <span>IA y Exportar</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-inkMuted transition-transform ${
                    mobileToolsOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {/* Grupo Derecho Escritorio (md+): Acciones IA, Enlace PDF y Descargas */}
              <div className="hidden md:flex items-center gap-1.5 flex-wrap">
                <div className="relative group">
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleRequestAiFeedback()}
                    aria-describedby="tooltip-feedback-navarra"
                    className="px-2.5 py-1.5 rounded-lg bg-slateBlueLight text-slateBlue border border-slateBlue/30 hover:bg-blue-100 font-semibold flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                  >
                    <Zap className="w-3.5 h-3.5 shrink-0" />
                    <span>{aiLoading ? 'Analizando...' : 'Feedback IA Navarra'}</span>
                  </button>

                  <div
                    id="tooltip-feedback-navarra"
                    role="tooltip"
                    className="pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-150 absolute left-0 sm:left-1/2 sm:-translate-x-1/2 top-full mt-2 w-72 z-40 rounded-xl bg-ink text-white p-3 shadow-lg border border-slate-700 text-[11px] leading-relaxed"
                  >
                    <div className="hidden sm:block absolute -top-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-ink rotate-45 border-l border-t border-slate-700" />
                    <p className="font-bold text-white mb-1 flex items-center gap-1">
                      <Zap className="w-3 h-3 text-amber-300 shrink-0" />
                      <span>Evaluador Experto · Tribunal Navarra</span>
                    </p>
                    <p className="text-slate-200">
                      Revisa tu borrador completo frente a la normativa foral (DF 67/2022, OF 64/2022 y DF 72/2021), destaca puntos fuertes y sugiere mejoras concretas para optimizar las 750 palabras del examen.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={mnemonicLoading}
                  onClick={() => void handleSuggestMnemonic()}
                  className="px-2.5 py-1.5 rounded-lg bg-paperDark text-ink border border-slate-200 hover:bg-slate-200 font-semibold flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amberAlert shrink-0" />
                  <span>{mnemonicLoading ? 'Creando...' : 'Sugerir Mnemotecnia'}</span>
                </button>

                <button
                  type="button"
                  disabled={overwritingAi || summarizingContentAi}
                  onClick={handleRequestOverwriteWithAi}
                  title="Generar y sobrescribir las Cajas 1 a 4 con IA usando tus fuentes y la Normativa Foral de Navarra"
                  className="px-2.5 py-1.5 rounded-lg bg-slateBlue text-white hover:bg-blue-900 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {overwritingAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {overwritingAi ? 'Redactando con IA...' : 'Sobrescribir desarrollo con IA'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={summarizingContentAi || overwritingAi}
                  onClick={() => void handleExecuteSummarizeContentAi()}
                  title="Sintetiza como un experto todo el contenido de las cajas en viñetas clave distribuidas en Cajas 1–3 + Mnemotecnia (~650–750 palabras, guardando copia previa)"
                  className="px-2.5 py-1.5 rounded-lg bg-salvia text-white hover:bg-emerald-800 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs disabled:opacity-60 cursor-pointer"
                >
                  {summarizingContentAi ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  ) : (
                    <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {summarizingContentAi ? 'Sintetizando con IA...' : 'Resumir contenido con IA'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenPdfModal(topic.id, safeSources[0]?.id ?? null)}
                  title="Abrir enlace directo al PDF o marcador de este tema"
                  className="px-2.5 py-1.5 rounded-lg bg-paper border border-slate-300 hover:border-slateBlue text-slateBlue font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {topic.pdfStartPage
                      ? `PDF Pág. ${topic.pdfStartPage}`
                      : safeSources[0]
                        ? `PDF (${safeSources[0].pages})`
                        : 'Enlace PDF'}
                  </span>
                </button>

                <div className="h-4 w-px bg-slate-300 mx-0.5 hidden sm:block" />

                <div className="relative" ref={exportMenuRef}>
                  <button
                    type="button"
                    onClick={() => setExportMenuOpen((v) => !v)}
                    aria-expanded={exportMenuOpen}
                    aria-haspopup="menu"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-50 text-ink font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                    <span>{docxExporting ? 'Generando...' : 'Exportar'}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-inkMuted shrink-0" />
                  </button>

                  {exportMenuOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 top-full mt-1.5 w-48 bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-40"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setExportMenuOpen(false);
                          setShowPdfPreview(true);
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-paper flex items-center gap-2 cursor-pointer"
                      >
                        <FileDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                        <span>PDF (2 caras A4)</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={docxExporting}
                        onClick={() => {
                          setExportMenuOpen(false);
                          void handleExportDocx();
                        }}
                        className="w-full px-3 py-2 text-left text-xs font-semibold text-ink hover:bg-paper flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>Word (.docx)</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Menú desplegable limpio en móvil para Acciones IA y Exportar */}
            {mobileToolsOpen && (
              <div className="md:hidden grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => {
                    setMobileToolsOpen(false);
                    void handleRequestAiFeedback();
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slateBlueLight text-slateBlue border border-slateBlue/30 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Zap className="w-4 h-4 shrink-0" />
                  <span>{aiLoading ? 'Analizando...' : 'Feedback IA Navarra'}</span>
                </button>

                <button
                  type="button"
                  disabled={mnemonicLoading}
                  onClick={() => {
                    setMobileToolsOpen(false);
                    void handleSuggestMnemonic();
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-paperDark text-ink border border-slate-200 font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amberAlert shrink-0" />
                  <span>{mnemonicLoading ? 'Creando...' : 'Sugerir Mnemotecnia'}</span>
                </button>

                <button
                  type="button"
                  disabled={overwritingAi || summarizingContentAi}
                  onClick={() => {
                    setMobileToolsOpen(false);
                    handleRequestOverwriteWithAi();
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-slateBlue text-white font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {overwritingAi ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Wand2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{overwritingAi ? 'Redactando con IA...' : 'Sobrescribir con IA'}</span>
                </button>

                <button
                  type="button"
                  disabled={summarizingContentAi || overwritingAi}
                  onClick={() => {
                    setMobileToolsOpen(false);
                    void handleExecuteSummarizeContentAi();
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-salvia text-white font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  {summarizingContentAi ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Minimize2 className="w-4 h-4 shrink-0" />
                  )}
                  <span>{summarizingContentAi ? 'Sintetizando...' : 'Resumir contenido IA'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileToolsOpen(false);
                    onOpenPdfModal(topic.id, safeSources[0]?.id ?? null);
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-lg bg-paper border border-slate-300 text-slateBlue font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Bookmark className="w-4 h-4 shrink-0" />
                  <span>
                    {topic.pdfStartPage
                      ? `PDF Pág. ${topic.pdfStartPage}`
                      : safeSources[0]
                        ? `PDF (${safeSources[0].pages})`
                        : 'Enlace PDF'}
                  </span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      setShowPdfPreview(true);
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-white border border-slate-300 text-ink font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-red-600 shrink-0" />
                    <span>PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={docxExporting}
                    onClick={() => {
                      setMobileToolsOpen(false);
                      void handleExportDocx();
                    }}
                    className="min-h-[44px] px-3 py-2 rounded-lg bg-white border border-slate-300 text-ink font-semibold flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>Word</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Reproductor de Lectura en Voz Alta (Modo Audio / Escucha Activa) */}
        <AudioPlayerBar
          status={speechReader.status}
          rate={speechReader.rate}
          currentSegmentLabel={speechReader.currentSegmentLabel}
          progressPercent={speechReader.progressPercent}
          onTogglePlayPause={speechReader.togglePlayPause}
          onStop={speechReader.stop}
          onChangeRate={speechReader.setRate}
        />

        {/* Barra de Estado de Dictado por Voz y Transcripción en Vivo */}
        <DictationStatusBar
          isListening={speechDictation.isListening}
          isPolishingAi={speechDictation.isPolishingAi}
          activeTargetLabel={speechDictation.activeTargetLabel}
          dictationMode={speechDictation.dictationMode}
          liveTranscript={speechDictation.liveTranscript}
          dictationError={speechDictation.dictationError}
          hasRawFallback={Boolean(speechDictation.pendingRawFallback)}
          onChangeMode={speechDictation.setDictationMode}
          onStop={() => void speechDictation.stopDictation()}
          onInsertRawFallback={speechDictation.insertRawFallback}
          onDismissError={speechDictation.dismissError}
        />

        {/* Aviso de Descarga (se oculta a los 5 segundos) */}
        {downloadNotice && (
          <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2 shadow-xs">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{downloadNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setDownloadNotice(null)}
              className="p-0.5 rounded hover:bg-white/60"
              aria-label="Cerrar aviso de descarga"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Confirmación antes de sobrescribir texto existente con IA */}
        {confirmOverwriteAi && (
          <div className="bg-amberLight/90 border border-amberAlert/45 text-amber-950 rounded-xl p-3.5 text-xs flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-start gap-2 max-w-2xl">
              <Wand2 className="w-4 h-4 text-amberAlert shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  ¿Sobrescribir las Cajas 1 a 4 con un desarrollo generado por IA?
                </p>
                <p className="text-[11px] text-amber-900 mt-0.5">
                  Ya hay contenido en este tema. Antes de reemplazarlo con el texto generado a partir de tus archivos cargados y la Normativa Foral, se guardará automáticamente una copia en Control de Versiones.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleExecuteOverwriteWithAi()}
                className="px-3 py-1.5 rounded-lg bg-slateBlue hover:bg-blue-900 text-white font-semibold shadow-xs cursor-pointer"
              >
                Sí, sobrescribir con IA
              </button>
              <button
                type="button"
                onClick={() => setConfirmOverwriteAi(false)}
                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-ink hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Ficha-Resumen IA desplegable (650–750 palabras) */}
        {summarySheetResult && (
          <div className="bg-white rounded-xl border border-salvia/35 p-3.5 shadow-xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setSummarySheetOpen((v) => !v)}
                className="flex items-center gap-2 text-xs font-bold text-salvia cursor-pointer"
              >
                <Minimize2 className="w-4 h-4 shrink-0" />
                <span>
                  Ficha-Resumen IA (Versión Examen · {summarySheetResult.wordCount} palabras)
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${summarySheetOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const backup = (topic.versions ?? []).find(
                      (v) => v.id === summarySheetResult.backupVersionId
                    );
                    if (backup) {
                      handleRestoreVersion(backup);
                    }
                  }}
                  className="px-2.5 py-1 rounded-md bg-paperDark hover:bg-slate-200 border border-slate-300 text-[11px] font-semibold text-ink inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Restaurar copia previa</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSummarySheetResult(null)}
                  className="p-0.5 rounded text-inkMuted hover:text-ink cursor-pointer"
                  aria-label="Cerrar ficha resumen"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            {summarySheetOpen && (
              <div className="rounded-lg bg-salviaLight/35 border border-salvia/20 p-2.5 text-xs text-ink space-y-1">
                <p className="leading-relaxed">{summarySheetResult.summaryText}</p>
                <p className="text-[10.5px] text-inkMuted">
                  Copia de seguridad guardada automáticamente como:{' '}
                  <strong>{summarySheetResult.backupVersionLabel}</strong>.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Alerta de Error IA */}
        {aiError && (
          <div className="bg-amberLight border border-amberAlert/40 text-amber-900 rounded-xl p-3 text-xs flex items-start justify-between gap-3">
            <div>
              <strong className="font-bold">Aviso del Asistente IA:</strong> {aiError}
            </div>
            <button
              type="button"
              onClick={() => setAiError(null)}
              className="p-0.5 rounded hover:bg-amber-200/50"
              aria-label="Cerrar aviso"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Panel de Feedback IA Navarra */}
        {aiFeedback && (
          <div className="bg-white rounded-xl border border-slateBlue/30 p-4 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-slateBlue" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slateBlue">
                  Evaluación Orientativa · Criterios Tribunal Navarra
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAiFeedback(null)}
                className="text-xs text-inkMuted hover:text-ink"
              >
                Cerrar
              </button>
            </div>
            <p className="text-xs text-ink leading-relaxed font-medium">{aiFeedback.summary}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
              <div className="bg-salviaLight/40 border border-salvia/20 rounded-lg p-2.5 space-y-1">
                <span className="font-bold text-salvia block">Puntos Fuertes</span>
                <ul className="space-y-1 text-ink list-disc pl-3.5">
                  {aiFeedback.strengths.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
              <div className="bg-slateBlueLight/60 border border-slateBlue/20 rounded-lg p-2.5 space-y-1">
                <span className="font-bold text-slateBlue block">Alineación Foral</span>
                <p className="text-ink leading-relaxed">{aiFeedback.navarraAlignment}</p>
              </div>
              <div className="bg-amberLight/50 border border-amberAlert/25 rounded-lg p-2.5 space-y-1">
                <span className="font-bold text-amber-800 block">Mejoras Prioritarias</span>
                <ul className="space-y-1 text-ink list-disc pl-3.5">
                  {aiFeedback.improvements.map((imp, idx) => (
                    <li key={idx}>{imp}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* VISTA DIVIDIDA (2 COLUMNAS RESPONSIVE MÁS ANCHA PARA TEXTOS) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* PANEL IZQUIERDO: Fuentes y Archivos Cargados */}
          {!expandedEditor && (
          <div className="lg:col-span-3 space-y-3">
            {/* Caja de archivos subidos (FUENTES & ARCHIVOS CARGADOS) */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-inkMuted truncate">
                    Fuentes & Archivos Cargados
                  </span>
                  <InfoButton guideKey="pdfOfficial" />
                </div>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,.json"
                  onChange={(e) => void handleAddPdfSource(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="text-[10px] text-slateBlue font-semibold hover:underline flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Añadir archivo</span>
                </button>
              </div>

              {(() => {
                const uploadedLaws = visibleNormativa.filter(
                  (n, idx, arr) =>
                    n.isUploaded &&
                    n.fileName &&
                    arr.findIndex((other) => other.fileName === n.fileName) === idx
                );
                const showGlobalGuideSeparately =
                  Boolean(uploadedGuideName) &&
                  !safeSources.some((s) => s.name === uploadedGuideName);
                const totalLoadedFiles =
                  safeSources.length +
                  (showGlobalGuideSeparately ? 1 : 0) +
                  uploadedLaws.length;

                return (
                  <div className="space-y-1.5 text-xs">
                    {showGlobalGuideSeparately && uploadedGuideName && (
                      <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-slateBlueLight/45 border border-slateBlue/25">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                          <span className="truncate font-semibold text-ink" title={uploadedGuideName}>
                            {uploadedGuideName}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slateBlue bg-white border border-slateBlue/25 px-1.5 py-0.5 rounded whitespace-nowrap shrink-0">
                          {uploadedGuideName.toLowerCase().endsWith('.json')
                            ? 'Temario JSON'
                            : uploadedGuideSize || 'Guía Base'}
                        </span>
                      </div>
                    )}

                    {safeSources.map((src) => (
                      <div
                        key={src.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-paperDark border border-slate-200"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenPdfModal(topic.id, src.id)}
                          className="truncate font-medium text-ink hover:text-slateBlue text-left flex items-center gap-1.5 min-w-0 cursor-pointer"
                          title={src.name}
                        >
                          <ExternalLink className="w-3 h-3 text-slateBlue shrink-0" />
                          <span className="truncate">{src.name}</span>
                        </button>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenPdfModal(topic.id, src.id)}
                            className="text-[10px] font-mono text-slateBlue bg-white border border-slateBlue/25 px-1.5 py-0.5 rounded hover:bg-slateBlueLight transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {src.bookmark ? `#${src.bookmark}` : src.pages}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void deletePdfBlob(src.id);
                              onUpdateTopic(topic.id, {
                                sources: safeSources.filter((s) => s.id !== src.id),
                              });
                              onSaveNow();
                              setSourcesNotice(`Archivo "${src.name}" quitado de este tema.`);
                            }}
                            className="text-inkMuted hover:text-red-600 p-0.5 cursor-pointer"
                            aria-label={`Quitar ${src.name}`}
                            title={`Quitar ${src.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {uploadedLaws.map((law) => (
                      <div
                        key={law.id}
                        className="flex items-center justify-between gap-2 p-2 rounded-lg bg-salviaLight/40 border border-salvia/25"
                      >
                        <button
                          type="button"
                          onClick={() => setViewingNormativa(law)}
                          className="flex items-center gap-1.5 min-w-0 text-left hover:text-slateBlue cursor-pointer"
                          title={`Consultar ${law.fileName}`}
                        >
                          <FileText className="w-3.5 h-3.5 text-salvia shrink-0" />
                          <span className="truncate font-medium text-ink">
                            {law.fileName}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewingNormativa(law)}
                          className="text-[10px] font-mono text-salvia bg-white border border-salvia/25 px-1.5 py-0.5 rounded hover:bg-salviaLight whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Consultar
                        </button>
                      </div>
                    ))}

                    {totalLoadedFiles === 0 && (
                      <div className="p-2.5 rounded-lg bg-paper border border-dashed border-slate-300 text-center space-y-1.5">
                        <p className="text-[11px] text-inkMuted italic">
                          Sin archivos adjuntos todavía. Añade un PDF, TXT o JSON local para usarlo como fuente.
                        </p>
                        <button
                          type="button"
                          onClick={() => onOpenPdfModal(topic.id, null)}
                          className="text-[11px] font-semibold text-slateBlue hover:underline inline-flex items-center gap-1"
                        >
                          <Bookmark className="w-3 h-3" />
                          <span>Configurar enlace a página / marcador PDF</span>
                        </button>
                      </div>
                    )}

                    {sourcesNotice && (
                      <p className="text-[11px] text-salvia font-medium bg-salviaLight/60 border border-salvia/25 rounded-lg px-2.5 py-1.5">
                        {sourcesNotice}
                      </p>
                    )}
                  </div>
                );
              })()}

              <input
                ref={summarizePdfInputRef}
                type="file"
                accept=".pdf,.txt,.md,.json"
                onChange={(e) => void handlePickPdfAndSummarize(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={pdfSummarizing}
                onClick={handleAutoSummarizeFromExistingOrUpload}
                title="Selecciona un PDF (o TXT/JSON) para volcar su contenido íntegro y completo en las Cajas 1–4. Después puedes resumirlo con el botón verde de arriba."
                className="w-full py-2 px-3 rounded-lg bg-slateBlueLight/80 hover:bg-blue-100 border border-slateBlue/25 text-xs font-semibold text-slateBlue flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {pdfSummarizing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {pdfSummarizing
                    ? (pdfStepLabel ?? 'Volcando contenido íntegro...')
                    : 'Autocompletar Cajas 1–4 desde PDF'}
                </span>
              </button>

              <div className="text-[11px] bg-salviaLight/50 p-2.5 rounded-lg text-salvia font-medium flex items-start gap-2">
                <Lightbulb className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong>Tip Tribunal:</strong> {topic.tribunalTip}
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSaveNow();
                  onGoToBlankSheet(topic.id);
                }}
                className="w-full py-2 px-3 rounded-lg bg-paperDark hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-ink transition-colors"
              >
                Practicar este tema en Folio en Blanco →
              </button>
            </div>
          </div>
          )}

          {/* PANEL DERECHO: Editor Estructurado en 4 Cajas */}
          <div className={`${expandedEditor ? 'lg:col-span-12' : 'lg:col-span-9'} space-y-3`}>
            {/* Barra de Progreso de Palabras y Expansión de Anchura */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[240px]">
                <div className="flex justify-between text-xs mb-1 gap-2 flex-wrap">
                  <span className="font-bold text-ink">
                    Extensión Total:{' '}
                    <span className="font-mono tabular-nums text-salvia">
                      {totalWords} palabras
                    </span>
                  </span>
                  <span className="font-mono text-inkMuted text-[11px]">
                    Objetivo: 750 palabras (2 caras de examen a mano)
                  </span>
                </div>
                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className={`${extensionStatus.bar} h-full rounded-full transition-all duration-300`}
                    style={{ width: `${ratioPercent}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-bold px-2 py-1 rounded-md border font-mono tabular-nums whitespace-nowrap ${extensionStatus.cls}`}
                >
                  {extensionStatus.label}
                </span>
                <button
                  type="button"
                  onClick={() => setExpandedEditor((v) => !v)}
                  title={expandedEditor ? 'Mostrar panel lateral de fuentes' : 'Ampliar ancho de la zona de texto'}
                  className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-300 bg-paper hover:bg-paperDark text-[11px] font-semibold text-ink transition-colors whitespace-nowrap"
                >
                  {expandedEditor ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5 text-slateBlue" />
                      <span>Mostrar panel</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-slateBlue" />
                      <span>Ampliar texto</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Control de Versiones y Cambios (siempre visible en todos los temas) */}
            <div className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-xs space-y-3">
              {(() => {
                const versions = ensureTopicVersions(topic);
                const orderedVersions = [...versions].reverse();
                const lastSaved = orderedVersions[0];

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-ink flex-wrap">
                        <History className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                        <span>Control de Versiones y Cambios</span>
                        <span className="text-[10px] font-mono font-bold text-slateBlue bg-slateBlueLight px-1.5 py-0.5 rounded">
                          {versions.length} {versions.length === 1 ? 'versión' : 'versiones'}
                        </span>
                        <InfoButton guideKey="versions" />
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={auditLoadingId !== null}
                          onClick={() => void handleAuditAgainstNormativa('current')}
                          className="px-2.5 py-1 rounded-md bg-slateBlueLight text-slateBlue hover:bg-blue-100 border border-slateBlue/30 text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
                          title="Auditar el borrador que tienes ahora en las Cajas 1 a 3 frente a la normativa foral activa en Diagnóstico"
                        >
                          {auditLoadingId === 'current' ? (
                            <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                          ) : (
                            <Scale className="w-3 h-3 shrink-0" />
                          )}
                          <span>
                            {auditLoadingId === 'current'
                              ? 'Auditando borrador...'
                              : 'Revisar frente a normativa'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveNewVersion}
                          className="px-2.5 py-1 rounded-md bg-salvia text-white hover:bg-emerald-800 text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
                        >
                          <Plus className="w-3 h-3 shrink-0" />
                          <span>Guardar versión</span>
                        </button>
                      </div>
                    </div>

                    {lastSaved && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-paperDark px-2.5 py-2 rounded-lg border border-slate-200 text-xs">
                        <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                          <span className="font-bold text-salvia whitespace-nowrap text-[10px] uppercase tracking-wider">
                            Último guardado:
                          </span>
                          <span className="font-semibold text-ink truncate">
                            {lastSaved.label}
                          </span>
                          <span className="text-[10px] font-mono text-inkMuted whitespace-nowrap">
                            ({lastSaved.createdAt})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRestoreVersion(lastSaved)}
                          className="px-2.5 py-1 rounded bg-slateBlue text-white hover:bg-blue-900 font-semibold text-[11px] shrink-0 cursor-pointer shadow-xs"
                        >
                          Cargar
                        </button>
                      </div>
                    )}

                    {/* Listado permanente de versiones y borradores recientes */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-inkMuted">
                          Borradores recientes e historial del tema (localStorage)
                        </span>
                        <span className="text-[10px] font-mono text-inkMuted">
                          Normativa activa: {effectiveNormativaForAudit.map((n) => n.code).join(' · ')}
                        </span>
                      </div>

                      <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scroll pr-0.5">
                        {orderedVersions.map((ver, idx) => {
                          const meta = parseVersionMeta(ver, versions.length - 1 - idx);
                          const isCurrent =
                            ver.intro === topic.intro &&
                            ver.body === topic.body &&
                            ver.conclusion === topic.conclusion;
                          const verWords = countWords(
                            `${ver.intro ?? ''}\n${ver.body ?? ''}\n${ver.conclusion ?? ''}`
                          );
                          const isAuditingThis = auditLoadingId === ver.id;

                          return (
                            <div
                              key={ver.id}
                              className={`flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-xs transition-colors ${
                                isCurrent
                                  ? 'bg-slateBlueLight/45 border-slateBlue/35'
                                  : 'bg-paper border-slate-200 hover:bg-paperDark/60'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1 flex-wrap">
                                <span className="font-mono text-[11px] font-bold bg-slateBlue text-white px-1.5 py-0.5 rounded whitespace-nowrap">
                                  v{meta.versionNumber}
                                </span>
                                <span className="text-[11px] font-semibold text-ink bg-white border border-slate-200 px-2 py-0.5 rounded whitespace-nowrap">
                                  {meta.originLabel}
                                </span>
                                <span className="text-[11px] font-mono text-inkMuted whitespace-nowrap">
                                  {ver.createdAt}
                                </span>
                                <span className="text-[10px] font-mono text-inkMuted whitespace-nowrap">
                                  · {verWords} pal.
                                </span>
                                {isCurrent && (
                                  <span className="text-[10px] font-bold text-salvia bg-salviaLight px-1.5 py-0.5 rounded border border-salvia/25 whitespace-nowrap">
                                    En editor
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => handleRestoreVersion(ver)}
                                  className="px-2 py-1 rounded bg-white border border-slate-300 hover:border-slateBlue hover:text-slateBlue text-ink font-semibold text-[11px] transition-colors cursor-pointer"
                                  title="Restaurar esta versión en las Cajas 1 a 4"
                                >
                                  Cargar
                                </button>
                                <button
                                  type="button"
                                  disabled={auditLoadingId !== null}
                                  onClick={() => void handleAuditAgainstNormativa(ver)}
                                  className="px-2 py-1 rounded bg-slateBlueLight text-slateBlue hover:bg-blue-100 border border-slateBlue/25 font-semibold text-[11px] flex items-center gap-1 transition-colors disabled:opacity-60 cursor-pointer"
                                  title="Analizar esta versión frente a la normativa foral de Navarra activa"
                                >
                                  {isAuditingThis ? (
                                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                                  ) : (
                                    <Scale className="w-3 h-3 shrink-0" />
                                  )}
                                  <span>
                                    {isAuditingThis ? 'Auditando...' : 'Revisar frente a normativa'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={versions.length <= 1}
                                  onClick={() => handleDeleteVersion(ver)}
                                  className="p-1 rounded text-inkMuted hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-inkMuted transition-colors cursor-pointer"
                                  aria-label={`Eliminar versión v${meta.versionNumber}`}
                                  title={
                                    versions.length <= 1
                                      ? 'Se conserva al menos la versión base'
                                      : `Eliminar versión v${meta.versionNumber}`
                                  }
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {versionNotice && (
                      <p className="text-[11px] text-salvia font-medium">{versionNotice}</p>
                    )}

                    {auditError && (
                      <div className="bg-amberLight border border-amberAlert/40 text-amber-900 rounded-lg p-2.5 text-xs flex items-start justify-between gap-2">
                        <span>
                          <strong>Error de auditoría normativa:</strong> {auditError}
                        </span>
                        <button
                          type="button"
                          onClick={() => setAuditError(null)}
                          className="p-0.5 rounded hover:bg-amber-200/50"
                          aria-label="Cerrar error de auditoría"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {normativaAudit && (
                      <div className="mt-1 rounded-xl border border-slateBlue/35 bg-slateBlueLight/20 p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slateBlue/20 pb-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Scale className="w-4 h-4 text-slateBlue shrink-0" />
                            <h3 className="text-xs font-bold uppercase tracking-wider text-slateBlue">
                              Auditoría frente a Normativa Foral de Navarra
                            </h3>
                            <span className="text-[10px] font-mono font-semibold bg-white border border-slateBlue/25 text-ink px-2 py-0.5 rounded">
                              {normativaAudit.auditedVersionLabel} · Bloque {topic.block}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNormativaAudit(null)}
                            className="text-xs text-inkMuted hover:text-ink flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cerrar</span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                          <div className="bg-salviaLight/50 border border-salvia/30 rounded-lg p-2.5 space-y-1.5">
                            <span className="font-bold text-salvia uppercase tracking-wider block">
                              Normativa bien aplicada
                            </span>
                            <ul className="space-y-1 text-ink list-disc pl-4 leading-relaxed">
                              {normativaAudit.normativaBienAplicada.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>

                          <div className="bg-amberLight/55 border border-amberAlert/35 rounded-lg p-2.5 space-y-1.5">
                            <span className="font-bold text-amber-800 uppercase tracking-wider block">
                              Carencia o mejora normativa ({topic.block})
                            </span>
                            <ul className="space-y-1 text-ink list-disc pl-4 leading-relaxed">
                              {normativaAudit.carenciasNormativas.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          </div>
                        </div>

                        <div className="bg-white border border-slateBlue/30 rounded-lg p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-slateBlue uppercase tracking-wider">
                              Propuesta lista para insertar
                            </span>
                            <div className="flex items-center gap-2 flex-wrap">
                              <label className="text-[11px] text-inkMuted flex items-center gap-1.5">
                                <span>Destino:</span>
                                <select
                                  value={selectedAuditInsertBox}
                                  onChange={(e) =>
                                    setSelectedAuditInsertBox(
                                      e.target.value as 'intro' | 'body' | 'conclusion'
                                    )
                                  }
                                  className="text-[11px] font-semibold text-ink bg-paper border border-slate-300 rounded px-2 py-0.5 focus:outline-none focus:border-slateBlue cursor-pointer"
                                >
                                  <option value="intro">Caja 1 (Introducción)</option>
                                  <option value="body">Caja 2 (Desarrollo)</option>
                                  <option value="conclusion">Caja 3 (Conclusión)</option>
                                </select>
                              </label>
                              <button
                                type="button"
                                onClick={handleInsertAuditProposal}
                                className="px-3 py-1.5 rounded-lg bg-salvia hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5 shrink-0" />
                                <span>Insertar en el tema</span>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-ink leading-relaxed font-serif bg-paper p-2.5 rounded border border-slate-200">
                            {normativaAudit.propuestaParaInsertar}
                          </p>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Caja 1: Introducción Fija Reutilizable */}
            <div
              className={`bg-white rounded-xl p-3.5 shadow-xs space-y-2 transition-all ${
                speechReader.currentSegmentId === 'intro' && speechReader.status !== 'idle'
                  ? 'border-2 border-slateBlue ring-2 ring-slateBlue/15'
                  : 'border border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slateBlue uppercase tracking-wider">
                    Caja 1: Introducción Fija (Reutilizable en Bloque {topic.block})
                  </span>
                  <InfoButton guideKey="caja1" />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                  {introWords} palabras
                </span>
              </div>
              <RichTextEditor
                id={`box-intro-${topic.id}`}
                value={topic.intro}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { intro: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass="min-h-[175px]"
                accentColor="blue"
                baseFontSize={baseFontSize}
                onBaseFontSizeChange={(size) =>
                  onUpdateTopic(topic.id, { editorFontSize: size })
                }
                voice={{
                  isListeningHere:
                    speechDictation.isListening && speechDictation.activeTargetId === 'intro',
                  isPolishingHere:
                    speechDictation.isPolishingAi && speechDictation.activeTargetId === 'intro',
                  isReadingHere:
                    speechReader.currentSegmentId === 'intro' && speechReader.status === 'playing',
                  dictationMode: speechDictation.dictationMode,
                  liveTranscript: speechDictation.liveTranscript,
                  onChangeDictationMode: speechDictation.setDictationMode,
                  onToggleDictation: () => handleToggleBoxDictation('intro'),
                  onReadBoxAloud: () =>
                    handleListenSingleBox(
                      'intro',
                      'Caja 1 · Introducción fija',
                      stripHtmlToPlainText(topic.intro)
                    ),
                  onFocusBox: () => setActiveVoiceBox('intro'),
                  speechSupported: speechDictation.isSupported,
                  ttsSupported: speechReader.isSupported,
                }}
                placeholder="Redacta aquí la introducción común de tu bloque..."
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <span className="text-[10px] text-inkMuted italic">
                  Se guarda automáticamente en local al editar o descargar
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveNow();
                      setShowPdfPreview(true);
                    }}
                    className="px-2.5 py-1 rounded bg-slateBlueLight hover:bg-blue-100 text-[11px] font-semibold text-slateBlue inline-flex items-center gap-1 cursor-pointer"
                    title="Guardar local y abrir vista previa para descargar PDF"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Descargar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveAndDownloadBox(
                        `Tema ${topic.number} · Caja 1: Introducción`,
                        topic.intro,
                        'Caja1_Introduccion',
                        'docx'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-slateBlue hover:bg-blue-900 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    title="Guardar local y descargar archivo Word (.docx) al ordenador"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar Word</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Caja 2: Desarrollo Científico y Epígrafes */}
            <div
              className={`bg-white rounded-xl p-3.5 shadow-xs space-y-2 transition-all ${
                speechReader.currentSegmentId === 'body' && speechReader.status !== 'idle'
                  ? 'border-2 border-salvia ring-2 ring-salvia/15'
                  : 'border border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-salvia uppercase tracking-wider">
                    Caja 2: Desarrollo y Núcleo Científico (Epígrafes Oficiales)
                  </span>
                  <InfoButton guideKey="caja2_3" />
                </div>
                <div className="flex items-center gap-2">
                  {jsonContent &&
                    (stripHtmlToPlainText(topic.body).trim() ===
                    stripHtmlToPlainText(jsonContent).trim() ? (
                      <span className="text-[10px] font-semibold text-salvia bg-salviaLight/70 border border-salvia/25 px-2 py-0.5 rounded">
                        Contenido JSON cargado
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleLoadJsonContentIntoBox2}
                        className="text-[11px] font-semibold text-slateBlue bg-slateBlueLight/70 hover:bg-slateBlueLight border border-slateBlue/25 px-2 py-0.5 rounded flex items-center gap-1 transition-colors cursor-pointer"
                        title="Cargar en Caja 2 el texto completo del campo contenido del JSON como base de redacción"
                      >
                        <FileText className="w-3 h-3 shrink-0" />
                        <span>Volcar contenido del JSON</span>
                      </button>
                    ))}
                  <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                    {bodyWords} palabras
                  </span>
                </div>
              </div>
              <RichTextEditor
                id={`box-body-${topic.id}`}
                value={topic.body}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { body: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass="min-h-[460px]"
                accentColor="salvia"
                baseFontSize={baseFontSize}
                onBaseFontSizeChange={(size) =>
                  onUpdateTopic(topic.id, { editorFontSize: size })
                }
                voice={{
                  isListeningHere:
                    speechDictation.isListening && speechDictation.activeTargetId === 'body',
                  isPolishingHere:
                    speechDictation.isPolishingAi && speechDictation.activeTargetId === 'body',
                  isReadingHere:
                    speechReader.currentSegmentId === 'body' && speechReader.status === 'playing',
                  dictationMode: speechDictation.dictationMode,
                  liveTranscript: speechDictation.liveTranscript,
                  onChangeDictationMode: speechDictation.setDictationMode,
                  onToggleDictation: () => handleToggleBoxDictation('body'),
                  onReadBoxAloud: () =>
                    handleListenSingleBox(
                      'body',
                      'Caja 2 · Desarrollo y núcleo científico',
                      stripHtmlToPlainText(topic.body) || stripHtmlToPlainText(jsonContent)
                    ),
                  onFocusBox: () => setActiveVoiceBox('body'),
                  speechSupported: speechDictation.isSupported,
                  ttsSupported: speechReader.isSupported,
                }}
                placeholder="Desarrolla los epígrafes científicos con títulos, negritas y listas..."
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <span className="text-[10px] text-inkMuted italic">
                  Se guarda automáticamente en local al editar o descargar
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveNow();
                      setShowPdfPreview(true);
                    }}
                    className="px-2.5 py-1 rounded bg-slateBlueLight hover:bg-blue-100 text-[11px] font-semibold text-slateBlue inline-flex items-center gap-1 cursor-pointer"
                    title="Guardar local y abrir vista previa para descargar PDF"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Descargar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveAndDownloadBox(
                        `Tema ${topic.number} · Caja 2: Desarrollo`,
                        topic.body,
                        'Caja2_Desarrollo',
                        'docx'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-slateBlue hover:bg-blue-900 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    title="Guardar local y descargar archivo Word (.docx) al ordenador"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar Word</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Caja 3: Conclusión Fija con Proyección Didáctica Foral */}
            <div
              className={`bg-white rounded-xl p-3.5 shadow-xs space-y-2 transition-all ${
                speechReader.currentSegmentId === 'conclusion' && speechReader.status !== 'idle'
                  ? 'border-2 border-slateBlue ring-2 ring-slateBlue/15'
                  : 'border border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slateBlue uppercase tracking-wider">
                    Caja 3: Conclusión Fija + Trasposición Didáctica en Navarra
                  </span>
                  <InfoButton guideKey="caja3" />
                </div>
                <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                  {conclusionWords} palabras
                </span>
              </div>
              <RichTextEditor
                id={`box-conclusion-${topic.id}`}
                value={topic.conclusion}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { conclusion: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass="min-h-[175px]"
                accentColor="blue"
                baseFontSize={baseFontSize}
                onBaseFontSizeChange={(size) =>
                  onUpdateTopic(topic.id, { editorFontSize: size })
                }
                voice={{
                  isListeningHere:
                    speechDictation.isListening && speechDictation.activeTargetId === 'conclusion',
                  isPolishingHere:
                    speechDictation.isPolishingAi && speechDictation.activeTargetId === 'conclusion',
                  isReadingHere:
                    speechReader.currentSegmentId === 'conclusion' && speechReader.status === 'playing',
                  dictationMode: speechDictation.dictationMode,
                  liveTranscript: speechDictation.liveTranscript,
                  onChangeDictationMode: speechDictation.setDictationMode,
                  onToggleDictation: () => handleToggleBoxDictation('conclusion'),
                  onReadBoxAloud: () =>
                    handleListenSingleBox(
                      'conclusion',
                      'Caja 3 · Conclusión y trasposición en Navarra',
                      stripHtmlToPlainText(topic.conclusion)
                    ),
                  onFocusBox: () => setActiveVoiceBox('conclusion'),
                  speechSupported: speechDictation.isSupported,
                  ttsSupported: speechReader.isSupported,
                }}
                placeholder="Cierre con Situación de Aprendizaje y normativa foral de Navarra..."
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                <span className="text-[10px] text-inkMuted italic">
                  Se guarda automáticamente en local al editar o descargar
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveNow();
                      setShowPdfPreview(true);
                    }}
                    className="px-2.5 py-1 rounded bg-slateBlueLight hover:bg-blue-100 text-[11px] font-semibold text-slateBlue inline-flex items-center gap-1 cursor-pointer"
                    title="Guardar local y abrir vista previa para descargar PDF"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>Descargar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveAndDownloadBox(
                        `Tema ${topic.number} · Caja 3: Conclusión`,
                        topic.conclusion,
                        'Caja3_Conclusion',
                        'docx'
                      )
                    }
                    className="px-2.5 py-1 rounded bg-slateBlue hover:bg-blue-900 text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    title="Guardar local y descargar archivo Word (.docx) al ordenador"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar Word</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Caja 4: Mnemotecnias y Esquemas de Pizarra */}
            <div
              className={`bg-white rounded-xl p-3.5 shadow-xs space-y-2.5 transition-all ${
                speechReader.currentSegmentId === 'mnemonics' && speechReader.status !== 'idle'
                  ? 'border-2 border-amberAlert ring-2 ring-amberAlert/15'
                  : 'border border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-amberAlert uppercase tracking-wider">
                    Caja 4: Reglas Mnemotécnicas y Esquema Mental de Emergencia
                  </span>
                  <InfoButton guideKey="caja4" />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  {safeMnemonics.length > 0 && (
                    <button
                      type="button"
                      disabled={!speechReader.isSupported}
                      onClick={() =>
                        handleListenSingleBox(
                          'mnemonics',
                          'Caja 4 · Reglas mnemotécnicas',
                          safeMnemonics.map((m) => `${m.title}. ${m.detail}`).join('. ')
                        )
                      }
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold inline-flex items-center gap-1 border transition-colors cursor-pointer disabled:opacity-50 ${
                        speechReader.currentSegmentId === 'mnemonics' && speechReader.status === 'playing'
                          ? 'bg-salvia text-white border-salvia'
                          : 'bg-white text-ink border-slate-300 hover:bg-salviaLight/60 hover:text-salvia'
                      }`}
                    >
                      <Volume2 className="w-3 h-3 shrink-0" />
                      <span>
                        {speechReader.currentSegmentId === 'mnemonics' && speechReader.status === 'playing'
                          ? 'Leyendo...'
                          : 'Leer'}
                      </span>
                    </button>
                  )}
                  <span className="text-[10px] font-mono text-amber-700 bg-amberLight px-1.5 py-0.5 rounded font-bold">
                    Para Retención Rápida
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAddMnemonic((v) => !v)}
                    className="text-[11px] font-semibold text-slateBlue hover:underline flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Añadir regla</span>
                  </button>
                </div>
              </div>

              {showAddMnemonic && (
                <form
                  onSubmit={handleAddManualMnemonic}
                  className="p-2.5 rounded-lg bg-paper border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    placeholder="Título / Acrónimo (ej. G-C-I-M)"
                    value={newMnemonicTitle}
                    onChange={(e) => setNewMnemonicTitle(e.target.value)}
                    className="sm:col-span-4 text-xs bg-white border border-slate-300 rounded px-2 py-1.5"
                    required
                  />
                  <input
                    type="text"
                    placeholder="Detalle de memorización..."
                    value={newMnemonicDetail}
                    onChange={(e) => setNewMnemonicDetail(e.target.value)}
                    className="sm:col-span-6 text-xs bg-white border border-slate-300 rounded px-2 py-1.5"
                    required
                  />
                  <button
                    type="submit"
                    className="sm:col-span-2 bg-slateBlue text-white text-xs font-semibold rounded px-3 py-1.5 hover:bg-blue-900"
                  >
                    Guardar
                  </button>
                </form>
              )}

              {safeMnemonics.length === 0 ? (
                <p className="text-[11px] text-inkMuted italic">
                  Aún no hay reglas mnemotécnicas guardadas. Pulsa &ldquo;Sugerir Mnemotecnia&rdquo; o &ldquo;+ Añadir regla&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {safeMnemonics.map((mn) => (
                    <div
                      key={mn.id}
                      className="p-2.5 rounded-lg bg-amberLight/30 border border-amberAlert/30 flex items-start justify-between gap-2"
                    >
                      <div>
                        <span className="font-bold text-ink block">{mn.title}</span>
                        <p className="text-[11px] text-inkMuted mt-0.5 leading-snug">
                          {mn.detail}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateTopic(topic.id, {
                            mnemonics: safeMnemonics.filter((item) => item.id !== mn.id),
                          });
                          onSaveNow();
                        }}
                        className="text-inkMuted hover:text-red-600 p-0.5 shrink-0"
                        aria-label={`Eliminar mnemotecnia ${mn.title}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Modal Vista Previa Impresión PDF (2 Caras) */}
      {showPdfPreview ? (
        <TopicPrintPreviewModal
          topic={topic}
          specialty={specialty}
          onClose={() => setShowPdfPreview(false)}
        />
      ) : (
        <div className="hidden print-only-sheet font-serif text-sm leading-relaxed text-slate-900 space-y-4">
          <div className="border-b border-slate-300 pb-2 flex justify-between items-baseline">
            <strong className="font-sans text-sm">
              TEMA {topic.number}: {topic.title}
            </strong>
            <span className="font-sans text-xs text-slate-600">{specialtyObj.label}</span>
          </div>
          <div>
            <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
              1. Introducción
            </h4>
            <SafeRichTextView value={topic.intro} />
          </div>
          <div>
            <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
              2. Desarrollo
            </h4>
            <SafeRichTextView
              value={stripHtmlToPlainText(topic.body).trim() ? topic.body : jsonContent}
            />
          </div>
          <div className="print-page-break pt-2">
            <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
              3. Conclusión y Trasposición Didáctica en Navarra ({topic.normativaCode})
            </h4>
            <SafeRichTextView value={topic.conclusion} />
          </div>
          {safeMnemonics.length > 0 && (
            <div className="pt-3 border-t border-slate-300">
              <h4 className="font-sans text-xs font-bold uppercase text-slate-700 mb-1">
                4. Reglas Mnemotécnicas
              </h4>
              <ul className="list-disc pl-5 space-y-1 text-xs">
                {safeMnemonics.map((m) => (
                  <li key={m.id}>
                    <strong>{m.title}:</strong> {m.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {viewingNormativa && (
        <NormativaViewerModal
          item={viewingNormativa}
          onClose={() => setViewingNormativa(null)}
        />
      )}

      {/* Barra flotante inferior ergonómica de voz y lectura en móviles (< 768px) */}
      <MobileVoiceDock
        isListening={speechDictation.isListening}
        isPolishingAi={speechDictation.isPolishingAi}
        activeMicLabel={boxMetaLabels[activeVoiceBox]}
        dictationMode={speechDictation.dictationMode}
        audioStatus={speechReader.status}
        audioRate={speechReader.rate}
        onToggleMic={() => {
          const targetKey =
            (speechDictation.activeTargetId as 'intro' | 'body' | 'conclusion' | null) ??
            activeVoiceBox;
          handleToggleBoxDictation(targetKey);
        }}
        onToggleDictationMode={() =>
          speechDictation.setDictationMode(
            speechDictation.dictationMode === 'ai' ? 'direct' : 'ai'
          )
        }
        onToggleAudio={handleListenFullTopic}
        onStopAudio={speechReader.stop}
        onCycleRate={cycleSpeechRate}
      />
    </>
  );
};
