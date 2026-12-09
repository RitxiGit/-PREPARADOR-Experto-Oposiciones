import { BOE_226_GEOGRAFIA_HISTORIA } from '../data/boe226Data';
import type { SpecialtyId, TopicItem } from '../types';
import { safePostApiJson } from './pdfSummarize';
import { computeSweetSpot } from './probability';
import { buildRecommendedSynergySelection, getTopicSynergyInfo } from './synergyEngine';
import { formatExactTimestamp } from './versionHistory';
import {
  cleanTopicContentArtifacts,
  deduplicateTopicBoxes,
  ensureLegislativeIntro,
  reorderIntroReusableFirst,
} from './topicHelpers';

export interface ExtractedSyllabusTopic {
  number: string;
  title: string;
  block: string;
}

export interface ExtractedSyllabusResult {
  topics: ExtractedSyllabusTopic[];
  epigraphs: string[];
  detectedTotal?: number;
}

export interface ParsedLegislationEntry {
  code: string;
  title: string;
  description: string;
  quote: string;
  specialtyScope?: SpecialtyId | 'all';
}

function normalizeBlockHeading(line: string): string | null {
  const cleaned = line.trim().replace(/\s+/g, ' ');
  const match = cleaned.match(
    /^(?:BLOQUE|MÓDULO|MODULO|ÁREA|AREA|PARTE|UNIDAD(?:\s+TEMÁTICA)?)\s*(?:[IVXLCDM\d]+)?\s*[:.\-–—]?\s*(.+)$/i
  );
  if (match && match[1] && match[1].trim().length >= 3 && match[1].trim().length <= 90) {
    return match[1].trim().replace(/[.:]+$/, '');
  }
  return null;
}

export function parseSyllabusTextToTopics(
  rawText: string,
  _specialty: SpecialtyId = 'geografia-historia'
): ExtractedSyllabusResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 4 && l.length <= 240);

  let currentBlock = 'Geografía e Historia (Temario Subido)';

  const seenNumbers = new Set<string>();
  const topics: ExtractedSyllabusTopic[] = [];

  for (const line of lines) {
    if (/^(%PDF|\/Type|endobj|stream|endstream|xref|trailer)/i.test(line)) continue;

    const blockCandidate = normalizeBlockHeading(line);
    if (blockCandidate && !/^tema\s+\d+/i.test(line)) {
      currentBlock = blockCandidate;
      continue;
    }

    const temaMatch = line.match(
      /^(?:TEMA|Tema|T\.|U\.?D\.?)\s*(\d{1,3})\s*(?:[.:°º\-–—)]+|\s+)\s*(.+)$/i
    );
    if (temaMatch) {
      const rawNum = parseInt(temaMatch[1], 10);
      if (rawNum >= 1 && rawNum <= 150) {
        const num = String(rawNum).padStart(2, '0');
        const title = temaMatch[2].trim().replace(/\s*\.{3,}\s*\d*$/, '');
        if (title.length >= 4 && !seenNumbers.has(num)) {
          seenNumbers.add(num);
          const resolvedBlock =
            currentBlock === 'Geografía e Historia (Temario Subido)'
              ? inferGeografiaHistoriaBlock(num, title, undefined, 72)
              : currentBlock;
          topics.push({ number: num, title, block: resolvedBlock });
        }
      }
      continue;
    }

    const numberedMatch = line.match(/^(\d{1,3})\s*(?:\.\-|\.-|\.|[\-–—)])\s+([A-ZÁÉÍÓÚÑa-záéíóúñ].{4,})$/);
    if (numberedMatch) {
      const rawNum = parseInt(numberedMatch[1], 10);
      if (rawNum >= 1 && rawNum <= 120) {
        const num = String(rawNum).padStart(2, '0');
        const title = numberedMatch[2].trim().replace(/\s*\.{3,}\s*\d*$/, '');
        if (title.length >= 5 && !seenNumbers.has(num)) {
          seenNumbers.add(num);
          topics.push({ number: num, title, block: currentBlock });
        }
      }
    }
  }

  topics.sort((a, b) => Number(a.number) - Number(b.number));

  const epigraphs = topics
    .slice(0, 5)
    .map((t) => `Tema ${t.number}: ${t.title} (${t.block})`);

  return {
    topics,
    epigraphs,
    detectedTotal: topics.length > 0 ? topics.length : undefined,
  };
}

function extractNumberStr(raw: unknown, fallbackIdx: number): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return String(Math.max(1, Math.round(raw))).padStart(2, '0');
  }
  if (typeof raw === 'string') {
    const digits = raw.match(/\d{1,3}/);
    if (digits) return digits[0].padStart(2, '0');
  }
  return String(fallbackIdx + 1).padStart(2, '0');
}

