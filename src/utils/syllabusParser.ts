import type { SpecialtyId, TopicItem } from '../types';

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
  specialty: SpecialtyId
): ExtractedSyllabusResult {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l.length >= 4 && l.length <= 240);

  let currentBlock =
    specialty === 'sistemas-informaticos'
      ? 'Sistemas y Redes (Temario Subido)'
      : 'Temario Oficial Subido';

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
          topics.push({ number: num, title, block: currentBlock });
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

export function parseSyllabusJsonToTopics(
  rawText: string,
  specialty: SpecialtyId
): ExtractedSyllabusResult {
  const defaultBlock =
    specialty === 'sistemas-informaticos'
      ? 'Sistemas y Redes (JSON)'
      : 'Temario Oficial (JSON)';

  try {
    const parsed: unknown = JSON.parse(rawText);
    const collected: ExtractedSyllabusTopic[] = [];
    const seen = new Set<string>();

    const pushTopic = (numRaw: unknown, titleRaw: unknown, blockRaw: unknown, idx: number) => {
      const title =
        typeof titleRaw === 'string'
          ? titleRaw.replace(/^(?:TEMA|Tema)\s*\d+\s*[:.\-–—]?\s*/i, '').trim()
          : '';
      if (!title || title.length < 3) return;
      const number = extractNumberStr(numRaw, idx);
      if (seen.has(number)) return;
      seen.add(number);
      const block =
        typeof blockRaw === 'string' && blockRaw.trim() ? blockRaw.trim() : defaultBlock;
      collected.push({ number, title, block });
    };

    const inspectArray = (arr: unknown[], blockOverride?: string) => {
      arr.forEach((item, idx) => {
        if (typeof item === 'string') {
          const m = item.match(/^(?:TEMA|Tema)?\s*(\d{1,3})\s*[:.\-–—)]?\s*(.+)$/);
          if (m && m[2]) {
            pushTopic(m[1], m[2], blockOverride || defaultBlock, idx);
          } else {
            pushTopic(idx + 1, item, blockOverride || defaultBlock, idx);
          }
        } else if (item && typeof item === 'object') {
          const obj = item as Record<string, unknown>;
          const numVal = obj.number ?? obj.n ?? obj.num ?? obj.numero ?? obj.tema ?? obj.id;
          const titleVal = obj.title ?? obj.titulo ?? obj.nombre ?? obj.name ?? obj.epigrafe;
          const blockVal =
            obj.block ?? obj.bloque ?? obj.modulo ?? obj.area ?? blockOverride ?? defaultBlock;
          pushTopic(numVal, titleVal, blockVal, idx);
        }
      });
    };

    if (Array.isArray(parsed)) {
      inspectArray(parsed);
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      const directList =
        root.topics ?? root.temario ?? root.temas ?? root.items ?? root.data ?? root.records;
      if (Array.isArray(directList)) {
        inspectArray(directList);
      }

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
              inspectArray(inner, bName);
            }
          }
        }
      }

      // Support dictionary format: { "Geografía Física": ["Tema 1...", ...] }
      if (collected.length === 0) {
        for (const [key, val] of Object.entries(root)) {
          if (Array.isArray(val)) {
            inspectArray(val, key);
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

    // Fallback: flatten JSON strings and parse as text
    const lines: string[] = [];
    collectStringsFromJson(parsed, lines);
    if (lines.length > 0) {
      return parseSyllabusTextToTopics(lines.join('\n'), specialty);
    }
  } catch {
    // Fallback to plain-text parsing if malformed JSON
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

  // Try backend extraction (local PDF decompression + optional AI structuring)
  try {
    const pdfBase64 = await blobToBase64(file);
    const response = await fetch('/api/extract-syllabus-titles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        pdfBase64,
        specialty,
      }),
    });
    if (response.ok) {
      const data = (await response.json()) as {
        topics?: ExtractedSyllabusTopic[];
        rawText?: string;
        epigraphs?: string[];
      };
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
    }
  } catch {
    // Fallback to local slice parsing below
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
      const scopeRaw = obj.specialtyScope ?? obj.especialidad;
      const specialtyScope: SpecialtyId | 'all' =
        scopeRaw === 'geografia-historia' || scopeRaw === 'sistemas-informaticos'
          ? scopeRaw
          : 'all';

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
      const res = await fetch('/api/extract-pdf-snippet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pdfBase64, fileName: file.name }),
      });
      if (res.ok) {
        const data = (await res.json()) as { snippet?: string; code?: string };
        if (data.snippet) snippet = data.snippet.slice(0, 220);
      }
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
        `Documento legislativo "${file.name}" cargado en la aplicación y disponible para activar según especialidad.`,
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

    if (Array.isArray(parsed)) {
      rawArray = parsed;
    } else if (parsed && typeof parsed === 'object') {
      const root = parsed as Record<string, unknown>;
      if (Array.isArray(root.topics)) rawArray = root.topics;
      else if (Array.isArray(root.temas)) rawArray = root.temas;
      else if (Array.isArray(root.temario)) rawArray = root.temario;
      else if (root.title || root.titulo || root.intro || root.body || root.desarrollo) {
        rawArray = [root];
      }
    }

    if (rawArray.length === 0) return null;

    const nowLabel = new Date().toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const converted: TopicItem[] = [];
    rawArray.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const obj = item as Record<string, unknown>;
      const title = String(obj.title ?? obj.titulo ?? obj.nombre ?? '').trim();
      if (!title) return;

      const num = extractNumberStr(obj.number ?? obj.n ?? obj.numero ?? obj.num, idx);
      const block = String(obj.block ?? obj.bloque ?? 'Temario Importado JSON').trim();
      const intro = String(
        obj.intro ?? obj.introduccion ?? `Introducción curricular de "${title}" (${defaultNormativaCode}).`
      );
      const body = String(
        obj.body ??
          obj.desarrollo ??
          obj.contenido ??
          obj.content ??
          `Desarrollo estructurado del tema "${title}".`
      );
      const conclusion = String(
        obj.conclusion ??
          obj.cierre ??
          `Conclusión y aplicación didáctica en el aula de Navarra (${defaultNormativaCode}).`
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

      converted.push({
        id: typeof obj.id === 'string' && obj.id ? obj.id : `tema-json-${num}-${Date.now()}-${idx}`,
        number: num,
        title,
        block,
        status:
          obj.status === 'ready' || obj.status === 'drafting' || obj.status === 'pending'
            ? obj.status
            : body.length > 250
              ? 'ready'
              : 'drafting',
        synergyWith: typeof obj.synergyWith === 'string' ? obj.synergyWith : null,
        synergyLabel: typeof obj.synergyLabel === 'string' ? obj.synergyLabel : 'Importado JSON',
        isNavarraSpecific: Boolean(obj.isNavarraSpecific),
        tanda:
          obj.tanda === 1 || obj.tanda === 2 || obj.tanda === 3 || obj.tanda === 4
            ? obj.tanda
            : 1,
        selected: obj.selected !== false,
        normativaCode: String(obj.normativaCode ?? obj.normativa ?? defaultNormativaCode),
        aulaApplication: String(
          obj.aulaApplication ?? `Situación de Aprendizaje en Navarra para ${title}.`
        ),
        tribunalTip: String(
          obj.tribunalTip ?? `Vincula los contenidos con ${defaultNormativaCode} y medidas DUA.`
        ),
        intro,
        body,
        conclusion,
        versions: [
          {
            id: `ver-json-${Date.now()}-${idx}`,
            label: `v1 · Importado desde ${fileName}`,
            createdAt: nowLabel,
            intro,
            body,
            conclusion,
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

    return converted.length > 0 ? converted : null;
  } catch {
    return null;
  }
}
