import type { AppState, NormativaItem, SpecialtyId, SpecialtyOption, TopicItem } from '../types';
import { BOE_226_GEOGRAFIA_HISTORIA } from './boe226Data';
import { buildRecommendedSynergySelection, getTopicSynergyInfo } from '../utils/synergyEngine';
import { buildDefaultLegislativeIntroHtml, ensureLegislativeIntro } from '../utils/topicHelpers';

export const SPECIALTIES: SpecialtyOption[] = [
  {
    id: 'geografia-historia',
    label: 'Geografía e Historia (Secundaria)',
    shortLabel: 'Geografía e Historia · Secundaria Navarra',
    defaultTotalTopics: 72,
  },
];

export const INITIAL_NORMATIVA: NormativaItem[] = [
  {
    id: 'lomloe-3-2020',
    code: 'LO 3/2020 (LOMLOE)',
    title: 'LOMLOE (LO 3/2020)',
    description: 'Ley Orgánica marco estatal que modifica la LOE (2/2006) e impulsa el enfoque competencial y los ODS.',
    quote: 'La enseñanza de Secundaria y Bachillerato se articula en torno a competencias clave, perfiles de salida y Situaciones de Aprendizaje.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'rd-217-243-2022',
    code: 'RD 217/2022 y RD 243/2022',
    title: 'RD 217/2022 y RD 243/2022',
    description: 'Reales Decretos estatales de ordenación y enseñanzas mínimas de ESO y Bachillerato.',
    quote: 'Fijan las competencias específicas y saberes básicos comunes de Geografía e Historia, Geografía, Historia de España e Historia del Arte.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'df-71-2022',
    code: 'DF 71/2022 (BON)',
    title: 'Decreto Foral 71/2022 · Currículo ESO',
    description: 'Currículo de Educación Secundaria Obligatoria en Navarra con concreción foral en Geografía e Historia.',
    quote: 'Concreta los saberes básicos de Geografía e Historia (1.º-4.º ESO) integrando el patrimonio, territorio e historia de Navarra.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'df-72-2022',
    code: 'DF 72/2022 (BON)',
    title: 'Decreto Foral 72/2022 · Currículo Bachillerato',
    description: 'Currículo de Bachillerato en la Comunidad Foral de Navarra (Geografía, H.ª de España, H.ª Contemporánea, H.ª del Arte).',
    quote: 'Regula las materias de modalidad e itinerario humanístico-social en Bachillerato adaptadas a la realidad histórica y territorial navarra.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'of-64-67-2022',
    code: 'OF 64/2022 y OF 67/2022',
    title: 'Órdenes Forales 64/2022 y 67/2022',
    description: 'Implantación y distribución horaria de ESO y Bachillerato en centros de Navarra.',
    quote: 'Establecen la organización académica, optatividad y carga lectiva semanal de las materias del departamento en Navarra.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'of-53-45-2023',
    code: 'OF 53/2023 y OF 45/2023',
    title: 'Órdenes Forales 53/2023 y 45/2023',
    description: 'Evaluación competencial, promoción y titulación en ESO (OF 53/2023) y Bachillerato (OF 45/2023) en Navarra.',
    quote: 'Regulan la evaluación continua, formativa y criterial, así como los criterios objetivos de promoción y titulación en la CFN.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'of-69-2023',
    code: 'OF 69/2023 (Inclusión/DUA)',
    title: 'Orden Foral 69/2023 · Inclusión y DUA',
    description: 'Atención a la diversidad e inclusión educativa en Navarra bajo Diseño Universal para el Aprendizaje (deroga OF 93/2008).',
    quote: 'Garantiza medidas multinivel y accesibilidad DUA en el diseño de Situaciones de Aprendizaje y pruebas competenciales.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
  {
    id: 'lorafna-13-1982',
    code: 'LO 13/1982 (LORAFNA)',
    title: 'LORAFNA (LO 13/1982)',
    description: 'Reintegración y Amejoramiento del Régimen Foral de Navarra, clave en temas institucionales e historia foral.',
    quote: 'Articula las competencias históricas y educativas propias de la Comunidad Foral dentro del marco constitucional.',
    verified: false,
    isUploaded: false,
    specialtyScope: 'geografia-historia',
    activeBySpecialty: { 'geografia-historia': false },
  },
];

const TOPIC_01_INTRO = `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, que establecen el currículo en la Educación Secundaria Obligatoria y en el Bachillerato, este tema contribuye al desarrollo de Geografía e Historia en 1.º y 3.º de ESO y Geografía en 2.º de Bachillerato, articulando los saberes básicos de alfabetización espacial, las competencias específicas vinculadas a la interpretación crítica del territorio y los Objetivos de Desarrollo Sostenible (ODS 4, ODS 9 y ODS 11).

En este marco curricular, la comprensión de la Tierra como cuerpo celeste integrado en el cosmos y el dominio de la representación cartográfica constituyen el lenguaje instrumental por excelencia de la ciencia geográfica. Desde la Antigüedad clásica hasta la actual era digital, cartografiar el planeta ha permitido al ser humano localizar fenómenos, modelar procesos espaciales y planificar los recursos del territorio.`;

const TOPIC_01_BODY = `### 1. LA TIERRA EN EL UNIVERSO Y LA DINÁMICA PLANETARIA
La Tierra se sitúa en la Vía Láctea dentro del sistema solar, orbitando como el tercer planeta rocoso en torno al Sol. Su morfología real no es una esfera geométrica perfecta, sino un geoide, achatado por los polos y ensanchado en el ecuador debido a la fuerza centrífuga de su dinámica interna. Dos movimientos astronómicos rigen los ritmos biológicos y espaciales del planeta:
* **Movimiento de rotación:** Se efectúa de Oeste a Este sobre un eje inclinado 23° 27' respecto a la eclíptica durante un día sideral (23 horas, 56 minutos y 4 segundos). Origina la alternancia entre el día y la noche, la desviación aparente de fluidos por el efecto Coriolis y la estructuración del globo en 24 husos horarios de 15° cada uno, fijados a partir del meridiano de Greenwich en la Conferencia Internacional del Meridiano (1884).
* **Movimiento de traslación:** Describe una trayectoria elíptica alrededor del Sol conforme a las leyes de Johannes Kepler (1609) a lo largo de 365 días, 5 horas y 48 minutos. La combinación de la traslación y la oblicuidad del eje polar genera las cuatro estaciones del año, marcadas astronómicamente por los solsticios y equinoccios, y determina la desigual insolación que divide la Tierra en zonas térmicas cálida, templadas y frías.

### 2. LA RED GEOGRÁFICA Y LOS SISTEMAS DE COORDENADAS
Para la localización unívoca sobre la superficie planetaria se diseñó la red de coordenadas geográficas, basada en dos referencias angulares:
* **Meridianos:** Semicírculos máximos perpendiculares al ecuador que convergen en los polos geográficos. Miden la longitud (de 0° a 180° Este u Oeste tomando como referencia Greenwich).
* **Paralelos:** Círculos concéntricos paralelos al ecuador. Determinan la latitud (de 0° a 90° Norte o Sur).

En la geodesia contemporánea, la traslación de coordenadas a soporte digital exige un sistema de referencia geodésico oficial. En Europa y España rige el sistema ETRS89 (Real Decreto 1071/2007), plenamente compatible con el sistema satelital global WGS84.

### 3. TEORÍA DE LAS PROYECCIONES CARTOGRÁFICAS Y ESCALA
La imposibilidad geométrica de trasladar una superficie esférica a un plano sin deformación obligó al desarrollo de las proyecciones cartográficas, clasificadas según la propiedad que conservan (conformes si preservan ángulos, equivalentes si conservan superficies y equidistantes si respetan distancias) y según la superficie geométrica proyectiva:
* **Proyecciones cilíndricas:** Destaca la proyección conforme ideada por Gerardus Mercator (1569), básica en la navegación marítima aunque sobredimensiona las altas latitudes. Su variante transversal moderna, la proyección UTM (Universal Transverse Mercator), divide el planeta en 60 husos de 6° y constituye el estándar de la serie cartográfica del IGN (Instituto Geográfico Nacional) (España se ubica en los husos 29, 30 y 31).
* **Proyecciones cónicas:** Como la cónica conforme de Johann Heinrich Lambert (1772), óptima para representar latitudes medias templadas con mínimas distorsiones.
* **Proyecciones acimutales o planas:** Proyectan sobre un plano tangente (ortográfica, estereográfica o gnomónica), empleadas en la cartografía polar y aeronáutica.

Toda representación se complementa con la escala (relación matemática numérica o gráfica entre el mapa y el terreno) y el modelado altimétrico mediante curvas de nivel o isolíneas.

### 4. DE LA CARTOGRAFÍA ANALÓGICA A LAS GEOTECNOLOGÍAS: TELEDETECCIÓN Y SIG
En el siglo XXI, la cartografía ha experimentado una revolución cuantitativa impulsada por tres herramientas:
* **Teledetección aeroespacial:** Captura de imágenes multiespectrales desde satélites orbitales (NASA, ESA y el programa europeo Copernicus con satélites Sentinel) para el seguimiento de usos del suelo, sequías e incendios.
* **Sistemas GNSS:** Constelaciones GPS y Galileo para el geoposicionamiento milimétrico.
* **Sistemas de Información Geográfica (SIG):** Plataformas que integran bases de datos alfanuméricas con información espacial georreferenciada. En el marco de la Directiva INSPIRE (2007) y la Ley 14/2010 (LISIGE), la Comunidad Foral de Navarra destaca como pionera estatal mediante el SITNA (Sistema de Información Territorial de Navarra) y el portal abierto IDENA.

| Año | Hito cartográfico o científico | Aportación clave |
| :--- | :--- | :--- |
| **siglo III a. C.** | **Eratóstenes de Cirene** | Medición de la circunferencia de la Tierra con precisión geométrica. |
| **siglo II d. C.** | **Claudio Ptolomeo** | Sistematización de la cartografía y coordenadas en su obra *Geographia*. |
| **1569** | **Gerardus Mercator** | Proyección cilíndrica conforme para la navegación oceánica. |
| **1884** | **Conferencia Internacional del Meridiano** | Establecimiento universal del meridiano de Greenwich y husos horarios. |
| **2007** | **Directiva INSPIRE (2007/2/CE)** | Armonización europea de infraestructuras de datos espaciales. |
| **2010** | **Ley 14/2010 (LISIGE)** | Creación de la Infraestructura de Información Geográfica de España. |`;

const TOPIC_01_CONCLUSION = `En el marco de la LOMLOE y el Decreto Foral 67/2022, este tema se articula en 1.º de ESO en Navarra mediante una Situación de Aprendizaje competencial: "Explorando el territorio navarro con SITNA e IDENA". El alumnado calcula distancias reales, interpreta coordenadas UTM y compara ortofotografías históricas y actuales de la Cuenca de Pamplona y Bardenas Reales, promoviendo la competencia digital y ciudadana.

La evaluación se sustenta en rúbricas de desempeño formativo (Orden Foral 64/2022) combinadas con la coevaluación y el portafolio digital. Siguiendo el Decreto Foral 72/2021 sobre inclusión y Diseño Universal para el Aprendizaje (DUA), se ofrecen representaciones táctiles, visores simplificados y trabajo cooperativo en parejas heterogéneas. En síntesis, el lenguaje cartográfico empodera al alumnado para comprender críticamente los retos espaciales contemporáneos.

### Bibliografía
* Buzo Sánchez, I. y de Lázaro Torres, M.ª L. (2022). *Sistemas de Información Geográfica y Cartografía Digital en la Educación Secundaria*. Barcelona: Graó.
* Gómez Mendoza, J. y Ortega Cantero, N. (2020). *Pensamiento geográfico y cartografía contemporánea*. Madrid: Alianza Editorial.
* Joly, F. (2018). *La cartografía*. Barcelona: Ariel Geografía.
* Puyol Antolín, R. y Estébanez Álvarez, J. (2021). *Análisis espacial y métodos de representación cartográfica*. Madrid: Síntesis.
* Robinson, A. H., Morrison, J. L., Muehrcke, P. C., Kimerling, A. J. y Guptill, S. C. (2020). *Elementos de Cartografía*. Barcelona: Omega.`;

const TOPIC_04_INTRO = `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, este tema contribuye al desarrollo de Geografía e Historia en 1.º y 3.º de ESO y Geografía en 2.º de Bachillerato, integrando los saberes básicos sobre el medio físico, las competencias específicas de análisis territorial y los Objetivos de Desarrollo Sostenible (ODS), especialmente el ODS 15 (Vida de ecosistemas terrestres). Dentro del bloque de Geografía Física, el análisis del espacio geográfico peninsular y sus unidades morfoestructurales constituye el armazón vertebrador indispensable.`;

const TOPIC_04_BODY = `### 1. EVOLUCIÓN GEOLÓGICA Y LITOLOGÍA PENINSULAR
La configuración física de la Península Ibérica responde a una prolongada historia geológica marcada por ciclos orogénicos y etapas de arrasamiento erosivo. El zócalo herciniano paleozoico actúa como núcleo rígido, fracturado y rejuvenecido en fases posteriores. La orogenia alpina del Terciario plegó los sedimentos mesozoicos marginales y elevó las grandes cordilleras, determinando una asimetría estructural con basculamiento hacia el Océano Atlántico. Esta evolución generó tres grandes dominios litológicos:
* **Área silícea:** Materiales paleozoicos y precámbricos resistentes (granito, pizarra, gneis y cuarcita) localizados en el occidente peninsular (Galicia, Sistema Central, Montes de Toledo y Sierra Morena). En la Comunidad Foral de Navarra aflora con personalidad en el macizo paleozoico de Cinco Villas y Quinto Real.
* **Área caliza:** Sedimentos marinos mesozoicos del secundario (calizas y dolomías) plegados durante el paroxismo alpino formando una gran "Z" invertida desde la Cordillera Cantábrica y Pirineos hasta los Sistemas Béticos. En Navarra vertebra las sierras prepirenaicas (Urbasa, Andía, Leyre, Aralar y Perdón), con modelados kársticos de dolinas, simas y lapiaces.
* **Área arcillosa:** Materiales sedimentarios clásticos poco consolidados (arcillas, margas, yesos y arenas) depositados durante el Terciario y Cuaternario en las fosas tectónicas interiores y depresiones exteriores. En territorio foral alcanza su máxima expresión en la Ribera de Navarra y la depresión del Ebro, donde el modelado diferencial produce muelas y badlands característicos en las Bardenas Reales (Reserva de la Biosfera).

### 2. LAS GRANDES UNIDADES MORFOESTRUCTURALES
El relieve peninsular se estructura en torno a una meseta central elevada rodeada de rebordes montañosos, depresiones terciarias y cordilleras alpinas exteriores:
* **La Meseta Central y sus unidades interiores:** Antigua penillanura arrasada dividida en dos submesetas por el Sistema Central (horst tectónico) y los Montes de Toledo.
* **Los rebordes montañosos de la Meseta:** El Macizo Galaico-Leonés, la Cordillera Cantábrica (con los Picos de Europa), el Sistema Ibérico (borde nororiental) y Sierra Morena (flexión tectónica meridional).
* **Las cordilleras alpinas exteriores:** Los Pirineos, con un eje axil paleozoico y sierras prepirenaicas donde destacan los valles glaciares navarros (Roncal, Salazar y Aezkoa), y los Sistemas Béticos (Penibética con Sierra Nevada y Subbética).
* **Las depresiones terciarias exteriores:** La Depresión del Ebro (cuenca sedimentaria de antepaís) y la Depresión del Guadalquivir, abierta a la influencia oceánica atlántica.

| Era geológica | Orogenia o fase tectónica | Manifestación en España y Navarra |
| :--- | :--- | :--- |
| **Paleozoico** | **Orogenia herciniana (varisca)** | Formación del macizo hespérico (Cinco Villas en Navarra). |
| **Mesozoico** | **Transgresiones marinas** | Sedimentación caliza y dolomítica en mares exteriores. |
| **Terciario** | **Orogenia alpina** | Levantamiento de Pirineos y Béticas; formación fosa del Ebro. |
| **Cuaternario** | **Glaciarismo y erosión fluvial** | Modelado de valles glaciares pirenaicos y terrazas fluviales. |`;

const TOPIC_04_CONCLUSION = `En conclusión, el relieve peninsular no es un mero escenario pasivo, sino un condicionante dinámico de los recursos hídricos, el poblamiento y la vulnerabilidad ante riesgos naturales. En 3.º de ESO en Navarra, este tema se transpone mediante una Situación de Aprendizaje de investigación geomorfológica combinando trabajo de campo en el Parque Natural de Urbasa-Andía y Bardenas Reales con el visor cartográfico SITNA, bajo la Orden Foral 64/2022 y el Decreto Foral 72/2021 de inclusión educativa y DUA.

### Bibliografía
* Floristán Samanes, A. (2020). *Geografía Física de España*. Barcelona: Ariel.
* Gutiérrez Elorza, M. (2021). *Geomorfología*. Madrid: Pearson Educación.
* Muñoz Jiménez, J. (2019). *Geografía de los paisajes de España*. Madrid: Síntesis.
* Terán, M. de, Solé Sabarís, L. y Vilà Valentí, J. (2022). *Geografía Regional de España*. Barcelona: Ariel.`;

const TOPIC_06_INTRO = `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, este tema contribuye a Geografía e Historia en 1.º y 3.º de ESO y Geografía en 2.º de Bachillerato, desarrollando los saberes básicos y las competencias específicas sobre recursos hídricos, sostenibilidad ambiental y gobernanza del agua, en estrecha sintonía con los Objetivos de Desarrollo Sostenible (ODS), especialmente el ODS 6 (Agua limpia y saneamiento), y la Ley Foral 14/2020 de Cambio Climático y Transición Energética. En este encuadre, la red hidrográfica peninsular sintetiza la interacción entre la estructura morfotectónica y los regímenes climáticos.`;

const TOPIC_06_BODY = `### 1. FACTORES CONDICIONANTES Y REGÍMENES FLUVIALES PENINSULARES
El comportamiento de los ríos peninsulares está regulado por factores físicos y antrópicos determinantes:
* **El relieve y la asimetría hidrográfica:** El basculamiento herciniano hacia el oeste canaliza el 69% de las aguas peninsulares hacia el Océano Atlántico, frente al 31% que vierte al Mar Cantábrico y al Mediterráneo.
* **El clima y la precipitación:** Determina regímenes nival (cabeceras pirenaicas por encima de 2.000 m con máximo en primavera por deshielo), pluvio-nival (ríos pirenaicos navarros como el Irati y Salazar), pluvial oceánico (ríos regulares y caudalosos) y pluvial mediterráneo (con estiajes estivales acusados y crecidas súbitas otoñales en forma de gota fría o DANA).
* **La litología y el balance hídrico:** La permeabilidad de los macizos kársticos (sierras de Urbasa y Andía) alimenta potentes surgencias freáticas, como el nacedero del Urederra.

### 2. LAS GRANDES VERTIENTES Y LA DINÁMICA FLUVIAL EN NAVARRA
La península se divide en tres vertientes bien contrastadas:
* **Vertiente cantábrica:** Ríos cortos, torrenciales y de fuerte pendiente con elevado poder erosivo (Nalón, Nervión, Bidasoa). En Navarra, la cuenca cantábrica comprende el río Bidasoa y sus regatas asociadas en Baztan-Bidasoa, caracterizadas por su régimen regular y caudaloso sin estiaje acusado.
* **Vertiente atlántica:** Grandes cuencas fluviales de recorrido horizontal (Miño, Duero, Tajo, Guadiana y Guadalquivir). Presentan un estiaje estival moderado o acusado a medida que se avanza hacia el sur peninsular.
* **Vertiente mediterránea:** A excepción del río Ebro, agrupa cursos de caudal irregular y torrencial (Júcar, Segura, Turia, Ter). El Ebro (910 km) actúa como gran eje vertebrador peninsular y foral, recogiendo los aportes pirenaicos navarros de sus afluentes fundamentales: el Aragón (con el Irati), el Arga y el Ega, frente a los aportes más modestos de la margen derecha (río Queiles y Alhama en Tudela).

### 3. APROVECHAMIENTO SOSTENIBLE, MARCO NORMATIVO Y REGULACIÓN
La gestión del agua en España y Navarra está regulada por la Directiva Marco del Agua (Directiva 2000/60/CE), el Real Decreto Legislativo 1/2001 (Texto Refundido de la Ley de Aguas) y la planificación de las cuencas por la Confederación Hidrográfica del Ebro (CHE). En Navarra, infraestructuras estratégicas como el embalse de Yesa, el embalse de Itoiz y el Canal de Navarra conviven con el reto de garantizar los caudales ecológicos y la renaturalización de riberas fluviales.

| Vertiente | Ríos principales | Régimen característico | Proyección en Navarra |
| :--- | :--- | :--- | :--- |
| **Cantábrica** | Nalón, Nervión, Bidasoa | Pluvial oceánico regular | Cuenca del Bidasoa (vertiente atlántica húmeda). |
| **Atlántica** | Duero, Tajo, Guadiana, Guadalquivir | Pluvial mediterráneo continentalizado | Aporte general peninsular hacia el oeste. |
| **Mediterránea** | Ebro, Júcar, Segura, Turia | Pluvio-nival a pluvial mediterráneo | Eje del Ebro y afluentes forales (Aragón, Arga, Ega). |`;

const TOPIC_06_CONCLUSION = `En el marco del Decreto Foral 67/2022 y la Orden Foral 64/2022, este tema se transpone en 3.º de ESO mediante una Situación de Aprendizaje orientada a la auditoría del uso del agua y el análisis de la renaturalización del río Arga en la Comarca de Pamplona o del río Ebro en Tudela. Siguiendo el Decreto Foral 72/2021 (DUA), se fomenta la accesibilidad cognitiva con gráficos de aforos interactivos del Gobierno de Navarra y trabajo cooperativo por roles.

### Bibliografía
* Arrojo Agudo, P. (2021). *El reto ético de la nueva cultura del agua*. Barcelona: Icaria.
* Gil Olcina, A. y Morales Gil, A. (2020). *Aguas de superficie y aguas subterráneas en España*. Alicante: Universidad de Alicante.
* Moral, L. del (2022). *Planificación hidrológica y sostenibilidad territorial en las cuencas ibéricas*. Sevilla: Universidad de Sevilla.
* Saurí, D. y Vallès, M. (2023). *Geografía del agua: retos ambientales y gobernanza*. Barcelona: Bellaterra.`;

const TOPIC_36_INTRO = `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el estudio de la historia foral en 2.º de ESO e Historia de España en 2.º de Bachillerato desarrolla los saberes básicos y competencias específicas que fundamentan la singularidad institucional de Navarra amparada por la Constitución Española y la LORAFNA (Ley Orgánica 13/1982), en conexión con el ODS 16 (Paz, justicia e instituciones sólidas). En este contexto histórico, el Reino de Navarra medieval constituyó un modelo paradigmático de monarquía pactista en el occidente europeo.`;

const TOPIC_36_BODY = `### 1. DEL REINO DE PAMPLONA AL REINO DE NAVARRA: DINÁMICAS DINÁSTICAS
El núcleo pamplonés surgido en el siglo IX bajo Íñigo Arista frente a la presión carolingia y andalusí se transformó durante el reinado de Sancho III el Mayor (1004-1035) en la gran potencia hegemónica cristiana peninsular. Tras la separación de Aragón en 1134 con García Ramírez el Restaurador, Sancho VI el Sabio (1150-1194) sustituyó formalmente la titulación de "Rey de Pamplona" por la de "Rey de Navarra" (1162), fijando la red de villas y la frontera territorial ante Castilla y Aragón.

A partir del siglo XIII, la extinción de la dinastía Jimena enlazó al reino con prestigiosas casas nobiliarias de origen francés (Champaña con Teobaldo I, Capetos y la dinastía de Évreux). El reinado de Carlos III el Noble (1387-1425) supuso la cúspide del esplendor bajomedieval navarro, reflejado en la construcción de los palacios reales de Olite y Tafalla y la pacificación urbana con el Privilegio de la Unión de Pamplona (1423).

### 2. EL PACTISMO Y LA ARTICULACIÓN INSTITUCIONAL FORAL
La especificidad política de Navarra radicó en el régimen pactista ("Antes fueron leyes que reyes"), articulado en órganos de gobierno e instituciones consuetudinarias de gran solidez:
* **El Fuero General de Navarra (1238):** Compilación escrita del derecho consuetudinario navarro que el monarca debía jurar acatar previamente a su coronación y alzamiento sobre el escudo.
* **Las Cortes del Reino de Navarra:** Órgano representativo estamental estructurado en Tres Brazos: eclesiástico (obispos y abades), militar o nobiliario (ricos hombres y caballeros) y de las universidades o buenas villas (representantes de las ciudades forales). Su consentimiento resultaba obligatorio para la aprobación de leyes y pedidos extraordinarios.
* **El Consejo Real y la Cort Mayor:** Órganos consultivos, de administración de justicia y gobierno ordinario de la monarquía.
* **La Cámara de Comptos (creada en 1365):** Instituida con carácter permanente por Carlos II el Malo como tribunal de cuentas para fiscalizar la administración de la hacienda regia y registrar los bienes de la Corona, siendo hoy la institución fiscalizadora más antigua de España.
* **Las Merindades históricas:** División administrativa de Navarra articulada en cinco distritos: Pamplona, Estella, Tudela, Sangüesa y Olite (creada en 1407 por Carlos III el Noble), además de la merindad de Ultrapuertos.

| Año | Hito institucional del Reino de Navarra | Trascendencia política y jurídica |
| :--- | :--- | :--- |
| **1162** | **Sancho VI el Sabio** | Adopción oficial del título de "Rey de Navarra". |
| **1238** | **Fuero General de Navarra** | Fijación escrita de los fueros y consolidación del pactismo. |
| **1365** | **Creación de la Cámara de Comptos** | Institucionalización de la fiscalización permanente de la hacienda regia. |
| **1407** | **Merindad de Olite** | Configuración definitiva de las cinco merindades históricas navarras. |
| **1423** | **Privilegio de la Unión** | Unificación jurídica de los tres burgos de Pamplona por Carlos III el Noble. |`;

const TOPIC_36_CONCLUSION = `En el marco curricular navarro (DF 67/2022 y OF 64/2022), el estudio de las instituciones medievales forales se plasma en 2.º de ESO en una Situación de Aprendizaje vivencial: una simulación parlamentaria de las Cortes de Olite donde el alumnado analiza fuentes archivísticas reales del Archivo General de Navarra y debate la limitación del poder. Aplicando el DF 72/2021 (DUA), se combinan transcripciones paleográficas adaptadas, dramatización y evaluación formativa por rúbricas.

### Bibliografía
* Fortún Pérez de Ciriza, L. J. (2020). *Fueros e instituciones de Navarra en la Edad Media*. Pamplona: Gobierno de Navarra.
* Lacarra, J. M.ª (2021). *Historia del Reino de Navarra en la Edad Media*. Pamplona: Ediciones y Libros.
* Martín Duque, A. J. (2022). *Génesis del Reino de Pamplona y origen de Navarra*. Pamplona: Institución Príncipe de Viana.
* Miranda García, F. (2021). *La fiscalidad y las finanzas del Reino de Navarra en la Baja Edad Media*. Pamplona: Universidad Pública de Navarra (UPNA).`;

const TOPIC_52_INTRO = `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el estudio demográfico en 3.º de ESO y Geografía de 2.º de Bachillerato aborda los saberes básicos y competencias específicas para interpretar la cohesión territorial y los retos del envejecimiento poblacional, en directa sintonía con los Objetivos de Desarrollo Sostenible (ODS 10 y ODS 11). Desde esta perspectiva, la población española y navarra ejemplifica la transición hacia un régimen demográfico postindustrial maduro.`;

const TOPIC_52_BODY = `### 1. EVOLUCIÓN HISTÓRICA Y RÉGIMEN DEMOGRÁFICO ACTUAL
La población española ha transitado a lo largo del siglo XX desde un régimen demográfico antiguo (alta natalidad y mortalidad) hacia un modelo demográfico moderno caracterizado por:
* **Fecundidad en mínimos históricos:** El índice sintético de fecundidad en España se sitúa en 1,16 hijos por mujer (según datos del INE actualizados a 2024-2026), notablemente por debajo del umbral de reemplazo generacional (2,1). En Navarra la cifra se mantiene en 1,28 hijos por mujer (fuente Nastat).
* **Elevada esperanza de vida:** Supera los 83,5 años al nacer (86 años para mujeres y 80,8 para varones), lo que posiciona a España entre los países con mayor longevidad del planeta.
* **Envejecimiento de la estructura de edades:** Más del 20% de la población total supera los 65 años, generando pirámides de población en forma de bulbo o urna con una base estrecha y cúspide ancha.
* **El saldo migratorio como motor de compensación:** El crecimiento vegetativo natural negativo se compensa exclusivamente gracias a los flujos de inmigración internacional, que rejuvenecen la población activa y sostienen la pirámide laboral.

### 2. DESEQUILIBRIOS TERRITORIALES Y LA REALIDAD DEMOGRÁFICA NAVARRA
La distribución espacial de la población presenta un marcado contraste entre el dinamismo del litoral peninsular y la concentración macrocefálica de Madrid frente al vaciamiento interior ("España despoblada"). En la Comunidad Foral de Navarra (que supera los 670.000 habitantes según el Instituto de Estadística de Navarra - Nastat) se reproduce este patrón de polarización:
* **Área metropolitana de la Comarca de Pamplona:** Concentra más del 55% de la población foral y el grueso de los servicios y actividad industrial.
* **Eje del Ebro y comarca de Tudela:** Segundo foco demográfico y económico, impulsado por la agroindustria y la posición de paso entre el Cantábrico y el Mediterráneo.
* **El reto demográfico en los valles pirenaicos y comarcas rurales:** Valles como Roncal, Salazar y Aezkoa, junto a zonas de Tierra Estella y la Navarra Media oriental, experimentan una acusada pérdida de densidad, envejecimiento poblacional y masculinización rural.

| Variable demográfica | Dato España (INE 2024-2026) | Dato Navarra (Nastat 2024-2026) | Tendencia e implicación territorial |
| :--- | :--- | :--- | :--- |
| **Población total** | ~48,6 millones hab. | ~675.000 hab. | Crecimiento sustentado en saldo migratorio exterior. |
| **Tasa de fecundidad** | 1,16 hijos / mujer | 1,28 hijos / mujer | Invierno demográfico y necesidad de conciliación. |
| **Población > 65 años** | 20,4% | 20,1% | Presión sobre el sistema sociosanitario y pensiones. |
| **Concentración urbana** | > 80% en ciudades | > 55% en Cuenca de Pamplona | Polarización espacial y despoblamiento rural. |`;

const TOPIC_52_CONCLUSION = `En el marco del Decreto Foral 67/2022 y la Orden Foral 64/2022, el análisis demográfico se articula en 3.º de ESO mediante una Situación de Aprendizaje de investigación empírica: "El reto demográfico en Navarra: de la Comarca de Pamplona a los Pirineos". El alumnado construye pirámides de población con datos reales del Nastat y diseña un plan municipal de fijación juvenil en zonas rurales despobladas. Siguiendo el Decreto Foral 72/2021 (DUA), se utilizan gráficos táctiles interactivos y portafolios digitales de evaluación.

### Bibliografía
* Abellán García, A. y Pujol Rodríguez, R. (2022). *Un perfil de las personas mayores en España: indicadores demográficos y de salud*. Madrid: CSIC.
* García Ballesteros, A. y Jiménez Blasco, B. (2021). *Geografía de la población en España: dinámicas, desequilibrios y retos*. Madrid: Síntesis.
* Puyol Antolín, R. (2020). *Demografía y territorio en el siglo XXI*. Barcelona: Ariel.
* Vinuesa Angulo, J. (2023). *La despoblación rural en España: causas, dinámicas espaciales y políticas públicas*. Madrid: CIS.`;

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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, este tema contribuye a Geografía e Historia en 1.º y 3.º de ESO y Geografía en 2.º de Bachillerato, integrando los saberes básicos climáticos, las competencias específicas sobre sostenibilidad ambiental y los Objetivos de Desarrollo Sostenible (ODS 13 y ODS 15) para interpretar la diversidad de paisajes forales desde la regata del Bidasoa hasta la Ribera del Ebro. En este contexto, el mosaico climático y biogeográfico de la Península Ibérica responde a su posición latitudinal en la zona templada y a la disposición periférica del relieve.`,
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
    intro: TOPIC_36_INTRO,
    body: TOPIC_36_BODY,
    conclusion: TOPIC_36_CONCLUSION,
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
    intro: TOPIC_52_INTRO,
    body: TOPIC_52_BODY,
    conclusion: TOPIC_52_CONCLUSION,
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
    intro: TOPIC_06_INTRO,
    body: TOPIC_06_BODY,
    conclusion: TOPIC_06_CONCLUSION,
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
    intro: TOPIC_01_INTRO,
    body: TOPIC_01_BODY,
    conclusion: TOPIC_01_CONCLUSION,
    mnemonics: [
      {
        id: 'mn-01-1',
        title: 'Proyecciones "C-C-A"',
        detail: 'Cilíndrica (ecuatoriales), Cónica (latitudes medias como Navarra), Acimutal (polares).',
      },
      {
        id: 'mn-01-2',
        title: 'Husos UTM España: 29-30-31',
        detail: 'Huso 29 (Galicia-Oeste), Huso 30 (Centro, Madrid, Navarra), Huso 31 (Cataluña-Baleares).',
      },
    ],
    sources: [
      { id: 'src-01-1', name: 'IDENA_Guia_Cartografia_Navarra.pdf', pages: 'Pág 1-14' },
      { id: 'src-01-2', name: 'IGN_Conceptos_Cartografia_Sistemas_Proyeccion.pdf', pages: 'Pág 5-28' },
    ],
    lastModified: 'hoy',
    lastStudiedDaysAgo: 0,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el desarrollo de los saberes básicos y competencias específicas en Geografía e Historia (1.º y 3.º de ESO) y Geografía (2.º de Bachillerato) permite al alumnado comprender la fragilidad y conservación de los ecosistemas navarros en sintonía con los Objetivos de Desarrollo Sostenible (ODS 13 y ODS 15). Desde este enfoque, los grandes biomas terrestres reflejan la interacción zonal entre radiación solar, circulación atmosférica y cobertura vegetal.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, este tema trabaja los saberes básicos y competencias específicas del espacio rural en 3.º de ESO y Geografía de 2.º de Bachillerato, promoviendo la comprensión de la sostenibilidad territorial y los Objetivos de Desarrollo Sostenible (ODS 2 y ODS 15). En este contexto, los paisajes agrarios constituyen la síntesis histórica entre las condiciones físicas del medio y las estructuras socioeconómicas del mundo rural.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, este tema desarrolla los saberes básicos y competencias específicas sobre los espacios urbanos en 3.º de ESO y Geografía de 2.º de Bachillerato, fomentando la lectura crítica de la movilidad y los Objetivos de Desarrollo Sostenible (ODS 11). Partiendo de este encuadre, el fenómeno urbano concentra los mayores flujos de población, innovación y consumo energético del mundo contemporáneo.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el estudio de los saberes básicos y competencias específicas sobre el patrimonio arqueológico y documental en 1.º de ESO e Historia de España en 2.º de Bachillerato conecta los procesos de la Antigüedad con el territorio de los antiguos vascones y los Objetivos de Desarrollo Sostenible (ODS 11 y ODS 16). Así, el tránsito de las culturas prerromanas hacia la integración en el orbe romano supuso la primera gran articulación jurídica, lingüística y urbana de la Península Ibérica.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el análisis de los saberes básicos y competencias específicas sobre el legado institucional y jacobeo en 2.º de ESO e Historia de España en 2.º de Bachillerato permite comprender la vertebración europea del territorio navarro en conexión con los Objetivos de Desarrollo Sostenible (ODS 4 y ODS 16). En este marco, la génesis y expansión de los núcleos cristianos peninsulares entre los siglos VIII y XIII configuró la pluralidad política e institucional de la España medieval.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el estudio de los saberes básicos y competencias específicas sobre las monarquías modernas en 3.º de ESO e Historia de España en 2.º de Bachillerato permite al alumnado entender la articulación plural del estatuto foral navarro en consonancia con los Objetivos de Desarrollo Sostenible (ODS 16). Desde esta base, la Monarquía Compuesta bajo los Austrias Mayores supuso el apogeo geopolítico hispánico junto a complejos equilibrios internos.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el desarrollo de los saberes básicos y competencias específicas en Geografía e Historia (2.º de ESO) e Historia del Arte (2.º de Bachillerato) fomenta la sensibilidad estética y la salvaguarda del patrimonio foral en sintonía con los Objetivos de Desarrollo Sostenible (ODS 11). En este marco, los estilos románico y gótico constituyen la expresión plástica de la cristiandad medieval en su tránsito hacia el auge urbano y burgués.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, el estudio de los saberes básicos y competencias específicas en 4.º de ESO, Historia del Mundo Contemporáneo en 1.º de Bachillerato e Historia de España en 2.º de Bachillerato permite comprender los antecedentes de la LORAFNA y los Objetivos de Desarrollo Sostenible (ODS 16). Bajo esta premisa, el desmantelamiento del Antiguo Régimen y la edificación del Estado Liberal español estuvieron marcados por la tensión entre centralismo y pervivencia foral.`,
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
    intro: `De acuerdo con la LOMLOE (Ley Orgánica 3/2020), el Real Decreto 217/2022 (ESO) y el Real Decreto 243/2022 (Bachillerato), concretados en la Comunidad Foral de Navarra mediante el Decreto Foral 67/2022 y el Decreto Foral 68/2022, este tema desarrolla los saberes básicos y competencias específicas de Historia Contemporánea en 4.º de ESO y 2.º de Bachillerato, fortaleciendo la conciencia ciudadana y los Objetivos de Desarrollo Sostenible (ODS 10 y ODS 16) a partir de la defensa del Convenio Económico navarro. Desde este enfoque, el sistema político de la Restauración ideado por Cánovas del Castillo garantizó cinco décadas de estabilidad formal mediante el turnismo bipartidista.`,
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

const RAW_INITIAL_TOPICS: TopicItem[] = BOE_226_GEOGRAFIA_HISTORIA.map((boe, idx): TopicItem => {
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
      intro: ensureLegislativeIntro(existing.intro, {
        number: num,
        title: boe.title,
        block: boe.block,
        hasBodyContent: Boolean(existing.body?.trim()),
      }),
    };
  }

  return {
    id: `tema-${num}`,
    number: num,
    title: boe.title,
    block: boe.block,
    status: isReady ? 'ready' : isDrafting ? 'drafting' : 'pending',
    synergyWith: null,
    synergyLabel: isNavarra ? 'Navarra Específico' : null,
    isNavarraSpecific: isNavarra,
    tanda,
    selected: false,
    normativaCode: 'DF 67/2022 · Currículo CFN',
    aulaApplication: `Situación de Aprendizaje contextualizada en Navarra para el bloque de ${boe.block} (DF 67/2022).`,
    tribunalTip: `Vincula los saberes básicos de ${boe.block} con el entorno foral de Navarra y principios DUA (DF 72/2021).`,
    intro: `${buildDefaultLegislativeIntroHtml({ number: num, title: boe.title, block: boe.block })}<p>Dentro de este marco curricular, el estudio de "${boe.title}" constituye un eje esencial del temario oficial de Secundaria.</p>`,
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

const INITIAL_RECOMMENDED_SELECTION = buildRecommendedSynergySelection(RAW_INITIAL_TOPICS, 28);

export const ALL_INITIAL_TOPICS: TopicItem[] = RAW_INITIAL_TOPICS.map((t) => {
  const isSelected = INITIAL_RECOMMENDED_SELECTION.selectedIds.has(t.id);
  const syn = getTopicSynergyInfo(t, RAW_INITIAL_TOPICS);
  const recommendedTanda = INITIAL_RECOMMENDED_SELECTION.recommendedTandas.get(t.id) ?? t.tanda;
  return {
    ...t,
    selected: isSelected,
    tanda: recommendedTanda,
    synergyWith:
      syn.connectedTopics.length > 0
        ? syn.connectedTopics.slice(0, 2).map((c) => `Tema ${c.number}`).join(' y ')
        : t.synergyWith,
    synergyLabel: syn.isSynergy2x1
      ? 'Sinergia 2x1'
      : t.isNavarraSpecific
        ? 'Navarra Específico'
        : null,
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

export function createInitialAppState(
  _specialty: SpecialtyId = 'geografia-historia',
  userName?: string | null
): AppState {
  return {
    userName: userName ?? 'Opositor · Geografía e Historia',
    dismissedMilestones: [],
    activeScreen: 1,
    activeTopicId: 'tema-04',
    tribunal: {
      specialty: 'geografia-historia',
      totalTopics: 72,
      ballsDrawn: 5,
      targetTopics: 28,
      daysUntilExam: 180,
      weeklyStudyHours: 20,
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
    textSize: 'M',
    viewSize: 'L',
  };
}

export function createEmptyUserAppState(userName?: string | null): AppState {
  return {
    userName: userName?.trim() || 'Opositor',
    dismissedMilestones: [],
    activeScreen: 1,
    activeTopicId: '',
    tribunal: {
      specialty: 'geografia-historia',
      totalTopics: 72,
      ballsDrawn: 5,
      targetTopics: 28,
      daysUntilExam: 180,
      weeklyStudyHours: 20,
      uploadedGuideName: null,
      uploadedGuideSize: null,
      extractedEpigraphs: [],
    },
    normativa: INITIAL_NORMATIVA,
    topics: [],
    reviewSessionsCount: 0,
    streakDays: 0,
    completedReviewMilestones: {},
    blankSheet: {
      topicId: '',
      titleText: '',
      recallText: '',
      remainingSeconds: 30 * 60,
      initialSeconds: 30 * 60,
      isRunning: false,
      isComparing: false,
    },
    textSize: 'M',
    viewSize: 'L',
  };
}
