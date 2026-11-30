import type { AppState, NormativaItem, SpecialtyId, SpecialtyOption, TopicItem } from '../types';
import { BOE_226_GEOGRAFIA_HISTORIA, BOE_226_SISTEMAS_INFORMATICOS } from './boe226Data';

export const SPECIALTIES: SpecialtyOption[] = [
  {
    id: 'geografia-historia',
    label: 'Geografía e Historia (Secundaria)',
    shortLabel: 'Geografía e Historia · Secundaria',
    defaultTotalTopics: 72,
  },
  {
    id: 'sistemas-informaticos',
    label: 'Técnico en Sistemas Informáticos (FP)',
    shortLabel: 'Técnico en Sistemas Informáticos · FP',
    defaultTotalTopics: 65,
  },
];

export const INITIAL_NORMATIVA: NormativaItem[] = [
  {
    id: 'df-67-2022',
    code: 'Decreto Foral 67/2022',
    title: 'Decreto Foral 67/2022 (Currículo Secundaria)',
    description: 'Estructura competencial, descriptores operativos y situaciones de aprendizaje en la CFN.',
    quote:
      'Decreto Foral 67/2022, Art. 8: Situaciones de aprendizaje vinculadas al análisis del entorno geográfico y paisajístico propio de la Comunidad Foral.',
    verified: true,
  },
  {
    id: 'of-64-2022',
    code: 'Orden Foral 64/2022',
    title: 'Orden Foral 64/2022 (Evaluación en Navarra)',
    description: 'Criterios de calificación continua, medidas de refuerzo y promoción.',
    quote:
      'Orden Foral 64/2022, Art. 5: Evaluación continua, formativa e integradora referida al grado de desarrollo de las competencias específicas.',
    verified: true,
  },
  {
    id: 'df-72-2021',
    code: 'Decreto Foral 72/2021',
    title: 'Decreto Foral 72/2021 (Atención a la Diversidad)',
    description: 'DUA, CREENA y protocolos específicos de inclusión en centros forales.',
    quote:
      'Decreto Foral 72/2021: Principios del Diseño Universal para el Aprendizaje (DUA) y respuesta educativa inclusiva en colaboración con el CREENA.',
    verified: true,
  },
  {
    id: 'instrucciones-2024',
    code: 'Instrucciones 2024-2025',
    title: 'Instrucciones de Inicio de Curso 2024-2025',
    description: 'Ratios, digitalización docente (Educa Navarra) y plan de contingencia.',
    quote:
      'Resolución de Inicio de Curso 2024-2025 del Departamento de Educación de Navarra: Competencia Digital Docente e integración de Educa Portal.',
    verified: false,
  },
  {
    id: 'lf-14-2020',
    code: 'Ley Foral 14/2020',
    title: 'Ley Foral 14/2020 (Cambio Climático y Transición)',
    description: 'Marco territorial sostenible en Navarra: Bardenas Reales, Cuenca de Pamplona y Pirineos.',
    quote:
      'Ley Foral 14/2020: Cambio climático y transición ecológica en el marco territorial de Navarra (Bardenas Reales y Pirineos).',
    verified: false,
  },
];

const TOPIC_04_INTRO = `El análisis del espacio geográfico peninsular constituye el eje vertebrador de la Geografía Física en la Educación Secundaria Obligatoria. Conforme al Decreto Foral 67/2022 por el que se establece el currículo de la ESO en Navarra, la comprensión de las grandes unidades morfoestructurales permite al alumnado interpretar el territorio como un sistema vivo donde interactúan litología, relieve y actividad antrópica.`;

const TOPIC_04_BODY = `1. EVOLUCIÓN GEOLÓGICA Y LITOLOGÍA PENINSULAR
El zócalo herciniano paleozoico actúa como armazón central de la Península Ibérica, arrasado en penillanura tras el plegamiento varisco del Carbonífero. Posteriormente, la transgresión marina mesozoica depositó potentes estratos calizos en sus márgenes orientales. Finalmente, las orogenias alpina y herciniana determinaron el basculamiento hacia el Atlántico y la configuración de las tres grandes áreas litológicas:
- Área silícea: rocas paleozoicas resistentes (granito, pizarra, cuarcita) en el tercio occidental peninsular y, en Navarra, en el macizo paleozoico de Cinco Villas y Quinto Real.
- Área caliza: sedimentos mesozoicos plegados en forma de "Z" invertida desde los Montes Vascos y Pirineos hasta las Béticas. En Navarra conforma las sierras prepirenaicas (Urbasa, Andía, Leyre y Aralar) con un rico modelado kárstico.
- Área arcillosa: materiales sedimentarios poco coherentes del Terciario y Cuaternario en las cuencas interiores y depresiones exteriores. Su máxima expresión foral se localiza en la Ribera tudelana y el corredor del Ebro.

2. LAS GRANDES UNIDADES MORFOESTRUCTURALES
- La Meseta Central y sus unidades interiores: dividida por el Sistema Central (horst fallado de estructura germánica) y los Montes de Toledo, separando las submesetas Norte y Sur.
- Los rebordes montañosos de la Meseta: Macizo Galaico-Leonés, Cordillera Cantábrica (transición silíceo-caliza), Sistema Ibérico (borde oriental) y Sierra Morena (escalón tectónico meridional).
- Las cordilleras alpinas exteriores: Pirineos y Sistemas Béticos (divididos en Cordillera Penibética y Subbética, separadas por el surco intrabético). En los Pirineos destaca la transición geomorfológica hacia los Valles Pirenaicos navarros (Roncal, Salazar y Aezkoa), modelados por el glaciarismo cuaternario.
- Las depresiones terciarias exteriores: la Depresión del Ebro (cuenca de antepaís rellena de sedimentos continentales y terrazas fluviales en la Ribera) y la Depresión del Guadalquivir, abierta al Atlántico.`;

