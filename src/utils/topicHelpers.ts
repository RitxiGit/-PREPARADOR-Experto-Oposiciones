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

const CURRICULAR_START_RE =
  /^(?:De acuerdo con|Conforme a(?:l)?|Seg[uú]n|En aplicaci[oó]n de|Bajo el|En el marco de(?:l)?|En coherencia con|Atendiendo a|Siguiendo(?:\s+(?:el|la|los|las)\s+(?:criterios|orientaciones|principios)\s+de(?:l)?)?|De conformidad con|A tenor de|El\s+curr[ií]culo\s+(?:foral|vigente))/i;

const CURRICULAR_CUES_RE =
  /\b(?:Real Decreto\s*\d+|RD\s*\d+\/\d+|Decreto Foral\s*\d+|DF\s*\d+\/\d+|Orden Foral\s*\d+|OF\s*\d+\/\d+|LOMLOE|LOMCE|LORAFNA|Ley Org[aá]nica\s*(?:3\/2020|8\/2013|2\/2006|13\/1982)|Ley Foral\s*\d+\/\d+|establece el curr[ií]culo|establecen el curr[ií]culo)\b/i;

export function hasCurricularIntro(text: string): boolean {
  const plain = stripHtmlToPlainText(text ?? '').trim();
  if (!plain) return false;
  const head = plain.slice(0, 380);
  return CURRICULAR_CUES_RE.test(head) && (CURRICULAR_START_RE.test(plain) || CURRICULAR_CUES_RE.test(plain.slice(0, 180)));
}

interface NavarraCurricularSpec {
  asignaturas: string;
  saberesYRecursos: string;
  ods: string;
}

export function inferNavarraCurricularSpec(
  topicNumber?: string,
  topicTitle?: string,
  block?: string
): NavarraCurricularSpec {
  const haystack = `${block ?? ''} ${topicTitle ?? ''}`.toLowerCase();
  const num = Number.parseInt(String(topicNumber ?? '0').replace(/\D+/g, ''), 10) || 0;

  if (
    /historia del arte|\barte\b|arquitectura|escultura|pintura|g[oó]tico|rom[aá]nico|renacimiento|barroco|neocl[aá]sic|impresionis|vanguardia|picasso|dal[ií]|mir[oó]|goya|vel[aá]zquez|isl[aá]mico|museo|est[eé]tica/.test(
      haystack
    ) ||
    (num >= 55 && num <= 66 && /arte|arquitect|pintur|escult|picasso|goya|velaz|vel[aá]z/.test(haystack))
  ) {
    return {
      asignaturas: 'Geografía e Historia en 2.º, 3.º y 4.º de ESO e Historia del Arte en 2.º de Bachillerato',
      saberesYRecursos:
        'Su estudio profundiza en los saberes básicos vinculados al análisis formal, iconográfico y sociológico del patrimonio artístico, trabajados en el aula mediante el comentario de obras de arte, visitas virtuales, modelos digitales 3D y la valoración del patrimonio histórico-artístico de Navarra para potenciar las competencias específicas de conciencia y expresión cultural, pensamiento crítico y valores cívicos',
      ods: 'ODS 11 (Ciudades y comunidades sostenibles, meta 11.4 de salvaguarda del patrimonio cultural)',
    };
  }

  if (
    /geograf|relieve|clima|hidrograf|biogeograf|bioclim|paisaje|rural|agrari|pesca|pesquer|energ[ií]a|industria|terciari|transporte|turismo|urban|ciudad|poblaci[oó]n|demogr[aá]f|migrac|territori|medioambient|universo|cartograf|espacio geogr|eco|comercio|econ[oó]mic/.test(
      haystack
    ) ||
    (num >= 1 && num <= 20 && !/prehistoria|egipto|mesopotamia|grecia|roma|hominiz/.test(haystack))
  ) {
    return {
      asignaturas: 'Geografía e Historia en 1.º y 3.º de ESO y Geografía en 2.º de Bachillerato',
      saberesYRecursos:
        'Su desarrollo aborda los saberes básicos referidos a la organización del espacio geográfico, la interacción medio físico-sociedad y la sostenibilidad territorial, empleando en el aula mapas temáticos, climogramas, datos estadísticos del INE y Nastat y herramientas digitales como los Sistemas de Información Geográfica (SITNA/IDENA) para impulsar las competencias específicas, la competencia digital y el compromiso cívico',
      ods: 'ODS 11, ODS 13 (Acción por el clima) y ODS 15 (Vida de ecosistemas terrestres)',
    };
  }

  if (/navarr|fuero|vascon|fueros|cortes de olite|comptos/.test(haystack)) {
    return {
      asignaturas: 'Geografía e Historia en 2.º, 3.º y 4.º de ESO e Historia de España en 2.º de Bachillerato',
      saberesYRecursos:
        'Su estudio articula los saberes básicos relativos a la trayectoria histórica y singularidad institucional de Navarra amparada por la LORAFNA (Ley Orgánica 13/1982), trabajados en el aula a través de fuentes documentales del Archivo Real y General de Navarra, mapas históricos y proyectos sobre patrimonio foral para consolidar las competencias específicas y los valores democráticos',
      ods: 'ODS 16 (Paz, justicia e instituciones sólidas) y ODS 11',
    };
  }

  if (
    /contempor[aá]ne|mundo actual|siglo xix|siglo xx|siglo xxi|revoluci[oó]n francesa|revoluci[oó]n industrial|imperialismo|guerra mundial|rusa|1917|1929|fascis|totalitar|guerra fr[ií]a|descoloniz|globalizaci[oó]n|isabel ii|sexenio|restauraci[oó]n|primo de rivera|rep[uú]blica|guerra civil|franquismo|transici[oó]n|constituci[oó]n|ilustraci[oó]n|independencia de los estados/.test(
      haystack
    ) ||
    num >= 37
  ) {
    return {
      asignaturas:
        'Geografía e Historia en 4.º de ESO, Historia del Mundo Contemporáneo en 1.º de Bachillerato e Historia de España en 2.º de Bachillerato',
      saberesYRecursos:
        'Su tratamiento curricular integra los saberes básicos sobre las transformaciones políticas, socioeconómicas y geopolíticas del mundo contemporáneo, mediante el comentario crítico de fuentes primarias, textos constitucionales, prensa histórica, estadísticas y cartografía temática en el aula para fortalecer las competencias específicas, el pensamiento histórico y la ciudadanía democrática',
      ods: 'ODS 10 (Reducción de las desigualdades) y ODS 16 (Paz, justicia e instituciones sólidas)',
    };
  }

  const esAntigua = /prehistoria|hominiz|mesopotamia|egipto|grecia|roma|antig[uü]edad|prerromanos|iberos|vascones/.test(
    haystack
  );
  const esMedieval = /medieval|feudal|islam|al-[aá]ndalus|reinos cristianos|reconquista|edad media|camino de santiago|monarqu[ií]as feudales/.test(
    haystack
  );

  return {
    asignaturas: esAntigua
      ? 'Geografía e Historia en 1.º y 2.º de ESO'
      : esMedieval
        ? 'Geografía e Historia en 2.º de ESO e Historia de España en 2.º de Bachillerato'
        : 'Geografía e Historia en 3.º de ESO e Historia de España en 2.º de Bachillerato',
    saberesYRecursos:
      'Su estudio desarrolla los saberes básicos sobre los procesos históricos, estructuras sociales e instituciones políticas del periodo, empleando en el aula ejes cronológicos, mapas históricos, análisis de fuentes primarias y recursos TIC para promover las competencias específicas, la empatía histórica y los valores cívicos',
    ods: 'ODS 4 (Educación de calidad) y ODS 16 (Paz, justicia e instituciones sólidas)',
  };
}

export function buildDefaultLegislativeIntroHtml(meta: {
  number?: string;
  title?: string;
  block?: string;
}): string {
  const spec = inferNavarraCurricularSpec(meta.number, meta.title, meta.block);
  return `<p>De acuerdo con la <strong>LOMLOE (Ley Orgánica 3/2020)</strong>, el <strong>Real Decreto 217/2022</strong> (ESO) y el <strong>Real Decreto 243/2022</strong> (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el <strong>Decreto Foral 67/2022</strong> y el <strong>Decreto Foral 68/2022</strong>, que establecen el currículo en la Educación Secundaria Obligatoria y en el Bachillerato, este tema contribuye al desarrollo de las asignaturas de ${spec.asignaturas}. ${spec.saberesYRecursos}, en estrecha conexión con los <strong>Objetivos de Desarrollo Sostenible (ODS)</strong>, especialmente el ${spec.ods}.</p>`;
}