function collectStringsFromJson(node: unknown, out: string[]): void {
  if (typeof node === 'string') {
    if (node.trim()) out.push(node.trim());
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectStringsFromJson(item, out);
    return;
  }
  if (node && typeof node === 'object') {
    for (const val of Object.values(node as Record<string, unknown>)) {
      collectStringsFromJson(val, out);
    }
  }
}

function inferGeografiaHistoriaBlock(
  num: string,
  title: string,
  explicitBlock: unknown,
  _totalCount: number
): string {
  if (typeof explicitBlock === 'string' && explicitBlock.trim()) {
    return explicitBlock.trim();
  }
  const n = parseInt(num, 10);
  if (Number.isFinite(n)) {
    if (n >= 1 && n <= 19) return 'Geografía';
    if (n >= 20 && n <= 54) return 'Historia';
    if (n >= 55 && n <= 65) return 'Historia del Arte';
    if (n >= 66 && n <= 72) return 'Mundo Actual y Sociedad';
  }
  const lower = title.toLowerCase();
  if (/\barte\b|románico|gótico|neoclasicismo|romanticismo|realismo|impresionismo|postimpresionismo|vanguardias artísticas/.test(lower)) {
    return 'Historia del Arte';
  }
  if (/relieve|clima|hidrografía|biogeográf|tierra|cartográf|bioclimátic|medioambient|riesgos naturales|población|demográf|rural|agrario|pesquera|industria|terciari|turismo|ciudad|urban|territorial|unión europea|migratori/.test(lower)) {
    return 'Geografía';
  }
  if (/mundo actual|globalización|transición|franquismo|república|guerra civil|restauración|primo de rivera/.test(lower)) {
    return 'Mundo Actual y Sociedad';
  }
  const boeFallback = BOE_226_GEOGRAFIA_HISTORIA.find((b) => b.n === num);
  return boeFallback?.block ?? 'Historia';
}

export function parseSyllabusJsonToTopics(
  rawText: string,
  specialty: SpecialtyId = 'geografia-historia'
): ExtractedSyllabusResult {
  const defaultBlock = 'Geografía e Historia (JSON)';

  try {
    const parsed: unknown = JSON.parse(rawText);
    const collected: ExtractedSyllabusTopic[] = [];
    const seen = new Set<string>();

    let rootSpecialtyTitle = '';
    let rawList: unknown[] = [];

    if (Array.isArray(parsed)) {
      rawList = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      rootSpecialtyTitle = String(
        (Array.isArray(root.contenido) ? root.titulo : undefined) ??
          root.especialidad ??
          root.titulo_especialidad ??
          root.specialty ??
          ''
      ).trim();
      const candidateList =
        (Array.isArray(root.contenido) ? root.contenido : undefined) ??
        root.temas ??
        root.topics ??
        root.temario ??
        root.items ??
        root.data ??
        root.records;
      rawList = Array.isArray(candidateList) ? candidateList : [];
    }

    const totalCount = Array.isArray(rawList) ? rawList.length : 0;

    const pushTopic = (numRaw: unknown, titleRaw: unknown, blockRaw: unknown, idx: number) => {
      const title =
        typeof titleRaw === 'string'
          ? titleRaw.replace(/^(?:TEMA|Tema)\s*\d+\s*[:.\-–—]?\s*/i, '').trim()
          : '';
      if (!title || title.length < 3) return;
      const number = extractNumberStr(numRaw, idx);
      if (seen.has(number)) return;
      seen.add(number);
      const block = inferGeografiaHistoriaBlock(number, title, blockRaw, totalCount) || rootSpecialtyTitle || defaultBlock;
      collected.push({ number, title, block });
    };

    if (Array.isArray(rawList)) {
      rawList.forEach((item, idx) => {
        if (!item || typeof item !== 'object') return;
        const obj = item as Record<string, unknown>;
        const numVal = obj.tema ?? obj.number ?? obj.n ?? obj.numero ?? obj.num ?? obj.id;
        const titleVal = obj.titulo ?? obj.title ?? obj.nombre ?? obj.name ?? obj.epigrafe;
        const blockVal = obj.bloque ?? obj.block ?? obj.modulo ?? obj.area;
        pushTopic(numVal, titleVal, blockVal, idx);
      });
    }

    if (collected.length === 0 && parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      const blocksArr = root.bloques ?? root.blocks;
      if (Array.isArray(blocksArr)) {
        for (const blk of blocksArr) {
          if (blk && typeof blk === 'object') {
            const bObj = blk as Record<string, unknown>;
            const bName = String(
              bObj.block ?? bObj.bloque ?? bObj.title ?? bObj.titulo ?? bObj.name ?? bObj.nombre ?? defaultBlock
            );
            const inner = bObj.topics ?? bObj.temas ?? bObj.items;
            if (Array.isArray(inner)) {
              inner.forEach((item, idx) => {
                if (item && typeof item === 'object') {
                  const obj = item as Record<string, unknown>;
                  pushTopic(
                    obj.number ?? obj.n ?? obj.numero ?? obj.num,
                    obj.titulo ?? obj.title ?? obj.nombre,
                    bName,
                    idx
                  );
                }
              });
            }
          }
        }
      }
    }

    if (collected.length > 0) {
      collected.sort((a, b) => Number(a.number) - Number(b.number));
      return {
        topics: collected,
        epigraphs: collected.slice(0, 5).map((t) => `Tema ${t.number}: ${t.title} (${t.block})`),
        detectedTotal: collected.length,
      };
    }

    const lines: string[] = [];
    collectStringsFromJson(parsed, lines);
    if (lines.length > 0) {
      return parseSyllabusTextToTopics(lines.join('\n'), specialty);
    }
  } catch {
    // Fallback
  }

  return parseSyllabusTextToTopics(rawText, specialty);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
    reader.readAsDataURL(blob);
  });
}