const TOPIC_04_CONCLUSION = `En conclusión, el relieve peninsular no es un escenario estático, sino un recurso y condicionante directo para la sostenibilidad territorial y la ordenación de usos del suelo. En el aula de 3.º de ESO en Navarra, este tema se concreta en una Situación de Aprendizaje interdisciplinar orientada al análisis cartográfico con herramientas GIS de la Cuenca de Pamplona y el Parque Natural de Urbasa-Andía, aplicando principios DUA del Decreto Foral 72/2021 y la Ley Foral 14/2020.`;

export const INITIAL_TOPICS: TopicItem[] = [
  {
    id: 'tema-04',
    number: '04',
    title: 'El relieve peninsular y sus unidades morfoestructurales',
    block: 'Geografía Física',
    status: 'ready',
    synergyWith: 'Tema 05 y Tema 06',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Saberes Criterio 2.1',
    aulaApplication: 'Salida de campo Bardenas Reales / Pirineo Navarro (ODS 15).',
    tribunalTip:
      'Cita siempre la transición geomorfológica desde la Depresión del Ebro hasta el Pirineo axil navarro.',
    intro: TOPIC_04_INTRO,
    body: TOPIC_04_BODY,
    conclusion: TOPIC_04_CONCLUSION,
    mnemonics: [
      {
        id: 'mn-04-1',
        title: 'Acrónimo Rebordes Meseta: "G-C-I-M"',
        detail: 'Galaico-leonés, Cantábrica, Ibérico, Morena (orden geográfico de Norte a Sur).',
      },
      {
        id: 'mn-04-2',
        title: 'Tríada Litológica Navarra:',
        detail: 'Silíceo (Macizo de Cinco Villas) → Calizo (Sierras prepirenaicas) → Arcilloso (Ribera Ebro).',
      },
    ],
    sources: [
      { id: 'src-04-1', name: 'IGN_Geografia_Fisica_Espana.pdf', pages: 'Pág 42-58' },
      { id: 'src-04-2', name: 'Guia_Didactica_Geografia_CFN.pdf', pages: 'Pág 12' },
    ],
    lastModified: 'ayer',
    lastStudiedDaysAgo: 7,
    nextReviewStage: 'R3',
  },
  {
    id: 'tema-05',
    number: '05',
    title: 'Los climas de España y su diversidad biogeográfica',
    block: 'Geografía Física',
    status: 'drafting',
    synergyWith: 'Tema 04',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Bloque Sostenibilidad',
    aulaApplication: 'Climogramas comparados: Doneztebe (oceánico), Pamplona (transición) y Tudela (mediterráneo continental).',
    tribunalTip:
      'Aprovecha la misma introducción territorial y cierre GIS que en el Tema 04 para ahorrar tiempo de redacción.',
    intro: `El mosaico climático y biogeográfico de la Península Ibérica responde a su posición latitudinal en la zona templada y a la disposición periférica del relieve estudiada en el bloque geomorfológico. Siguiendo el Decreto Foral 67/2022, analizar la dinámica atmosférica permite comprender la diversidad de paisajes navarros desde la regata del Bidasoa hasta la Ribera del Ebro.`,
    body: `1. FACTORES TERMODINÁMICOS Y GEOGRÁFICOS DEL CLIMA
La circulación general atmosférica (Corriente en Chorro o Jet Stream) y los centros de acción (Anticiclón de las Azores y borrascas del frente polar) regulan la alternancia estacional. La altitud del Pirineo y el efecto Foehn generan fuertes gradientes pluviométricos en menos de 120 km dentro de Navarra.

2. DOMINIOS CLIMÁTICOS Y VEGETACIÓN POTENCIAL
- Clima Oceánico (Norte peninsular y Vertiente Cantábrica de Navarra): precipitaciones superiores a 1.000 mm, hayedos y robledales (Selva de Irati y Señorío de Bertiz).
- Clima Mediterráneo continentalizado e interior: amplitud térmica acusada, encinares y coscojares en la Zona Media y estepa halófila en Bardenas Reales.
- Clima de Alta Montaña: pisos bioclimáticos del Pirineo navarro (Larra-Belagua).`,
    conclusion: `En el aula navarra (DF 67/2022 y Ley Foral 14/2020), el estudio de los climogramas de Meteored/Gobierno de Navarra articula una Situación de Aprendizaje sobre adaptación al cambio climático y riesgos de sequía en la Cuenca de Pamplona y la Ribera.`,
    mnemonics: [
      {
        id: 'mn-05-1',
        title: 'Gradiente Climático Foral "B-P-T"',
        detail: 'Bidasoa (Oceánico húmedo) → Pamplona (Submediterráneo transición) → Tudela (Continental semiárido).',
      },
    ],
    sources: [
      { id: 'src-05-1', name: 'AEMET_Atlas_Climatico_Navarra.pdf', pages: 'Pág 18-31' },
    ],
    lastModified: 'hoy',
    lastStudiedDaysAgo: 1,
    nextReviewStage: 'R1',
  },
  {
    id: 'tema-36',
    number: '36',
    title: 'El Reino de Navarra en la Edad Media: instituciones y fueros',
    block: 'Historia Foral',
    status: 'ready',
    synergyWith: 'Tema 35',
    synergyLabel: 'Navarra Específico',
    isNavarraSpecific: true,
    tanda: 2,
    selected: true,
    normativaCode: 'LORAFNA 1982 + Ley Foral 2/2018',
    aulaApplication: 'Trabajo por proyectos: Las Cortes de Olite y el pactismo foral.',
    tribunalTip:
      'Alta probabilidad de valoración positiva por tribunal local si citas el Fuero General de Navarra y la Cámara de Comptos (1365).',
    intro: `La articulación institucional del Reino de Navarra durante la Baja Edad Media constituye un ejemplo paradigmático de monarquía pactista en la Europa occidental. De acuerdo con el Decreto Foral 67/2022 y el respeto a la singularidad histórica reconocida en la LORAFNA (1982), su estudio dota al alumnado de referentes clave sobre el origen del derecho público foral.`,
    body: `1. DE REINO DE PAMPLONA A REINO DE NAVARRA Y DINASTÍAS
Desde la dinastía Jimena (Sancho III el Mayor) hasta las casas francesas (Champaña, Évreux con Carlos III el Noble), la consolidación territorial fijó la frontera y las merindades históricas (Pamplona, Estella, Tudela, Sangüesa y Olite).

2. EL PACTISMO Y LAS INSTITUCIONES FORALES
- El Fuero General de Navarra (siglo XIII): compilación consuetudinaria que limitaba el poder regio mediante el juramento previo ("Antes fueron leyes que reyes").
- Las Cortes del Reino (Tres Brazos: eclesiástico, militar/nobleza y universidades/buenas villas).
- El Consejo Real, la Cort Mayor y la Cámara de Comptos (creada en 1365 por Carlos II para fiscalizar la hacienda regia).`,
    conclusion: `En Secundaria en Navarra (DF 67/2022), la recreación histórica de las Cortes reunidas en el Palacio Real de Olite permite trabajar la competencia ciudadana y el análisis de fuentes primarias medievales con medidas inclusivas del DF 72/2021.`,
    mnemonics: [
      {
        id: 'mn-36-1',
        title: '5 Merindades: "P-E-T-S-O"',
        detail: 'Pamplona, Estella, Tudela, Sangüesa y Olite (creada en 1407 por Carlos III).',
      },
      {
        id: 'mn-36-2',
        title: 'Año Cámara de Comptos: 1365',
        detail: 'Carlos II el Malo · Tribunal de cuentas más antiguo de España.',
      },
    ],
    sources: [
      { id: 'src-36-1', name: 'Fuero_General_Navarra_Edicion_Critica.pdf', pages: 'Pág 8-29' },
      { id: 'src-36-2', name: 'Archivo_Real_General_Navarra_Fuentes.pdf', pages: 'Pág 4-15' },
    ],
    lastModified: 'hace 3 días',
    lastStudiedDaysAgo: 3,
    nextReviewStage: 'R2',
  },
  {
    id: 'tema-52',
    number: '52',
    title: 'La población española y dinámica demográfica actual',
    block: 'Geografía Humana',
    status: 'ready',
    synergyWith: 'Tema 53',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 2,
    selected: true,
    normativaCode: 'DF 72/2021 (Inclusión y Entorno)',
    aulaApplication: 'Evolución demográfica comarcas de Navarra (Ribera vs Pirineos).',
    tribunalTip:
      'Incluye datos recientes del Instituto de Estadística de Navarra (Nastat) comparando el Valle de Roncal con la Cuenca de Pamplona.',
    intro: `La estructura y dinámica demográfica española refleja la transición hacia un régimen postindustrial caracterizado por el envejecimiento y la polarización territorial. En el marco del Decreto Foral 67/2022 y el DF 72/2021, analizar los contrastes internos permite sensibilizar al alumnado ante el reto demográfico y la cohesión territorial en la Comunidad Foral.`,
    body: `1. EVOLUCIÓN Y REGÍMENES DEMOGRÁFICOS
Del régimen antiguo al moderno: caída de la fecundidad por debajo del nivel de reemplazo (1,16 hijos/mujer) y elevada esperanza de vida. El saldo migratorio actúa como principal motor de crecimiento vegetativo compensatorio.

2. DESEQUILIBRIOS TERRITORIALES Y CASO NAVARRO
Concentración en la Cuenca de Pamplona (más del 55% de la población foral) y eje industrial del Ebro-Tudela frente al despoblamiento de los valles pirenaicos (Roncal, Salazar) y Tierra Estella.`,
    conclusion: `Mediante Situaciones de Aprendizaje basadas en pirámides de población del Nastat (DF 67/2022 y OF 64/2022), el alumnado formula propuestas de desarrollo rural sostenible para frenar la despoblación en las comarcas de montaña navarras.`,
    mnemonics: [
      {
        id: 'mn-52-1',
        title: 'Eje Demográfico Foral "55 - R - P"',
        detail: '55% en Cuenca de Pamplona · Dinamismo agrícola-industrial en Ribera · Reto demográfico en Pirineos.',
      },
    ],
    sources: [
      { id: 'src-52-1', name: 'NASTAT_Poblacion_Comarcas_2024.pdf', pages: 'Pág 3-14' },
    ],
    lastModified: 'hace 5 días',
    lastStudiedDaysAgo: 5,
    nextReviewStage: 'R2',
  },
  {
    id: 'tema-06',
    number: '06',
    title: 'La hidrografía española: vertientes, regímenes fluviales y recursos',
    block: 'Geografía Física',
    status: 'ready',
    synergyWith: 'Tema 04 y Tema 05',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Saberes Geografía',
    aulaApplication: 'La divisoria de aguas en Navarra: Bidasoa (cantábrica) vs Arga/Aragón/Ebro (mediterránea).',
    tribunalTip: 'Navarra es un laboratorio hídrico único con doble vertiente en pocos kilómetros.',
    intro: `La red hidrográfica peninsular sintetiza la estrecha dependencia entre el armazón morfoestructural y la dinámica climática. Conforme al Decreto Foral 67/2022, estudiar las cuencas y los regímenes fluviales capacita al alumnado para valorar la gestión sostenible del agua en la Comunidad Foral.`,
    body: `1. FACTORES DE LOS REGÍMENES FLUVIALES
Relieve (asimetría hacia el Atlántico), clima (regímenes nival, pluvio-nival y pluvial mediterráneo) y litología kárstica (acuíferos de Urbasa-Andía y nacedero del Urederra).

2. VERTIENTES PENINSULARES Y RED NAVARRA
- Vertiente cantábrica: ríos cortos, caudalosos y regulares (Bidasoa).
- Vertiente mediterránea: el Ebro y sus afluentes pirenaicos navarros (Arga, Ega, Aragón-Irati) de régimen pluvio-nival.`,
    conclusion: `En 3.º de ESO en Navarra, la Situación de Aprendizaje analiza los caudales ecológicos de la Confederación Hidrográfica del Ebro y el impacto del Canal de Navarra bajo el prisma de la Ley Foral 14/2020.`,
    mnemonics: [
      {
        id: 'mn-06-1',
        title: 'Afluentes Navarros del Ebro: "E-A-A"',
        detail: 'Ega (Tierra Estella), Arga (Pamplona), Aragón (Sangüesa-Pirineo).',
      },
    ],
    sources: [{ id: 'src-06-1', name: 'CHE_Cuenca_Ebro_Navarra.pdf', pages: 'Pág 10-22' }],
    lastModified: 'hace 2 días',
    lastStudiedDaysAgo: 2,
    nextReviewStage: 'R2',
  },
  {
    id: 'tema-01',
    number: '01',
    title: 'La Tierra en el universo y la representación cartográfica',
    block: 'Geografía Física',
    status: 'ready',
    synergyWith: 'Tema 02',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Competencia Digital',
    aulaApplication: 'Uso de SITNA (Sistema de Información Territorial de Navarra) e IDENA en 1.º ESO.',
    tribunalTip: 'Citar el visor cartográfico SITNA/IDENA del Gobierno de Navarra marca la diferencia.',
    intro: `La representación cartográfica constituye el lenguaje instrumental por excelencia de la ciencia geográfica. Bajo el Decreto Foral 67/2022, la alfabetización espacial mediante sistemas digitales prepara al alumnado navarro para interpretar escalas, proyecciones y coordenadas.`,
    body: `1. MOVIMIENTOS TERRESTRES Y RED GEOGRÁFICA
Rotación, traslación, husos horarios, meridianos y paralelos.

2. PROYECCIONES Y SISTEMAS DE INFORMACIÓN GEOGRÁFICA (GIS)
Proyecciones cilíndricas (Mercator, UTM), cónicas y acimutales. Aplicación de la cartografía digital abierta mediante IDENA/SITNA.`,
    conclusion: `En el aula foral se diseña una Situación de Aprendizaje de orientación topográfica con mapas 1:25.000 de la Cuenca de Pamplona aplicando la OF 64/2022.`,
    mnemonics: [
      {
        id: 'mn-01-1',
        title: 'Proyecciones "C-C-A"',
        detail: 'Cilíndrica (ecuatoriales), Cónica (latitudes medias como Navarra), Acimutal (polares).',
      },
    ],
    sources: [{ id: 'src-01-1', name: 'IDENA_Guia_Cartografia_Navarra.pdf', pages: 'Pág 1-14' }],
    lastModified: 'hace 6 días',
    lastStudiedDaysAgo: 6,
    nextReviewStage: 'R3',
  },
  {
    id: 'tema-02',
    number: '02',
    title: 'Los grandes conjuntos bioclimáticos de la Tierra y paisajes naturales',
    block: 'Geografía Física',
    status: 'ready',
    synergyWith: 'Tema 01 y Tema 05',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · ODS 13 y 15',
    aulaApplication: 'Comparativa global-local: desiertos fríos/cálidos frente a Bardenas Reales (Reserva de la Biosfera).',
    tribunalTip: 'Enlaza los biomas mundiales con la Reserva de la Biosfera de Bardenas Reales y el hayedo de Irati.',
    intro: `Los grandes biomas terrestres reflejan la interacción zonal entre radiación solar, circulación atmosférica y cobertura vegetal. Conforme al Decreto Foral 67/2022, esta visión planetaria se transfiere al aula mediante el contraste con los ecosistemas navarros.`,
    body: `1. ZONA CÁLIDA, TEMPLADA Y FRÍA
Selva ecuatorial, sabana, desiertos subtropicales, bosque caducifolio, mediterráneo, taiga y tundra.

2. CONSERVACIÓN Y RED NATURA 2000 EN NAVARRA
Protección de ecosistemas representativos: Irati (bosque templado), Bardenas (estepario) y Larra (alpino).`,
    conclusion: `Situación de Aprendizaje orientada a la custodia del territorio y los ODS 13 y 15 con evaluación formativa según OF 64/2022.`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 4 días',
    lastStudiedDaysAgo: 4,
    nextReviewStage: 'R2',
  },
  {
    id: 'tema-08',
    number: '08',
    title: 'El espacio rural y los paisajes agrarios en España y Europa',
    block: 'Geografía Humana',
    status: 'ready',
    synergyWith: 'Tema 09',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Desarrollo Sostenible',
    aulaApplication: 'Regadío de la Ribera (huerta de Tudela) frente a policultivo atlántico de Baztan.',
    tribunalTip: 'Distingue claramente la PAC actual y las Denominaciones de Origen navarras (DO Navarra, Espárrago, Idiazabal).',
    intro: `Los paisajes agrarios constituyen la síntesis histórica entre las condiciones físicas del medio y las estructuras socioeconómicas del mundo rural. En Navarra, la coexistencia de la Navarra húmeda atlántica y la Ribera mediterránea ofrece un marco idóneo para la comprensión competencial del DF 67/2022.`,
    body: `1. FACTORES FÍSICOS Y HUMANOS DEL ESPACIO AGRARIO
Estructura de la propiedad (minifundio norteño frente a explotaciones medias del Ebro) y Política Agraria Común (PAC 2023-2027).

2. TIPOLOGÍA DE PAISAJES AGRARIOS
Paisaje atlántico (ganadería extensiva en Baztan-Bidasoa), paisaje mediterráneo de regadío (Ribera de Navarra) y agricultura ecológica certificada.`,
    conclusion: `Proyecto didáctico sobre soberanía alimentaria, circuitos cortos de comercialización y DUA (DF 72/2021) en 3.º de ESO.`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 8 días',
    lastStudiedDaysAgo: 8,
    nextReviewStage: 'R3',
  },
  {
    id: 'tema-14',
    number: '14',
    title: 'La ciudad: morfología, estructura urbana y sistema de ciudades',
    block: 'Geografía Humana',
    status: 'ready',
    synergyWith: 'Tema 52',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Agenda Urbana',
    aulaApplication: 'Plano urbano de Pamplona: Casco Antiguo medieval, Ensanches de Cortázar y Mendillorri/Ripagaina.',
    tribunalTip: 'Usar el plano histórico de Pamplona (Ciudadela, I y II Ensanche) demuestra dominio de la realidad foral.',
    intro: `El fenómeno urbano concentra los mayores flujos de población, innovación y consumo energético del mundo contemporáneo. El currículo foral (DF 67/2022) promueve la lectura crítica de la ciudad como espacio de convivencia y sostenibilidad.`,
    body: `1. MORFOLOGÍA URBANA Y PLANOS HISTÓRICOS
Plano irregular medieval, ortogonal de los Ensanches decimonónicos y áreas periurbanas actuales. Caso de Pamplona: Casco Antiguo, Primer y Segundo Ensanche y ecociudades periféricas.

2. JERARQUÍA URBANA Y METROPOLIZACIÓN
Eje del Ebro y área metropolitana de la Comarca de Pamplona (Mancomunidad y transporte comarcal).`,
    conclusion: `Itinerario urbano didáctico por los ensanches de Pamplona analizando movilidad sostenible y cohesión social (DF 72/2021).`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 9 días',
    lastStudiedDaysAgo: 9,
    nextReviewStage: 'R3',
  },
  {
    id: 'tema-24',
    number: '24',
    title: 'La Península Ibérica en la Antigüedad: pueblos prerromanos y romanización',
    block: 'Historia Antigua',
    status: 'ready',
    synergyWith: 'Tema 25',
    synergyLabel: 'Navarra Específico',
    isNavarraSpecific: true,
    tanda: 1,
    selected: true,
    normativaCode: 'DF 67/2022 · Patrimonio Histórico',
    aulaApplication: 'Yacimientos romanos en Navarra: Pompaelo, Andelo (Mendigorría), Santa Criz (Eslava) y Los Bañales.',
    tribunalTip: 'Citar la Mano de Irulegi y la ciudad romana de Andelo aporta rigor y actualidad arqueológica navarra.',
    intro: `El tránsito de las culturas prerromanas hacia la integración en el orbe romano supuso la primera gran articulación jurídica, lingüística y urbana de la Península Ibérica. En el territorio de los antiguos vascones, este proceso dejó un patrimonio arqueológico de primer orden recogido en los saberes del DF 67/2022.`,
    body: `1. PUEBLOS PRERROMANOS Y EL ÁREA VASCONA
Íberos, celtas, celtíberos y vascones (testimonios epigráficos como la Mano de Irulegi).

2. CONQUISTA Y ROMANIZACIÓN DEL VALLE DEL EBRO
Fundación de Pompaelo (75-74 a.C.), calzadas (iter XXXIV), red hidráulica de Andelo y villas tardoimperiales como Arellano y Liédena.`,
    conclusion: `Situación de Aprendizaje en 1.º de ESO con visita virtual/presencial al Museo de Navarra y Andelo, evaluada con rúbrica competencial (OF 64/2022).`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 5 días',
    lastStudiedDaysAgo: 5,
    nextReviewStage: 'R2',
  },
  {
    id: 'tema-35',
    number: '35',
    title: 'Los reinos cristianos peninsulares hasta el siglo XIII: organización y repoblación',
    block: 'Historia Medieval',
    status: 'ready',
    synergyWith: 'Tema 36',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 2,
    selected: true,
    normativaCode: 'DF 67/2022 · Edad Media',
    aulaApplication: 'Camino de Santiago Francés por Navarra (Roncesvalles, Puente la Reina, Estella) y cartas pueblas.',
    tribunalTip: 'Conecta los burgos de francos de Estella y Pamplona con el Tema 36.',
    intro: `La génesis y expansión de los núcleos cristianos peninsulares entre los siglos VIII y XIII configuró la pluralidad política e institucional de la España medieval. En Navarra, el Reino de Pamplona y la ruta jacobea impulsaron una intensa transformación urbana y jurídica.`,
    body: `1. NÚCLEOS OCCIDENTALES Y PIRENAICOS
Asturias-León, Castilla, Aragón, Condados Catalanes y Reino de Pamplona (Íñigo Arista y Sancho Garcés III).

2. MODELOS DE REPOBLACIÓN Y CAMINO DE SANTIAGO
Presura, concejos y fueros de francos (Fuero de Jaca aplicado a Estella y Burgo de San Cernin en Pamplona).`,
    conclusion: `Trabajo cooperativo sobre el Camino de Santiago como eje de intercambio cultural europeo en Navarra (DF 67/2022).`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 4 días',
    lastStudiedDaysAgo: 4,
    nextReviewStage: 'R2',
  },
  {
    id: 'tema-44',
    number: '44',
    title: 'La Monarquía Hispánica en el siglo XVI: Carlos I y Felipe II',
    block: 'Historia Moderna',
    status: 'ready',
    synergyWith: 'Tema 45',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 2,
    selected: true,
    normativaCode: 'DF 67/2022 · Edad Moderna',
    aulaApplication: 'La incorporación de Navarra a la Corona de Castilla (1512-1515) y el mantenimiento del Virreinato y las Cortes.',
    tribunalTip: 'Matiza la condición de "reino separado e incorporado aeque principaliter" tras 1515.',
    intro: `La articulación de la Monarquía Compuesta bajo los Austrias Mayores supuso el apogeo geopolítico hispánico junto a complejos equilibrios institucionales internos. Para Navarra, el reinado de Carlos I consolidó su estatuto jurídico como reino virreinal con Cortes propias.`,
    body: `1. POLÍTICA INTERIOR Y MODELO POLISINODIAL
Comunidades, Germanías y sistema de Consejos. En Navarra: asedio de Pamplona (1521), batalla de Noáin y respeto a los Fueros bajo la figura del Virrey.

2. POLÍTICA EXTERIOR Y CONFLICTOS RELIGIOSOS
Hegemonía frente a Francia, Imperio Otomano, protestantismo alemán y sublevación de Flandes.`,
    conclusion: `Análisis de fuentes documentales del siglo XVI en el aula de 2.º de ESO y Bachillerato en Navarra aplicando criterios LOMLOE.`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 6 días',
    lastStudiedDaysAgo: 6,
    nextReviewStage: 'R3',
  },
  {
    id: 'tema-61',
    number: '61',
    title: 'El arte románico y gótico en Europa y en la Península Ibérica',
    block: 'Historia del Arte',
    status: 'drafting',
    synergyWith: 'Tema 35 y Tema 36',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: true,
    tanda: 3,
    selected: true,
    normativaCode: 'DF 67/2022 · Patrimonio Foral',
    aulaApplication: 'Románico jacobeo navarro (San Martín de Unx, Torres del Río, Eunate, Leyre) y Catedral gótica de Pamplona.',
    tribunalTip: 'Relaciona directamente el claustro de la Catedral de Pamplona con el reinado de Carlos III (Tema 36).',
    intro: `Los estilos románico y gótico constituyen la expresión plástica de la cristiandad medieval en su tránsito de una sociedad rural monástica hacia el auge urbano y burgués. Navarra conserva uno de los conjuntos medievales mejor preservados a lo largo de la ruta jacobea.`,
    body: `1. ARQUITECTURA Y ESCULTURA ROMÁNICA
Bóveda de cañón, arcos de medio punto y función didáctica de las portadas. En Navarra: Monasterio de Leyre, San Miguel de Estella y Santa María de Eunate.

2. LA REVOLUCIÓN GÓTICA DE LA LUZ
Arco apuntado, bóveda de crucería y arbotantes. En Navarra: Catedral de Santa María la Real de Pamplona y su claustro gótico.`,
    conclusion: `Propuesta de análisis iconográfico colaborativo aplicando diseño universal (DF 72/2021) con visitas al patrimonio local.`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 2 días',
    lastStudiedDaysAgo: 2,
    nextReviewStage: 'R1',
  },
  {
    id: 'tema-68',
    number: '68',
    title: 'La construcción del Estado Liberal en España (1833-1874)',
    block: 'Historia Contemporánea',
    status: 'drafting',
    synergyWith: 'Tema 69',
    synergyLabel: 'Navarra Específico',
    isNavarraSpecific: true,
    tanda: 3,
    selected: true,
    normativaCode: 'LORAFNA + Ley Paccionada 1841',
    aulaApplication: 'Las Guerras Carlistas en Navarra y la Ley Paccionada de 1841 (paso de Reino a Provincia Foral).',
    tribunalTip: 'Citar la Ley de Modificación de Fueros de 1841 (Ley Paccionada) es imprescindible en Navarra.',
    intro: `El desmantelamiento del Antiguo Régimen y la edificación del Estado Liberal español estuvieron marcados por la tensión entre centralismo constitucional y pervivencia foral. En Navarra, este periodo redefinió su encaje jurídico-administrativo mediante la Ley Paccionada de 1841.`,
    body: `1. REGENCIAS, CARLISMO Y DESAMORTIZACIÓN
Primera Guerra Carlista en el frente norte (Zumalacárregui, Convenio de Vergara 1839) y desamortizaciones de Mendizábal y Madoz.

2. LA LEY PACCIONADA DE 1841 Y EL SEXENIO DEMOCRÁTICO
Transformación de Reino en Provincia Foral manteniendo autonomía fiscal (Convenio Económico) y Diputación Foral.`,
    conclusion: `Debate estructurado en 4.º de ESO y 2.º de Bachillerato sobre evolución constitucional y pactismo foral.`,
    mnemonics: [],
    sources: [],
    lastModified: 'hace 1 día',
    lastStudiedDaysAgo: 1,
    nextReviewStage: 'R1',
  },
  {
    id: 'tema-70',
    number: '70',
    title: 'La Restauración borbónica (1874-1923) y la crisis del sistema canovista',
    block: 'Historia Contemporánea',
    status: 'pending',
    synergyWith: 'Tema 68',
    synergyLabel: 'Sinergia 2x1',
    isNavarraSpecific: false,
    tanda: 4,
    selected: true,
    normativaCode: 'DF 67/2022 · Historia Contemporánea',
    aulaApplication: 'La Gamazada (1893-1894) como movilización foral navarra en defensa del Convenio Económico.',
    tribunalTip: 'Mencionar La Gamazada de 1893 conecta brillantemente la historia nacional con la memoria cívica navarra.',
    intro: `El sistema político de la Restauración ideado por Cánovas del Castillo garantizó cinco décadas de estabilidad formal mediante el turnismo bipartidista, aunque sustentado en el caciquismo electoral.`,
    body: `1. CONSTITUCIÓN DE 1876 Y TURNISMO
Alternancia entre el Partido Conservador y el Partido Liberal; crisis del 98 y regeneracionismo.

2. REGIONALISMOS Y LA GAMAZADA EN NAVARRA (1893)
Reacción institucional y popular en Navarra frente al proyecto presupuestario del ministro Germán Gamazo.`,
    conclusion: `Análisis de prensa histórica navarra de finales del siglo XIX como Situación de Aprendizaje competencial.`,
    mnemonics: [],
    sources: [],
    lastModified: 'pendiente',
    lastStudiedDaysAgo: 14,
    nextReviewStage: 'R4',
  },
];

