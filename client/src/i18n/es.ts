import { GAME_NAME, NC_RULES } from '@auditas/shared';
import type {
  AwardId,
  Answer,
  AuditOpinion,
  DepartmentId,
  ErrorCode,
  Level,
  Medal,
  NcLevel,
  PlayerStage,
  Template,
} from '@auditas/shared';

/** Todo el texto visible del juego vive aquí (03_UI_UX_AND_ASSETS.md §6). */
export const es = {
  gameName: GAME_NAME,
  tagline: 'Auditoría interna de SERRANEXO Software',
  context: 'Audita SERRANEXO antes de que se acabe el tiempo.',
  pixels: 'PTS',

  buttons: {
    enter: 'ENTRAR',
    next: 'SIGUIENTE',
    startPractice: 'EMPEZAR PRÁCTICA',
    ready: 'LISTO',
    continue: 'CONTINUAR',
    backToMap: 'VOLVER AL MAPA',
    goToTech: 'IR A TECNOLOGÍA',
    here: 'ESTÁS AQUÍ',
    start: 'EMPEZAR',
    doIt: 'HACER',
    tutorial: 'LANZAR TUTORIAL',
    startAudit: 'INICIAR AUDITORÍA',
    pause: 'PAUSAR',
    resume: 'REANUDAR',
    end: 'TERMINAR',
    newSession: 'NUEVA SESIÓN',
    playAgain: 'JUGAR OTRA VEZ',
    downloadAll: 'DESCARGAR TODOS LOS RESULTADOS',
    downloadPodium: 'DESCARGAR SOLO EL PODIO',
    downloadExcel: 'DESCARGAR EXCEL',
    login: 'ACCEDER',
    mute: 'Silenciar sonido',
    unmute: 'Activar sonido',
    retry: 'REINTENTAR',
    saveSettings: 'GUARDAR CONFIGURACIÓN',
    discard: 'DESCARTAR CAMBIOS',
    defaults: 'VALORES POR DEFECTO',
  },

  entry: {
    nameLabel: 'Nombre oficial',
    namePlaceholder: 'Nombre y apellido',
    hint: 'Usa tu nombre oficial: aparecerá en el ranking.',
    connecting: 'Conectando con el servidor…',
    offline: 'Sin conexión con el servidor. Reintentando…',
    kicked: 'Tu partida se abrió en otra pestaña. Cierra esta o recárgala para volver.',
  },

  lobby: {
    title: 'Sala de espera',
    waiting: 'Esperando al facilitador',
    connected: (n: number) => `Compañeros conectados (${n})`,
    you: '(tú)',
    offlineTag: 'sin conexión',
    tutorialSoon: 'El facilitador va a lanzar el tutorial.',
  },

  tutorial: {
    slideOf: (i: number, n: number) => `${i} de ${n}`,
    slides: [
      {
        title: 'Cómo se juega',
        lines: [
          'Recorre los 4 departamentos de SERRANEXO. En cada uno hay una cadena de tareas: se hacen en orden y una sola vez.',
          'Cada evidencia es una situación breve del proceso de cambios de la empresa. Decide si cumple con un control de la norma ISO/IEC 27001.',
          'Todo el equipo comparte las barras de cobertura: repártanse el trabajo mirando qué departamento va más atrasado.',
        ],
      },
      {
        title: 'Las 3 respuestas',
        lines: [
          'Cumple: la evidencia demuestra que el control se está aplicando bien.',
          'No cumple: hay una falla o algo importante que falta. Es una no conformidad.',
          'No aplica: la situación no tiene relación con el control que revisas.',
        ],
      },
      {
        title: 'Cómo se puntúa',
        lines: [
          'Cada tarea tiene un solo intento y no se puede repetir. Más aciertos y más rapidez dan más puntos.',
          'Cada tarea suma a la cobertura aunque falles, pero los errores se registran como no conformidades.',
          'La dificultad sube con cada tarea: más evidencias, menos tiempo y casos más ambiguos.',
        ],
      },
      {
        title: 'No conformidades',
        lines: [
          `Menor: algún error en una tarea. Resta ${NC_RULES.penalty.minor} puntos de esa tarea.`,
          `Mayor: demasiados errores, no responder, o dar por conforme algo que incumplía. Resta ${NC_RULES.penalty.major} puntos.`,
          'Entre todos definen el dictamen final y la medalla del equipo: cuantas más mayores, peor.',
        ],
      },
    ],
    practiceTitle: 'Práctica',
    practiceTag: 'PRÁCTICA, SIN PUNTOS',
    readyTitle: 'Todo listo',
    readyText: 'Esperando a que el facilitador inicie la auditoría.',
  },

  answers: {
    conformidad: 'CUMPLE',
    no_conformidad: 'NO CUMPLE',
    no_aplica: 'NO APLICA',
  } as Record<Answer, string>,
  answersShort: {
    conformidad: 'Cumple',
    no_conformidad: 'No cumple',
    no_aplica: 'No aplica',
  } as Record<Answer, string>,
  noAnswer: 'Sin respuesta',
  key: (n: number) => `Tecla ${n}`,

  map: {
    time: 'TIEMPO',
    tasksDone: (n: number) => (n === 1 ? '1 tarea hecha' : `${n} tareas hechas`),
    coverage: 'COBERTURA DE LA AUDITORÍA',
    remaining: (n: number) =>
      n <= 0 ? 'Meta cumplida' : n === 1 ? 'Falta 1 tarea' : `Faltan ${n} tareas`,
    noOneHere: 'Nadie por aquí',
    incidentTitle: 'ALERTA DE INCIDENTE',
    incidentText: (needed: number, left: string) =>
      `Hacen falta ${needed} auditores en Operaciones. Quedan ${left}.`,
    incidentProgress: (n: number, needed: number) => `${n} de ${needed} auditores han respondido`,
    incidentJoined: 'Ya aportaste a este incidente.',
    incidentOk: 'Incidente resuelto: +3 % de cobertura y puntos extra para quienes participaron.',
    incidentFail: 'El incidente se agotó sin resolverse. No pasa nada grave.',
    noIncident: 'Sin incidentes por ahora',
    tip: 'Mira las barras: ve al departamento con menos cobertura.',
    paused: 'AUDITORÍA EN PAUSA',
    pausedText: 'El facilitador pausó la partida. El reloj está detenido.',
    levelUp: (name: string) => `Nivel: ${name}`,
    nc: (major: number, minor: number) =>
      `NC: ${major} ${major === 1 ? 'mayor' : 'mayores'} · ${minor} ${minor === 1 ? 'menor' : 'menores'}`,
    chainProgress: (done: number, total: number) => `${done} de ${total} tareas de la cadena`,
  },

  departments: {
    tecnologia: { name: 'Tecnología y TI', short: 'Tecnología' },
    seguridad: { name: 'Seguridad de la Información', short: 'Seguridad' },
    operaciones: { name: 'Operaciones', short: 'Operaciones' },
    gerencia: { name: 'Gerencia General', short: 'Gerencia' },
  } as Record<DepartmentId, { name: string; short: string }>,

  levels: { 1: 'Intermedio', 2: 'Avanzado', 3: 'Crítico' } as Record<Level, string>,
  levelLabel: (name: string) => `Nivel: ${name}`,

  tasks: {
    title: 'Tareas disponibles',
    doneTimes: (n: number) =>
      n === 0 ? 'Aún sin hacer' : n === 1 ? 'Hecha 1 vez' : `Hecha ${n} veces`,
    incidentTag: 'INCIDENTE',
    step: (order: number, total: number) => `Paso ${order} de ${total}`,
    doneLabel: 'Completada',
    lockedLabel: (prev: number) => `Antes: completa el paso ${prev}`,
    doBtn: 'HACER',
    doneBtn: 'HECHA',
    lockedBtn: 'BLOQUEADA',
    ncTags: { none: 'SIN NC', minor: 'NC MENOR', major: 'NC MAYOR' } as Record<NcLevel, string>,
    recognizeTag: 'RECONOCER',
    classifyTag: 'CLASIFICAR',
    templateTags: {
      classify: 'CLASIFICAR',
      recognize: 'RECONOCER',
      matrix: 'EMPAREJAR',
      table_review: 'REVISAR TABLA',
      hotspots: 'INSPECCIONAR',
      sequence: 'ORDENAR',
    } as Record<Template, string>,
    evidencesInfo: (n: number, s: number) => `${n} evidencias · ${s} s`,
    opening: 'Abriendo tarea…',
  },

  task: {
    control: 'CONTROL',
    whatAuditorLooks: 'QUÉ BUSCA UN AUDITOR',
    method: 'MÉTODO',
    help: 'Ayuda breve: se muestra aquí en cada tarea, con el número del control.',
    evidenceOf: (i: number, n: number) => `Evidencia ${i} de ${n}`,
    evidence: (i: number) => `EVIDENCIA ${i}`,
    oneAttempt: '1 SOLO INTENTO',
    dragHint: 'Arrastra la evidencia a una casilla, o pulsa 1, 2 o 3.',
    recognizeHint: 'Elige el control al que corresponde la situación, o pulsa 1, 2, 3 o 4.',
    coverageOf: (dept: string) => `COBERTURA ${dept.toUpperCase()}`,
    coverageHint: 'Cada tarea suma a la cobertura aunque falles.',
    grading: 'Calificando…',
    incidentBadge: 'INCIDENTE',
    timeUp: 'Se acabó el tiempo',
    confirm: 'CONFIRMAR',
    matrixHint: 'Une cada situación con su control y confirma (o pulsa Enter).',
    tableHint: 'Marca las filas que NO cumplen (clic o Espacio) y confirma (o pulsa Enter).',
    hotspotsHint: 'Marca los objetos que son un problema de seguridad y confirma (o pulsa Enter).',
    sequenceHint: 'Pulsa los pasos en el orden correcto; pulsa uno ya colocado para quitarlo.',
    flagColumn: 'MARCA',
    flagged: 'PROBLEMA',
    pool: 'Pasos',
    order: 'Tu orden',
    allPlaced: 'Ya colocaste todos los pasos',
    slotEmpty: 'Vacío',
    removeStep: 'Pulsa para quitarlo',
    undo: 'DESHACER',
    reset: 'REINICIAR',
    severalControls: (n: number) => `${n} controles`,
  },

  result: {
    title: 'Resultado de la tarea',
    incidentTitle: 'Resultado del incidente',
    practiceTitle: 'Resultado de la práctica',
    yourAnswer: 'Tu respuesta',
    correctAnswer: 'Correcta',
    why: 'Por qué',
    correct: 'ACIERTO',
    wrong: 'ERROR',
    points: 'PUNTOS',
    precision: 'Precisión',
    time: 'Tiempo',
    speedBonus: 'Bono de velocidad aplicado',
    noSpeedBonus: 'Sin bono de velocidad',
    practiceNote: 'Esto fue solo práctica: no suma puntos ni cobertura.',
    levelUp: (name: string) => `¡Subes de nivel! Ahora: ${name}`,
    incidentJoined: (n: number, needed: number) => `Aportaste al incidente (${n} de ${needed}).`,
    incidentLate: 'Llegaste fuera de la ventana: no cuenta para el incidente.',
    gameEnded: 'La auditoría terminó mientras revisabas este resultado.',
    controlCol: 'Control',
    ncTitle: 'No conformidad',
    nc: {
      none: 'Sin no conformidades en esta tarea.',
      minor: 'No conformidad MENOR: hubo errores, pero la tarea quedó dentro de lo aceptable.',
      major:
        'No conformidad MAYOR: demasiados errores, sin respuesta o un incumplimiento real sin detectar.',
    } as Record<NcLevel, string>,
    ncPenalty: (n: number) => `−${n} puntos por la no conformidad`,
  },

  report: {
    title: 'INFORME DE AUDITORÍA',
    complete: 'AUDITORÍA COMPLETA',
    partial: 'AUDITORÍA PARCIAL',
    quality: (m: string) => `CALIDAD: ${m}`,
    podium: 'PODIO DE AUDITORES',
    team: 'INFORME DEL EQUIPO',
    deptAccuracy: 'Precisión por departamento',
    worstControls: 'Controles con más errores',
    ranking: 'Ranking completo',
    awards: 'RECONOCIMIENTOS',
    noWinner: 'Sin ganador',
    pts: 'pts',
    noData: 'Sin datos',
    opinionLabel: 'DICTAMEN',
    opinion: {
      conforme: 'CONFORME',
      observaciones: 'CON OBSERVACIONES',
      no_conforme: 'NO CONFORME',
    } as Record<AuditOpinion, string>,
    ncTitle: 'No conformidades del equipo',
    ncMajor: 'Mayores',
    ncMinor: 'Menores',
    ncWorst: 'Controles con más no conformidades',
    ncNone: 'Ninguna registrada',
    endReasons: {
      complete: 'La cobertura llegó al 100 %.',
      time: 'Se acabó el tiempo de la auditoría.',
      facilitator: 'El facilitador terminó la partida.',
    },
    teamAccuracy: 'Precisión del equipo',
    coverage: 'Cobertura final',
    tasks: 'Tareas completadas',
    you: '(tú)',
    rankHeaders: { rank: '#', name: 'Auditor', pts: 'Puntos', acc: 'Precisión', tasks: 'Tareas' },
    thanks: 'Gracias por auditar SERRANEXO. Los resultados son solo lúdicos.',
    noPlayers: 'Todavía no hay resultados.',
  },

  medals: { oro: 'ORO', plata: 'PLATA', bronce: 'BRONCE' } as Record<Medal, string>,

  awards: {
    eagle_eye: { name: 'OJO DE ÁGUILA', desc: 'Más no conformidades detectadas' },
    lightning: { name: 'RAYO', desc: 'Más rápido con buena precisión' },
    all_terrain: { name: 'TODOTERRENO', desc: 'Tareas en los 4 departamentos' },
    sniper: { name: 'FRANCOTIRADOR', desc: 'La mayor precisión' },
    team_spirit: { name: 'ESPÍRITU DE EQUIPO', desc: 'Más aportes en incidentes' },
  } as Record<AwardId, { name: string; desc: string }>,

  facilitator: {
    title: 'PANEL DEL FACILITADOR',
    pinTitle: 'Acceso del facilitador',
    pinLabel: 'PIN',
    pinHint: 'El PIN aparece en la consola del servidor al arrancar.',
    status: 'Estado',
    connected: 'Conectados',
    ready: 'Listos',
    playing: 'Jugando',
    tasks: 'Tareas completadas',
    players: 'Jugadores',
    colName: 'Nombre',
    colStage: 'Etapa',
    colDept: 'Departamento',
    colTasks: 'Tareas',
    colPts: 'Puntos',
    colAcc: 'Precisión',
    export: 'Resultados en Excel',
    exportError: 'No se pudo descargar el Excel.',
    exportNone: 'Todavía no hay resultados: inicia la auditoría primero.',
    confirmEnd: '¿Terminar la auditoría ahora? Se mostrará el informe a todos.',
    confirmReset:
      '¿Empezar una sesión nueva? Se borran los puntos y resultados actuales (descarga antes el Excel) y se quita a quienes estén desconectados.',
    confirmRestart: (state: string) =>
      state === 'ENDED' || state === 'LOBBY'
        ? '¿Empezar otra auditoría ahora con los jugadores conectados? Se salta el tutorial.'
        : '¿Descartar la partida actual y empezar otra ahora? Se pierden los puntos y no se genera informe.',
    cleanHint:
      'Los nombres reales quedan guardados en data/sessions. Bórralos con «npm run clean:sessions».',
    noPlayers: 'Nadie ha entrado todavía.',
    offline: 'desconectado',
    onlineNow: 'en línea',
    flow: 'Flujo de la sesión',
    stepLobby: '1 · Sala de espera',
    stepTutorial: '2 · Tutorial y práctica',
    stepPlaying: '3 · Auditoría',
    stepEnded: '4 · Informe',
    tabPlayers: 'Jugadores',
    tabSettings: 'Configuración',
  },

  settings: {
    intro:
      'Ajusta las reglas antes de iniciar la auditoría. Los cambios aplican a toda la sesión y se conservan al empezar una nueva.',
    locked:
      'La auditoría ya empezó: la configuración está bloqueada para no alterar la partida en curso. Para usar otra, empieza una sesión nueva.',
    saved: 'Configuración guardada.',
    invalid: 'Hay valores que no son válidos.',
    min: 'min',
    sec: 's',
    match: 'Partida',
    duration: 'Duración',
    maxPlayers: 'Máximo de jugadores',
    tasksPerPlayer: 'Meta de tareas por jugador',
    targetNote: (players: number, total: number) =>
      `Con ${players} jugador${players === 1 ? '' : 'es'} conectado${players === 1 ? '' : 's'}, la meta de la auditoría sería de ${total} tareas.`,
    levels: 'Niveles de dificultad',
    level: (n: number) => `Nivel ${n}`,
    evidences: 'Evidencias',
    seconds: 'Tiempo',
    advanced: 'Tareas hechas para pasar al nivel 2',
    critical: 'Tareas hechas para pasar al nivel 3',
    levelsNote:
      'Las plantillas con evidencias pesadas (matriz, tabla, objetos, secuencia) muestran menos evidencias y dan más tiempo en proporción.',
    incidents: 'Incidentes cooperativos',
    incidentStarts: 'Minutos en que empiezan (separados por comas)',
    noIncidents: 'Vacío = sin incidentes',
    window: 'Tiempo para resolverlos',
    needed: 'Jugadores necesarios',
    points: 'Puntos por participar',
  },

  projection: {
    joinTitle: 'ÚNETE DESDE TU COMPUTADOR',
    joinText: 'Escanea el QR o escribe la dirección en tu navegador.',
    waiting: 'Esperando a los auditores…',
    players: (n: number) => `${n} auditores conectados`,
    tutorial: 'Tutorial en curso…',
  },

  stages: {
    lobby: 'En sala',
    tutorial: 'Tutorial',
    practice: 'Práctica',
    ready: 'Listo',
    playing: 'Auditando',
  } as Record<PlayerStage, string>,

  states: {
    LOBBY: 'SALA DE ESPERA',
    TUTORIAL: 'TUTORIAL',
    PRACTICE: 'PRÁCTICA',
    READY: 'LISTOS',
    PLAYING: 'AUDITORÍA EN CURSO',
    PAUSED: 'EN PAUSA',
    ENDED: 'TERMINADA',
  } as Record<string, string>,

  errors: {
    INVALID_PAYLOAD: 'Los datos enviados no son válidos.',
    RATE_LIMIT: 'Vas demasiado rápido. Espera un momento.',
    NAME_REQUIRED: 'Escribe tu nombre oficial para entrar.',
    ROOM_FULL: 'La sala está llena.',
    UNKNOWN_TOKEN: 'No se encontró tu partida. Entra de nuevo con tu nombre.',
    NOT_JOINED: 'Primero debes entrar con tu nombre.',
    NOT_AUTHORIZED: 'Esta acción es solo para el facilitador.',
    BAD_PIN: 'El PIN no es correcto.',
    INVALID_ACTION: 'Esa acción no está disponible ahora.',
    GAME_NOT_PLAYING: 'La auditoría todavía no ha empezado.',
    GAME_PAUSED: 'La auditoría está en pausa.',
    GAME_ENDED: 'La auditoría ya terminó.',
    NOT_IN_TUTORIAL: 'La práctica solo está disponible durante el tutorial.',
    TASK_NOT_FOUND: 'Esa tarea no existe.',
    INCIDENT_NOT_ACTIVE: 'El incidente ya no está activo.',
    INCIDENT_ALREADY_JOINED: 'Ya aportaste a este incidente.',
    INSTANCE_NOT_FOUND: 'Esa tarea ya no está abierta.',
    INSTANCE_NOT_YOURS: 'Esa tarea pertenece a otro jugador.',
    ALREADY_SUBMITTED: 'Esa tarea ya se envió.',
    TASK_DONE: 'Ya completaste esta tarea: no se puede repetir.',
    TASK_LOCKED: 'Completa antes la tarea anterior de este departamento.',
  } as Record<ErrorCode, string>,
  networkError: 'No se pudo conectar con el servidor. Revisa tu red.',
  timeout: 'El servidor tardó demasiado en responder.',
} as const;

export function errorText(code: ErrorCode | string | undefined, fallback?: string): string {
  if (code && code in es.errors) return es.errors[code as ErrorCode];
  return fallback ?? es.networkError;
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatPct(v: number | null): string {
  return v === null ? '—' : `${Math.round(v * 100)}%`;
}

export function formatPoints(n: number): string {
  return n.toLocaleString('es-EC');
}

export function truncateName(name: string, max = 18): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}