export function ensureLegislativeIntro(
  introRaw: string,
  meta: { number?: string; title?: string; block?: string; hasBodyContent?: boolean }
): string {
  const current = (introRaw ?? '').trim();
  const plain = stripHtmlToPlainText(current).trim();
  if (!plain && !meta.hasBodyContent) {
    return introRaw;
  }
  if (hasCurricularIntro(current)) {
    return introRaw;
  }

  const legHtml = buildDefaultLegislativeIntroHtml(meta);
  if (!plain) {
    return legHtml;
  }

  const isHtml = /<(p|h[1-6]|div|ul|ol|li|br|blockquote|table)\b/i.test(current);
  if (isHtml) {
    return `${legHtml}${current}`;
  }
  const legPlain = stripHtmlToPlainText(legHtml).trim();
  return highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(legPlain)}</p><p>${escapeHtmlBasic(current)}</p>`);
}

const CURRICULAR_CONTINUATION_RE =
  /^(?:En todas ellas|Para ello|Si bien|Asimismo|De igual modo|En este sentido|A su vez|Con ello|De este modo|Igualmente|Por su parte,\s+(?:en\s+)?(?:ESO|Bachillerato|la asignatura))/i;

const TOPIC_TRANSITION_RE =
  /^(?:Por otra parte|En este tema|En el presente tema|A lo largo de este tema|Dentro de este marco|En este contexto|Desde este marco|Desde esta perspectiva|Partiendo de este encuadre|En concreto|Bajo esta premisa|As[ií],\s+(?:el|la|los|las)|El estudio de|La aproximaci[oó]n a|En primer lugar)/i;

const ABBREVIATIONS_RE =
  /(?:\b(?:art|arts|cap|p[aá]g|p[aá]gs|ej|etc|n[uú]m|coord|ed|vol|ss|cf|vid|dr|dra|sr|sra|[a-z])|\d+\.º?)$/i;

function splitSentencesSafely(text: string): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const sentences: string[] = [];
  let start = 0;
  const endPunctRegex = /[.!?]\s+(?=[A-ZÁÉÍÓÚÑ«"¿¡])/g;
  let match: RegExpExecArray | null;

  while ((match = endPunctRegex.exec(clean)) !== null) {
    const endIdx = match.index + 1;
    const beforePunct = clean.slice(start, match.index).trim();
    const lastToken = beforePunct.split(/\s+/).pop() ?? '';
    if (ABBREVIATIONS_RE.test(lastToken)) {
      continue;
    }
    sentences.push(clean.slice(start, endIdx).trim());
    start = match.index + match[0].length;
  }

  const tail = clean.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences;
}

function classifyAndSplitParagraph(plainText: string): {
  reusableParts: string[];
  specificParts: string[];
} {
  const sentences = splitSentencesSafely(plainText);
  if (sentences.length === 0) return { reusableParts: [], specificParts: [] };

  const reusable: string[] = [];
  const specific: string[] = [];
  let inCurricularRun = false;

  for (const sentence of sentences) {
    const hasStrongStart = CURRICULAR_START_RE.test(sentence);
    const hasCue = CURRICULAR_CUES_RE.test(sentence);
    const hasTopicTransition = TOPIC_TRANSITION_RE.test(sentence);

    if (hasStrongStart) {
      inCurricularRun = true;
      reusable.push(sentence);
      continue;
    }

    if (hasTopicTransition && !hasCue) {
      inCurricularRun = false;
      specific.push(sentence);
      continue;
    }

    if (hasCue && !hasTopicTransition) {
      inCurricularRun = true;
      reusable.push(sentence);
      continue;
    }

    if (
      inCurricularRun &&
      (CURRICULAR_CONTINUATION_RE.test(sentence) ||
        /\b(?:asignatura|asignaturas|ESO|Bachillerato|alumnado|curr[ií]culo|competencias)\b/i.test(
          sentence
        ))
    ) {
      reusable.push(sentence);
      continue;
    }

    inCurricularRun = false;
    specific.push(sentence);
  }

  return {
    reusableParts: reusable.length > 0 ? [reusable.join(' ')] : [],
    specificParts: specific.length > 0 ? [specific.join(' ')] : [],
  };
}

function escapeHtmlBasic(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const ARTIFACT_BROKEN_ICON_RE =
  /[\uE000-\uF8FF\uFFFD\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\u2190-\u21FF]|[\uD83C-\uDBFF][\uDC00-\uDFFF]/g;

const ARTIFACT_BULLET_LINE_RE =
  /^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))\s*(.+)$/;

const ARTIFACT_NUMBERED_LIST_RE = /^(\d{1,2}|[a-z])\)\s+(.+)$/i;

const ARTIFACT_STANDALONE_PAGE_NUM_RE =
  /^(?:(?:p[aá]g(?:ina)?\.?\s*)?\d{1,4}|[-–—]\s*\d{1,4}\s*[-–—])$/i;

const ARTIFACT_LEADING_BULLET_STRIP_RE =
  /^(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))+\s*/;

const OUTLINE_ITEM_START_RE = /^\d{1,2}(?:\.\d{1,2})*\.\s+[A-ZÁÉÍÓÚÑ]/;
const OUTLINE_TOP_LEVEL_RE = /^\d{1,2}\.\s+[A-ZÁÉÍÓÚÑ]/;
const OUTLINE_PRECEDING_GUARD_RE =
  /(?:tema|temas|art[ií]culo|art\.|apartado|cap[ií]tulo|cap\.|ep[ií]grafe|p[aá]g(?:ina)?s?\.?|n[uú]m\.?|nº|bloque|unidad|fase|etapa|siglo|a[ñn]o|ley|decreto|orden|real\s+decreto|rd|df|of)\s*$/i;

function splitInlineOutlineText(rawText: string): string[] | null {
  const norm = rawText.replace(/\s+/g, ' ').trim();
  if (!norm) return null;

  let leadIn = '';
  let rest = norm;
  const leadMatch = norm.match(
    /^(.*?(?:esquema|índice|guion|estructura|apartados|puntos)\s*:)\s+(1\.\s+[\s\S]+)$/i
  );
  if (leadMatch) {
    leadIn = leadMatch[1].trim();
    rest = leadMatch[2].trim();
  }

  const markerRe = /(?:^|\s)(\d{1,2}(?:\.\d{1,2})*\.)\s+(?=[A-ZÁÉÍÓÚÑ])/g;
  const markers: Array<{ startIndex: number; token: string }> = [];
  let match: RegExpExecArray | null;

  while ((match = markerRe.exec(rest)) !== null) {
    const token = match[1];
    const leadingWsLen = match[0].startsWith(' ') ? 1 : 0;
    const startIndex = match.index + leadingWsLen;
    const isSingleLevel = token.split('.').filter(Boolean).length === 1;
    if (isSingleLevel) {
      const topNum = Number.parseInt(token, 10);
      if (!Number.isFinite(topNum) || topNum < 1 || topNum > 25) continue;
      if (OUTLINE_PRECEDING_GUARD_RE.test(rest.slice(0, startIndex))) continue;
    }
    markers.push({ startIndex, token });
  }

  if (markers.length < 2) return null;

  const items: string[] = [];
  if (leadIn) items.push(leadIn);
  if (markers[0].startIndex > 0) {
    const prefix = rest.slice(0, markers[0].startIndex).trim();
    if (prefix) items.push(prefix);
  }
  for (let i = 0; i < markers.length; i += 1) {
    const endIdx = i + 1 < markers.length ? markers[i + 1].startIndex : rest.length;
    const slice = rest.slice(markers[i].startIndex, endIdx).trim();
    if (slice) items.push(slice);
  }

  return items.length >= 2 ? items : null;
}

function formatOutlineOrProseParagraphHtml(item: string, isOutlineSplit: boolean): string {
  if (isOutlineSplit && OUTLINE_TOP_LEVEL_RE.test(item) && item.length <= 140) {
    return `<p><strong>${escapeHtmlBasic(item)}</strong></p>`;
  }
  return `<p>${escapeHtmlBasic(item)}</p>`;
}

function appendOutlineOrProseToDom(
  wrapper: HTMLElement,
  doc: Document,
  item: string,
  isOutlineSplit: boolean
): void {
  const p = doc.createElement('p');
  if (isOutlineSplit && OUTLINE_TOP_LEVEL_RE.test(item) && item.length <= 140) {
    const strong = doc.createElement('strong');
    strong.textContent = item;
    p.appendChild(strong);
  } else {
    p.textContent = item;
  }
  wrapper.appendChild(p);
}

function stripBrokenIcons(text: string): string {
  return text.replace(ARTIFACT_BROKEN_ICON_RE, '').replace(/\u00A0/g, ' ');
}

function stripLeadingBulletFromHtmlSegment(htmlSegment: string): string {
  return htmlSegment.replace(
    /^(\s*(?:<(?:strong|b|em|i|u|span)[^>]*>\s*)*)(?:[•‣⁃∙▪▫■□◆◇●○❖➢➤➔►▸✓✔✗★☆\uE000-\uF8FF\uFFFD]|[-–—*](?=\s))+\s*/i,
    '$1'
  );
}

function decodeAndStripHtmlSegment(doc: Document, htmlSegment: string): string {
  const tmp = doc.createElement('div');
  tmp.innerHTML = htmlSegment;
  return stripBrokenIcons(tmp.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function stripBrokenIconsFromElementTree(el: HTMLElement): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }
  for (const node of textNodes) {
    const cleaned = stripBrokenIcons(node.textContent ?? '');
    if (cleaned !== node.textContent) {
      node.textContent = cleaned;
    }
  }
}

function stripLeadingBulletFromElement(el: HTMLElement): void {
  const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode() as Text | null;
  while (current) {
    const val = current.textContent ?? '';
    if (!val.trim()) {
      current = walker.nextNode() as Text | null;
      continue;
    }
    current.textContent = val.replace(ARTIFACT_LEADING_BULLET_STRIP_RE, '');
    break;
  }
}

const REFERENCE_NORMS_ORGS_DATES_RAW = [
  // c) Legislación, tratados, cumbres y acuerdos
  '(?:Real Decreto Legislativo|Real Decreto|Decreto Foral Legislativo|Decreto Foral|Orden Foral|Orden|Ley Orgánica|Ley Foral|Ley)\\s+\\d+(?:\\/\\d{2,4})?',
  '(?:RD|DF|OF|RDL|DFL)\\s+\\d+(?:\\/\\d{2,4})?',
  'Constitución(?:\\s+española)?(?:\\s+de\\s+\\d{4})?',
  'Fuero\\s+General(?:\\s+de\\s+Navarra)?|Amejoramiento\\s+del\\s+Fuero|Ley\\s+Paccionada(?:\\s+de\\s+\\d{4})?',
  '(?:Conferencia|Cumbre|Protocolo|Acuerdo|Tratado|Pacto|Carta|Convenio|Declaración|Agenda|Estrategia)\\s+(?:de|del|sobre|para)\\s+[A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9\\s]{2,34}(?:\\s*\\(\\d{4}\\)|\\s+de\\s+\\d{4})?',
  'COP\\d{1,2}(?:\\s*\\([^)]+\\))?',
  'Agenda\\s+2030|Red\\s+Natura\\s+2000',
  // d) Instituciones y organismos relevantes
  'LOMLOE|LOMCE|LOE|LOGSE|LORAFNA|DUA|ODS(?:\\s+\\d{1,2})?|Objetivos\\s+de\\s+Desarrollo\\s+Sostenible|UNESCO|ONU|PNUMA|IPCC|UICN|OCDE|FAO|OMS|OIT|OTAN|CEE|UE|Unión\\s+Europea|FMI|Banco\\s+Mundial|IGN|INE|IDENA|SITNA|CEDEX|AEMET',
  // b) Autores, geógrafos, historiadores, científicos o artistas con año o cronología
  '[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+(?:\\s+(?:de\\s+la|de|del|von|van|y)?\\s*[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+){0,3}\\s*\\((?:1\\d{3}|20\\d{2})(?:[-–]\\d{2,4})?\\)',
  // e) Hitos cronológicos, periodos históricos y fechas clave
  'Revolución\\s+Industrial(?:\\s*\\([^)]+\\))?|Revolución\\s+Francesa|Antiguo\\s+Régimen|Transición\\s+española|Guerra\\s+Fría',
  'Edad\\s+Media|Edad\\s+Moderna|Edad\\s+Contemporánea|Prehistoria|Paleolítico|Neolítico|Edad\\s+de\\s+los\\s+Metales|Romanización',
  'Renacimiento|Barroco|Ilustración|primavera\\s+de\\s+1968|Convenio\\s+de\\s+Vergara(?:\\s+\\d{4})?|Gamazada(?:\\s*\\([^)]+\\))?',
];

// a) Conceptos disciplinares y vocabulario técnico (solo 1.ª aparición por epígrafe, nunca palabras genéricas comunes)
const TECHNICAL_CONCEPTS_RAW = [
  'biocenosis|biotopo|eutrofización|feudalismo|desamortización|tectónica\\s+de\\s+placas',
  'orogenia\\s+alpina|orogenia\\s+herciniana|zócalo\\s+herciniano|penillanura|modelado\\s+kárstico|karst',
  'corriente\\s+en\\s+chorro|efecto\\s+Foehn|gota\\s+fría|climograma|bioclima|cliserie',
  'desertificación|huella\\s+ecológica|efecto\\s+invernadero|transición\\s+demográfica|litología',
  'posibilismo|determinismo|historicismo|materialismo\\s+histórico|mercantilismo|fisiocracia',
  'humanismo|nacionalismo|imperialismo|descolonización|terciarización|teledetección',
  'proyección\\s+cartográfica|huso\\s+horario|ecogeografía|biogeografía|geomorfología',
  'climatología|hidrografía|historiografía|románico|gótico|neoclasicismo|romanticismo',
  'realismo|impresionismo|postimpresionismo|vanguardias',
];

const ITALIC_TERMS_RAW = [
  // Términos en otros idiomas
  'oikos|smog|fit\\s+for\\s+55|logos|bios|graphein|jet\\s+stream|permafrost|horst|graben|hinterland|umland',
  'landeskunde|lebensraum|weltanschauung|genius\\s+loci|status\\s+quo|laissez-faire',
  'new\\s+deal|welfare\\s+state|belle\\s+époque|apartheid|perestroika|glasnost|realpolitik',
  'oikoumene|terra\\s+incognita|mare\\s+nostrum|in\\s+situ|ex\\s+situ|melting\\s+pot',
  'gentrification|slums|cbd|thalweg|hamada|erg|reg|poljé|dolina|uvala|drumlin|esker|fjord',
  'feedback|fin\\s+de\\s+siècle|anschluss|risorgimento',
  // Nombres científicos
  '(?:Homo|Australopithecus|Quercus|Fagus|Pinus|Abies|Olea|Castanea|Betula|Populus)\\s+[a-z]{3,18}',
  // Libros e informes célebres
  'Fundamentos\\s+de\\s+la\\s+Ecología|Informe\\s+Brundtland|Nuestro\\s+Futuro\\s+Común|Los\\s+límites\\s+del\\s+crecimiento|Primavera\\s+silenciosa|Silent\\s+Spring|El\\s+origen\\s+de\\s+las\\s+especies|Erdkunde|Antropogeografía|Principios\\s+de\\s+Geografía\\s+Humana|La\\s+riqueza\\s+de\\s+las\\s+naciones|El\\s+contrato\\s+social|El\\s+espíritu\\s+de\\s+las\\s+leyes|El\\s+capital',
];

const REFERENCE_TERM_REGEX = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9])(${REFERENCE_NORMS_ORGS_DATES_RAW.join('|')})(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9])`,
  'gi'
);