const initialTopicMap = new Map(INITIAL_TOPICS.map((t) => [t.number, t]));

export const ALL_INITIAL_TOPICS: TopicItem[] = BOE_226_GEOGRAFIA_HISTORIA.map((boe, idx): TopicItem => {
  const existing = initialTopicMap.get(boe.n);
  const num = boe.n;
  const isNavarra = num === '04' || num === '05' || num === '06' || num === '14' || num === '25' || num === '35' || num === '36' || num === '68' || num === '70' || num === '72';
  const tanda: 1 | 2 | 3 | 4 = idx < 7 ? 1 : idx < 14 ? 2 : idx < 21 ? 3 : 4;
  const isReady = idx < 11;
  const isDrafting = idx >= 11 && idx < 20;

  if (existing) {
    return {
      ...existing,
      title: boe.title,
      block: boe.block,
      selected: idx < 28,
    };
  }

  return {
    id: `tema-${num}`,
    number: num,
    title: boe.title,
    block: boe.block,
    status: isReady ? 'ready' : isDrafting ? 'drafting' : 'pending',
    synergyWith: idx > 0 ? `Tema ${BOE_226_GEOGRAFIA_HISTORIA[idx - 1].n}` : null,
    synergyLabel: idx % 3 === 0 ? 'Sinergia 2x1' : isNavarra ? 'Navarra Específico' : null,
    isNavarraSpecific: isNavarra,
    tanda,
    selected: idx < 28,
    normativaCode: 'DF 67/2022 · Currículo CFN',
    aulaApplication: `Situación de Aprendizaje contextualizada en Navarra para el bloque de ${boe.block} (DF 67/2022).`,
    tribunalTip: `Vincula los saberes básicos de ${boe.block} con el entorno foral de Navarra y principios DUA (DF 72/2021).`,
    intro: `El estudio de "${boe.title}" constituye un eje curricular esencial dentro del bloque ${boe.block}. Conforme al Decreto Foral 67/2022, su desarrollo en Educación Secundaria y Bachillerato en Navarra impulsa competencias clave y el pensamiento histórico-geográfico riguroso.`,
    body: `1. MARCO CONCEPTUAL Y CIENTÍFICO\nDesarrollo sistemático y fundamentado de los epígrafes clave de ${boe.title}.\n\n2. ANÁLISIS ESPECÍFICO Y DIMENSIÓN NAVARRA\nArticulación peninsular y proyección directa en la realidad socio-espacial e histórica de la Comunidad Foral de Navarra.`,
    conclusion: `En el marco curricular navarro (DF 67/2022 y OF 64/2022), este tema se plasma en una Situación de Aprendizaje inclusiva (DF 72/2021) orientada a la evaluación formativa y competencial.`,
    mnemonics: [
      {
        id: `mn-gh-${num}-1`,
        title: `Esquema clave Tema ${num}`,
        detail: 'Marco conceptual -> Evolución diacrónica / espacial -> Concreción Navarra.',
      },
    ],
    sources: [],
    lastModified: isReady ? 'hoy' : 'pendiente',
    lastStudiedDaysAgo: isReady ? 2 : 12,
    nextReviewStage: isReady ? 'R2' : 'R1',
  };
});