export async function extractSyllabusFromUploadedFile(
  file: File,
  specialty: SpecialtyId
): Promise<ExtractedSyllabusResult> {
  const lowerName = file.name.toLowerCase();
  const isJson = file.type === 'application/json' || lowerName.endsWith('.json');
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');

  if (isJson) {
    const text = await file.text();
    return parseSyllabusJsonToTopics(text, specialty);
  }

  if (!isPdf) {
    const text = await file.text();
    return parseSyllabusTextToTopics(text, specialty);
  }

  try {
    const pdfBase64 = await blobToBase64(file);
    const data = await safePostApiJson<{
      topics?: ExtractedSyllabusTopic[];
      rawText?: string;
      epigraphs?: string[];
    }>(
      '/api/extract-syllabus-titles',
      {
        fileName: file.name,
        pdfBase64,
        specialty,
      },
      'Error al extraer títulos del temario PDF.'
    );
    if (Array.isArray(data.topics) && data.topics.length > 0) {
      return {
        topics: data.topics,
        epigraphs:
          Array.isArray(data.epigraphs) && data.epigraphs.length > 0
            ? data.epigraphs
            : data.topics.slice(0, 5).map((t) => `Tema ${t.number}: ${t.title}`),
        detectedTotal: data.topics.length,
      };
    }
    if (data.rawText) {
      const parsed = parseSyllabusTextToTopics(data.rawText, specialty);
      if (parsed.topics.length > 0) return parsed;
    }
  } catch {
    // Fallback
  }

  try {
    const rawSlice = await file.slice(0, 250000).text();
    return parseSyllabusTextToTopics(rawSlice, specialty);
  } catch {
    return { topics: [], epigraphs: [] };
  }
}

export function parseUploadedLegislationJsonEntries(
  rawText: string,
  fileName: string
): ParsedLegislationEntry[] {
  const cleanName = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const entries: ParsedLegislationEntry[] = [];

  try {
    const parsed: unknown = JSON.parse(rawText);
    const toEntry = (obj: Record<string, unknown>, idx: number): ParsedLegislationEntry | null => {
      const code = String(
        obj.code ?? obj.codigo ?? obj.referencia ?? obj.ref ?? `${cleanName || 'Norma'} ${idx > 0 ? `#${idx + 1}` : ''}`
      ).trim();
      const title = String(
        obj.title ?? obj.titulo ?? obj.nombre ?? obj.name ?? code ?? fileName
      ).trim();
      const description = String(
        obj.description ??
          obj.descripcion ??
          obj.resumen ??
          obj.summary ??
          obj.objeto ??
          `Normativa importada desde "${fileName}".`
      )
        .trim()
        .slice(0, 260);
      const quote = String(
        obj.quote ??
          obj.cita ??
          obj.texto ??
          obj.content ??
          obj.contenido ??
          `${code}: ${description}`
      )
        .trim()
        .slice(0, 300);

      if (!title && !code) return null;
      const specialtyScope: SpecialtyId | 'all' = 'geografia-historia';

      return { code: code || title.slice(0, 28), title, description, quote, specialtyScope };
    };

    if (Array.isArray(parsed)) {
      parsed.forEach((item, idx) => {
        if (item && typeof item === 'object') {
          const e = toEntry(item as Record<string, unknown>, idx);
          if (e) entries.push(e);
        }
      });
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      const list = root.normativa ?? root.normativas ?? root.leyes ?? root.laws ?? root.items;
      if (Array.isArray(list)) {
        list.forEach((item, idx) => {
          if (item && typeof item === 'object') {
            const e = toEntry(item as Record<string, unknown>, idx);
            if (e) entries.push(e);
          }
        });
      } else {
        const single = toEntry(root, 0);
        if (single) entries.push(single);
      }
    }
  } catch {
    // Fallback below
  }

  return entries;
}

