export type ScreenId = 1 | 2 | 3 | 4 | 5;

export type SpecialtyId = 'geografia-historia';

export type DisplayScaleSize = 'M' | 'L' | 'XL';

export interface SpecialtyOption {
  id: SpecialtyId;
  label: string;
  shortLabel: string;
  defaultTotalTopics: number;
}

export interface TribunalConfig {
  specialty: SpecialtyId;
  totalTopics: number;
  ballsDrawn: 3 | 4 | 5;
  targetTopics: number;
  daysUntilExam?: number;
  weeklyStudyHours?: number;
  examTargetDate?: string;
  uploadedGuideName: string | null;
  uploadedGuideSize: string | null;
  extractedEpigraphs: string[];
  extractedTopicsCount?: number;
}

export interface NormativaItem {
  id: string;
  code: string;
  title: string;
  description: string;
  quote: string;
  verified: boolean;
  isUploaded?: boolean;
  fileId?: string;
  fileName?: string;
  fileSize?: string;
  uploadedAt?: string;
  specialtyScope?: SpecialtyId | 'all';
  activeBySpecialty?: Partial<Record<SpecialtyId, boolean>>;
}

export type TopicStatus = 'ready' | 'drafting' | 'pending';

export interface MnemonicItem {
  id: string;
  title: string;
  detail: string;
}

export interface SourcePdfItem {
  id: string;
  name: string;
  pages: string;
  startPage?: number;
  bookmark?: string;
  hasLocalFile?: boolean;
  usesMasterGuide?: boolean;
}

export interface TopicVersion {
  id: string;
  versionNumber?: number;
  originLabel?: string;
  label: string;
  createdAt: string;
  intro: string;
  body: string;
  conclusion: string;
  mnemonics?: MnemonicItem[];
}

export interface NormativaAuditResult {
  auditedVersionLabel: string;
  normativaBienAplicada: string[];
  carenciasNormativas: string[];
  propuestaParaInsertar: string;
  targetBox: 'intro' | 'body' | 'conclusion';
}

export interface TopicItem {
  id: string;
  number: string;
  title: string;
  block: string;
  status: TopicStatus;
  synergyWith: string | null;
  synergyLabel: string | null;
  isNavarraSpecific: boolean;
  tanda: 1 | 2 | 3 | 4;
  selected: boolean;
  normativaCode: string;
  aulaApplication: string;
  tribunalTip: string;
  intro: string;
  body: string;
  conclusion: string;
  jsonContent?: string;
  editorFontSize?: '16px' | '18px' | '21px' | '24px';
  pdfStartPage?: number;
  pdfBookmark?: string;
  versions?: TopicVersion[];
  mnemonics: MnemonicItem[];
  sources: SourcePdfItem[];
  lastModified: string;
  lastStudiedDaysAgo: number;
  nextReviewStage: 'R1' | 'R2' | 'R3' | 'R4';
}

export interface BlankSheetSession {
  topicId: string;
  titleText: string;
  recallText: string;
  editorFontSize?: '16px' | '18px' | '21px' | '24px';
  remainingSeconds: number;
  initialSeconds: number;
  isRunning: boolean;
  isComparing: boolean;
}

export interface AiFeedbackResult {
  summary: string;
  strengths: string[];
  navarraAlignment: string;
  improvements: string[];
}

export interface AiCompareResult {
  retentionPercent: number;
  coveredConcepts: string[];
  missedConcepts: string[];
  actionableTip: string;
}

export interface AppState {
  userName: string | null;
  dismissedMilestones: string[];
  activeScreen: ScreenId;
  activeTopicId: string;
  tribunal: TribunalConfig;
  normativa: NormativaItem[];
  uploadedNormativas?: NormativaItem[];
  topics: TopicItem[];
  specialtyTopicsCache?: Partial<Record<SpecialtyId, TopicItem[]>>;
  specialtyNormativaCache?: Partial<Record<SpecialtyId, NormativaItem[]>>;
  reviewSessionsCount: number;
  streakDays: number;
  completedReviewMilestones: Record<string, boolean>;
  blankSheet: BlankSheetSession;
  textSize?: DisplayScaleSize;
  viewSize?: DisplayScaleSize;
  lastUpdatedAt?: number;
}
