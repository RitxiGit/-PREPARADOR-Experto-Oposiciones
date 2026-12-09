import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Download,
  FileDown,
  FileText,
  Headphones,
  History,
  Loader2,
  Minimize2,
  Pause,
  PenLine,
  Play,
  Plus,
  RotateCcw,
  Save,
  Scale,
  Sparkles,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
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
import { downloadTopicAsDocx } from '../utils/exporters';
import { getPdfBlob } from '../utils/pdfStorage';
import {
  auditTopicNormativaWithAi,
  extractTextFromPdfInBrowser,
  requestAiFeedback,
  requestAiMnemonic,
  summarizeTopicContentWithAi,
} from '../utils/pdfSummarize';
import { countWords } from '../utils/probability';
import { RichTextEditor, stripHtmlToPlainText } from '../utils/richText';
import {
  buildTopicVersion,
  ensureTopicVersions,
  formatExactTimestamp,
  parseVersionMeta,
} from '../utils/versionHistory';
import {
  cleanTopicContentArtifacts,
  deduplicateTopicBoxes,
  ensureLegislativeIntro,
  reorderIntroReusableFirst,
} from '../utils/topicHelpers';
import {
  appendDictatedContentToEditorValue,
  type SpeechRate,
  type SpeechSegment,
  useSpeechDictation,
  useSpeechReader,
} from '../utils/voiceEngine';
import { useWakeLock } from '../utils/wakeLock';
import { getTopicSynergyInfo } from '../utils/synergyEngine';
import { InfoButton } from './InfoButton';

interface ScreenWorkspaceProps {
  topic: TopicItem;
  allTopics: TopicItem[];
  specialty: SpecialtyId;
  normativa: NormativaItem[];
  onSelectTopic: (topicId: string) => void;
  onUpdateTopic: (topicId: string, patch: Partial<TopicItem>) => void;
  onSaveNow: () => void;
  onBackToDashboard: () => void;
  onGoToBlankSheet: (topicId: string) => void;
}