export async function parseUploadedLegislationFile(file: File): Promise<ParsedLegislationEntry[]> {
  const lowerName = file.name.toLowerCase();
  const isJson = file.type === 'application/json' || lowerName.endsWith('.json');

  if (isJson) {
    try {
      const text = await file.text();
      const parsedEntries = parseUploadedLegislationJsonEntries(text, file.name);
      if (parsedEntries.length > 0) return parsedEntries;
    } catch {
      // Fallback below
    }
  }

  const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const codeMatch = cleanName.match(
    /(?:DF|Decreto\s+Foral|OF|Orden\s+Foral|LO|Ley\s+Org[aá]nica|RD|Real\s+Decreto|BOE|BON|Ley)\s*\d+(?:\/\d{2,4})?/i
  );
  const detectedCode = codeMatch ? codeMatch[0].trim() : cleanName.slice(0, 28);

  let snippet = '';
  try {
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    if (!isPdf) {
      const text = await file.text();
      const lines = text
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 15 && !l.startsWith('#'));
      snippet = lines.slice(0, 2).join(' ').slice(0, 220);
    } else {
      const pdfBase64 = await blobToBase64(file);
      const data = await safePostApiJson<{ snippet?: string; code?: string }>(
        '/api/extract-pdf-snippet',
        { pdfBase64, fileName: file.name },
        'Error al extraer fragmento PDF.'
      );
      if (data.snippet) snippet = data.snippet.slice(0, 220);
    }
  } catch {
    // fallback gracefully
  }

  return [
    {
      code: detectedCode,
      title: cleanName || file.name,
      description:
        snippet ||
        `Documento legislativo "${file.name}" cargado en la aplicación y disponible para Geografía e Historia (Secundaria).`,
      quote:
        snippet ||
        `${detectedCode}: Referencia normativa cargada desde "${file.name}" aplicable en la Comunidad Foral de Navarra.`,
    },
  ];
}

interface EsquemaEntry {
  apartadoTitle: string;
  subTitle: string;
  conceptos: string[];
}

