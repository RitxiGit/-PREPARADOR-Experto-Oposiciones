/**
 * Exact hypergeometric probability of drawing at least 1 studied topic
 * when `ballsDrawn` balls are extracted without replacement from `totalTopics`,
 * given `studiedTopics` prepared topics.
 *
 * P(X >= 1) = 1 - C(N - K, b) / C(N, b)
 *           = 1 - product_{i=0}^{b-1} (N - K - i) / (N - i)
 */
export function calculateAtLeastOneProbability(
  totalTopics: number,
  studiedTopics: number,
  ballsDrawn: number
): number {
  const safeTotal = Number.isFinite(totalTopics) ? totalTopics : 72;
  const safeStudied = Number.isFinite(studiedTopics) ? studiedTopics : 0;
  const safeBalls = Number.isFinite(ballsDrawn) ? ballsDrawn : 5;
  const N = Math.max(1, Math.floor(safeTotal));
  const K = Math.max(0, Math.min(N, Math.floor(safeStudied)));
  const b = Math.max(1, Math.min(N, Math.floor(safeBalls)));

  if (K === 0) return 0;
  if (K > N - b) return 100;

  let missProbability = 1;
  for (let i = 0; i < b; i++) {
    missProbability *= (N - K - i) / (N - i);
  }
  const hitProbability = (1 - missProbability) * 100;
  return Math.max(0, Math.min(100, Number(hitProbability.toFixed(1))));
}

/**
 * Computes the optimal "Punto Dulce" topic count:
 * first K where P >= 90% and marginal gain per topic drops near diminishing returns,
 * bounded sensibly for the specialty size.
 */
export function computeSweetSpot(totalTopics: number, ballsDrawn: number): {
  sweetTopics: number;
  sweetProbability: number;
  extraGainText: string;
} {
  const N = Math.max(10, Math.floor(Number.isFinite(totalTopics) ? totalTopics : 72));
  const b = Math.max(1, Math.min(N, Math.floor(Number.isFinite(ballsDrawn) ? ballsDrawn : 5)));

  let sweetTopics = Math.round(N * 0.39);
  for (let k = 1; k <= N; k++) {
    const p = calculateAtLeastOneProbability(N, k, b);
    if (p >= 90.0) {
      sweetTopics = k;
      break;
    }
  }

  const sweetProbability = calculateAtLeastOneProbability(N, sweetTopics, b);
  const higherK = Math.min(N, sweetTopics + 4);
  const higherP = calculateAtLeastOneProbability(N, higherK, b);
  const delta = Math.max(0.5, Number((higherP - sweetProbability).toFixed(1)));

  return {
    sweetTopics,
    sweetProbability,
    extraGainText: `Con ${b} bolas extraídas de ${N}, preparar más de ${higherK} temas solo incrementa un +${delta}% la probabilidad pero duplica la carga de repaso.`,
  };
}

export interface ProbabilityRow {
  topics: number;
  probability: number;
  risk: number;
  securityLabel: 'Insuficiente' | 'Aceptable' | 'Óptimo' | 'Sobrecarga';
  isSweetSpot: boolean;
}

export function buildProbabilityCurveRows(
  totalTopics: number,
  ballsDrawn: number,
  targetTopics: number
): ProbabilityRow[] {
  const N = Math.max(10, Math.floor(Number.isFinite(totalTopics) ? totalTopics : 72));
  const clampedTarget = Math.max(5, Math.min(N, Math.floor(Number.isFinite(targetTopics) ? targetTopics : 28)));

  const low = Math.max(5, Math.round(clampedTarget * 0.54));
  const mid = Math.max(low + 2, Math.round(clampedTarget * 0.78));
  const high = Math.min(N, Math.max(clampedTarget + 2, Math.round(clampedTarget * 1.25)));

  const points = Array.from(new Set([low, mid, clampedTarget, high])).sort((a, b) => a - b);

  return points.map((k) => {
    const prob = calculateAtLeastOneProbability(N, k, ballsDrawn);
    const risk = Number((100 - prob).toFixed(1));
    const isSweetSpot = k === clampedTarget;

    let securityLabel: ProbabilityRow['securityLabel'] = 'Aceptable';
    if (isSweetSpot && prob >= 85) {
      securityLabel = 'Óptimo';
    } else if (prob < 75) {
      securityLabel = 'Insuficiente';
    } else if (prob >= 94 && k > clampedTarget) {
      securityLabel = 'Sobrecarga';
    } else if (prob >= 90) {
      securityLabel = 'Óptimo';
    }

    return {
      topics: k,
      probability: prob,
      risk,
      securityLabel,
      isSweetSpot,
    };
  });
}