export const DEFAULT_BLANK_SHEET_TEXT = `INTRODUCCIÓN:
El relieve español como base territorial. Marco en Navarra con el Decreto Foral 67/2022.

1. FORMACIÓN GEOLÓGICA:
Zócalo paleozoico herciniano roto en bloques. Orogenia alpina crea los Pirineos y Sistemas Béticos. Tres áreas:
- Silícea: granito en el oeste peninsular y macizo de Cinco Villas en Navarra.
- Caliza: calizas en forma de Z invertida y prepirineo navarro.
- Arcillosa: cuencas sedimentarias y Ribera de Navarra (Tudela).

2. UNIDADES MORFOESTRUCTURALES:
- Meseta Central interior dividida por Sistema Central y Montes de Toledo.
- Rebordes montañosos: Macizo Galaico, Cordillera Cantábrica, Sistema Ibérico y Sierra Morena.
- Cordilleras exteriores: Pirineos (eje axil y prepirineo) y Béticas.
- Depresiones: Ebro y Guadalquivir.`;

export const INITIAL_NORMATIVA_FP: NormativaItem[] = [
  {
    id: 'lo-3-2022',
    code: 'Ley Orgánica 3/2022',
    title: 'Ley Orgánica 3/2022 (Ordenación de la FP)',
    description: 'Sistema dual general e intensivo, resultados de aprendizaje y digitalización.',
    quote:
      'Ley Orgánica 3/2022: Formación Profesional Dual y digitalización aplicada a los sectores productivos y tecnológicos.',
    verified: true,
  },
  {
    id: 'df-39-2024',
    code: 'Decreto Foral 39/2024',
    title: 'Decreto Foral 39/2024 (FP en Navarra)',
    description: 'Currículo de módulos profesionales y formación en centros de trabajo en la CFN.',
    quote:
      'Decreto Foral 39/2024 de Navarra: Resultados de aprendizaje y criterios de evaluación en los ciclos formativos forales.',
    verified: true,
  },
  {
    id: 'df-72-2021-fp',
    code: 'Decreto Foral 72/2021',
    title: 'Decreto Foral 72/2021 (Inclusión y DUA en FP)',
    description: 'Adaptaciones metodológicas y accesibilidad en talleres y laboratorios informáticos.',
    quote:
      'Decreto Foral 72/2021: Principios DUA para garantizar la igualdad de oportunidades y accesibilidad tecnológica.',
    verified: true,
  },
  {
    id: 'rd-659-2023',
    code: 'Real Decreto 659/2023',
    title: 'Real Decreto 659/2023 (Régimen FP)',
    description: 'Módulos profesionales de Digitalización, Sostenibilidad e Innovación.',
    quote:
      'Real Decreto 659/2023: Competencias transversales en ciberseguridad y entornos cloud aplicados.',
    verified: false,
  },
];