const TECHNICAL_CONCEPT_REGEX = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9])(${TECHNICAL_CONCEPTS_RAW.join('|')})(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9])`,
  'gi'
);

const ALLOWED_EXISTING_BOLD_RE = new RegExp(
  `(?:^\\d{1,2}(?:\\.\\d{1,2})*\\.\\s+|${REFERENCE_NORMS_ORGS_DATES_RAW.join('|')}|${TECHNICAL_CONCEPTS_RAW.join('|')})`,
  'i'
);

const ITALIC_TERM_REGEX = new RegExp(
  `(?<![A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9])(${ITALIC_TERMS_RAW.join('|')})(?![A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9])`,
  'gi'
);

function countWordsSimple(text: string): number {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean ? clean.split(' ').length : 0;
}

function boldBibliographyAuthorInListItem(li: HTMLElement, doc: Document): boolean {
  const plain = (li.textContent ?? '').replace(/\s+/g, ' ').trim();
  // Patrón bibliográfico: Apellidos, Iniciales / Institución (Año). Título...
  const bibMatch = plain.match(
    /^([A-ZÁÉÍÓÚÑ][^(]{2,150}?\((?:1\d{3}|20\d{2})\)\.)\s+(.+)$/
  );
  if (!bibMatch) return false;

  const firstEl = li.firstElementChild;
  if (
    firstEl &&
    ['STRONG', 'B'].includes(firstEl.tagName.toUpperCase()) &&
    (firstEl.textContent ?? '').trim() === bibMatch[1].trim()
  ) {
    return true;
  }

  const authorPart = bibMatch[1].trim();
  const restPart = bibMatch[2].trim();

  while (li.firstChild) {
    li.removeChild(li.firstChild);
  }

  const strong = doc.createElement('strong');
  strong.textContent = authorPart;
  li.appendChild(strong);
  li.appendChild(doc.createTextNode(' '));

  const titlePubMatch = restPart.match(/^([^.]{4,180}\.)\s+([A-ZÁÉÍÓÚÑ].*:.+)$/);
  if (titlePubMatch) {
    const em = doc.createElement('em');
    em.textContent = titlePubMatch[1].trim();
    li.appendChild(em);
    li.appendChild(doc.createTextNode(` ${titlePubMatch[2].trim()}`));
  } else {
    li.appendChild(doc.createTextNode(restPart));
  }
  return true;
}

// f) Cabezas de lista en enumeraciones con viñetas (ej. * **Contaminación de la atmósfera:** ...)
function boldLeadTermInListItem(li: HTMLElement, doc: Document): void {
  const firstMeaningful = Array.from(li.childNodes).find(
    (n) => n.nodeType !== Node.TEXT_NODE || (n.textContent ?? '').trim().length > 0
  );
  if (!firstMeaningful) return;
  if (
    firstMeaningful.nodeType === Node.ELEMENT_NODE &&
    ['STRONG', 'B'].includes((firstMeaningful as HTMLElement).tagName.toUpperCase())
  ) {
    return;
  }
  if (firstMeaningful.nodeType !== Node.TEXT_NODE) return;

  const text = firstMeaningful.textContent ?? '';
  let depth = 0;
  let colonIdx = -1;
  for (let i = 0; i < text.length && i <= 48; i += 1) {
    const ch = text[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if ((ch === ')' || ch === ']') && depth > 0) depth -= 1;
    else if (ch === ':' && depth === 0 && i >= 3) {
      colonIdx = i;
      break;
    }
  }

  if (colonIdx > 0) {
    const lead = text.slice(0, colonIdx + 1);
    const wordCount = lead.trim().split(/\s+/).length;
    const rest = text.slice(colonIdx + 1);
    if (
      wordCount <= 5 &&
      !/^(?:por ejemplo|es decir|en resumen|en concreto|por su parte|en primer lugar|en segundo lugar|asimismo|además|nota)\s*:$/i.test(
        lead.trim()
      )
    ) {
      const frag = doc.createDocumentFragment();
      const strong = doc.createElement('strong');
      strong.textContent = lead;
      frag.appendChild(strong);
      if (rest) frag.appendChild(doc.createTextNode(rest));
      li.replaceChild(frag, firstMeaningful);
    }
  }
}

function stripNonReferenceBoldInBlock(
  blockEl: HTMLElement,
  seenConceptsInSection: Set<string>
): void {
  const isLi = blockEl.tagName.toUpperCase() === 'LI';
  const boldNodes = Array.from(blockEl.querySelectorAll('strong, b')) as HTMLElement[];
  for (const node of boldNodes) {
    const txt = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!txt) {
      node.remove();
      continue;
    }
    const wordCount = countWordsSimple(txt);
    const isBibAuthorLead =
      /\((?:1\d{3}|20\d{2})\)\.?$/.test(txt) && /^[A-ZÁÉÍÓÚÑ]/.test(txt);
    const isOutlineTop = /^\d{1,2}(?:\.\d{1,2})*\.\s+/.test(txt);
    const isListHead = isLi && txt.endsWith(':') && wordCount <= 5;

    // Prohibido oraciones completas o explicaciones largas en negrita
    const exceedsLength = !isBibAuthorLead && !isOutlineTop && wordCount > 7;
    const isAllowedCategory =
      isBibAuthorLead || isOutlineTop || isListHead || ALLOWED_EXISTING_BOLD_RE.test(txt);

    // Si es un concepto técnico (a), permitir solo su primera aparición en el epígrafe
    let duplicateTechConcept = false;
    if (!isBibAuthorLead && !isOutlineTop && !isListHead && !REFERENCE_TERM_REGEX.test(txt)) {
      REFERENCE_TERM_REGEX.lastIndex = 0;
      TECHNICAL_CONCEPT_REGEX.lastIndex = 0;
      if (TECHNICAL_CONCEPT_REGEX.test(txt)) {
        const key = txt.toLowerCase();
        if (seenConceptsInSection.has(key)) {
          duplicateTechConcept = true;
        } else {
          seenConceptsInSection.add(key);
        }
      }
      TECHNICAL_CONCEPT_REGEX.lastIndex = 0;
    }
    REFERENCE_TERM_REGEX.lastIndex = 0;

    if (!exceedsLength && isAllowedCategory && !duplicateTechConcept) {
      continue;
    }

    const parent = node.parentNode;
    if (!parent) continue;
    while (node.firstChild) {
      parent.insertBefore(node.firstChild, node);
    }
    parent.removeChild(node);
  }
  blockEl.normalize();
}

function applyPatternWrappingInBlock(
  blockEl: HTMLElement,
  doc: Document,
  regex: RegExp,
  tagName: 'strong' | 'em',
  excludedSelector: string,
  maxCount: number,
  sharedSeen?: Set<string>,
  enforceBoldDensityCap = false
): void {
  const seen = sharedSeen ?? new Set<string>();
  let addedCount = 0;

  if (!sharedSeen) {
    blockEl.querySelectorAll(tagName === 'strong' ? 'strong, b' : 'em, i').forEach((existing) => {
      const t = (existing.textContent ?? '').trim().toLowerCase();
      if (t) seen.add(t);
    });
  }

  const blockTotalWords = countWordsSimple(blockEl.textContent ?? '');
  const maxBoldWords = Math.max(3, Math.floor(blockTotalWords * 0.14));
  let currentBoldWords = 0;
  if (enforceBoldDensityCap && tagName === 'strong') {
    blockEl.querySelectorAll('strong, b').forEach((existing) => {
      currentBoldWords += countWordsSimple(existing.textContent ?? '');
    });
  }

  const walker = doc.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let node = walker.nextNode();
  while (node) {
    const parentEl = node.parentElement;
    if (parentEl && !parentEl.closest(excludedSelector)) {
      textNodes.push(node as Text);
    }
    node = walker.nextNode();
  }

  for (const textNode of textNodes) {
    if (addedCount >= maxCount) break;
    const rawText = textNode.textContent ?? '';
    if (!rawText.trim()) continue;

    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    let lastIndex = 0;
    let changed = false;
    const frag = doc.createDocumentFragment();

    while ((match = regex.exec(rawText)) !== null) {
      if (addedCount >= maxCount) break;
      const matchedText = match[0];
      const normKey = matchedText.replace(/\s+/g, ' ').trim().toLowerCase();
      if (seen.has(normKey)) {
        continue;
      }
      const matchWords = countWordsSimple(matchedText);
      if (enforceBoldDensityCap && tagName === 'strong' && currentBoldWords + matchWords > maxBoldWords) {
        continue;
      }

      seen.add(normKey);
      addedCount += 1;
      currentBoldWords += matchWords;
      changed = true;

      if (match.index > lastIndex) {
        frag.appendChild(doc.createTextNode(rawText.slice(lastIndex, match.index)));
      }
      const wrappedEl = doc.createElement(tagName);
      wrappedEl.textContent = matchedText;
      frag.appendChild(wrappedEl);
      lastIndex = match.index + matchedText.length;
    }

    if (changed) {
      if (lastIndex < rawText.length) {
        frag.appendChild(doc.createTextNode(rawText.slice(lastIndex)));
      }
      textNode.parentNode?.replaceChild(frag, textNode);
    }
  }
}

function highlightTermsInBlockElement(
  blockEl: HTMLElement,
  doc: Document,
  seenConceptsInSection: Set<string>
): void {
  // 1. Cursiva primero (términos en otros idiomas, nombres científicos, títulos de libros/informes)
  applyPatternWrappingInBlock(blockEl, doc, ITALIC_TERM_REGEX, 'em', 'em, i, h1, h2, h3, h4, th', 6);
  // 2. Negrita para referencias, normativa, autores+año, organismos y periodos/hitos clave (con tope de densidad <=14%)
  applyPatternWrappingInBlock(
    blockEl,
    doc,
    REFERENCE_TERM_REGEX,
    'strong',
    'strong, b, em, i, h1, h2, h3, h4, th',
    5,
    undefined,
    true
  );
  // 3. Negrita para conceptos disciplinares técnicos (solo 1.ª aparición en el epígrafe, con tope de densidad <=14%)
  applyPatternWrappingInBlock(
    blockEl,
    doc,
    TECHNICAL_CONCEPT_REGEX,
    'strong',
    'strong, b, em, i, h1, h2, h3, h4, th',
    3,
    seenConceptsInSection,
    true
  );
}

export function highlightImportantTermsInHtml(html: string): string {
  if (typeof html !== 'string' || !html.trim()) return html;
  if (typeof DOMParser === 'undefined') return html;

  const isHtml = /<\/?(p|div|br|b|strong|i|em|u|h[1-6]|ul|ol|li|span|blockquote|table|thead|tbody|tr|th|td)\b/i.test(
    html
  );
  const wrapped = isHtml ? `<div>${html}</div>` : `<div><p>${escapeHtmlBasic(html.trim())}</p></div>`;

  const doc = new DOMParser().parseFromString(wrapped, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return html;

  let seenConceptsInSection = new Set<string>();

  const processBlock = (el: HTMLElement) => {
    stripNonReferenceBoldInBlock(el, seenConceptsInSection);
    if (el.tagName.toUpperCase() === 'LI') {
      const isBib = boldBibliographyAuthorInListItem(el, doc);
      if (!isBib) {
        boldLeadTermInListItem(el, doc);
      }
    }
    highlightTermsInBlockElement(el, doc, seenConceptsInSection);
  };

  Array.from(root.children).forEach((child) => {
    const el = child as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === 'H3') {
      // Reiniciar seguimiento de 1.ª aparición de conceptos técnicos en cada epígrafe principal
      seenConceptsInSection = new Set<string>();
      return;
    }
    if (tag === 'P') {
      processBlock(el);
    } else if (tag === 'UL' || tag === 'OL' || tag === 'BLOCKQUOTE') {
      el.querySelectorAll('p, li').forEach((sub) => processBlock(sub as HTMLElement));
    }
  });

  if (!isHtml) {
    const hasMarkup = Boolean(root.querySelector('strong, b, em, i'));
    return hasMarkup ? root.innerHTML : html;
  }

  return root.innerHTML;
}

const CHRONO_MILESTONE_CUE_RE =
  /\b(?:Conferencia|Cumbre|Protocolo|Acuerdo|Tratado|Pacto|Carta|Convenio|Declaración|Informe|Agenda|Real\s+Decreto|Decreto\s+Foral|Orden\s+Foral|Ley\s+Orgánica|Ley\s+Foral|Ley|Constitución|Revolución|Plan)\b/i;

function truncateConciseCell(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim().replace(/^[,\-–—:;.]+\s*/, '');
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).replace(/\s+\S*$/, '').trim()}…`;
}

