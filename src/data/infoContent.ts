export interface InfoGuideItem {
  title: string;
  subtitle: string;
  content: string[];
}

export const INFO_GUIDES: Record<string, InfoGuideItem> = {
  sources: {
    title: 'Fuentes y Documentación Oficial',
    subtitle: 'Gestión documental y normativa de Navarra',
    content: [
      'Esta sección centraliza todas las fuentes bibliográficas, legislativas y curriculares específicas de Navarra (Decretos Forales de currículo LOMLOE, Órdenes Forales de evaluación y atención a la diversidad).',
      'Puedes añadir ficheros PDF locales o importar directamente desde Google Drive. El sistema guarda todos los archivos en la base de datos de Firebase para que no los pierdas y los puedas consultar en cualquier momento.',
    ],
  },
  pdfOfficial: {
    title: 'PDF Temario Oficial y Autocompletado IA',
    subtitle: 'Extracción inteligente de epígrafes y contenidos',
    content: [
      'Al adjuntar o seleccionar el PDF del tema oficial, la inteligencia artificial analiza el documento, extrae los epígrafes clave y autocompleta de forma automática las Cajas 1 a 4 con un enfoque riguroso y adaptado a la convocatoria de Navarra.',
      'El contenido se genera respetando la información que tú has aportado en el PDF y complementándola con la normativa foral (DF 67/2022, OF 64/2022 y DF 72/2021).',
      'Puedes reintentar el análisis en cualquier momento o ajustar manualmente cualquier epígrafe según tus preferencias de estudio y esquema personal.',
    ],
  },
  databaseFiles: {
    title: 'Almacenamiento de Archivos en la Base de Datos',
    subtitle: 'Cada usuario accede exclusivamente a sus propios ficheros',
    content: [
      'Todos los documentos PDF y archivos que subes a la aplicación se guardan de forma permanente y segura en la base de datos de Firebase Firestore.',
      'El sistema fragmenta y almacena los archivos en tu espacio personal en la nube (/users/{userId}/files). Esto garantiza que si hay dos usuarios y dos temarios diferentes (por ejemplo, Geografía e Historia y Sistemas Informáticos), cada uno mantenga su información 100% aislada e inaccesible para otros.',
      'Puedes acceder a tus archivos guardados desde cualquier ordenador o dispositivo al iniciar sesión con tu cuenta.',
    ],
  },
  multiUser: {
    title: 'Gestión Multi-Usuario y Dos Temarios',
    subtitle: 'Espacios de trabajo independientes para cada opositor',
    content: [
      'Esta aplicación está preparada para que convivan dos usuarios con especialidades y temarios totalmente diferentes (por ejemplo, Geografía e Historia para Secundaria y Técnico en Sistemas Informáticos para FP).',
      'Cada usuario tiene su propio perfil, sus propios temas redactados, sus fuentes PDF y sus versiones guardadas.',
      'Puedes alternar entre usuarios fácilmente o iniciar sesión con tu cuenta de Google de Educación Navarra para sincronizar tu base de datos en tiempo real.',
    ],
  },
  caja1: {
    title: 'Caja 1: Introducción Fija y Reutilizable',
    subtitle: 'El gancho inicial para el tribunal (~100 palabras)',
    content: [
      'La introducción debe impactar en los primeros minutos de exposición oral. Justifica la importancia epistemológica y social del tema, su conexión directa con el currículo oficial de Navarra y los objetivos de etapa.',
      'Al redactarla con un enfoque transversal, puedes reutilizar esta misma introducción para todos los temas que pertenezcan al mismo bloque temático, ahorrando cientos de horas de memorización.',
    ],
  },
  caja2_3: {
    title: 'Caja 2: Desarrollo y Núcleo Científico',
    subtitle: 'Rigor científico y epígrafes oficiales (~480 palabras)',
    content: [
      'Es el núcleo central de tu exposición escrita y oral. Desarrolla los epígrafes oficiales de la especialidad con precisión científica, rigor conceptual y terminología técnica exacta.',
      'Integra ejemplos contextualizados, datos actualizados y conexión con las competencias clave de la LOMLOE.',
    ],
  },
  caja3: {
    title: 'Caja 3: Conclusión y Trasposición Didáctica en Navarra',
    subtitle: 'Cierre con Situación de Aprendizaje y DUA (~110 palabras)',
    content: [
      'La conclusión no debe ser un mero resumen. En el tribunal de Navarra se valora muy positivamente que aterrices el tema en una Situación de Aprendizaje práctica en el aula.',
      'Conecta con el Decreto Foral 67/2022 (currículo), la Orden Foral 64/2022 (evaluación formativa) y las medidas de inclusión del Decreto Foral 72/2021 (DUA y CREENA).',
    ],
  },
  caja4: {
    title: 'Caja 4: Reglas Mnemotécnicas de Emergencia',
    subtitle: 'Técnicas de recuerdo rápido bajo la presión del examen',
    content: [
      'Las mnemotecnias te ayudan a memorizar los epígrafes clave, leyes, autores o clasificaciones complejas para que no se te olvide ningún detalle crucial durante los 2 minutos de lectura y la defensa oral.',
      'Puedes generar mnemotecnias automáticamente con IA o añadir tus propias reglas mnemotécnicas personalizadas.',
    ],
  },
  mnemonics: {
    title: 'Mnemotecnias y Reglas de Memoria',
    subtitle: 'Técnicas de recuerdo rápido para la exposición',
    content: [
      'Las mnemotecnias te ayudan a memorizar los epígrafes clave, leyes, autores o conceptos complejos para que no se te olvide ningún detalle crucial durante los 2 minutos de lectura y la defensa oral.',
      'Puedes generar mnemotecnias automáticamente con IA o añadir tus propias reglas mnemotécnicas personalizadas.',
    ],
  },
  optimizeBlock: {
    title: 'Optimización de Bloque Temático',
    subtitle: 'Coherencia y ahorro del 30% de esfuerzo memorístico',
    content: [
      'La optimización de bloque agrupa temas afines compartiendo una misma línea introductoria (Caja 1) y conclusiva común (Caja 3).',
      'De esta manera, en lugar de memorizar 72 introducciones distintas, memorizas únicamente una introducción por bloque (por ejemplo, Bloque Geografía Física o Bloque Redes Locales), manteniendo intacto el desarrollo científico de cada tema.',
    ],
  },
  aiFeedback: {
    title: 'Feedback Experto · Criterios Tribunal Navarra',
    subtitle: 'Auditoría pedagógica y de extensión',
    content: [
      'Esta herramienta analiza tu texto en tiempo real con inteligencia artificial configurada como miembro de un tribunal foral de Navarra.',
      'Verifica que la extensión se ajuste al rango ideal (~750 palabras para una defensa brillante de 2 caras A4), evalúa el rigor normativo navarro y te ofrece sugerencias concretas de mejora.',
    ],
  },
  export: {
    title: 'Exportación y Vistas A4 / Word',
    subtitle: 'Impresión y formato profesional',
    content: [
      'Genera una vista previa exacta de 2 páginas A4 listas para imprimir o encuadernar, o exporta tu documento directamente en formato Microsoft Word (.docx) para realizar últimos retoques tipográficos.',
    ],
  },
  versions: {
    title: 'Control de Versiones y Pestañas Rápidas',
    subtitle: 'Historial de guardado y acceso rápido a borradores',
    content: [
      'Cada vez que guardas cambios, el sistema almacena una versión con marca de tiempo. Las pestañas superiores te permiten alternar al instante entre tus últimas escrituras y la última versión guardada.',
      'Tanto las pestañas como los botones de cargar y guardar son totalmente clicables para recuperar cualquier borrador previo en un solo clic.',
    ],
  },
  cloudSync: {
    title: 'Sincronización Cloud con Firebase Firestore',
    subtitle: 'Tus datos y archivos seguros en la base de datos',
    content: [
      'Toda tu información (temas, resúmenes, mnemotecnias, configuraciones y ficheros PDF subidos) se sincroniza en tu base de datos de Firebase Firestore bajo tu identificador único de usuario.',
      'Esto garantiza persistencia total aunque cambies de ordenador, borres la caché del navegador o trabajes en equipo con otro opositor.',
    ],
  },
  googleDrive: {
    title: 'Integración con Google Drive',
    subtitle: 'Acceso directo a tus documentos y temarios',
    content: [
      'Conecta tu cuenta de Google Drive para explorar, seleccionar e importar PDFs directamente desde tu nube sin necesidad de descargarlos previamente a tu equipo local.',
    ],
  },
  probability: {
    title: 'Probabilidad Hipergeométrica y "Sweet Spot"',
    subtitle: 'Cálculo matemático exacto para tu tribunal',
    content: [
      'Calcula la probabilidad matemática real de que al extraer las bolas del sorteo (normalmente 5 bolas de 72 temas en Secundaria o 65 en FP), salga al menos un tema de los que llevas preparados.',
      'El "Sweet Spot" te indica el número óptimo de temas a estudiar para maximizar tus opciones (por encima del 90%) sin sobrecargar innecesariamente tu tiempo de estudio.',
    ],
  },
  navarraNormativa: {
    title: 'Normativa Foral de Navarra',
    subtitle: 'Marco legal imprescindible ante el tribunal',
    content: [
      'En las oposiciones de Navarra, citar con exactitud la normativa foral es un criterio diferenciador:',
      '• Decreto Foral 67/2022: Currículo de Secundaria Obligatoria.',
      '• Orden Foral 64/2022: Regulación de la evaluación continua y formativa.',
      '• Decreto Foral 72/2021: Marco de inclusión educativa, DUA y coordinación con el CREENA.',
      '• En FP: Ley Orgánica 3/2022 y normativa foral de ciclos formativos de grado medio y superior.',
    ],
  },
};