function stripTagsForCounting(text: string): string {
  if (typeof text !== 'string' || !text) return '';
  return text
    .replace(/<\/(p|div|h1|h2|h3|li)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ');
}

export function countWords(text: string): number {
  if (typeof text !== 'string' || !text) return 0;
  const cleaned = stripTagsForCounting(text).trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export interface LocalRecallEvaluation {
  retentionPercent: number;
  matchedTerms: string[];
  missingHighlights: string[];
}

const STOPWORDS = new Set([
  'para', 'como', 'sobre', 'entre', 'desde', 'hasta', 'donde', 'cuando', 'este',
  'esta', 'estos', 'estas', 'una', 'unos', 'unas', 'con', 'por', 'del', 'las',
  'los', 'que', 'sus', 'ante', 'bajo', 'tras', 'hacia', 'mediante', 'tema',
  'bloque', 'caja', 'introduccion', 'conclusion', 'desarrollo', 'navarra',
]);

export function evaluateRecallLocally(recallText: string, masterText: string): LocalRecallEvaluation {
  const normalize = (str: string) =>
    stripTagsForCounting(typeof str === 'string' ? str : '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s/-]/g, ' ');

  const recallNorm = normalize(recallText);
  const recallWords = new Set(recallNorm.split(/\s+/).filter((w) => w.length >= 4));

  const masterTokens = normalize(masterText)
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !STOPWORDS.has(w));

  const uniqueMasterTokens = Array.from(new Set(masterTokens));
  if (uniqueMasterTokens.length === 0) {
    return { retentionPercent: 0, matchedTerms: [], missingHighlights: [] };
  }

  const matchedTerms: string[] = [];
  const missingHighlights: string[] = [];

  for (const token of uniqueMasterTokens) {
    if (recallWords.has(token) || recallNorm.includes(token)) {
      matchedTerms.push(token);
    } else {
      missingHighlights.push(token);
    }
  }

  const ratio = matchedTerms.length / uniqueMasterTokens.length;
  const lengthBonus = Math.min(0.25, countWords(recallText) / Math.max(150, countWords(masterText)) * 0.25);
  const retentionPercent = Math.min(98, Math.max(12, Math.round((ratio * 0.85 + lengthBonus) * 100)));

  return {
    retentionPercent,
    matchedTerms: matchedTerms.slice(0, 8),
    missingHighlights: missingHighlights.slice(0, 6),
  };
}

export type StudyViabilityLevel = 'Óptimo' | 'Ajustado' | 'Sobrecarga';

export interface TandaScheduleInfo {
  tandaNum: 1 | 2 | 3 | 4;
  weeksDuration: number;
  startWeek: number;
  endWeek: number;
  topicsPerWeek: number;
  hoursPerTopic: number;
}

export interface StudyPacePlan {
  daysUntilExam: number;
  weeklyStudyHours: number;
  totalWeeks: number;
  totalAvailableHours: number;
  hoursPerTargetTopic: number;
  topicsPerWeek: number;
  viability: StudyViabilityLevel;
  viabilityDetail: string;
  tandas: TandaScheduleInfo[];
}

export function computeStudyPacePlan(params: {
  daysUntilExam?: number;
  weeklyStudyHours?: number;
  targetTopics: number;
  tandaTopicCounts?: [number, number, number, number];
}): StudyPacePlan {
  const days = Math.max(7, Math.min(1095, Math.round(params.daysUntilExam ?? 180)));
  const weeklyHours = Math.max(1, Math.min(100, Number((params.weeklyStudyHours ?? 20).toFixed(1))));
  const target = Math.max(1, Math.round(params.targetTopics || 28));

  const totalWeeks = Math.max(1, Number((days / 7).toFixed(1)));
  const totalAvailableHours = Math.round((days / 7) * weeklyHours);
  const hoursPerTargetTopic = Number((totalAvailableHours / target).toFixed(1));
  const topicsPerWeek = Number((target / totalWeeks).toFixed(1));

  let viability: StudyViabilityLevel = 'Óptimo';
  let viabilityDetail =
    'Margen holgado para redactar los temas con rigor foral y consolidar los 4 hitos de repaso (R1–R4).';
  if (hoursPerTargetTopic < 9) {
    viability = 'Sobrecarga';
    viabilityDetail =
      'Menos de 9 h por tema: conviene aumentar las horas semanales, ampliar el plazo o ajustar la meta aprovechando sinergias.';
  } else if (hoursPerTargetTopic < 14) {
    viability = 'Ajustado';
    viabilityDetail =
      'Ritmo exigente (9–14 h/tema): viable apoyándote en las Cajas 1 y 3 reutilizables y sinergias 2x1.';
  }

  const rawCounts = params.tandaTopicCounts ?? [
    Math.ceil(target * 0.25),
    Math.ceil(target * 0.25),
    Math.ceil(target * 0.25),
    Math.max(1, target - Math.ceil(target * 0.25) * 3),
  ];
  const weights = rawCounts.map((c) => Math.max(1, c));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);

  let cursorWeek = 1;
  const tandas: TandaScheduleInfo[] = ([1, 2, 3, 4] as const).map((tandaNum, idx) => {
    const share = weights[idx] / totalWeight;
    const weeksDuration = Math.max(1, Number((totalWeeks * share).toFixed(1)));
    const startWeek = Number(cursorWeek.toFixed(1));
    const endWeek =
      idx === 3
        ? Math.max(startWeek, Math.round(totalWeeks))
        : Number((cursorWeek + weeksDuration - 0.1).toFixed(1));
    cursorWeek = endWeek + 0.1;

    const countInTanda = rawCounts[idx] > 0 ? rawCounts[idx] : Math.max(1, Math.round(target / 4));
    const tandaTopicsPerWeek = Number((countInTanda / Math.max(0.5, weeksDuration)).toFixed(1));
    const tandaHours = weeksDuration * weeklyHours;
    const tandaHoursPerTopic = Number((tandaHours / countInTanda).toFixed(1));

    return {
      tandaNum,
      weeksDuration,
      startWeek: Math.max(1, Math.round(startWeek)),
      endWeek: Math.max(Math.max(1, Math.round(startWeek)), Math.round(endWeek)),
      topicsPerWeek: tandaTopicsPerWeek,
      hoursPerTopic: tandaHoursPerTopic,
    };
  });

  return {
    daysUntilExam: days,
    weeklyStudyHours: weeklyHours,
    totalWeeks,
    totalAvailableHours,
    hoursPerTargetTopic,
    topicsPerWeek,
    viability,
    viabilityDetail,
    tandas,
  };
}