function buildChronologicalRowsFromSection(sectionNodes: HTMLElement[]): Array<{
  year: string;
  milestone: string;
  agreement: string;
}> {
  const rows: Array<{ year: string; milestone: string; agreement: string }> = [];
  const seenKeys = new Set<string>();

  for (const node of sectionNodes) {
    const tag = node.tagName.toUpperCase();
    const candidates: string[] = [];
    if (tag === 'P') {
      candidates.push(...splitSentencesSafely(node.textContent ?? ''));
    } else if (tag === 'UL' || tag === 'OL') {
      node.querySelectorAll('li').forEach((li) => {
        const t = (li.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (t) candidates.push(t);
      });
    }

    for (const sentence of candidates) {
      if (!CHRONO_MILESTONE_CUE_RE.test(sentence)) continue;
      const yearMatch = sentence.match(/\b(1[5-9]\d{2}|20[0-2]\d)\b/);
      if (!yearMatch) continue;
      const year = yearMatch[1];

      const milestoneMatch = sentence.match(
        /\b((?:Conferencia|Cumbre|Protocolo|Acuerdo|Tratado|Pacto|Carta|Convenio|Declaración|Informe|Agenda|Real\s+Decreto|Decreto\s+Foral|Orden\s+Foral|Ley\s+Orgánica|Ley\s+Foral|Ley|Constitución|Revolución|Plan)(?:\s+(?:de|del|sobre|para|Internacional|Mundial|Europeo|Europea|Marco))?(?:\s+[A-ZÁÉÍÓÚÑ0-9/][A-Za-zÁÉÍÓÚÜÑáéíóúüñ0-9/\-]*){0,4})/
      );
      const milestone = truncateConciseCell(milestoneMatch?.[1] ?? 'Hito / Norma', 52);
      const key = `${year}|${milestone.toLowerCase()}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);

      let agreement = sentence
        .replace(milestoneMatch?.[1] ?? '', '')
        .replace(new RegExp(`\\(?${year}\\)?`, 'g'), '')
        .replace(/^(?:En|El|La|Tras|Durante|Con|Mediante|Según)\s+(?:el\s+|la\s+)?/i, '')
        .trim();
      if (!agreement || agreement.length < 12) {
        agreement = sentence;
      }
      rows.push({
        year,
        milestone,
        agreement: truncateConciseCell(agreement, 95),
      });
      if (rows.length >= 8) return rows;
    }
  }

  return rows;
}

function applyStructuralMaquetacion(wrapper: HTMLElement, doc: Document): void {
  // 1. Convert long prose <p> with colon + >=3 semicolon enumerations into <p> + <ul><li>
  const initialNodes = Array.from(wrapper.children) as HTMLElement[];
  for (const child of initialNodes) {
    if (child.tagName.toUpperCase() !== 'P') continue;
    const plain = (child.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (plain.length < 160 || plain.includes('(') && !plain.includes('):')) continue;
    const colonMatch = plain.match(/^([^:]{15,150}:)\s+(.+)$/);
    if (!colonMatch) continue;
    const [, leadIn, rest] = colonMatch;
    if (/^(?:1|2|3)\./.test(leadIn)) continue;
    // Split on top-level semicolons outside parentheses
    const segments: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < rest.length; i += 1) {
      const ch = rest[i];
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      else if (ch === ';' && depth === 0) {
        segments.push(rest.slice(start, i).trim());
        start = i + 1;
      }
    }
    const tailSeg = rest.slice(start).trim();
    if (tailSeg) segments.push(tailSeg);

    if (
      segments.length >= 3 &&
      segments.length <= 8 &&
      segments.every((s) => s.length >= 12 && s.length <= 220)
    ) {
      const leadP = doc.createElement('p');
      leadP.textContent = leadIn;
      const ul = doc.createElement('ul');
      segments.forEach((seg, idx) => {
        let cleanItem = seg.replace(/^(?:y|e)\s+/i, '').trim();
        if (idx === segments.length - 1) cleanItem = cleanItem.replace(/\.$/, '');
        cleanItem = cleanItem.charAt(0).toUpperCase() + cleanItem.slice(1);
        const li = doc.createElement('li');
        li.textContent = cleanItem;
        ul.appendChild(li);
      });
      wrapper.insertBefore(leadP, child);
      wrapper.insertBefore(ul, child);
      child.remove();
    }
  }

  // 2. Wrap only standalone author quotes in «...» into <blockquote> (never wrap numbered topic outlines)
  const nodesAfterEnum = Array.from(wrapper.children) as HTMLElement[];
  for (let i = 0; i < nodesAfterEnum.length; i += 1) {
    const el = nodesAfterEnum[i];
    if (!el.parentNode || el.tagName.toUpperCase() !== 'P') continue;
    const plain = (el.textContent ?? '').replace(/\s+/g, ' ').trim();

    if (/^«[^»]{20,320}»(?:\s*\([^)]{2,60}\))?\.?$/.test(plain)) {
      const bq = doc.createElement('blockquote');
      wrapper.insertBefore(bq, el);
      bq.appendChild(el);
    }
  }

  // 3. Append concise chronological summary table at the end of sections with >= 3 dated milestones
  const allChildren = Array.from(wrapper.children) as HTMLElement[];
  const sections: Array<{ anchorAfter: HTMLElement | null; nodes: HTMLElement[] }> = [];
  let currentNodes: HTMLElement[] = [];

  for (const child of allChildren) {
    if (child.tagName.toUpperCase() === 'H3') {
      if (currentNodes.length > 0) {
        sections.push({ anchorAfter: child, nodes: currentNodes });
      }
      currentNodes = [];
    } else {
      currentNodes.push(child);
    }
  }
  if (currentNodes.length > 0) {
    sections.push({ anchorAfter: null, nodes: currentNodes });
  }

  for (const sec of sections) {
    const hasExistingTable = sec.nodes.some((n) => n.tagName.toUpperCase() === 'TABLE');
    if (hasExistingTable) continue;
    const rows = buildChronologicalRowsFromSection(sec.nodes);
    const distinctYears = new Set(rows.map((r) => r.year));
    if (rows.length >= 3 && distinctYears.size >= 3) {
      const table = doc.createElement('table');
      table.setAttribute('data-chrono-summary', '1');
      const thead = doc.createElement('thead');
      const headTr = doc.createElement('tr');
      ['Año', 'Hito / Norma', 'Aspecto clave'].forEach((col) => {
        const th = doc.createElement('th');
        th.textContent = col;
        headTr.appendChild(th);
      });
      thead.appendChild(headTr);
      table.appendChild(thead);

      const tbody = doc.createElement('tbody');
      rows.forEach((row) => {
        const tr = doc.createElement('tr');
        [row.year, row.milestone, row.agreement].forEach((val) => {
          const td = doc.createElement('td');
          td.textContent = val;
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);

      if (sec.anchorAfter) {
        wrapper.insertBefore(table, sec.anchorAfter);
      } else {
        wrapper.appendChild(table);
      }
    }
  }

  // 4. Remove "y Webgrafía" / "/ Webgrafía" from bibliography heading if no web links exist
  const hasWebLinks = /(?:https?:\/\/|www\.)\S+/i.test(wrapper.textContent ?? '');
  if (!hasWebLinks) {
    wrapper.querySelectorAll('h3, h4').forEach((h) => {
      const txt = (h.textContent ?? '').trim();
      if (/bibliograf[ií]a\s*(?:y|\/|-|–)\s*webgraf[ií]a/i.test(txt)) {
        h.textContent = txt.replace(/\s*(?:y|\/|-|–)\s*webgraf[ií]a\b/gi, '').trim();
      }
    });
  }
}

const DEROGATED_LAW_OR_DATA_CUE_RE =
  /\b(?:Real\s+Decreto|R\.?D\.?)\s*(?:1105\/2014|126\/2014|1631\/2006|1467\/2007|Legislativo\s+2\/2008)\b|\b(?:Decreto\s+Foral|D\.?F\.?)\s*(?:24\/2015|25\/2015)\b|\bOrden\s+ECD\/65\/2015\b|\bLOMCE\b|\bLey\s+Org[aá]nica\s+(?:8\/2013|2\/2006)\b|\bLOE\b|\bLey\s+(?:4\/1989|10\/1998|22\/2011|8\/2007|16\/1985)\b|\b(?:IPCC|Quinto\s+Informe|AR5|Acuerdo\s+de\s+Par[ií]s|Protocolo\s+de\s+Kioto)\b/i;

function unwrapBoldForSurgicalEdit(el: HTMLElement): void {
  el.querySelectorAll('strong, b, span').forEach((node) => {
    const parent = node.parentNode;
    if (!parent) return;
    while (node.firstChild) {
      parent.insertBefore(node.firstChild, node);
    }
    parent.removeChild(node);
  });
  el.normalize();
}

function applySurgicalTextReplacements(
  plain: string,
  state: { hasOdsLink: boolean; hasClimate2026Addendum: boolean }
): { updated: string; changed: boolean } {
  let text = plain;

  const hasOutdatedEduLaw =
    /\b(?:Real\s+Decreto|R\.?D\.?)\s*(?:1105\/2014|126\/2014|1631\/2006|1467\/2007)\b|\b(?:Decreto\s+Foral|D\.?F\.?)\s*(?:24\/2015|25\/2015)\b|\bOrden\s+ECD\/65\/2015\b|\bLOMCE\b|\bLey\s+Org[aá]nica\s+(?:8\/2013|2\/2006)\b|\bLOE\b/i.test(
      text
    );
  const hasOutdatedSectoralLaw =
    /\b(?:Ley\s+(?:4\/1989|10\/1998|22\/2011|8\/2007|16\/1985)|Real\s+Decreto\s+Legislativo\s+2\/2008)\b/i.test(
      text
    );
  const hasPre2020ClimateRef =
    /(?:\bIPCC\b.*?\b(?:2007|2013|2014|AR5|Quinto\s+Informe)\b|\b(?:2007|2013|2014|AR5|Quinto\s+Informe)\b.*?\bIPCC\b|\bAcuerdo\s+de\s+Par[ií]s\b|\bCOP21\b)/i.test(
      text
    );

  if (!hasOutdatedEduLaw && !hasOutdatedSectoralLaw && !hasPre2020ClimateRef) {
    return { updated: plain, changed: false };
  }

  // 1. LOMCE -> LOMLOE (salvo mención explícita de derogación histórica)
  if (!/derogad[ao]s?\s+(?:ley(?:es)?\s+)?(?:como\s+)?LOMCE|sustituy[eó]\s+a\s+la\s+LOMCE/i.test(text)) {
    text = text.replace(
      /(?:\bla\s+)?(?:LOMCE\s*\(\s*Ley\s+Org[aá]nica\s+8\/2013[^)]*\)|Ley\s+Org[aá]nica\s+8\/2013(?:\s*,\s*de\s+9\s+de\s+diciembre[^,.;)]*)?(?:\s*\(\s*LOMCE\s*\))?|\bLOMCE\b)/gi,
      'la LOMLOE (Ley Orgánica 3/2020)'
    );
  }

  // 2. RD 1105/2014 -> RD 217/2022 + RD 243/2022 + DF 67/2022 + DF 68/2022
  if (/(?:Real\s+Decreto|R\.?D\.?)\s*1105\/2014/i.test(text)) {
    const hasLomloeAlready = /\bLOMLOE\b|3\/2020/i.test(text);
    const replacement = hasLomloeAlready
      ? 'el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022'
      : 'la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022';

    text = text.replace(
      /(?:\bel\s+)?(?:Real\s+Decreto|R\.?D\.?)\s*1105\/2014(?:\s*,\s*de\s+26\s+de\s+diciembre[^,.;)]*)?/gi,
      replacement
    );
    text = text
      .replace(/(Decreto Foral 68\/2022),\s+que establece\b/gi, '$1, que establecen')
      .replace(
        /(Decreto Foral 68\/2022),\s+por el que se establece\b/gi,
        '$1, por los que se establecen'
      );
  }

  // 3. Otros decretos y órdenes educativas derogadas
  text = text
    .replace(/\b(?:Decreto\s+Foral|D\.?F\.?)\s*24\/2015\b/gi, 'Decreto Foral 67/2022')
    .replace(/\b(?:Decreto\s+Foral|D\.?F\.?)\s*25\/2015\b/gi, 'Decreto Foral 68/2022')
    .replace(/\b(?:Real\s+Decreto|R\.?D\.?)\s*1631\/2006\b/gi, 'Real Decreto 217/2022')
    .replace(/\b(?:Real\s+Decreto|R\.?D\.?)\s*1467\/2007\b/gi, 'Real Decreto 243/2022')
    .replace(/\b(?:Real\s+Decreto|R\.?D\.?)\s*126\/2014\b/gi, 'Real Decreto 157/2022')
    .replace(
      /\bOrden\s+ECD\/65\/2015\b/gi,
      'Orden Foral 64/2022 y los anexos competenciales de los Reales Decretos 217/2022 y 243/2022'
    );

  // 4. LOE aislada -> LOMLOE (cuando no aparece ya LOMLOE / 3/2020)
  if (!/\bLOMLOE\b|3\/2020/i.test(text)) {
    text = text.replace(
      /(?:\bla\s+)?(?:Ley\s+Org[aá]nica\s+2\/2006(?:\s*,\s*de\s+3\s+de\s+mayo[^,.;)]*)?(?:\s*\(\s*LOE\s*\))?|\bLOE\b)/g,
      'la LOMLOE (Ley Orgánica 3/2020)'
    );
  }

  // Limpieza gramatical de artículos duplicados tras sustitución
  text = text
    .replace(/\b(de|con|a|en|según|bajo)\s+la\s+la\b/gi, '$1 la')
    .replace(/\b(de|con|a|en|según|bajo)\s+el\s+el\b/gi, '$1 el')
    .replace(/\b(de)\s+el\s+(Real Decreto|Decreto Foral)\b/gi, 'del $2')
    .replace(/\bla\s+la\b/gi, 'la')
    .replace(/\bel\s+la\s+LOMLOE\b/gi, 'la LOMLOE');

  // 5. Vincular brevemente con saberes básicos, competencias específicas y ODS cuando no figure
  if (
    hasOutdatedEduLaw &&
    !state.hasOdsLink &&
    /(?:LOMLOE|217\/2022|243\/2022|67\/2022|68\/2022)/i.test(text) &&
    !/\bODS\b|Objetivos\s+de\s+Desarrollo\s+Sostenible/i.test(text)
  ) {
    const endsPunct = /[.!?]$/.test(text.trim());
    text = `${text.trim()}${endsPunct ? '' : '.'} Este encuadre normativo se vincula con los saberes básicos, las competencias específicas y los Objetivos de Desarrollo Sostenible (ODS).`;
    state.hasOdsLink = true;
  }

  // 6. Leyes sectoriales derogadas o a completar con normativa foral vigente en 2026
  if (hasOutdatedSectoralLaw) {
    text = text
      .replace(
        /\bLey\s+4\/1989(?:\s*,\s*de\s+27\s+de\s+marzo)?(?:\s*,?\s*de\s+Conservaci[oó]n\s+de\s+los\s+Espacios\s+Naturales[^,.;)]*)?/gi,
        'Ley 42/2007, del Patrimonio Natural y de la Biodiversidad (actualizada junto con la Ley 7/2021 y la Ley Foral 4/2022 de Cambio Climático de Navarra)'
      )
      .replace(
        /\bLey\s+(?:10\/1998|22\/2011)(?:\s*,\s*de\s+\d+\s+de\s+[a-záéíóú]+)?/gi,
        'Ley 7/2022, de residuos y suelos contaminados para una economía circular'
      )
      .replace(
        /\bReal\s+Decreto\s+Legislativo\s+2\/2008\b/gi,
        'Real Decreto Legislativo 7/2015 (Texto Refundido de la Ley de Suelo y Rehabilitación Urbana) y el Decreto Foral Legislativo 1/2017 de Navarra'
      );

    if (/\bLey\s+16\/1985\b/i.test(text) && !/14\/2005/i.test(text)) {
      text = text.replace(
        /\bLey\s+16\/1985(?:\s*,\s*de\s+25\s+de\s+junio)?(?:\s*,?\s*del\s+Patrimonio\s+Hist[oó]rico\s+Espa[ñn]ol)?/gi,
        'Ley 16/1985, del Patrimonio Histórico Español (complementada en Navarra por la Ley Foral 14/2005 del Patrimonio Cultural)'
      );
    }
  }

  // 7. Inciso breve de actualización climática (2021–2026) cuando aparezcan hitos pre-2020 sin AR6/COP28-30
  if (
    hasPre2020ClimateRef &&
    !state.hasClimate2026Addendum &&
    !/\b(?:AR6|COP28|COP29|COP30|2023|2024|2025|2026)\b/i.test(text)
  ) {
    const endsPunct = /[.!?]$/.test(text.trim());
    text = `${text.trim()}${endsPunct ? '' : '.'} Más recientemente, el Sexto Informe de Evaluación (AR6, 2021–2023) del IPCC y las cumbres climáticas hasta la COP28 (Dubái, 2023), la COP29 (Bakú, 2024) y la COP30 (Belém, 2025) actualizan la hoja de ruta climática hasta 2026.`;
    state.hasClimate2026Addendum = true;
  }

  return { updated: text, changed: text !== plain };
}

function applySurgicalReferenceUpdates(wrapper: HTMLElement, doc: Document): void {
  const fullPlain = wrapper.textContent ?? '';
  const state = {
    hasOdsLink: /\bODS\b|Objetivos\s+de\s+Desarrollo\s+Sostenible/i.test(fullPlain),
    hasClimate2026Addendum: /\b(?:AR6|COP28|COP29|COP30|2025|2026)\b/i.test(fullPlain),
  };

  // 1. Actualización quirúrgica de leyes educativas, sectoriales y cronologías en <p> y <li>
  wrapper.querySelectorAll('p, li').forEach((node) => {
    const el = node as HTMLElement;
    const plain = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!plain || !DEROGATED_LAW_OR_DATA_CUE_RE.test(plain)) return;

    unwrapBoldForSurgicalEdit(el);
    const unwrappedPlain = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const { updated, changed } = applySurgicalTextReplacements(unwrappedPlain, state);
    if (changed) {
      el.textContent = updated;
    }
  });

  // 2. Enriquecimiento bibliográfico (2019–2026) si existe sección de Bibliografía sin obras recientes
  const children = Array.from(wrapper.children) as HTMLElement[];
  for (let i = 0; i < children.length; i += 1) {
    const h = children[i];
    const hTag = h.tagName.toUpperCase();
    if (hTag !== 'H3' && hTag !== 'H4') continue;
    const hText = (h.textContent ?? '').trim();
    if (!/^bibliograf[ií]a\b/i.test(hText)) continue;

    const bibSectionNodes: HTMLElement[] = [];
    for (let j = i + 1; j < children.length; j += 1) {
      const next = children[j];
      if (next.tagName.toUpperCase() === 'H3') break;
      bibSectionNodes.push(next);
    }

    const bibText = bibSectionNodes.map((n) => n.textContent ?? '').join(' ');
    if (/\b20(?:19|2[0-6])\b/.test(bibText)) continue;

    const isGeoContext =
      /\b(?:geograf[ií]a|clim|relieve|hidrograf|poblaci[oó]n|urbano|rural|paisaje|ecosistema|biosfera|cartograf|territorio|espacio geogr[aá]fico)\b/i.test(
        fullPlain
      );

    const recentRefs = isGeoContext
      ? [
          {
            author: 'Instituto Geográfico Nacional (IGN) (2022).',
            title: 'Atlas Nacional de España. Territorio, medio físico y sociedad.',
            pub: 'Madrid: Ministerio de Transportes, Movilidad y Agenda Urbana.',
          },
          {
            author: 'IPCC (2023).',
            title: 'Cambio climático 2023: Informe de síntesis (AR6).',
            pub: 'Ginebra: Grupo Intergubernamental de Expertos sobre el Cambio Climático.',
          },
          {
            author: 'Gobierno de Navarra (2022).',
            title: 'Orientaciones curriculares y Decreto Foral 67/2022 y 68/2022 para Geografía e Historia.',
            pub: 'Pamplona: Departamento de Educación.',
          },
        ]
      : [
          {
            author: 'Ministerio de Educación y Formación Profesional (2022).',
            title: 'Currículo y situaciones de aprendizaje en Geografía e Historia (LOMLOE).',
            pub: 'Madrid: Secretaría General Técnica.',
          },
          {
            author: 'UNESCO (2021).',
            title: 'Reimaginar juntos nuestros futuros: un nuevo contrato social para la educación.',
            pub: 'París: Ediciones UNESCO.',
          },
          {
            author: 'Gobierno de Navarra (2022).',
            title: 'Orientaciones curriculares y Decreto Foral 67/2022 y 68/2022 para Geografía e Historia.',
            pub: 'Pamplona: Departamento de Educación.',
          },
        ];

    const lastUl = [...bibSectionNodes].reverse().find((n) => n.tagName.toUpperCase() === 'UL');
    const targetUl = lastUl ?? doc.createElement('ul');
    recentRefs.forEach((ref) => {
      const li = doc.createElement('li');
      const strong = doc.createElement('strong');
      strong.textContent = ref.author;
      li.appendChild(strong);
      li.appendChild(doc.createTextNode(' '));
      const em = doc.createElement('em');
      em.textContent = ref.title;
      li.appendChild(em);
      li.appendChild(doc.createTextNode(` ${ref.pub}`));
      targetUl.appendChild(li);
    });

    if (!lastUl) {
      const anchor = bibSectionNodes.length > 0 ? bibSectionNodes[bibSectionNodes.length - 1] : h;
      anchor.parentNode?.insertBefore(targetUl, anchor.nextSibling);
    }
  }
}

function shouldContinuePreviousBlock(prevTextRaw: string, nextTextRaw: string): boolean {
  const prev = prevTextRaw.replace(/\s+/g, ' ').trim();
  const next = nextTextRaw.replace(/\s+/g, ' ').trim();
  if (!prev || !next) return false;

  if (
    ARTIFACT_BULLET_LINE_RE.test(next) ||
    ARTIFACT_NUMBERED_LIST_RE.test(next) ||
    OUTLINE_ITEM_START_RE.test(next) ||
    ARTIFACT_STANDALONE_PAGE_NUM_RE.test(next) ||
    /^«/.test(next)
  ) {
    return false;
  }

  const isNextAllCapsHeading =
    next.length >= 4 &&
    next.length <= 85 &&
    next === next.toUpperCase() &&
    /[A-ZÁÉÍÓÚÑ]/.test(next) &&
    !/^[IVXLCDM]+\.?$/.test(next) &&
    !/^(?:UNED|UNESCO|ONU|IPCC|LOMLOE|ODS|INE|IGN)\b/.test(next);
  if (isNextAllCapsHeading) return false;

  const isPrevAllCapsHeading =
    prev.length >= 4 &&
    prev.length <= 85 &&
    prev === prev.toUpperCase() &&
    /[A-ZÁÉÍÓÚÑ]/.test(prev);
  if (isPrevAllCapsHeading) return false;

  if (
    /(?:esquema|índice|guion|estructura|siguientes?|continuación|características|factores|elementos|clasificación|apartados|objetivos)\s*:$/i.test(
      prev
    )
  ) {
    return false;
  }

  const openParens = (prev.match(/\(/g) ?? []).length;
  const closeParens = (prev.match(/\)/g) ?? []).length;
  if (openParens > closeParens) return true;

  const openGuillemets = (prev.match(/«/g) ?? []).length;
  const closeGuillemets = (prev.match(/»/g) ?? []).length;
  if (openGuillemets > closeGuillemets) return true;

  if (/^[a-záéíóúüñ,.;:)\]]/.test(next)) return true;

  if (!/[.!?:»"…]$/.test(prev)) return true;

  return false;
}

function rejoinBrokenHtmlBlocks(wrapper: HTMLElement, doc: Document): void {
  // Colapsar saltos internos innecesarios dentro de elementos textuales
  wrapper.querySelectorAll('p, li, h3, h4').forEach((node) => {
    node.querySelectorAll('br').forEach((br) => br.replaceWith(doc.createTextNode(' ')));
  });

  for (let pass = 0; pass < 3; pass += 1) {
    let changed = false;
    const children = Array.from(wrapper.children) as HTMLElement[];

    for (let i = 0; i < children.length; i += 1) {
      const curr = children[i];
      if (!curr.parentNode) continue;
      const currTag = curr.tagName.toUpperCase();

      // 1. Unir listas adyacentes del mismo tipo (<ul> + <ul> o <ol> + <ol>)
      if ((currTag === 'UL' || currTag === 'OL') && i + 1 < children.length) {
        const next = children[i + 1];
        if (next.parentNode && next.tagName.toUpperCase() === currTag) {
          while (next.firstChild) {
            curr.appendChild(next.firstChild);
          }
          next.remove();
          changed = true;
          continue;
        }
      }

      // 2. Si un <p> posterior continúa la última viñeta <li> de una lista cortada por PDF
      if ((currTag === 'UL' || currTag === 'OL') && i + 1 < children.length) {
        const next = children[i + 1];
        if (next.parentNode && next.tagName.toUpperCase() === 'P') {
          const lastLi = curr.lastElementChild as HTMLElement | null;
          if (lastLi && shouldContinuePreviousBlock(lastLi.textContent ?? '', next.textContent ?? '')) {
            lastLi.appendChild(doc.createTextNode(' '));
            while (next.firstChild) {
              lastLi.appendChild(next.firstChild);
            }
            next.remove();
            changed = true;
            continue;
          }
        }
      }

      // 3. Unir párrafos <p> partidos prematuramente antes de fin de frase o paréntesis abierto
      if (currTag === 'P' && i + 1 < children.length) {
        const next = children[i + 1];
        if (
          next.parentNode &&
          next.tagName.toUpperCase() === 'P' &&
          !OUTLINE_ITEM_START_RE.test((curr.textContent ?? '').trim()) &&
          shouldContinuePreviousBlock(curr.textContent ?? '', next.textContent ?? '')
        ) {
          curr.appendChild(doc.createTextNode(' '));
          while (next.firstChild) {
            curr.appendChild(next.firstChild);
          }
          next.remove();
          changed = true;
          continue;
        }
      }
    }

    if (!changed) break;
  }

  wrapper.normalize();
}

const STANDALONE_SECTION_ARTIFACT_RE =
  /^(?:===?\s*)?(?:CAJA\s*[1-4](?:\s+[^\n]{1,75}|\s*[:.\-–—][^\n]*)?|\[\s*CAJA\s*\d[^\]]*\]|(?:\d+(?:\.\d+)*\.?\s*)?(?:INTRODUCCI[OÓ]N(?:\s+(?:FIJA|REUTILIZABLE|GENERAL|Y\s+CONTEXTO)(?:\s*\([^)]*\))?)?|DESARROLLO(?:\s+(?:CIENT[IÍ]FICO|DEL\s+TEMA|Y\s+N[UÚ]CLEO\s+CIENT[IÍ]FICO|Y\s+EP[IÍ]GRAFES(?:\s+FUNDAMENTALES)?)(?:\s*\([^)]*\))?)?|CONCLUSI[OÓ]N(?:\s+(?:FIJA|Y\s+TRASPOSICI[OÓ]N\s+DID[AÁ]CTICA(?:\s+EN\s+NAVARRA)?)(?:\s*\([^)]*\))?)?|MARCO\s+EPISTEMOL[OÓ]GICO\s+Y\s+CURRICULAR\s+EN\s+NAVARRA|DESARROLLO\s+CIENT[IÍ]FICO\s+Y\s+EP[IÍ]GRAFES\s+FUNDAMENTALES|TRASPOSICI[OÓ]N\s+DID[AÁ]CTICA\s+Y\s+CONCLUSI[OÓ]N(?:\s*\([^)]*\))?|ACTIVIDADES\s+HUMANAS))(?:\s*===?)?\s*:?\s*$/i;

const LEADING_BOX_PREFIX_RE =
  /^(?:(?:===?\s*)?CAJA\s*[1-4]\s*(?:\([^)]*\))?\s*(?:(?:INTRODUCCI[OÓ]N|DESARROLLO|CONCLUSI[OÓ]N)\s*)?[:.\-–—]+\s*|(?:INTRODUCCI[OÓ]N|DESARROLLO|CONCLUSI[OÓ]N|ACTIVIDADES\s+HUMANAS)\s*[:.\-–—]+\s*)/i;

function isArtifactHeadingOrLabel(plainText: string): boolean {
  const clean = plainText.replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (ARTIFACT_STANDALONE_PAGE_NUM_RE.test(clean)) return true;
  return STANDALONE_SECTION_ARTIFACT_RE.test(clean);
}

export function stripJsonBoxArtifactLabels(raw: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';

  let text = raw
    .replace(/<(h[1-6]|p|div|li)[^>]*>\s*(?:<strong[^>]*>|<b[^>]*>|<span[^>]*>|\s)*(?:===?\s*)?(?:CAJA\s*[1-4](?:\s+[^<\n]{1,75}|\s*[:.\-–—][^<]*)?|\[\s*CAJA\s*\d[^\]]*\]|(?:\d+(?:\.\d+)*\.?\s*)?(?:INTRODUCCI[OÓ]N(?:\s+(?:FIJA|REUTILIZABLE|GENERAL|Y\s+CONTEXTO)(?:\s*\([^)]*\))?)?|DESARROLLO(?:\s+(?:CIENT[IÍ]FICO|DEL\s+TEMA|Y\s+N[UÚ]CLEO\s+CIENT[IÍ]FICO|Y\s+EP[IÍ]GRAFES(?:\s+FUNDAMENTALES)?)(?:\s*\([^)]*\))?)?|CONCLUSI[OÓ]N(?:\s+(?:FIJA|Y\s+TRASPOSICI[OÓ]N\s+DID[AÁ]CTICA(?:\s+EN\s+NAVARRA)?)(?:\s*\([^)]*\))?)?|MARCO\s+EPISTEMOL[OÓ]GICO\s+Y\s+CURRICULAR\s+EN\s+NAVARRA|DESARROLLO\s+CIENT[IÍ]FICO\s+Y\s+EP[IÍ]GRAFES\s+FUNDAMENTALES|TRASPOSICI[OÓ]N\s+DID[AÁ]CTICA\s+Y\s+CONCLUSI[OÓ]N(?:\s*\([^)]*\))?|ACTIVIDADES\s+HUMANAS))(?:\s*===?)?\s*:?(?:\s*<\/strong>|\s*<\/b>|\s*<\/span>|\s)*<\/\1>/gi, '')
    .replace(/(<(?:p|div|li)[^>]*>(?:\s*<(?:strong|b|span)[^>]*>)*)\s*(?:(?:===?\s*)?CAJA\s*[1-4]\s*(?:\([^)]*\))?\s*(?:(?:INTRODUCCI[OÓ]N|DESARROLLO|CONCLUSI[OÓ]N)\s*)?[:.\-–—]+\s*|(?:INTRODUCCI[OÓ]N|DESARROLLO|CONCLUSI[OÓ]N|ACTIVIDADES\s+HUMANAS)\s*[:.\-–—]+\s*)/gi, '$1')
    .replace(/\[\s*CAJA\s*\d[^\]]*\]/gi, '');

  text = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => {
      const plain = line.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      if (!plain) return true;
      return !STANDALONE_SECTION_ARTIFACT_RE.test(plain);
    })
    .map((line) => {
      if (/<[a-z][\s\S]*>/i.test(line)) return line;
      return line.replace(LEADING_BOX_PREFIX_RE, '');
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return text;
}

function normalizeTextForDedup(raw: string): string {
  return stripHtmlToPlainText(raw ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function removeDuplicateBodyBlocksFromBox(
  boxHtml: string,
  bodyNormBlocks: Set<string>,
  fullBodyNorm: string
): string {
  const normBox = normalizeTextForDedup(boxHtml);
  if (!normBox) return '';
  if (fullBodyNorm && normBox === fullBodyNorm) return '';

  if (typeof DOMParser === 'undefined') {
    return fullBodyNorm && normBox.includes(fullBodyNorm) && fullBodyNorm.length >= 40 ? '' : boxHtml;
  }

  const doc = new DOMParser().parseFromString(`<div>${boxHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return boxHtml;

  const keptNodes: HTMLElement[] = [];
  Array.from(root.children).forEach((child) => {
    const el = child as HTMLElement;
    const normEl = normalizeTextForDedup(el.textContent ?? '');
    if (!normEl) return;
    if (bodyNormBlocks.has(normEl) && normEl.length >= 25) {
      return;
    }
    keptNodes.push(el);
  });

  if (keptNodes.length === 0) return '';
  if (keptNodes.length === root.children.length) return boxHtml;
  return keptNodes.map((n) => n.outerHTML).join('');
}

export function deduplicateTopicBoxes(boxes: {
  intro: string;
  body: string;
  conclusion: string;
}): { intro: string; body: string; conclusion: string } {
  const cleanIntro = (boxes.intro ?? '').trim();
  const cleanBody = (boxes.body ?? '').trim();
  const cleanConclusion = (boxes.conclusion ?? '').trim();

  const normIntro = normalizeTextForDedup(cleanIntro);
  const normBody = normalizeTextForDedup(cleanBody);
  const normConc = normalizeTextForDedup(cleanConclusion);

  let nextIntro = cleanIntro;
  let nextBody = cleanBody;
  let nextConclusion = cleanConclusion;

  const bodyBlocks = new Set<string>();
  if (typeof DOMParser !== 'undefined' && cleanBody) {
    const doc = new DOMParser().parseFromString(`<div>${cleanBody}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (root) {
      Array.from(root.children).forEach((child) => {
        const nb = normalizeTextForDedup(child.textContent ?? '');
        if (nb.length >= 25) bodyBlocks.add(nb);
      });
    }
  }

  if (normBody && normIntro) {
    if (normIntro === normBody) {
      nextIntro = '';
    } else if (normIntro.includes(normBody) && normBody.length >= 40) {
      nextIntro = removeDuplicateBodyBlocksFromBox(cleanIntro, bodyBlocks, normBody);
    } else if (bodyBlocks.size > 0) {
      nextIntro = removeDuplicateBodyBlocksFromBox(cleanIntro, bodyBlocks, normBody);
    }
  }

  const nextNormIntro = normalizeTextForDedup(nextIntro);

  if (normConc) {
    if (normBody && normConc === normBody) {
      nextConclusion = '';
    } else if (nextNormIntro && normConc === nextNormIntro) {
      nextConclusion = '';
    } else if (normBody && normConc.includes(normBody) && normBody.length >= 40) {
      nextConclusion = removeDuplicateBodyBlocksFromBox(cleanConclusion, bodyBlocks, normBody);
    } else if (bodyBlocks.size > 0) {
      nextConclusion = removeDuplicateBodyBlocksFromBox(cleanConclusion, bodyBlocks, normBody);
    }
  }

  if (!normBody && nextNormIntro && normConc && nextNormIntro === normConc) {
    nextConclusion = '';
  }

  return {
    intro: nextIntro,
    body: nextBody,
    conclusion: nextConclusion,
  };
}

export function cleanTopicContentArtifacts(raw: string): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  const preCleaned = stripJsonBoxArtifactLabels(raw);
  if (!preCleaned.trim()) return '';

  const isHtml = /<\/?(p|div|br|b|strong|i|em|u|h[1-6]|ul|ol|li|span|blockquote|table|thead|tbody|tr|th|td)\b/i.test(
    preCleaned
  );

  if (!isHtml || typeof DOMParser === 'undefined') {
    const normalized = preCleaned.replace(/\r\n/g, '\n');
    const rawLines = normalized.split('\n');
    const needsHtmlConversion =
      ARTIFACT_BROKEN_ICON_RE.test(normalized) ||
      DEROGATED_LAW_OR_DATA_CUE_RE.test(normalized) ||
      Boolean(splitInlineOutlineText(normalized)) ||
      rawLines.some((l) => {
        const t = l.trim();
        return (
          ARTIFACT_BULLET_LINE_RE.test(t) ||
          ARTIFACT_NUMBERED_LIST_RE.test(t) ||
          OUTLINE_ITEM_START_RE.test(t) ||
          ARTIFACT_STANDALONE_PAGE_NUM_RE.test(stripBrokenIcons(t).trim())
        );
      }) ||
      /\n{3,}/.test(normalized);

    // Reset stateful global regex
    ARTIFACT_BROKEN_ICON_RE.lastIndex = 0;

    if (!needsHtmlConversion && !preCleaned.includes('\n')) {
      return highlightImportantTermsInHtml(preCleaned.trim());
    }

    const parts: string[] = [];
    let bulletItems: string[] = [];
    let orderedItems: string[] = [];
    let paraBuf = '';

    const flushPara = () => {
      const trimmedPara = paraBuf.trim();
      if (trimmedPara) {
        const splitItems = splitInlineOutlineText(trimmedPara);
        if (splitItems) {
          splitItems.forEach((it) => parts.push(formatOutlineOrProseParagraphHtml(it, true)));
        } else {
          parts.push(formatOutlineOrProseParagraphHtml(trimmedPara, OUTLINE_ITEM_START_RE.test(trimmedPara)));
        }
      }
      paraBuf = '';
    };

    const flushUl = () => {
      if (bulletItems.length > 0) {
        parts.push(
          `<ul>${bulletItems.map((item) => `<li>${escapeHtmlBasic(item)}</li>`).join('')}</ul>`
        );
        bulletItems = [];
      }
    };

    const flushOl = () => {
      if (orderedItems.length > 0) {
        parts.push(
          `<ol>${orderedItems.map((item) => `<li>${escapeHtmlBasic(item)}</li>`).join('')}</ol>`
        );
        orderedItems = [];
      }
    };

    const flushLists = () => {
      flushUl();
      flushOl();
    };

    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) {
        flushPara();
        flushLists();
        continue;
      }

      const plain = stripBrokenIcons(trimmed).replace(/\s+/g, ' ').trim();
      if (isArtifactHeadingOrLabel(plain)) {
        continue;
      }

      const bulletMatch = trimmed.match(ARTIFACT_BULLET_LINE_RE);
      if (bulletMatch) {
        flushPara();
        flushOl();
        const itemText = stripBrokenIcons(bulletMatch[1]).replace(/\s+/g, ' ').trim();
        if (itemText) bulletItems.push(itemText);
        continue;
      }

      const numberedMatch = plain.match(ARTIFACT_NUMBERED_LIST_RE);
      if (numberedMatch) {
        flushPara();
        flushUl();
        const itemText = numberedMatch[2].replace(/\s+/g, ' ').trim();
        if (itemText) orderedItems.push(itemText);
        continue;
      }

      if (bulletItems.length > 0 && shouldContinuePreviousBlock(bulletItems[bulletItems.length - 1], plain)) {
        bulletItems[bulletItems.length - 1] = `${bulletItems[bulletItems.length - 1]} ${plain}`;
        continue;
      }

      if (orderedItems.length > 0 && shouldContinuePreviousBlock(orderedItems[orderedItems.length - 1], plain)) {
        orderedItems[orderedItems.length - 1] = `${orderedItems[orderedItems.length - 1]} ${plain}`;
        continue;
      }

      flushLists();

      const isHeading =
        /^(?:\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÑ]|[A-ZÁÉÍÓÚÑ0-9\s.,:()/-]{4,80})$/.test(plain) &&
        plain === plain.toUpperCase() &&
        /[A-ZÁÉÍÓÚÑ]/.test(plain);

      if (isHeading) {
        flushPara();
        parts.push(`<h3>${escapeHtmlBasic(plain)}</h3>`);
        continue;
      }

      if (!paraBuf) {
        paraBuf = plain;
      } else if (shouldContinuePreviousBlock(paraBuf, plain)) {
        paraBuf += ` ${plain}`;
      } else {
        flushPara();
        paraBuf = plain;
      }
    }

    flushPara();
    flushLists();

    const plainHtml =
      parts.length > 0 ? parts.join('') : `<p>${escapeHtmlBasic(paraBuf || preCleaned.trim())}</p>`;
    if (typeof DOMParser === 'undefined') {
      return highlightImportantTermsInHtml(plainHtml);
    }

    const plainDoc = new DOMParser().parseFromString(`<div>${plainHtml}</div>`, 'text/html');
    const plainWrapper = plainDoc.body.firstElementChild as HTMLElement | null;
    if (!plainWrapper) return highlightImportantTermsInHtml(plainHtml);
    rejoinBrokenHtmlBlocks(plainWrapper, plainDoc);
    applySurgicalReferenceUpdates(plainWrapper, plainDoc);
    applyStructuralMaquetacion(plainWrapper, plainDoc);
    return highlightImportantTermsInHtml(plainWrapper.innerHTML);
  }

  const doc = new DOMParser().parseFromString(`<div>${preCleaned}</div>`, 'text/html');
  const root = doc.body.firstElementChild as HTMLElement | null;
  if (!root) return preCleaned;

  const outDoc = doc;
  const wrapper = outDoc.createElement('div');
  let activeUl: HTMLUListElement | null = null;
  let activeOl: HTMLOListElement | null = null;
  let lastLi: HTMLLIElement | null = null;

  const closeLists = () => {
    activeUl = null;
    activeOl = null;
    lastLi = null;
  };

  const ensureUl = (): HTMLUListElement => {
    activeOl = null;
    if (!activeUl) {
      activeUl = outDoc.createElement('ul');
      wrapper.appendChild(activeUl);
    }
    return activeUl;
  };

  const ensureOl = (): HTMLOListElement => {
    activeUl = null;
    if (!activeOl) {
      activeOl = outDoc.createElement('ol');
      wrapper.appendChild(activeOl);
    }
    return activeOl;
  };

  const appendPlainLines = (text: string) => {
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    let paraBuf = '';
    const flushPara = () => {
      const trimmedPara = paraBuf.trim();
      if (trimmedPara) {
        const splitItems = splitInlineOutlineText(trimmedPara);
        if (splitItems) {
          splitItems.forEach((it) => appendOutlineOrProseToDom(wrapper, outDoc, it, true));
        } else {
          appendOutlineOrProseToDom(
            wrapper,
            outDoc,
            trimmedPara,
            OUTLINE_ITEM_START_RE.test(trimmedPara)
          );
        }
      }
      paraBuf = '';
    };

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        flushPara();
        closeLists();
        continue;
      }
      const plain = stripBrokenIcons(trimmed).replace(/\s+/g, ' ').trim();
      if (isArtifactHeadingOrLabel(plain)) continue;

      const bulletMatch = trimmed.match(ARTIFACT_BULLET_LINE_RE);
      if (bulletMatch) {
        flushPara();
        const itemText = stripBrokenIcons(bulletMatch[1]).replace(/\s+/g, ' ').trim();
        if (itemText) {
          const ul = ensureUl();
          const li = outDoc.createElement('li');
          li.textContent = itemText;
          ul.appendChild(li);
          lastLi = li;
        }
        continue;
      }

      const numberedMatch = plain.match(ARTIFACT_NUMBERED_LIST_RE);
      if (numberedMatch) {
        flushPara();
        const itemText = numberedMatch[2].replace(/\s+/g, ' ').trim();
        if (itemText) {
          const ol = ensureOl();
          const li = outDoc.createElement('li');
          li.textContent = itemText;
          ol.appendChild(li);
          lastLi = li;
        }
        continue;
      }

      if (lastLi && shouldContinuePreviousBlock(lastLi.textContent ?? '', plain)) {
        lastLi.textContent = `${(lastLi.textContent ?? '').trim()} ${plain}`;
        continue;
      }

      closeLists();
      if (!paraBuf) {
        paraBuf = plain;
      } else if (shouldContinuePreviousBlock(paraBuf, plain)) {
        paraBuf += ` ${plain}`;
      } else {
        flushPara();
        paraBuf = plain;
      }
    }
    flushPara();
  };

  const processNode = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = node.textContent ?? '';
      if (val.trim()) appendPlainLines(val);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === 'BR') {
      return;
    }

    if (tag === 'H1' || tag === 'H2' || tag === 'H3' || tag === 'H4') {
      closeLists();
      const clone = el.cloneNode(true) as HTMLElement;
      clone.querySelectorAll('br').forEach((br) => br.replaceWith(outDoc.createTextNode(' ')));
      stripBrokenIconsFromElementTree(clone);
      const plain = (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (isArtifactHeadingOrLabel(plain)) return;
      const headingEl = outDoc.createElement(tag === 'H4' ? 'h4' : 'h3');
      headingEl.innerHTML = clone.innerHTML.replace(/\r?\n/g, ' ').trim();
      wrapper.appendChild(headingEl);
      return;
    }

    if (tag === 'BLOCKQUOTE') {
      closeLists();
      const clone = el.cloneNode(true) as HTMLElement;
      stripBrokenIconsFromElementTree(clone);
      const plain = (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!plain || ARTIFACT_STANDALONE_PAGE_NUM_RE.test(plain)) return;

      const hasOutlineContent =
        OUTLINE_ITEM_START_RE.test(plain) ||
        Boolean(splitInlineOutlineText(plain)) ||
        Array.from(clone.querySelectorAll('p, div, li')).some((child) =>
          OUTLINE_ITEM_START_RE.test((child.textContent ?? '').replace(/\s+/g, ' ').trim())
        );

      const targetContainer: HTMLElement = hasOutlineContent
        ? wrapper
        : outDoc.createElement('blockquote');

      const innerRaw = clone.innerHTML;
      if (/<(p|ul|ol|li)\b/i.test(innerRaw)) {
        Array.from(clone.childNodes).forEach((child) => {
          if (child.nodeType === Node.ELEMENT_NODE) {
            const cEl = child as HTMLElement;
            const cTag = cEl.tagName.toUpperCase();
            if (cTag === 'P') {
              const pPlain = (cEl.textContent ?? '').replace(/\s+/g, ' ').trim();
              if (!pPlain || ARTIFACT_STANDALONE_PAGE_NUM_RE.test(pPlain)) return;
              const splitItems = splitInlineOutlineText(pPlain);
              if (splitItems) {
                splitItems.forEach((it) =>
                  appendOutlineOrProseToDom(targetContainer, outDoc, it, true)
                );
                return;
              }
              if (hasOutlineContent) {
                appendOutlineOrProseToDom(
                  targetContainer,
                  outDoc,
                  pPlain,
                  OUTLINE_ITEM_START_RE.test(pPlain)
                );
                return;
              }
            }
          }
          targetContainer.appendChild(child.cloneNode(true));
        });
      } else {
        const splitItems = splitInlineOutlineText(plain);
        if (splitItems) {
          splitItems.forEach((it) =>
            appendOutlineOrProseToDom(targetContainer, outDoc, it, true)
          );
        } else if (hasOutlineContent) {
          appendOutlineOrProseToDom(
            targetContainer,
            outDoc,
            plain,
            OUTLINE_ITEM_START_RE.test(plain)
          );
        } else {
          const p = outDoc.createElement('p');
          p.innerHTML = innerRaw.replace(/<br\s*\/?>/gi, ' ').trim();
          targetContainer.appendChild(p);
        }
      }
      if (!hasOutlineContent && (targetContainer.textContent ?? '').trim()) {
        wrapper.appendChild(targetContainer);
      }
      return;
    }

    if (tag === 'TABLE') {
      closeLists();
      const clone = el.cloneNode(true) as HTMLElement;
      stripBrokenIconsFromElementTree(clone);
      if ((clone.textContent ?? '').trim()) {
        wrapper.appendChild(clone);
      }
      return;
    }

    if (tag === 'UL' || tag === 'OL') {
      const targetList = tag === 'OL' ? ensureOl() : ensureUl();
      Array.from(el.childNodes).forEach((child) => {
        if (child.nodeType !== Node.ELEMENT_NODE) return;
        const childEl = child as HTMLElement;
        if (childEl.tagName.toUpperCase() !== 'LI') return;
        const liClone = childEl.cloneNode(true) as HTMLElement;
        liClone.querySelectorAll('br').forEach((br) => br.replaceWith(outDoc.createTextNode(' ')));
        stripLeadingBulletFromElement(liClone);
        stripBrokenIconsFromElementTree(liClone);
        const plain = (liClone.textContent ?? '').replace(/\s+/g, ' ').trim();
        if (!plain || ARTIFACT_STANDALONE_PAGE_NUM_RE.test(plain)) return;
        const li = outDoc.createElement('li');
        li.innerHTML = liClone.innerHTML.replace(/\r?\n/g, ' ').trim();
        targetList.appendChild(li);
        lastLi = li;
      });
      if (targetList.children.length === 0) {
        targetList.remove();
        closeLists();
      }
      return;
    }

    if (tag === 'P' || tag === 'DIV') {
      const hasChildBlocks = Array.from(el.children).some((c) =>
        ['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI'].includes(c.tagName.toUpperCase())
      );
      if (hasChildBlocks) {
        Array.from(el.childNodes).forEach(processNode);
        return;
      }

      const rawInner = el.innerHTML ?? '';
      const hasBreakOrNewline = /<br\s*\/?>|\r?\n/i.test(rawInner);

      if (hasBreakOrNewline) {
        const segments = rawInner.split(/<br\s*\/?>|\r?\n/i);
        let paraHtmlBuf = '';
        let paraPlainBuf = '';

        const flushParaBuf = () => {
          const trimmedPlain = paraPlainBuf.trim();
          if (trimmedPlain) {
            const splitItems = splitInlineOutlineText(trimmedPlain);
            if (splitItems) {
              splitItems.forEach((it) => appendOutlineOrProseToDom(wrapper, outDoc, it, true));
            } else if (OUTLINE_ITEM_START_RE.test(trimmedPlain)) {
              appendOutlineOrProseToDom(wrapper, outDoc, trimmedPlain, true);
            } else {
              const p = outDoc.createElement('p');
              p.innerHTML = paraHtmlBuf.trim();
              stripBrokenIconsFromElementTree(p);
              wrapper.appendChild(p);
            }
          }
          paraHtmlBuf = '';
          paraPlainBuf = '';
        };

        for (const seg of segments) {
          const plainSegRaw = (() => {
            const tmp = outDoc.createElement('div');
            tmp.innerHTML = seg;
            return (tmp.textContent ?? '').replace(/\u00A0/g, ' ').trim();
          })();
          const plainSeg = stripBrokenIcons(plainSegRaw).replace(/\s+/g, ' ').trim();

          if (isArtifactHeadingOrLabel(plainSeg)) {
            continue;
          }

          if (ARTIFACT_BULLET_LINE_RE.test(plainSegRaw)) {
            flushParaBuf();
            const ul = ensureUl();
            const li = outDoc.createElement('li');
            li.innerHTML = stripLeadingBulletFromHtmlSegment(seg).trim();
            stripBrokenIconsFromElementTree(li);
            if ((li.textContent ?? '').trim()) {
              ul.appendChild(li);
              lastLi = li;
            }
            continue;
          }

          const numSegMatch = plainSeg.match(ARTIFACT_NUMBERED_LIST_RE);
          if (numSegMatch) {
            flushParaBuf();
            const ol = ensureOl();
            const li = outDoc.createElement('li');
            li.textContent = numSegMatch[2].trim();
            ol.appendChild(li);
            lastLi = li;
            continue;
          }

          if (lastLi && shouldContinuePreviousBlock(lastLi.textContent ?? '', plainSeg)) {
            const tmpSpan = outDoc.createElement('span');
            tmpSpan.innerHTML = ` ${seg.trim()}`;
            stripBrokenIconsFromElementTree(tmpSpan);
            lastLi.innerHTML = `${lastLi.innerHTML.trim()} ${tmpSpan.innerHTML.trim()}`;
            continue;
          }

          closeLists();
          const cleanSegHtml = (() => {
            const tmp = outDoc.createElement('div');
            tmp.innerHTML = seg.trim();
            stripBrokenIconsFromElementTree(tmp);
            return tmp.innerHTML.trim();
          })();

          if (!paraPlainBuf) {
            paraHtmlBuf = cleanSegHtml;
            paraPlainBuf = plainSeg;
          } else if (shouldContinuePreviousBlock(paraPlainBuf, plainSeg)) {
            paraHtmlBuf += ` ${cleanSegHtml}`;
            paraPlainBuf += ` ${plainSeg}`;
          } else {
            flushParaBuf();
            paraHtmlBuf = cleanSegHtml;
            paraPlainBuf = plainSeg;
          }
        }
        flushParaBuf();
        return;
      }

      const rawText = (el.textContent ?? '').replace(/\u00A0/g, ' ').trim();
      const plain = stripBrokenIcons(rawText).replace(/\s+/g, ' ').trim();
      if (isArtifactHeadingOrLabel(plain)) {
        return;
      }

      if (ARTIFACT_BULLET_LINE_RE.test(rawText)) {
        const ul = ensureUl();
        const li = outDoc.createElement('li');
        li.innerHTML = el.innerHTML;
        stripLeadingBulletFromElement(li);
        stripBrokenIconsFromElementTree(li);
        if ((li.textContent ?? '').trim()) {
          ul.appendChild(li);
          lastLi = li;
        }
        return;
      }

      const numMatch = plain.match(ARTIFACT_NUMBERED_LIST_RE);
      if (numMatch) {
        const ol = ensureOl();
        const li = outDoc.createElement('li');
        li.textContent = numMatch[2].trim();
        ol.appendChild(li);
        lastLi = li;
        return;
      }

      if (lastLi && shouldContinuePreviousBlock(lastLi.textContent ?? '', plain)) {
        const clone = el.cloneNode(true) as HTMLElement;
        stripBrokenIconsFromElementTree(clone);
        lastLi.innerHTML = `${lastLi.innerHTML.trim()} ${clone.innerHTML.trim()}`;
        return;
      }

      closeLists();
      const splitItems = splitInlineOutlineText(plain);
      if (splitItems) {
        splitItems.forEach((it) => appendOutlineOrProseToDom(wrapper, outDoc, it, true));
        return;
      }

      const p = outDoc.createElement('p');
      p.innerHTML = el.innerHTML;
      stripBrokenIconsFromElementTree(p);
      if ((p.textContent ?? '').trim() && !ARTIFACT_STANDALONE_PAGE_NUM_RE.test((p.textContent ?? '').trim())) {
        wrapper.appendChild(p);
      }
      return;
    }

    // Inline or other elements at top level
    const clone = el.cloneNode(true) as HTMLElement;
    stripBrokenIconsFromElementTree(clone);
    const plain = decodeAndStripHtmlSegment(outDoc, clone.innerHTML);
    if (isArtifactHeadingOrLabel(plain)) return;
    closeLists();
    const p = outDoc.createElement('p');
    p.appendChild(clone);
    wrapper.appendChild(p);
  };

  Array.from(root.childNodes).forEach(processNode);
  rejoinBrokenHtmlBlocks(wrapper, outDoc);
  applySurgicalReferenceUpdates(wrapper, outDoc);
  applyStructuralMaquetacion(wrapper, outDoc);
  return highlightImportantTermsInHtml(wrapper.innerHTML);
}

export function reorderIntroReusableFirst(introRaw: string): string {
  if (typeof introRaw !== 'string' || !introRaw.trim()) return introRaw;

  const isHtml = /<(p|h[1-6]|div|ul|ol|li|br|blockquote|table)\b/i.test(introRaw);

  if (!isHtml) {
    const rawParas = introRaw
      .replace(/\r\n/g, '\n')
      .split(/\n\s*\n/)
      .map((p) => p.trim())
      .filter(Boolean);

    const reusableBlocks: string[] = [];
    const specificBlocks: string[] = [];

    for (const para of rawParas) {
      if (/^(?:[•\-*]|\d+[.)])\s+/.test(para)) {
        specificBlocks.push(para);
        continue;
      }
      const { reusableParts, specificParts } = classifyAndSplitParagraph(para);
      reusableBlocks.push(...reusableParts);
      specificBlocks.push(...specificParts);
    }

    if (reusableBlocks.length === 0) return introRaw;
    return highlightImportantTermsInHtml([...reusableBlocks, ...specificBlocks].join('\n\n').trim());
  }

  if (typeof DOMParser === 'undefined') {
    return introRaw;
  }

  const doc = new DOMParser().parseFromString(`<div>${introRaw}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return introRaw;

  const reusableHtmlBlocks: string[] = [];
  const specificHtmlBlocks: string[] = [];

  Array.from(root.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent ?? '').trim();
      if (!txt) return;
      const { reusableParts, specificParts } = classifyAndSplitParagraph(txt);
      reusableParts.forEach((p) =>
        reusableHtmlBlocks.push(highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(p)}</p>`))
      );
      specificParts.forEach((p) =>
        specificHtmlBlocks.push(highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(p)}</p>`))
      );
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === 'P' || tag === 'DIV') {
      const plain = (el.textContent ?? '').trim();
      if (!plain) return;
      const hasRichInline = /<(strong|b|em|i|u|span)\b/i.test(el.innerHTML);
      const { reusableParts, specificParts } = classifyAndSplitParagraph(plain);

      if (reusableParts.length > 0 && specificParts.length === 0) {
        reusableHtmlBlocks.push(
          hasRichInline
            ? el.outerHTML
            : highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(reusableParts[0])}</p>`)
        );
      } else if (reusableParts.length === 0 && specificParts.length > 0) {
        specificHtmlBlocks.push(
          hasRichInline
            ? el.outerHTML
            : highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(specificParts[0])}</p>`)
        );
      } else {
        reusableParts.forEach((p) =>
          reusableHtmlBlocks.push(highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(p)}</p>`))
        );
        specificParts.forEach((p) =>
          specificHtmlBlocks.push(highlightImportantTermsInHtml(`<p>${escapeHtmlBasic(p)}</p>`))
        );
      }
      return;
    }

    specificHtmlBlocks.push(el.outerHTML);
  });

  if (reusableHtmlBlocks.length === 0) return introRaw;
  return [...reusableHtmlBlocks, ...specificHtmlBlocks].join('');
}

function isBoilerplateSnippet(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.startsWith('el estudio de "') ||
    lower.startsWith('conforme al decreto foral 67/2022 y la lomloe, el desarrollo del bloque') ||
    lower.startsWith('conforme al decreto foral 67/2022 de navarra, el bloque') ||
    lower.startsWith('conforme a la normativa vigente en la comunidad foral de navarra, el bloque') ||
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