export const ALL_SYSTEMS_TOPICS: TopicItem[] = BOE_226_SISTEMAS_INFORMATICOS.map((boe, idx): TopicItem => {
  const num = boe.n;
  const tanda: 1 | 2 | 3 | 4 = idx < 7 ? 1 : idx < 13 ? 2 : idx < 20 ? 3 : 4;
  const isReady = idx < 10;
  const isDrafting = idx >= 10 && idx < 18;
  const isNavarra = num === '04' || num === '11' || num === '18' || num === '26' || num === '55';

  return {
    id: `tema-fp-${num}`,
    number: num,
    title: boe.title,
    block: boe.block,
    status: isReady ? 'ready' : isDrafting ? 'drafting' : 'pending',
    synergyWith: idx > 0 ? `Tema ${BOE_226_SISTEMAS_INFORMATICOS[idx - 1].n}` : null,
    synergyLabel: idx % 2 === 0 ? 'Sinergia 2x1' : isNavarra ? 'FP Navarra' : null,
    isNavarraSpecific: isNavarra,
    tanda,
    selected: idx < 26,
    normativaCode: 'DF 39/2024 · FP Navarra',
    aulaApplication: `Práctica en taller informático de FP Navarra: configuración real en laboratorio de ${boe.title}.`,
    tribunalTip: 'En FP Navarra (DF 39/2024 y LO 3/2022), fundamenta la aplicación con resultados de aprendizaje y evaluación competencial.',
    intro: `El dominio de "${boe.title}" resulta nuclear en el perfil profesional del Técnico en Sistemas Informáticos y Redes. Conforme al Decreto Foral 39/2024 y la Ley Orgánica 3/2022 de FP en Navarra, este módulo capacita al alumnado para responder a los estándares del tejido tecnológico foral.`,
    body: `1. FUNDAMENTOS TÉCNICOS Y ARQUITECTURA\nDesarrollo técnico riguroso de los principios operativos de ${boe.title}.\n\n2. IMPLANTACIÓN PRÁCTICA Y CASOS DE USO\nConfiguración paso a paso en entorno de laboratorio, herramientas de diagnóstico y mejores prácticas industriales.`,
    conclusion: `En el aula técnica de FP en Navarra (DF 39/2024), se plantea una práctica orientada al aprendizaje basado en retos (ABR) integrando medidas DUA (DF 72/2021) y estándares de ciberseguridad.`,
    mnemonics: [
      {
        id: `mn-fp-${num}-1`,
        title: `Regla clave Tema ${num}`,
        detail: 'Secuencia de verificación técnica: Diagnóstico -> Configuración -> Pruebas -> Documentación.',
      },
    ],
    sources: [],
    lastModified: isReady ? 'hoy' : 'pendiente',
    lastStudiedDaysAgo: isReady ? 2 : 12,
    nextReviewStage: isReady ? 'R2' : 'R1',
  };
});

