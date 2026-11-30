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
  const N = Math.max(1, Math.floor(totalTopics));
  const K = Math.max(0, Math.min(N, Math.floor(studiedTopics)));
  const b = Math.max(1, Math.min(N, Math.floor(ballsDrawn)));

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
  const N = Math.max(10, Math.floor(totalTopics));
  const b = Math.max(1, Math.min(N, Math.floor(ballsDrawn)));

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
  const N = Math.max(10, Math.floor(totalTopics));
  const clampedTarget = Math.max(5, Math.min(N, Math.floor(targetTopics)));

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
  if (!text) return '';
  return text
    .replace(/<\/(p|div|h1|h2|h3|li)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ');
}

export function countWords(text: string): number {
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
    stripTagsForCounting(str)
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
