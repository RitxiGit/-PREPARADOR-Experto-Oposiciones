import type { TopicItem } from '../types';
import { stripHtmlToPlainText } from './richText';
import type { TopicSynergyInfo } from './synergyEngine';

export function parseTopicNumber(numStr?: string | null): number {
  const parsed = Number.parseInt(String(numStr ?? '').replace(/\D+/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : 9999;
}

export function sortTopicsSelectedFirstNumeric(list: TopicItem[]): TopicItem[] {
  return [...list].sort((a, b) => {
    if (Boolean(a.selected) !== Boolean(b.selected)) {
      return a.selected ? -1 : 1;
    }
    const numDiff = parseTopicNumber(a.number) - parseTopicNumber(b.number);
    if (numDiff !== 0) return numDiff;
    return String(a.title ?? '').localeCompare(String(b.title ?? ''), 'es');
  });
}

function isBoilerplateSnippet(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.startsWith('el estudio de "') ||
    lower.startsWith('desarrollo científico') ||
    lower.startsWith('desarrollo sistemático') ||
    lower.startsWith('1. marco conceptual') ||
    lower.startsWith('marco conceptual y') ||
    lower.startsWith('sin contenido cargado') ||
    lower.startsWith('introducción y contexto') ||
    lower.startsWith('esquema inicial')
  );
}

function cleanSnippetText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/^\s*(?:#+|[•\-*]|\d+[.)])\s*/, '').trim())
    .filter((line) => line.length > 0 && !/^(?:INTRODUCCIÓN|DESARROLLO|CONCLUSIÓN|ÍNDICE|ESQUEMA)[:\s]*$/i.test(line))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getTopicBriefSummary(
  topic: TopicItem,
  synergyInfo?: TopicSynergyInfo
): string {
  const candidates = [
    stripHtmlToPlainText(topic.intro ?? ''),
    stripHtmlToPlainText(topic.body ?? ''),
    stripHtmlToPlainText(topic.jsonContent ?? ''),
  ];

  for (const raw of candidates) {
    const cleaned = cleanSnippetText(raw);
    if (!cleaned || cleaned.length < 25 || isBoilerplateSnippet(cleaned)) {
      continue;
    }

    const firstSentenceMatch = cleaned.match(/^(.{35,165}?[.!?])(?:\s|$)/);
    if (firstSentenceMatch) {
      return firstSentenceMatch[1].trim();
    }

    if (cleaned.length <= 150) {
      return cleaned;
    }
    const cut = cleaned.slice(0, 148).replace(/\s+\S*$/, '').trim();
    return `${cut}…`;
  }

  const blockLabel = (topic.block || 'Temario General').trim();
  const cleanTitle = (topic.title || 'este tema').trim().replace(/\.$/, '');
  const aula = (topic.aulaApplication ?? '').trim();

  if (synergyInfo) {
    return `Eje de ${blockLabel} (${synergyInfo.shortTag}): aborda ${cleanTitle.charAt(0).toLowerCase()}${cleanTitle.slice(1)} y su proyección práctica en Navarra.`;
  }

  if (aula && !aula.startsWith('Situación de Aprendizaje en Navarra para')) {
    const cleanAula = aula.length > 140 ? `${aula.slice(0, 138).replace(/\s+\S*$/, '')}…` : aula;
    return `${blockLabel}: ${cleanAula}`;
  }

  return `Bloque de ${blockLabel}: análisis de ${cleanTitle.charAt(0).toLowerCase()}${cleanTitle.slice(1)} y su aplicación curricular en Secundaria.`;
}