function escapeHtmlSafe(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function normalizeMatchText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function formatConceptoAsBulletHtml(concepto: string): string {
  const clean = concepto.trim();
  if (!clean) return '';

  // Find colon outside nested parentheses
  let depth = 0;
  let colonIdx = -1;
  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if ((ch === ')' || ch === ']') && depth > 0) depth -= 1;
    else if (ch === ':' && depth === 0 && i > 0 && i <= 95) {
      colonIdx = i;
      break;
    }
  }

  if (colonIdx > 0) {
    const lead = clean.slice(0, colonIdx + 1).trim();
    const rest = clean.slice(colonIdx + 1).trim();
    if (rest) {
      return `<li><strong>${escapeHtmlSafe(lead)}</strong> ${escapeHtmlSafe(rest)}</li>`;
    }
    return `<li><strong>${escapeHtmlSafe(lead)}</strong></li>`;
  }

  const parenMatch = clean.match(/^([^,(]{3,60})(\s*[\(,].*)$/);
  if (parenMatch) {
    return `<li><strong>${escapeHtmlSafe(parenMatch[1].trim())}</strong>${escapeHtmlSafe(parenMatch[2])}</li>`;
  }

  const words = clean.split(/\s+/);
  if (words.length > 4) {
    const head = words.slice(0, 4).join(' ');
    const tail = words.slice(4).join(' ');
    return `<li><strong>${escapeHtmlSafe(head)}</strong> ${escapeHtmlSafe(tail)}</li>`;
  }

  return `<li><strong>${escapeHtmlSafe(clean)}</strong></li>`;
}

function renderEsquemaEntriesToHtml(entries: EsquemaEntry[]): string {
  if (entries.length === 0) return '';
  return entries
    .map((entry) => {
      const subStartsWithNumber = /^\d+(?:\.\d+)*\.?\s+/.test(entry.subTitle.trim());
      const heading =
        entry.apartadoTitle && !subStartsWithNumber && entry.subTitle !== entry.apartadoTitle
          ? `${entry.apartadoTitle}: ${entry.subTitle}`
          : entry.subTitle || entry.apartadoTitle;
      const bullets = entry.conceptos
        .map(formatConceptoAsBulletHtml)
        .filter(Boolean)
        .join('');
      if (!bullets) return '';
      return `<h3>${escapeHtmlSafe(heading)}</h3><ul>${bullets}</ul>`;
    })
    .filter(Boolean)
    .join('');
}

function classifyEsquemaEntryTargetBox(entry: EsquemaEntry): 1 | 2 | 3 {
  const subNorm = normalizeMatchText(entry.subTitle);
  const aptNorm = normalizeMatchText(entry.apartadoTitle);
  const combinedNorm = `${aptNorm} ${subNorm}`;

  // 1. Caja 3 fuerte: didáctica, TIC, interacción humana/condicionante, políticas de gestión, ecologismo, conferencias, educación y protección
  const hasCaja3Cue =
    /(didactica|recursos didacticos|nuevas tecnologias|\btic\b|ecologismo|politicas ambient|conferencias internacionales|educacion y proteccion|instrumentos de proteccion|condicionante de la accion humana|adaptacion del ser humano|alteraciones del tiempo|interaccion entre el relieve|dinamica de sistemas|aplicaciones|problematica actual|impacto humano)/.test(
      combinedNorm
    );
  if (hasCaja3Cue) return 3;

  // 2. Caja 1 fuerte: fundamentos, definiciones, origen, evolución histórica, estructura/procesos iniciales, fuentes, ecosistemas base
  const hasCaja1SubCue =
    /(concepto|etimolog|espacio geografico|fuentes de informacion|evolucion del saber|nacimiento de la geografia|principios metodologic|observacion directa|observacion indirecta|estructura terrestre|procesos geologicos|historia geologica|estudio del tiempo|factores que determinan|ecosistemas y la ecologia|medio natural y medio humanizado|fundamento|definicion|origen|marco teorico|antecedentes)/.test(
      subNorm
    );
  if (hasCaja1SubCue) return 1;

  // 3. Caja 2: desarrollo central, paradigmas, técnicas, tipologías, modelos, clasificaciones, bioclimas, problemas ambientales
  const hasCaja2Cue =
    /(paradigma|pensamiento geografico|siglo xxi|tecnicas|cartograf|fotografia aerea|teledeteccion|\bsig\b|formaciones|sumergidas|emergidas|modelado|unidades estructurales|morfoestructurales|tipologia|medios geograficos|unidades biogeograficas|circulacion general|elementos climaticos|tipos de clima|koppen|zonas bioclimaticas|bioclimas|cambio climatico|problemas medioambientales|sobreexplotacion|impacto ambiental|contaminacion)/.test(
      combinedNorm
    );
  if (hasCaja2Cue) return 2;

  // 4. Respaldo por numeración de apartado
  if (/^1\./.test(aptNorm)) return 1;
  if (/^(?:[456789]|1\d)\./.test(aptNorm) && /(politica|educacion|didactica|accion humana|impacto|aplicacion|conclusion)/.test(combinedNorm)) {
    return 3;
  }
  return 2;
}

function distributeEsquemaIntoThreeBoxes(rawEsquema: unknown[]): {
  hasContent: boolean;
  introHtml: string;
  bodyHtml: string;
  conclusionHtml: string;
} {
  const entries: EsquemaEntry[] = [];

  for (const rawApt of rawEsquema) {
    if (!rawApt || typeof rawApt !== 'object') continue;
    const aptObj = rawApt as Record<string, unknown>;
    const apartadoTitle = String(
      aptObj.apartado ?? aptObj.titulo ?? aptObj.title ?? ''
    ).trim();

    const subList = Array.isArray(aptObj.subapartados) ? aptObj.subapartados : [];
    if (subList.length > 0) {
      for (const rawSub of subList) {
        if (!rawSub || typeof rawSub !== 'object') continue;
        const subObj = rawSub as Record<string, unknown>;
        const subTitle = String(
          subObj.titulo ?? subObj.title ?? subObj.nombre ?? apartadoTitle
        ).trim();
        const conceptos = Array.isArray(subObj.conceptos_clave)
          ? subObj.conceptos_clave
              .map((c) => (typeof c === 'string' ? c.trim() : ''))
              .filter(Boolean)
          : [];
        if (conceptos.length > 0) {
          entries.push({ apartadoTitle, subTitle, conceptos });
        }
      }
    } else if (Array.isArray(aptObj.conceptos_clave)) {
      const conceptos = aptObj.conceptos_clave
        .map((c) => (typeof c === 'string' ? c.trim() : ''))
        .filter(Boolean);
      if (conceptos.length > 0) {
        entries.push({
          apartadoTitle,
          subTitle: apartadoTitle || 'Conceptos clave',
          conceptos,
        });
      }
    }
  }

  if (entries.length === 0) {
    return {
      hasContent: false,
      introHtml: '',
      bodyHtml: '',
      conclusionHtml: '',
    };
  }

  const box1: EsquemaEntry[] = [];
  const box2: EsquemaEntry[] = [];
  const box3: EsquemaEntry[] = [];

  for (const entry of entries) {
    const target = classifyEsquemaEntryTargetBox(entry);
    if (target === 1) box1.push(entry);
    else if (target === 3) box3.push(entry);
    else box2.push(entry);
  }

  // Rebalancear si alguna caja quedara vacía (regla: no dejar ninguna vacía)
  if (entries.length >= 3) {
    if (box1.length === 0) {
      if (box2.length > 1) {
        box1.push(box2.shift()!);
      } else if (box3.length > 1) {
        box1.push(box3.shift()!);
      }
    }
    if (box3.length === 0) {
      if (box2.length > 1) {
        box3.push(box2.pop()!);
      } else if (box1.length > 1) {
        box3.push(box1.pop()!);
      }
    }
    if (box2.length === 0) {
      if (box1.length > 1) {
        box2.push(box1.pop()!);
      } else if (box3.length > 1) {
        box2.push(box3.shift()!);
      }
    }
  } else {
    // 1 o 2 subapartados: repartir los conceptos clave equitativamente entre las 3 cajas
    const allConceptPairs = entries.flatMap((e) =>
      e.conceptos.map((c) => ({
        apartadoTitle: e.apartadoTitle,
        subTitle: e.subTitle,
        concepto: c,
      }))
    );

    if (allConceptPairs.length >= 3) {
      const b1Count = Math.max(1, Math.floor(allConceptPairs.length / 3));
      const b2Count = Math.max(1, Math.ceil((allConceptPairs.length - b1Count) / 2));

      const buildSliceEntries = (
        slice: typeof allConceptPairs
      ): EsquemaEntry[] => {
        const grouped = new Map<string, EsquemaEntry>();
        for (const item of slice) {
          const k = `${item.apartadoTitle}||${item.subTitle}`;
          const existing = grouped.get(k);
          if (existing) existing.conceptos.push(item.concepto);
          else {
            grouped.set(k, {
              apartadoTitle: item.apartadoTitle,
              subTitle: item.subTitle,
              conceptos: [item.concepto],
            });
          }
        }
        return Array.from(grouped.values());
      };

      box1.length = 0;
      box2.length = 0;
      box3.length = 0;
      box1.push(...buildSliceEntries(allConceptPairs.slice(0, b1Count)));
      box2.push(...buildSliceEntries(allConceptPairs.slice(b1Count, b1Count + b2Count)));
      box3.push(...buildSliceEntries(allConceptPairs.slice(b1Count + b2Count)));
    }
  }

  return {
    hasContent: true,
    introHtml: renderEsquemaEntriesToHtml(box1),
    bodyHtml: renderEsquemaEntriesToHtml(box2),
    conclusionHtml: renderEsquemaEntriesToHtml(box3),
  };
}

function splitCombinedBoxesFromText(rawText: string): {
  matched: boolean;
  intro: string;
  body: string;
  conclusion: string;
} {
  const text = String(rawText ?? '').replace(/\r\n/g, '\n').trim();
  if (!text) return { matched: false, intro: '', body: '', conclusion: '' };

  const lines = text.split('\n');
  let sectionCount = 0;
  let current: 'intro' | 'body' | 'conclusion' | null = null;
  const introLines: string[] = [];
  const bodyLines: string[] = [];
  const concLines: string[] = [];

  for (const line of lines) {
    const plain = line.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (
      /^(?:===?\s*)?(?:CAJA\s*1\b|(?:\d+\.\s*)?(?:INTRODUCCI[OÓ]N|MARCO\s+EPISTEMOL[OÓ]GICO\s+Y\s+CURRICULAR))/i.test(
        plain
      )
    ) {
      current = 'intro';
      sectionCount += 1;
      continue;
    }
    if (
      /^(?:===?\s*)?(?:CAJA\s*2\b|(?:\d+\.\s*)?(?:DESARROLLO(?:\s+CIENT[IÍ]FICO)?|N[UÚ]CLEO\s+CIENT[IÍ]FICO))/i.test(
        plain
      )
    ) {
      current = 'body';
      sectionCount += 1;
      continue;
    }
    if (
      /^(?:===?\s*)?(?:CAJA\s*3\b|(?:\d+\.\s*)?(?:CONCLUSI[OÓ]N|TRASPOSICI[OÓ]N\s+DID[AÁ]CTICA))/i.test(
        plain
      )
    ) {
      current = 'conclusion';
      sectionCount += 1;
      continue;
    }

    if (current === 'intro') introLines.push(line);
    else if (current === 'body') bodyLines.push(line);
    else if (current === 'conclusion') concLines.push(line);
    else bodyLines.push(line);
  }

  if (sectionCount < 2) {
    return { matched: false, intro: '', body: '', conclusion: '' };
  }

  return {
    matched: true,
    intro: introLines.join('\n').trim(),
    body: bodyLines.join('\n').trim(),
    conclusion: concLines.join('\n').trim(),
  };
}

export function parseTopicsJsonFile(
  rawText: string,
  fileName: string,
  defaultNormativaCode: string
): TopicItem[] | null {
  try {
    const parsed: unknown = JSON.parse(rawText);
    let rawArray: unknown[] = [];

    if (Array.isArray(parsed)) {
      rawArray = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      if (Array.isArray(root.contenido)) {
        rawArray = root.contenido;
      } else {
        if (Array.isArray(root.temas)) rawArray = root.temas;
        else if (Array.isArray(root.topics)) rawArray = root.topics;
        else if (Array.isArray(root.temario)) rawArray = root.temario;
        else if (root.titulo || root.title || root.contenido || root.body) {
          rawArray = [root];
        }
      }
    }

    if (rawArray.length === 0) return null;

    const nowLabel = formatExactTimestamp();

    const totalCount = rawArray.length;
    const converted: TopicItem[] = [];
    const seenNumbers = new Set<string>();
    const explicitSelectedIds = new Set<string>();
    const explicitSynergyIds = new Set<string>();

    rawArray.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const obj = item as Record<string, unknown>;
      const rawTitle = String(obj.titulo ?? obj.title ?? obj.nombre ?? '').trim();
      const title = rawTitle.replace(/^(?:TEMA|Tema)\s*\d+\s*[:.\-–—]?\s*/i, '').trim();
      if (!title) return;

      const num = extractNumberStr(obj.tema ?? obj.number ?? obj.n ?? obj.numero ?? obj.num, idx);
      if (seenNumbers.has(num)) return;
      seenNumbers.add(num);

      const block = inferGeografiaHistoriaBlock(num, title, obj.bloque ?? obj.block, totalCount);
      const hasEsquemaField = Array.isArray(obj.esquema);

      let intro = '';
      let body = '';
      let conclusion = '';
      let status: TopicItem['status'] = 'pending';
      let jsonContent: string | undefined;

      if (hasEsquemaField) {
        const distributed = distributeEsquemaIntoThreeBoxes(obj.esquema as unknown[]);
        if (distributed.hasContent) {
          const deduped = deduplicateTopicBoxes({
            intro: cleanTopicContentArtifacts(distributed.introHtml),
            body: cleanTopicContentArtifacts(distributed.bodyHtml),
            conclusion: cleanTopicContentArtifacts(distributed.conclusionHtml),
          });
          body = deduped.body;
          intro = ensureLegislativeIntro(
            reorderIntroReusableFirst(deduped.intro),
            { number: num, title, block, hasBodyContent: Boolean(body.trim()) }
          );
          conclusion = deduped.conclusion;
          const postDedup = deduplicateTopicBoxes({ intro, body, conclusion });
          intro = postDedup.intro;
          body = postDedup.body;
          conclusion = postDedup.conclusion;
          status = intro || body || conclusion ? 'ready' : 'pending';
          jsonContent = body || undefined;
        } else {
          // Tema con esquema vacío []: mantener título sin inventar contenido
          intro = '';
          body = '';
          conclusion = '';
          status = 'pending';
          jsonContent = undefined;
        }
      } else {
        let rawCaja1 = String(obj.caja1 ?? obj.intro ?? obj.introduccion ?? '').trim();
        let rawCaja2 = String(
          obj.caja2 ?? obj.body ?? obj.desarrollo ?? obj.content ?? obj.contenido ?? ''
        ).trim();
        let rawCaja3 = String(obj.caja3 ?? obj.conclusion ?? obj.cierre ?? '').trim();

        const normStr = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();
        const blobToSplit =
          rawCaja2 &&
          ((!rawCaja1 && !rawCaja3) ||
            normStr(rawCaja1) === normStr(rawCaja2) ||
            normStr(rawCaja3) === normStr(rawCaja2))
            ? rawCaja2
            : rawCaja1 && (!rawCaja2 && !rawCaja3)
              ? rawCaja1
              : '';

        if (blobToSplit) {
          const splitRes = splitCombinedBoxesFromText(blobToSplit);
          if (splitRes.matched) {
            rawCaja1 = splitRes.intro;
            rawCaja2 = splitRes.body;
            rawCaja3 = splitRes.conclusion;
          }
        }

        const deduped = deduplicateTopicBoxes({
          intro: cleanTopicContentArtifacts(rawCaja1),
          body: cleanTopicContentArtifacts(rawCaja2),
          conclusion: cleanTopicContentArtifacts(rawCaja3),
        });

        body = deduped.body;
        intro = ensureLegislativeIntro(reorderIntroReusableFirst(deduped.intro), {
          number: num,
          title,
          block,
          hasBodyContent: Boolean(deduped.body.trim() || deduped.conclusion.trim()),
        });
        conclusion = deduped.conclusion;
        const postDedup = deduplicateTopicBoxes({ intro, body, conclusion });
        intro = postDedup.intro;
        body = postDedup.body;
        conclusion = postDedup.conclusion;
        status = intro || body || conclusion ? 'ready' : 'pending';
        jsonContent = body || undefined;
      }

      const rawMnemonics = Array.isArray(obj.mnemonics)
        ? obj.mnemonics
        : Array.isArray(obj.mnemotecnias)
          ? obj.mnemotecnias
          : [];
      const mnemonics = rawMnemonics
        .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
        .map((m, mIdx) => ({
          id: `mn-json-${Date.now()}-${idx}-${mIdx}`,
          title: String(m.title ?? m.titulo ?? 'Esquema'),
          detail: String(m.detail ?? m.detalle ?? ''),
        }))
        .filter((m) => m.detail);

      const id = typeof obj.id === 'string' && obj.id ? obj.id : `tema-${num}`;
      if (obj.selected !== undefined) explicitSelectedIds.add(id);
      if (typeof obj.synergyLabel === 'string' || typeof obj.synergyWith === 'string') {
        explicitSynergyIds.add(id);
      }

      const versions =
        status === 'pending'
          ? []
          : [
              {
                id: `ver-json-${Date.now()}-${idx}`,
                versionNumber: 1,
                originLabel: 'Base JSON',
                label: `v1 · Base JSON (${fileName})`,
                createdAt: nowLabel,
                intro,
                body,
                conclusion,
                mnemonics: mnemonics.map((m) => ({ ...m })),
              },
            ];

      converted.push({
        id,
        number: num,
        title,
        block,
        status,
        synergyWith: typeof obj.synergyWith === 'string' ? obj.synergyWith : null,
        synergyLabel: typeof obj.synergyLabel === 'string' ? obj.synergyLabel : null,
        isNavarraSpecific:
          Boolean(obj.isNavarraSpecific) || /navarr|fuero/i.test(`${title} ${body}`),
        tanda: idx < 7 ? 1 : idx < 14 ? 2 : idx < 21 ? 3 : 4,
        selected: obj.selected !== undefined ? Boolean(obj.selected) : false,
        normativaCode: String(obj.normativaCode ?? obj.normativa ?? defaultNormativaCode),
        aulaApplication: String(
          obj.aulaApplication ?? `Situación de Aprendizaje en Navarra para ${title}.`
        ),
        tribunalTip: String(
          obj.tribunalTip ?? `Vincula los contenidos con ${defaultNormativaCode} y medidas DUA (DF 72/2021).`
        ),
        intro,
        body,
        conclusion,
        jsonContent,
        versions,
        mnemonics,
        sources: [
          {
            id: `src-json-${Date.now()}-${idx}`,
            name: fileName,
            pages: 'JSON',
            hasLocalFile: true,
          },
        ],
        lastModified: 'ahora',
        lastStudiedDaysAgo: 0,
        nextReviewStage: 'R1',
      });
    });

    converted.sort((a, b) => Number(a.number) - Number(b.number));
    if (converted.length === 0) return null;

    const sweetGoal =
      converted.length <= 26
        ? converted.length
        : Math.min(converted.length, Math.max(1, computeSweetSpot(converted.length, 5).sweetTopics));
    const rec = buildRecommendedSynergySelection(converted, sweetGoal);

    const enriched = converted.map((t) => {
      const syn = getTopicSynergyInfo(t, converted);
      const useRecommendedSelection = !explicitSelectedIds.has(t.id);
      const useRecommendedSynergy = !explicitSynergyIds.has(t.id);
      return {
        ...t,
        selected: useRecommendedSelection ? rec.selectedIds.has(t.id) : t.selected,
        tanda: useRecommendedSelection ? rec.recommendedTandas.get(t.id) ?? t.tanda : t.tanda,
        synergyWith: useRecommendedSynergy
          ? syn.connectedTopics.slice(0, 2).map((c) => `Tema ${c.number}`).join(' y ') || null
          : t.synergyWith,
        synergyLabel: useRecommendedSynergy
          ? syn.isSynergy2x1
            ? 'Sinergia 2x1'
            : t.isNavarraSpecific
              ? 'Navarra Específico'
              : null
          : t.synergyLabel,
      };
    });

    return enriched;
  } catch {
    return null;
  }
}
