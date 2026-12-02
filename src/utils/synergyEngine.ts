import type { TopicItem } from '../types';

export type MacroBlock4 =
  | 'Geografía'
  | 'Historia'
  | 'Historia del Arte'
  | 'Mundo Actual';

export interface SynergyClusterDef {
  id: string;
  name: string;
  shortTag: string;
  badgeCls: string;
  topicNumbers: string[];
  whyConnected: string;
  reusableAnchor: string;
  selectionPriority: string;
}

export interface TopicSynergyInfo {
  clusterId: string;
  clusterName: string;
  shortTag: string;
  badgeCls: string;
  connectedTopics: Array<{
    id: string;
    number: string;
    title: string;
    selected: boolean;
  }>;
  whyConnected: string;
  reusableAnchor: string;
  selectionReason: string;
  isSynergy2x1: boolean;
}

export interface RecommendedSelectionResult {
  selectedIds: Set<string>;
  recommendedTandas: Map<string, 1 | 2 | 3 | 4>;
  blockCounts: Record<MacroBlock4, number>;
  reasonsByTopicId: Map<string, string>;
}

export const SYNERGY_CLUSTERS: SynergyClusterDef[] = [
  {
    id: 'c-medio-fisico',
    name: 'Medio Físico Peninsular y Paisaje Foral',
    shortTag: 'Medio Físico',
    badgeCls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    topicNumbers: ['01', '02', '03', '04', '05', '06', '07', '17'],
    whyConnected:
      'Cadena causal directa: el relieve y la litología (T04) condicionan los flujos atmosféricos y el efecto Foehn (T05), que determinan las vertientes y regímenes fluviales (T06), los pisos bioclimáticos (T07), los biomas (T02) y la sostenibilidad ambiental (T03, T17).',
    reusableAnchor:
      'Tríada territorial navarra (Pirineo húmedo → Cuenca de Pamplona → Ribera/Bardenas) + Situación de Aprendizaje GIS y Ley Foral 14/2020.',
    selectionPriority:
      'Estudiando el núcleo T04-T05-T06 cubres 3 bolas del bloque de Geografía Física reutilizando el 60 % de la Introducción y la Conclusión.',
  },
  {
    id: 'c-geografia-humana',
    name: 'Territorio, Población, Economía y UE',
    shortTag: 'Territorio y Demografía',
    badgeCls: 'bg-teal-50 text-teal-800 border-teal-200',
    topicNumbers: ['08', '09', '10', '11', '12', '13', '14', '15', '16', '18', '19', '52'],
    whyConnected:
      'Eje socioespacial compartido: la dinámica demográfica y las migraciones (T18/T52, T19) explican el éxodo rural y la jerarquía urbana (T13), la transformación agraria e industrial (T08, T11, T12) y las políticas de cohesión territorial en España y la UE (T14, T15, T16).',
    reusableAnchor:
      'Datos NASTAT comparados (55 % en la Cuenca de Pamplona vs. despoblamiento pirenaico), ordenación foral y LORAFNA.',
    selectionPriority:
      'T14, T16 y T18/T52 son transversales y permiten reciclar el mismo bloque de desequilibrios territoriales y fondos europeos.',
  },
  {
    id: 'c-antigua-medieval',
    name: 'Mundo Clásico, Edad Media y Reino de Navarra',
    shortTag: 'Medieval y Fueros',
    badgeCls: 'bg-slateBlueLight text-slateBlue border-slateBlue/25',
    topicNumbers: ['20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '34', '35', '36'],
    whyConnected:
      'Continuidad institucional y espacial: la red urbana romana (T23) sustenta Al-Ándalus (T25) y la repoblación cristiana (T26); el feudalismo y las rutas de peregrinación (T27, T32) cristalizan en el pactismo del Reino de Navarra (T36) y la unión dinástica (T35).',
    reusableAnchor:
      'Camino de Santiago Francés en Navarra (Roncesvalles–Pamplona–Estella), Fuero General de Navarra, 5 Merindades y Cámara de Comptos (1365).',
    selectionPriority:
      'T23, T25, T35 y T36 forman la columna vertebral medieval; el Tema 36 es además un valor seguro ante tribunal navarro.',
  },
  {
    id: 'c-moderna-ilustracion',
    name: 'Humanismo, Monarquía Hispánica e Ilustración',
    shortTag: 'Edad Moderna',
    badgeCls: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    topicNumbers: ['37', '38', '39', '40', '41', '42', '43', '44', '45'],
    whyConnected:
      'Evolución del Estado y las mentalidades: expansión atlántica y Humanismo (T37, T38) impulsan el Imperio de los Austrias (T40) y la Reforma/Contrarreforma (T39); la crisis del XVII (T41, T42) y la Revolución Científica (T43) conducen al reformismo ilustrado borbónico (T44, T45).',
    reusableAnchor:
      'Eje comparativo Europa–España–Navarra y pervivencia de las Cortes y Aduanas del Reino de Navarra frente a los Decretos de Nueva Planta.',
    selectionPriority:
      'T38, T40 y T45 resumen toda la Edad Moderna hispana y conectan directamente con Renacimiento (T59) y Barroco (T60).',
  },
  {
    id: 'c-arte',
    name: 'Secuencia Estilística de la Historia del Arte',
    shortTag: 'Historia del Arte',
    badgeCls: 'bg-amber-50 text-amber-900 border-amber-200',
    topicNumbers: ['33', '59', '60', '61', '62', '65'],
    whyConnected:
      'Diálogo continuo entre estilos y contexto histórico: Románico/Gótico (T33 ↔ T32) → Renacimiento humanista (T59 ↔ T38) → Barroco contrarreformista (T60 ↔ T43) → Neoclasicismo/Romanticismo/Realismo (T61 ↔ T48-T50) → Impresionismo y Vanguardias (T62, T65).',
    reusableAnchor:
      'Plantilla única de análisis iconográfico-formal (DF 67/2022 + DUA multisensorial) con itinerario patrimonial navarro: Leyre, Catedral de Pamplona/Tudela, Olite y Museo Oteiza.',
    selectionPriority:
      'Incluir 3–4 temas de Arte evita quedar en blanco si el tribunal extrae una bola artística y comparte el 100 % de la estructura didáctica.',
  },
  {
    id: 'c-liberal-xix',
    name: 'Ciclo Revolucionario Liberal y España del XIX',
    shortTag: 'Revoluciones y XIX',
    badgeCls: 'bg-orange-50 text-orange-900 border-orange-200',
    topicNumbers: ['46', '47', '48', '49', '50', '51', '53', '67', '68', '69', '70'],
    whyConnected:
      'Doble revolución económica y política: Revolución Industrial (T46) y Francesa (T48) desencadenan la quiebra del Antiguo Régimen en España (T49), los nacionalismos (T50, T51), el reinado de Isabel II y Sexenio (T67), el movimiento obrero (T69) y la Restauración (T68, T70).',
    reusableAnchor:
      'Secuencia foral imprescindible en Navarra: Guerras Carlistas → Ley Paccionada de 1841 → La Gamazada (1893) en defensa del Convenio Económico.',
    selectionPriority:
      'Dominar T48, T49, T67 y T68 te permite responder con soltura gran parte del bloque contemporáneo español del siglo XIX.',
  },
  {
    id: 'c-siglo-xx-actual',
    name: 'Crisis del Siglo XX, Guerra Fría y Transición',
    shortTag: 'Siglo XX y Mundo Actual',
    badgeCls: 'bg-rose-50 text-rose-900 border-rose-200',
    topicNumbers: ['54', '55', '56', '57', '58', '63', '64', '66', '71', '72'],
    whyConnected:
      'Cadena geopolítica contemporánea: la I Guerra Mundial (T54) da origen a la Revolución Rusa (T55) y la crisis de entreguerras (T56, T57), preludio de la II Guerra Mundial (T58), Guerra Fría (T63), Descolonización (T64) y Globalización (T66); en España culmina en II República/Guerra Civil (T71) y Franquismo/Transición (T72).',
    reusableAnchor:
      'Análisis de fuentes primarias, memoria democrática y engarce institucional con la Constitución de 1978 y la LORAFNA de 1982.',
    selectionPriority:
      'T58, T63, T66, T71 y T72 aseguran cobertura en el bloque de Mundo Actual y España reciente con alta conexión curricular en 4.º ESO y 2.º Bachillerato.',
  },
];

export function classifyTopicMacroBlock4(topic: TopicItem): MacroBlock4 {
  const numStr = String(topic?.number ?? '01');
  const num = Number.parseInt(numStr, 10);
  const blockLower = String(topic?.block ?? '').toLowerCase();
  const titleLower = String(topic?.title ?? '').toLowerCase();

  if (
    blockLower.includes('arte') ||
    /\barte\b|románico|gótico|renacimiento en italia|barroco en europa|neoclasicismo|impresionismo|vanguardias/.test(
      titleLower
    )
  ) {
    return 'Historia del Arte';
  }
  if (blockLower.includes('mundo actual')) {
    return 'Mundo Actual';
  }
  if (
    blockLower.includes('geografía') ||
    blockLower.includes('geografia') ||
    (!Number.isNaN(num) && num >= 1 && num <= 19) ||
    num === 52
  ) {
    return 'Geografía';
  }
  if (!Number.isNaN(num) && num >= 63 && num <= 72 && num !== 65) {
    return 'Mundo Actual';
  }
  if (!Number.isNaN(num) && (num === 54 || num === 56 || num === 57 || num === 58)) {
    return 'Mundo Actual';
  }
  return 'Historia';
}

function findClusterForTopic(topic: TopicItem): SynergyClusterDef {
  const padded = String(topic?.number ?? '01').padStart(2, '0');
  const byNumber = SYNERGY_CLUSTERS.find((c) => c.topicNumbers.includes(padded));
  if (byNumber) return byNumber;

  const text = `${String(topic?.block ?? '')} ${String(topic?.title ?? '')}`.toLowerCase();
  if (/arte|románic|gótic|renacim|barroc|neoclás|impresion|vanguardia/.test(text)) {
    return SYNERGY_CLUSTERS[4];
  }
  if (/relieve|clima|hidrograf|biogeográf|bioclim|medioambient|riesgos naturales|tierra/.test(text)) {
    return SYNERGY_CLUSTERS[0];
  }
  if (/población|demograf|migrac|agrari|rural|pesca|industr|terciari|urban|territorial|unión europea/.test(text)) {
    return SYNERGY_CLUSTERS[1];
  }
  if (/prehistoria|mesopotamia|egipto|grieg|roman|al-ándalus|andalus|feudal|medieval|navarra|reyes católicos/.test(text)) {
    return SYNERGY_CLUSTERS[2];
  }
  if (/descubrim|humanism|reforma|imperio|austria|felipe|ilustración|borbon|siglo xvii|siglo xviii/.test(text)) {
    return SYNERGY_CLUSTERS[3];
  }
  if (/revolución industrial|francesa|antiguo régimen|isabel ii|restauración|obrero|liberal|unificac/.test(text)) {
    return SYNERGY_CLUSTERS[5];
  }
  return SYNERGY_CLUSTERS[6];
}

export function getTopicSynergyInfo(
  topic: TopicItem,
  allTopics: TopicItem[]
): TopicSynergyInfo {
  const cluster = findClusterForTopic(topic);
  const padded = String(topic?.number ?? '01').padStart(2, '0');
  const idxInCluster = cluster.topicNumbers.indexOf(padded);

  const safeAll = Array.isArray(allTopics) ? allTopics : [];
  const byNum = new Map(safeAll.map((t) => [String(t?.number ?? '01').padStart(2, '0'), t]));
  const candidateNeighbors: TopicItem[] = [];

  if (idxInCluster >= 0) {
    const offsets = [-1, 1, -2, 2, -3, 3];
    for (const off of offsets) {
      const neighborNum = cluster.topicNumbers[idxInCluster + off];
      if (!neighborNum) continue;
      const found = byNum.get(neighborNum);
      if (found && found.id !== topic.id && !candidateNeighbors.some((n) => n.id === found.id)) {
        candidateNeighbors.push(found);
      }
      if (candidateNeighbors.length >= 3) break;
    }
  }

  if (candidateNeighbors.length < 2) {
    for (const t of allTopics) {
      if (t.id === topic.id || candidateNeighbors.some((n) => n.id === t.id)) continue;
      if (findClusterForTopic(t).id === cluster.id) {
        candidateNeighbors.push(t);
      }
      if (candidateNeighbors.length >= 3) break;
    }
  }

  const connectedTopics = candidateNeighbors.map((n) => ({
    id: n.id,
    number: n.number,
    title: n.title,
    selected: n.selected,
  }));

  const isAnchorTopic = [
    '04', '05', '06', '08', '14', '16', '18',
    '23', '25', '33', '35', '36',
    '38', '40', '45', '48', '49', '52',
    '58', '59', '60', '61', '63', '65', '66', '67', '68', '71', '72',
  ].includes(padded);

  const isSynergy2x1 =
    topic.synergyLabel === 'Sinergia 2x1' ||
    connectedTopics.length >= 2 ||
    isAnchorTopic;

  const connectedListText =
    connectedTopics.length > 0
      ? connectedTopics.map((c) => `Tema ${c.number}`).join(', ')
      : 'temas del mismo bloque';

  const selectionReason = topic.isNavarraSpecific
    ? `Tema con anclaje foral directo en Navarra; conecta con ${connectedListText} dentro de "${cluster.shortTag}".`
    : isAnchorTopic
      ? `Tema núcleo de alta rentabilidad ("2x1"): al dominarlo desbloqueas ${connectedListText} compartiendo marco teórico y cierre navarro.`
      : `Refuerza la red de "${cluster.shortTag}" enlazando directamente con ${connectedListText}.`;

  return {
    clusterId: cluster.id,
    clusterName: cluster.name,
    shortTag: cluster.shortTag,
    badgeCls: cluster.badgeCls,
    connectedTopics,
    whyConnected: cluster.whyConnected,
    reusableAnchor: cluster.reusableAnchor,
    selectionReason,
    isSynergy2x1,
  };
}

// Orden de prioridad estratégica dentro de cada bloque (priorizando cadenas 2x1 completas y clave foral)
const STRATEGIC_PRIORITY_ORDER: string[] = [
  // Geografía Física (tríada 04-05-06 + 07 + 17)
  '04', '05', '06', '07', '17', '02', '01', '03',
  // Geografía Humana & Territorio (eje población-territorio-UE)
  '14', '52', '18', '13', '08', '16', '15', '11', '12', '19', '10', '09',
  // Historia Antigua & Medieval + Reino de Navarra
  '36', '35', '25', '23', '26', '27', '32', '22', '20', '24', '28', '30', '31', '34', '29', '21',
  // Historia Moderna
  '38', '40', '45', '44', '42', '43', '37', '39', '41',
  // Historia del Arte (secuencia completa clave)
  '33', '59', '60', '61', '65', '62',
  // Siglo XIX & Liberalismo
  '48', '49', '68', '67', '46', '50', '69', '70', '47', '51', '53',
  // Siglo XX & Mundo Actual
  '72', '71', '58', '63', '66', '54', '57', '55', '56', '64',
];

const PRIORITY_INDEX = new Map(
  STRATEGIC_PRIORITY_ORDER.map((n, i) => [n, i])
);

export function buildRecommendedSynergySelection(
  topics: TopicItem[],
  targetTopics: number
): RecommendedSelectionResult {
  const goal = Math.max(1, Math.min(topics.length, Math.round(targetTopics)));

  const buckets: Record<MacroBlock4, TopicItem[]> = {
    Geografía: [],
    Historia: [],
    'Historia del Arte': [],
    'Mundo Actual': [],
  };

  for (const t of topics) {
    buckets[classifyTopicMacroBlock4(t)].push(t);
  }

  const scoreTopic = (t: TopicItem): number => {
    const padded = t.number.padStart(2, '0');
    const priIdx = PRIORITY_INDEX.get(padded);
    let score = priIdx !== undefined ? 200 - priIdx : 40;
    if (t.isNavarraSpecific) score += 28;
    if (t.status === 'ready') score += 22;
    else if (t.status === 'drafting') score += 10;
    return score;
  };

  for (const blockKey of Object.keys(buckets) as MacroBlock4[]) {
    buckets[blockKey].sort((a, b) => scoreTopic(b) - scoreTopic(a));
  }

  const total = Math.max(1, topics.length);
  const blockKeys: MacroBlock4[] = [
    'Geografía',
    'Historia',
    'Historia del Arte',
    'Mundo Actual',
  ];

  // Reparto proporcional garantizando presencia mínima de los 4 bloques si existen temas
  const quotas: Record<MacroBlock4, number> = {
    Geografía: 0,
    Historia: 0,
    'Historia del Arte': 0,
    'Mundo Actual': 0,
  };

  let assigned = 0;
  for (const key of blockKeys) {
    if (buckets[key].length === 0) continue;
    const exact = (buckets[key].length / total) * goal;
    const minFloor = goal >= 8 ? Math.min(buckets[key].length, key === 'Historia del Arte' ? 3 : 2) : 1;
    const q = Math.min(buckets[key].length, Math.max(minFloor, Math.round(exact)));
    quotas[key] = q;
    assigned += q;
  }

  // Ajustar si suma != goal
  while (assigned > goal) {
    const largestKey = [...blockKeys]
      .filter((k) => quotas[k] > 1)
      .sort((a, b) => quotas[b] - quotas[a])[0];
    if (!largestKey) break;
    quotas[largestKey] -= 1;
    assigned -= 1;
  }
  while (assigned < goal) {
    const candidateKey = [...blockKeys]
      .filter((k) => quotas[k] < buckets[k].length)
      .sort(
        (a, b) =>
          buckets[b].length / total -
          quotas[b] / goal -
          (buckets[a].length / total - quotas[a] / goal)
      )[0];
    if (!candidateKey) break;
    quotas[candidateKey] += 1;
    assigned += 1;
  }

  const selectedIds = new Set<string>();
  const recommendedTandas = new Map<string, 1 | 2 | 3 | 4>();
  const blockCounts: Record<MacroBlock4, number> = {
    Geografía: 0,
    Historia: 0,
    'Historia del Arte': 0,
    'Mundo Actual': 0,
  };
  const reasonsByTopicId = new Map<string, string>();

  for (const key of blockKeys) {
    const chosen = buckets[key].slice(0, quotas[key]);
    chosen.forEach((t) => {
      selectedIds.add(t.id);
      blockCounts[key] += 1;
      const tanda: 1 | 2 | 3 | 4 =
        key === 'Geografía'
          ? 1
          : key === 'Historia'
            ? Number.parseInt(t.number, 10) >= 46
              ? 3
              : 2
            : key === 'Historia del Arte'
              ? 3
              : 4;
      recommendedTandas.set(t.id, tanda);
    });
  }

  // Completar explicaciones usando las conexiones dentro del conjunto seleccionado
  const selectedTopicsList = topics.filter((t) => selectedIds.has(t.id));
  for (const t of selectedTopicsList) {
    const info = getTopicSynergyInfo(t, topics);
    const activeLinks = info.connectedTopics
      .filter((c) => selectedIds.has(c.id))
      .map((c) => `T${c.number}`);
    const linkPart =
      activeLinks.length > 0
        ? `Sinergia activa con ${activeLinks.join(', ')}`
        : `Pilar de ${info.shortTag}`;
    const extra = t.isNavarraSpecific
      ? ' · Clave Navarra'
      : t.status === 'ready'
        ? ' · Ya avanzado'
        : '';
    reasonsByTopicId.set(t.id, `${linkPart}${extra}`);
  }

  return {
    selectedIds,
    recommendedTandas,
    blockCounts,
    reasonsByTopicId,
  };
}