export const ScreenWorkspace: React.FC<ScreenWorkspaceProps> = ({
  topic,
  allTopics,
  specialty,
  normativa,
  onSelectTopic,
  onUpdateTopic,
  onSaveNow,
  onBackToDashboard,
  onGoToBlankSheet,
}) => {
  const exportMenuRef = useRef<HTMLDivElement>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiFeedbackResult | null>(null);
  const [mnemonicLoading, setMnemonicLoading] = useState(false);
  const [summarizingContentAi, setSummarizingContentAi] = useState(false);
  const [summarySheetResult, setSummarySheetResult] = useState<{
    summaryText: string;
    wordCount: number;
    charCount: number;
    backupVersionId?: string;
    backupVersionLabel?: string;
  } | null>(null);
  const [summarySheetOpen, setSummarySheetOpen] = useState(true);
  const [globalSavedToast, setGlobalSavedToast] = useState(false);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);

  const [showAddMnemonic, setShowAddMnemonic] = useState(false);
  const [newMnemonicTitle, setNewMnemonicTitle] = useState('');
  const [newMnemonicDetail, setNewMnemonicDetail] = useState('');

  const [showPdfPreview, setShowPdfPreview] = useState(false);
  const [docxExporting, setDocxExporting] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);
  const [normativaAudit, setNormativaAudit] = useState<NormativaAuditResult | null>(null);
  const [selectedAuditInsertBox, setSelectedAuditInsertBox] = useState<'intro' | 'body' | 'conclusion'>('conclusion');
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
    if (!aiError) return;
    const timer = window.setTimeout(() => setAiError(null), 5000);
    return () => window.clearTimeout(timer);
  }, [aiError]);

  useEffect(() => {
    setSummarySheetResult(null);
    setNormativaAudit(null);
    setAiFeedback(null);
    setExportMenuOpen(false);
    speechReader.stop();
    if (speechDictation.isListening) {
      void speechDictation.stopDictation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id]);

  // Aplicar actualización quirúrgica, limpieza de etiquetas y deduplicación en las Cajas 1 a 3
  useEffect(() => {
    const preDedup = deduplicateTopicBoxes({
      intro: cleanTopicContentArtifacts(topic.intro),
      body: cleanTopicContentArtifacts(topic.body),
      conclusion: cleanTopicContentArtifacts(topic.conclusion),
    });
    const hasAnyDevelopedBody = Boolean(
      stripHtmlToPlainText(preDedup.body).trim() ||
        stripHtmlToPlainText(topic.jsonContent ?? '').trim() ||
        stripHtmlToPlainText(preDedup.conclusion).trim()
    );
    const ensuredIntro = ensureLegislativeIntro(
      reorderIntroReusableFirst(preDedup.intro),
      {
        number: topic.number,
        title: topic.title,
        block: topic.block,
        hasBodyContent: hasAnyDevelopedBody,
      }
    );
    const finalDedup = deduplicateTopicBoxes({
      intro: ensuredIntro,
      body: preDedup.body,
      conclusion: preDedup.conclusion,
    });
    if (
      finalDedup.intro !== topic.intro ||
      finalDedup.body !== topic.body ||
      finalDedup.conclusion !== topic.conclusion
    ) {
      onUpdateTopic(topic.id, {
        intro: finalDedup.intro,
        body: finalDedup.body,
        conclusion: finalDedup.conclusion,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (exportMenuRef.current && !exportMenuRef.current.contains(target)) {
        setExportMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [exportMenuOpen]);

  const safeMnemonics = Array.isArray(topic.mnemonics) ? topic.mnemonics : [];
  const safeNormativa = Array.isArray(normativa) ? normativa : [];
  const safeAllTopics = Array.isArray(allTopics)
    ? [...allTopics].sort((a, b) => Number(a.number) - Number(b.number))
    : [topic];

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
        body: cleanTopicContentArtifacts(jsonContent),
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

  const handleGlobalSave = () => {
    const existing = ensureTopicVersions(topic);
    const latest = existing[existing.length - 1];
    const hasChanges =
      !latest ||
      latest.intro !== topic.intro ||
      latest.body !== topic.body ||
      latest.conclusion !== topic.conclusion ||
      JSON.stringify(latest.mnemonics ?? []) !== JSON.stringify(topic.mnemonics ?? []);

    if (hasChanges) {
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
        versions: [...existing, newVer].slice(-2),
        lastModified: 'ahora',
      });
      setVersionNotice(`Tema y versión "${newVer.label}" guardados.`);
    }

    onSaveNow();
    setGlobalSavedToast(true);
    window.setTimeout(() => setGlobalSavedToast(false), 5000);
  };

  const effectiveNormativaForAudit =
    visibleNormativa.length > 0 ? visibleNormativa : normativa;

  const handleRunUnifiedAiEvaluation = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const normativaSource = effectiveNormativaForAudit;
      const enrichedNormativas = await Promise.all(
        normativaSource.map(async (item) => {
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

      const plainIntro = stripHtmlToPlainText(topic.intro);
      const plainBody = stripHtmlToPlainText(topic.body);
      const plainConclusion = stripHtmlToPlainText(topic.conclusion);

      const [feedbackOutcome, auditOutcome] = await Promise.allSettled([
        requestAiFeedback({
          topicNumber: topic.number,
          topicTitle: topic.title,
          block: topic.block,
          specialty: specialtyObj.label,
          intro: plainIntro,
          body: plainBody,
          conclusion: plainConclusion,
          normativaList: normativaSource.map((n) => n.code),
          activeNormativas: enrichedNormativas,
        }),
        auditTopicNormativaWithAi({
          topicNumber: topic.number,
          topicTitle: topic.title,
          block: topic.block,
          versionLabel: 'Borrador actual (en editor)',
          intro: plainIntro,
          body: plainBody,
          conclusion: plainConclusion,
          activeNormativas: enrichedNormativas,
        }),
      ]);

      const errors: string[] = [];

      if (feedbackOutcome.status === 'fulfilled') {
        setAiFeedback(feedbackOutcome.value);
      } else {
        errors.push(
          feedbackOutcome.reason instanceof Error
            ? feedbackOutcome.reason.message
            : 'No se pudo completar la evaluación del Tribunal.'
        );
      }

      if (auditOutcome.status === 'fulfilled') {
        setNormativaAudit(auditOutcome.value);
        setSelectedAuditInsertBox(auditOutcome.value.targetBox);
      } else {
        errors.push(
          auditOutcome.reason instanceof Error
            ? auditOutcome.reason.message
            : 'No se pudo completar la auditoría normativa.'
        );
      }

      if (errors.length > 0) {
        setAiError(errors.join(' · '));
      }
    } catch (err: unknown) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Error al evaluar y auditar el tema con IA.'
      );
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


  const handleExecuteSummarizeContentAi = async () => {
    const fullIntro = stripHtmlToPlainText(topic.intro).trim();
    const rawBodyPlain = stripHtmlToPlainText(topic.body).trim();
    const rawJsonPlain = stripHtmlToPlainText(jsonContent).trim();
    const fullBody =
      rawJsonPlain.length > rawBodyPlain.length + 120 ? rawJsonPlain : rawBodyPlain;
    const fullConclusion = stripHtmlToPlainText(topic.conclusion).trim();

    setSummarizingContentAi(true);
    setAiError(null);
    setVersionNotice(null);

    try {
      let attachedPdfText = '';
      const boxWordTotal = countWords(`${fullIntro}\n${fullBody}\n${fullConclusion}`);
      if (boxWordTotal < 400) {
        const pdfSections: string[] = [];
        for (const src of topic.sources) {
          if (!src.hasLocalFile && !src.usesMasterGuide) continue;
          const key = src.usesMasterGuide ? 'master-guide' : src.id;
          const blob = await getPdfBlob(key);
          if (!blob) continue;
          const lower = src.name.toLowerCase();
          if (lower.endsWith('.pdf') || blob.type === 'application/pdf') {
            try {
              const txt = await extractTextFromPdfInBrowser(blob);
              if (txt.trim()) pdfSections.push(`[${src.name}]\n${txt}`);
            } catch {
              // ignore non-extractable binary
            }
          } else if (lower.endsWith('.txt') || lower.endsWith('.md') || blob.type.startsWith('text/')) {
            const txt = await blob.text();
            if (txt.trim()) pdfSections.push(`[${src.name}]\n${txt}`);
          }
        }
        attachedPdfText = pdfSections.join('\n\n').trim();
      }

      if (!fullIntro && !fullBody && !fullConclusion && !attachedPdfText) {
        setAiError(
          'No hay contenido suficiente en las cajas ni en los PDFs adjuntos para resumir. Carga o redacta primero el tema.'
        );
        return;
      }

      const condensed = await summarizeTopicContentWithAi({
        topicNumber: topic.number,
        topicTitle: topic.title,
        block: topic.block,
        intro: fullIntro,
        body: fullBody,
        conclusion: fullConclusion,
        mnemonics: topic.mnemonics.map((m) => ({ title: m.title, detail: m.detail })),
        normativaDetails: (visibleNormativa.length > 0 ? visibleNormativa : normativa).map((n) => ({
          code: n.code,
          title: n.title,
          quote: n.quote,
        })),
        attachedPdfText: attachedPdfText || undefined,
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

      const cleanedCondensedBody = cleanTopicContentArtifacts(condensed.body);
      const cleanedCondensedConclusion = cleanTopicContentArtifacts(condensed.conclusion);
      const orderedCondensedIntro = ensureLegislativeIntro(
        reorderIntroReusableFirst(cleanTopicContentArtifacts(condensed.intro)),
        {
          number: topic.number,
          title: topic.title,
          block: topic.block,
          hasBodyContent: Boolean(stripHtmlToPlainText(cleanedCondensedBody).trim()),
        }
      );
      const condensedVersion = buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Resumen IA (≤750 p.)',
        createdAt: formatExactTimestamp(),
        intro: orderedCondensedIntro,
        body: cleanedCondensedBody,
        conclusion: cleanedCondensedConclusion,
        mnemonics: nextMnemonics,
        idPrefix: 'ver-ai-sum',
      });
      nextVersions.push(condensedVersion);

      const condensedWords =
        countWords(orderedCondensedIntro) +
        countWords(cleanedCondensedBody) +
        countWords(cleanedCondensedConclusion);
      const condensedChars =
        stripHtmlToPlainText(orderedCondensedIntro).trim().length +
        stripHtmlToPlainText(cleanedCondensedBody).trim().length +
        stripHtmlToPlainText(cleanedCondensedConclusion).trim().length;

      onUpdateTopic(topic.id, {
        intro: orderedCondensedIntro,
        body: cleanedCondensedBody,
        conclusion: cleanedCondensedConclusion,
        mnemonics: nextMnemonics,
        versions: nextVersions,
        status: 'ready',
        lastModified: 'ahora',
      });
      onSaveNow();

      setSummarySheetResult({
        summaryText:
          condensed.resumenFicha ||
          `Síntesis estructurada de examen (${condensedWords} palabras · ${condensedChars} caracteres en Cajas 1–3) ajustada al límite de 2 caras.`,
        wordCount: condensedWords,
        charCount: condensedChars,
        backupVersionId: backupVersion.id,
        backupVersionLabel: backupVersion.label,
      });
      setSummarySheetOpen(true);
      setVersionNotice(
        `Síntesis experta (${condensedWords} pal. · ${condensedChars} car. en Cajas 1–3) aplicada. Copia previa guardada ("${backupVersion.label}").`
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

  const handleInsertAuditProposal = () => {
    if (!normativaAudit?.propuestaParaInsertar.trim()) return;
    const paragraph = normativaAudit.propuestaParaInsertar.trim();
    const currentBoxValue = topic[selectedAuditInsertBox] ?? '';
    const usesHtml = /<[a-z][\s\S]*>/i.test(currentBoxValue);
    const updatedBoxValue = currentBoxValue.trim()
      ? selectedAuditInsertBox === 'intro'
        ? usesHtml
          ? `<p>${paragraph}</p>${currentBoxValue}`
          : `${paragraph}\n\n${currentBoxValue.trim()}`
        : usesHtml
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

    const existingVersions = ensureTopicVersions(topic);
    const nextVersions = [...existingVersions];
    nextVersions.push(
      buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Propuesta normativa insertada',
        createdAt: formatExactTimestamp(),
        intro: selectedAuditInsertBox === 'intro' ? updatedBoxValue : topic.intro,
        body: selectedAuditInsertBox === 'body' ? updatedBoxValue : topic.body,
        conclusion: selectedAuditInsertBox === 'conclusion' ? updatedBoxValue : topic.conclusion,
        mnemonics: topic.mnemonics,
        idPrefix: 'ver-audit',
      })
    );

    onUpdateTopic(topic.id, {
      [selectedAuditInsertBox]: updatedBoxValue,
      versions: nextVersions.slice(-2),
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice(
      selectedAuditInsertBox === 'intro'
        ? `Propuesta normativa reutilizable insertada al principio de ${boxLabels[selectedAuditInsertBox]} sin borrar tu texto anterior.`
        : `Propuesta normativa insertada en ${boxLabels[selectedAuditInsertBox]} sin borrar tu texto anterior.`
    );
  };

  const handleApplyAiFeedbackImprovement = (improvementText: string) => {
    const paragraph = improvementText.trim();
    if (!paragraph) return;
    const currentConclusion = topic.conclusion ?? '';
    const usesHtml = /<[a-z][\s\S]*>/i.test(currentConclusion);
    const updatedConclusion = currentConclusion.trim()
      ? usesHtml
        ? `${currentConclusion}<p><strong>Mejora sugerida:</strong> ${paragraph}</p>`
        : `${currentConclusion.trim()}\n\nMejora sugerida: ${paragraph}`
      : usesHtml
        ? `<p><strong>Mejora sugerida:</strong> ${paragraph}</p>`
        : `Mejora sugerida: ${paragraph}`;

    const existingVersions = ensureTopicVersions(topic);
    const nextVersions = [...existingVersions];
    nextVersions.push(
      buildTopicVersion({
        versions: nextVersions,
        originLabel: 'Sugerencia IA aplicada',
        createdAt: formatExactTimestamp(),
        intro: topic.intro,
        body: topic.body,
        conclusion: updatedConclusion,
        mnemonics: topic.mnemonics,
        idPrefix: 'ver-sugg',
      })
    );

    onUpdateTopic(topic.id, {
      conclusion: updatedConclusion,
      versions: nextVersions.slice(-2),
      lastModified: 'ahora',
    });
    onSaveNow();
    setVersionNotice('Sugerencia de mejora aplicada a la Caja 3 (Conclusión) y guardada en versión.');
  };

  const baseFontSize =
    topic.editorFontSize === '16px' ||
    topic.editorFontSize === '18px' ||
    topic.editorFontSize === '21px' ||
    topic.editorFontSize === '24px'
      ? topic.editorFontSize
      : '18px';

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
      <section className="no-print space-y-2 pb-24 md:pb-0">
        {/* Barra Superior de Herramientas del Tema */}
        <div className="bg-white rounded-xl border border-slate-200 p-2.5 sm:p-3 shadow-xs space-y-2">
          {/* Fila 1: Navegación, Título Oficial del Tema y Selector de Temas */}
          <div className="flex items-start gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveNow();
                onBackToDashboard();
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 text-inkMuted hover:text-ink transition-colors shrink-0 cursor-pointer"
              aria-label="Volver al Dashboard"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="font-mono text-[11px] font-bold bg-slateBlue text-white px-1.5 py-0.5 rounded whitespace-nowrap">
                    TEMA {topic.number}
                  </span>
                  <span className="text-[11px] font-semibold text-slateBlue bg-slateBlueLight px-1.5 py-0.5 rounded whitespace-nowrap">
                    {topic.block}
                  </span>
                  <span className="hidden md:inline text-[11px] text-inkMuted">
                    Geografía e Historia (Navarra)
                  </span>
                </div>
                <select
                  value={topic.id}
                  onChange={(e) => {
                    onSaveNow();
                    setAiFeedback(null);
                    setAiError(null);
                    onSelectTopic(e.target.value);
                  }}
                  aria-label="Seleccionar tema en Espacio Tema"
                  className="compact-select h-7 text-xs font-medium text-ink bg-paper border border-slate-200 rounded-md px-2 py-0.5 flex-1 min-w-0 w-full sm:max-w-xl truncate hover:border-slate-300 focus:border-slateBlue focus:outline-none cursor-pointer"
                >
                  {safeAllTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      Tema {t.number}: {t.title}
                    </option>
                  ))}
                </select>
              </div>
              <h1 className="text-sm sm:text-[15px] font-bold text-ink leading-tight">
                {topic.title}
              </h1>
            </div>
          </div>

          {/* Fila Única: Todos los botones compactos alineados en una sola línea */}
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5 text-xs">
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
              className={`compact-select h-7 px-2.5 rounded-md border text-xs font-semibold leading-none focus:outline-none cursor-pointer ${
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
              className="h-7 px-2.5 rounded-md bg-salvia text-white hover:bg-emerald-800 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
            >
              {globalSavedToast ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" />
                  <span>Guardado</span>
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
              className={`h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs cursor-pointer disabled:opacity-50 ${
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
                  ? 'Pausar'
                  : speechReader.status === 'paused'
                    ? 'Reanudar'
                    : 'Escuchar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSaveNow();
                onGoToBlankSheet(topic.id);
              }}
              title="Practicar este tema en Folio en Blanco (Evocación Activa)"
              className="h-7 px-2.5 rounded-md bg-paperDark hover:bg-slate-200 border border-slate-300 text-ink text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5 text-slateBlue shrink-0" />
              <span>Folio en Blanco</span>
            </button>

            {/* Descarga Unificada */}
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                aria-expanded={exportMenuOpen}
                aria-haspopup="menu"
                title="Descargar el tema completo uniendo Introducción (Caja 1) + Desarrollo (Caja 2) + Conclusión (Caja 3)"
                className="h-7 px-2.5 rounded-md bg-slateBlue hover:bg-blue-900 text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>{docxExporting ? 'Generando...' : 'Descargar'}</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1.5 w-60 max-w-[calc(100vw-2.5rem)] bg-white rounded-xl border border-slate-200 shadow-lg py-1 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setExportMenuOpen(false);
                      setShowPdfPreview(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-ink hover:bg-paper flex items-center gap-2 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5 text-red-600 shrink-0" />
                    <span>Descargar en PDF (Vista previa)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={docxExporting}
                    onClick={() => {
                      onSaveNow();
                      setExportMenuOpen(false);
                      void handleExportDocx();
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-semibold text-ink hover:bg-paper flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Descargar en Word (.docx)</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={summarizingContentAi}
              onClick={() => void handleExecuteSummarizeContentAi()}
              title="Sintetiza el contenido actual del editor al límite de ~750 palabras / ~4.500 caracteres"
              className="h-7 px-2.5 rounded-md bg-salvia text-white hover:bg-emerald-800 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap shadow-xs disabled:opacity-60 cursor-pointer"
            >
              {summarizingContentAi ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>{summarizingContentAi ? 'Sintetizando...' : 'Resumir ~750 p.'}</span>
            </button>

            <div className="relative group">
              <button
                type="button"
                disabled={aiLoading}
                onClick={() => void handleRunUnifiedAiEvaluation()}
                aria-describedby="tooltip-feedback-navarra"
                className="h-7 px-2.5 rounded-md bg-slateBlueLight text-slateBlue border border-slateBlue/30 hover:bg-blue-100 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                {aiLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Zap className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{aiLoading ? 'Evaluando...' : 'Evaluar y Auditar IA'}</span>
              </button>

              <div
                id="tooltip-feedback-navarra"
                role="tooltip"
                className="hidden md:block pointer-events-none opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all duration-150 absolute right-0 top-full mt-2 w-72 z-40 rounded-xl bg-ink text-white p-3 shadow-lg border border-slate-700 text-[11px] leading-relaxed"
              >
                <div className="absolute -top-1.5 right-6 w-3 h-3 bg-ink rotate-45 border-l border-t border-slate-700" />
                <p className="font-bold text-white mb-1 flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-300 shrink-0" />
                  <span>Evaluación y Auditoría Foral · Navarra</span>
                </p>
                <p className="text-slate-200">
                  Combina en un solo clic el feedback del tribunal navarro y la revisión frente a tu normativa foral activa (DF 67/2022, OF 64/2022, DF 72/2021 y legislación subida), con propuesta lista para insertar.
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={mnemonicLoading}
              onClick={() => void handleSuggestMnemonic()}
              title="Generar reglas mnemotécnicas y acrónimos con IA a partir de la Caja 2 y añadirlos a la Caja 4"
              className="h-7 px-2.5 rounded-md bg-paperDark text-ink border border-slate-200 hover:bg-slate-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {mnemonicLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amberAlert shrink-0" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-amberAlert shrink-0" />
              )}
              <span>{mnemonicLoading ? 'Creando...' : 'Mnemotecnia'}</span>
            </button>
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
                  Ficha-Resumen IA (Versión Examen · {summarySheetResult.wordCount} pal. / {summarySheetResult.charCount} car.)
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${summarySheetOpen ? 'rotate-180' : ''}`}
                />
              </button>
              <div className="flex items-center gap-2">
                {summarySheetResult.backupVersionId && (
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
                )}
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
                {summarySheetResult.backupVersionLabel && (
                  <p className="text-[10.5px] text-inkMuted">
                    Copia de seguridad guardada automáticamente como:{' '}
                    <strong>{summarySheetResult.backupVersionLabel}</strong>.
                  </p>
                )}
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

        {/* Panel Unificado: Evaluación Tribunal IA + Auditoría Normativa Foral (Navarra) */}
        {(aiFeedback || normativaAudit) && (
          <div className="bg-white rounded-xl border border-slateBlue/30 p-4 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Zap className="w-4 h-4 text-slateBlue shrink-0" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-slateBlue">
                  Evaluación Tribunal IA y Auditoría Normativa · Navarra
                </h3>
                <span className="text-[10px] font-mono font-semibold bg-slateBlueLight text-slateBlue px-2 py-0.5 rounded">
                  Bloque {topic.block}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAiFeedback(null);
                  setNormativaAudit(null);
                }}
                className="text-xs text-inkMuted hover:text-ink flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cerrar</span>
              </button>
            </div>

            {aiFeedback && (
              <div className="space-y-2.5">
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
                  <div className="bg-amberLight/50 border border-amberAlert/25 rounded-lg p-2.5 space-y-1.5">
                    <span className="font-bold text-amber-800 block">Mejoras Prioritarias</span>
                    <ul className="space-y-1.5 text-ink list-disc pl-3.5">
                      {aiFeedback.improvements.map((imp, idx) => (
                        <li key={idx} className="flex items-start justify-between gap-2 py-0.5">
                          <span className="leading-relaxed">{imp}</span>
                          <button
                            type="button"
                            onClick={() => handleApplyAiFeedbackImprovement(imp)}
                            className="px-1.5 py-0.5 bg-salvia hover:bg-emerald-800 text-white rounded text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors"
                            title="Añadir esta mejora sugerida a la Caja 3 (Conclusión)"
                          >
                            Añadir al tema
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {normativaAudit && (
              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <Scale className="w-3.5 h-3.5 text-slateBlue shrink-0" />
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slateBlue">
                    Auditoría Normativa ({effectiveNormativaForAudit.map((n) => n.code).join(' · ')})
                  </span>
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

                <div className="bg-paper border border-slateBlue/25 rounded-lg p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slateBlue uppercase tracking-wider">
                      Propuesta normativa lista para insertar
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
                          className="text-[11px] font-semibold text-ink bg-white border border-slate-300 rounded px-2 py-1 focus:outline-none focus:border-slateBlue cursor-pointer"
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
                  <p className="text-xs text-ink leading-relaxed font-serif bg-white p-2.5 rounded border border-slate-200">
                    {normativaAudit.propuestaParaInsertar}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* EDITOR COMPLETO DE ANCHO AMPLIO (SIN PANEL LATERAL) */}
        <div className="space-y-3">
          {/* Barra de Progreso de Palabras */}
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
            </div>
          </div>

            {/* Control de Versiones simplificado (máximo 2 recientes) */}
            <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-xs space-y-1.5">
              {(() => {
                const versions = ensureTopicVersions(topic);
                const orderedVersions = [...versions].reverse();

                return (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-ink">
                        <History className="w-3 h-3 text-slateBlue shrink-0" />
                        <span>Versiones (máx. 2)</span>
                        <span className="text-[10px] font-mono font-bold text-slateBlue bg-slateBlueLight px-1.5 py-0.5 rounded">
                          {versions.length}/2
                        </span>
                        <InfoButton guideKey="versions" />
                      </div>
                      <span className="text-[10px] font-mono text-inkMuted">
                        Se guarda al pulsar &ldquo;Guardar tema&rdquo;
                      </span>
                    </div>

                    <div className="space-y-1">
                      {orderedVersions.map((ver, idx) => {
                        const meta = parseVersionMeta(ver, versions.length - 1 - idx);
                        const isCurrent =
                          ver.intro === topic.intro &&
                          ver.body === topic.body &&
                          ver.conclusion === topic.conclusion;
                        const verWords = countWords(
                          `${ver.intro ?? ''}\n${ver.body ?? ''}\n${ver.conclusion ?? ''}`
                        );

                        return (
                          <div
                            key={ver.id}
                            className={`flex items-center justify-between gap-2 px-2 py-1 rounded-md border text-[11px] transition-colors ${
                              isCurrent
                                ? 'bg-slateBlueLight/45 border-slateBlue/35'
                                : 'bg-paper border-slate-200 hover:bg-paperDark/60'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                              <span className="font-mono text-[10px] font-bold bg-slateBlue text-white px-1 py-0.5 rounded whitespace-nowrap">
                                v{meta.versionNumber}
                              </span>
                              <span className="text-[10.5px] font-semibold text-ink truncate">
                                {meta.originLabel}
                              </span>
                              <span className="text-[10px] font-mono text-inkMuted whitespace-nowrap">
                                {ver.createdAt} · {verWords} p.
                              </span>
                              {isCurrent && (
                                <span className="text-[9.5px] font-bold text-salvia bg-salviaLight px-1 py-0.5 rounded border border-salvia/25 whitespace-nowrap">
                                  Actual
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleRestoreVersion(ver)}
                                className="h-6 px-2 rounded bg-white border border-slate-300 hover:border-slateBlue hover:text-slateBlue text-ink font-semibold text-[10px] transition-colors cursor-pointer whitespace-nowrap"
                                title="Restaurar esta versión en las Cajas 1 a 4"
                              >
                                Cargar
                              </button>
                              <button
                                type="button"
                                disabled={versions.length <= 1}
                                onClick={() => handleDeleteVersion(ver)}
                                className="p-0.5 rounded text-inkMuted hover:text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-inkMuted transition-colors cursor-pointer"
                                aria-label={`Eliminar versión v${meta.versionNumber}`}
                                title={
                                  versions.length <= 1
                                    ? 'Se conserva al menos la versión base'
                                    : `Eliminar versión v${meta.versionNumber}`
                                }
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {versionNotice && (
                      <div className="bg-salviaLight/80 border border-salvia/35 text-salvia rounded-md px-2.5 py-1 text-[11px] font-medium flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Check className="w-3 h-3 shrink-0" />
                          <span>{versionNotice}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setVersionNotice(null)}
                          className="p-0.5 rounded hover:bg-white/60 shrink-0 cursor-pointer"
                          aria-label="Cerrar aviso de versión"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Matriz de Conexión y Desplegable de Temas Relacionados */}
            {(() => {
              const synergyInfo = getTopicSynergyInfo(topic, allTopics);
              return (
                <div className="bg-gradient-to-r from-slateBlueLight/50 to-salviaLight/30 border border-slateBlue/25 rounded-xl p-2.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[11px] font-bold bg-slateBlue text-white px-1.5 py-0.5 rounded shrink-0">
                        TEMA {topic.number}
                      </span>
                      <h2 className="text-xs sm:text-sm font-bold text-ink leading-snug truncate">
                        {topic.title}
                      </h2>
                      <span className="text-[10px] font-semibold text-slateBlue bg-white px-2 py-0.5 rounded border border-slateBlue/20 shrink-0">
                        {topic.block}
                      </span>
                    </div>

                    {/* Desplegable de Temas Relacionados */}
                    {synergyInfo.connectedTopics.length > 0 && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10.5px] font-semibold text-inkMuted">Conexión 2x1:</span>
                        <select
                          aria-label="Ir a tema relacionado"
                          onChange={(e) => {
                            const targetId = e.target.value;
                            if (targetId) {
                              onSaveNow();
                              onSelectTopic(targetId);
                            }
                          }}
                          defaultValue=""
                          className="compact-select h-7 text-[11px] font-medium text-slateBlue bg-white border border-slateBlue/30 rounded px-2 py-0.5 focus:outline-none focus:border-slateBlue cursor-pointer"
                        >
                          <option value="" disabled>
                            Ver temas relacionados ({synergyInfo.connectedTopics.length})...
                          </option>
                          {synergyInfo.connectedTopics.map((conn) => (
                            <option key={conn.id} value={conn.id}>
                              Tema {conn.number}: {conn.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Explicación breve de por qué se conecta y casuística práctica */}
                  <div className="bg-white/90 rounded-lg border border-slate-200 p-2 space-y-1 text-[11px] text-ink">
                    <div className="flex items-center gap-1.5 font-bold text-slateBlue">
                      <Zap className="w-3 h-3 shrink-0" />
                      <span>{synergyInfo.clusterName}</span>
                    </div>
                    <p className="text-inkMuted leading-snug">
                      <strong>Por qué se conecta:</strong> {synergyInfo.whyConnected}
                    </p>
                    <p className="text-ink leading-snug">
                      <strong>Casuística práctica / Anclaje:</strong> {synergyInfo.reusableAnchor}
                    </p>
                  </div>

                  {/* Referencias normativas activas (pequeñas) */}
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    <span className="text-[10px] font-bold text-inkMuted uppercase">Normativa activa:</span>
                    {visibleNormativa.length === 0 ? (
                      <span className="text-[10px] text-inkMuted italic">Ninguna seleccionada</span>
                    ) : (
                      visibleNormativa.map((n) => (
                        <span
                          key={n.id}
                          className="text-[9.5px] font-mono bg-white text-ink border border-slate-200 px-1.5 py-0.2 rounded"
                          title={n.title}
                        >
                          {n.code}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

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
                minHeightClass=""
                scrollClass="editor-scroll-compact max-h-[340px] overflow-y-auto custom-scroll"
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
                placeholder="Coloca al principio la parte reutilizable para otros temas (encuadre LOMLOE / DF 67/2022 del bloque) seguida de la introducción específica del tema..."
              />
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
                <span className="text-[10px] font-mono tabular-nums text-inkMuted">
                  {bodyWords} palabras
                </span>
              </div>
              <RichTextEditor
                id={`box-body-${topic.id}`}
                value={topic.body}
                onChange={(nextVal) =>
                  onUpdateTopic(topic.id, { body: nextVal, lastModified: 'ahora' })
                }
                onSave={onSaveNow}
                minHeightClass=""
                scrollClass="editor-scroll-tall max-h-[450px] overflow-y-auto custom-scroll"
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
                minHeightClass=""
                scrollClass="editor-scroll-compact max-h-[340px] overflow-y-auto custom-scroll"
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
        </section>

      {/* Modal Vista Previa PDF (Descarga directa de Tema Completo Unificado) */}
      {showPdfPreview && (
        <TopicPrintPreviewModal
          topic={topic}
          specialty={specialty}
          onClose={() => setShowPdfPreview(false)}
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