export const DEFAULT_BLANK_SHEET_FP_TEXT = `INTRODUCCIÓN:
Concepto y rol del Técnico en Sistemas Informáticos en Navarra (DF 39/2024 y LO 3/2022).

1. ARQUITECTURA Y PRINCIPIOS:
- Componentes fundamentales y flujo de datos.
- Protocolos y estándares internacionales.
- Medidas de rendimiento y tolerancia a fallos.

2. APLICACIÓN EN TALLER:
- Configuración en laboratorios de FP en Navarra.
- Buenas prácticas de seguridad y documentación.`;

export function createInitialAppState(
  specialty: SpecialtyId = 'geografia-historia',
  userName?: string | null,
  profileId?: string
): AppState {
  if (specialty === 'sistemas-informaticos') {
    return {
      userName: userName ?? 'Usuario 2 · Sistemas Informáticos',
      currentUserProfileId: profileId ?? 'usuario-2',
      dismissedMilestones: [],
      activeScreen: 1,
      activeTopicId: 'tema-fp-04',
      tribunal: {
        specialty: 'sistemas-informaticos',
        totalTopics: 65,
        ballsDrawn: 5,
        targetTopics: 26,
        uploadedGuideName: 'BOE_226_Temarios_Oficiales_1993.pdf',
        uploadedGuideSize: '1.4 MB',
        extractedEpigraphs: [
          'BOE núm. 226 · Orden de 9 de septiembre de 1993 (Oficial)',
          '65 temas oficiales de Técnico en Sistemas Informáticos en 6 bloques temáticos',
          'Currículo FP Navarra: DF 39/2024, LO 3/2022 y DUA (DF 72/2021)',
        ],
      },
      normativa: INITIAL_NORMATIVA_FP,
      topics: ALL_SYSTEMS_TOPICS,
      reviewSessionsCount: 14,
      streakDays: 5,
      completedReviewMilestones: {
        't1-R1': true,
        't1-R2': true,
        't1-R3': false,
        't1-R4': false,
      },
      blankSheet: {
        topicId: 'tema-fp-04',
        titleText: 'Tema 04: Almacenamiento masivo: HDD, SSD NVMe M.2 y controladoras RAID',
        recallText: DEFAULT_BLANK_SHEET_FP_TEXT,
        remainingSeconds: 26 * 60,
        initialSeconds: 30 * 60,
        isRunning: false,
        isComparing: false,
      },
    };
  }

  return {
    userName: userName ?? 'Usuario 1 · Geografía e Historia',
    currentUserProfileId: profileId ?? 'usuario-1',
    dismissedMilestones: [],
    activeScreen: 1,
    activeTopicId: 'tema-04',
    tribunal: {
      specialty: 'geografia-historia',
      totalTopics: 72,
      ballsDrawn: 5,
      targetTopics: 28,
      uploadedGuideName: 'BOE_226_Temarios_Oficiales_1993.pdf',
      uploadedGuideSize: '1.4 MB',
      extractedEpigraphs: [
        'BOE núm. 226 · Orden de 9 de septiembre de 1993 (Oficial)',
        '72 temas oficiales estructurados en 6 bloques canónicos',
        'Alineación autonómica CFN: DF 67/2022, OF 64/2022 y DUA (DF 72/2021)',
      ],
    },
    normativa: INITIAL_NORMATIVA,
    topics: ALL_INITIAL_TOPICS,
    reviewSessionsCount: 19,
    streakDays: 6,
    completedReviewMilestones: {
      't1-R1': true,
      't1-R2': true,
      't1-R3': false,
      't1-R4': false,
    },
    blankSheet: {
      topicId: 'tema-04',
      titleText: 'Tema 04: El relieve peninsular y sus unidades morfoestructurales',
      recallText: DEFAULT_BLANK_SHEET_TEXT,
      remainingSeconds: 24 * 60 + 18,
      initialSeconds: 30 * 60,
      isRunning: false,
      isComparing: false,
    },
  };
}

