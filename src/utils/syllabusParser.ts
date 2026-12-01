import { BOE_226_GEOGRAFIA_HISTORIA } from '../data/boe226Data';
import type { SpecialtyId, TopicItem } from '../types';
import { safePostApiJson } from './pdfSummarize';
import { computeSweetSpot } from './probability';
import { buildRecommendedSynergySelection, getTopicSynergyInfo } from './synergyEngine';
import { formatExactTimestamp } from './versionHistory';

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

export function parseTopicsJsonFile(
  rawText: string,
  fileName: string,
  defaultNormativaCode: string
): TopicItem[] | null {
  try {
    const parsed: unknown = JSON.parse(rawText);
    let rawArray: unknown[] = [];
    let specialtyTitle = 'Geografía e Historia';

    if (Array.isArray(parsed)) {
      rawArray = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      if (Array.isArray(root.contenido)) {
        rawArray = root.contenido;
        specialtyTitle = String(
          root.titulo ?? root.especialidad ?? root.titulo_especialidad ?? root.specialty ?? 'Geografía e Historia'
        ).trim();
      } else {
        specialtyTitle = String(
          root.especialidad ?? root.titulo_especialidad ?? root.specialty ?? 'Geografía e Historia'
        ).trim();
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
      const contenido = String(obj.contenido ?? obj.body ?? obj.desarrollo ?? obj.content ?? '').trim();

      const intro = String(
        obj.intro ??
          obj.introduccion ??
          `El estudio de "${title}" constituye un eje curricular esencial en Geografía e Historia (Secundaria) conforme al Decreto Foral 67/2022 de Navarra.`
      );
      const body =
        contenido ||
        String(
          obj.body ?? obj.desarrollo ?? `Desarrollo científico y base de conocimiento de "${title}".`
        );
      const conclusion = String(
        obj.conclusion ??
          obj.cierre ??
          `Conclusión y Situación de Aprendizaje en el aula de Navarra para "${title}" (${defaultNormativaCode}, DUA DF 72/2021).`
      );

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

      converted.push({
        id,
        number: num,
        title,
        block,
        status: contenido.length > 150 ? 'ready' : contenido.length > 0 ? 'drafting' : 'pending',
        synergyWith: typeof obj.synergyWith === 'string' ? obj.synergyWith : null,
        synergyLabel: typeof obj.synergyLabel === 'string' ? obj.synergyLabel : null,
        isNavarraSpecific: Boolean(obj.isNavarraSpecific) || /navarr|fuero/i.test(`${title} ${contenido}`),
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
        jsonContent: contenido || undefined,
        versions: [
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
        ],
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
