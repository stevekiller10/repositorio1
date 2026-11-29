import { GAME_NAME, NC_RULES } from '@auditas/shared';
import type {
  Answer,
  AuditOpinion,
  DepartmentId,
  ErrorCode,
  Level,
  Medal,
  NcLevel,
  PlayerStage,
} from '@auditas/shared';

/** Todo el texto visible del juego vive aquí (03_UI_UX_AND_ASSETS.md §6). */
export const es = {
  gameName: GAME_NAME,
  tagline: 'Auditoría interna de SERRANEXO Software',
  context:
    'Todos auditan SERRANEXO a la vez: gana quien razona mejor antes de que se acabe el tiempo.',
  pixels: 'PTS',

  buttons: {
    enter: 'ENTRAR',
    next: 'SIGUIENTE',
    startPractice: 'EMPEZAR PRÁCTICA',
    ready: 'LISTO',
    continue: 'CONTINUAR',
    backToMap: 'VOLVER AL MAPA',
    goToIncident: 'IR A OPERACIONES',
    endAudit: 'TERMINAR AUDITORÍA',
    endAll: 'TERMINAR TODAS',
    clearAll: 'BORRAR RESULTADOS',
    here: 'ESTÁS AQUÍ',
    start: 'EMPEZAR',
    doIt: 'HACER',
    startMatch: 'INICIAR PARTIDA',
    pauseMatch: 'PAUSAR',
    resumeMatch: 'REANUDAR',
    endMatch: 'TERMINAR PARTIDA',
    newMatch: 'NUEVA PARTIDA',
    downloadAll: 'DESCARGAR RESULTADOS EN EXCEL',
    downloadExcel: 'DESCARGAR EXCEL',
    newAudit: 'EMPEZAR OTRA AUDITORÍA',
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
    hint: 'Usa tu nombre oficial: tu docente verá tus resultados con él.',
    connecting: 'Conectando con el servidor…',
    offline: 'Sin conexión con el servidor. Reintentando…',
    kicked: 'Tu partida se abrió en otra pestaña. Cierra esta o recárgala para volver.',
  },

  tutorial: {
    slideOf: (i: number, n: number) => `${i} de ${n}`,
    slides: [
      {
        title: 'Cómo se juega',
        lines: [
          'Todos auditan SERRANEXO a la vez: el docente da la salida y el reloj corre para todos. Tu avance es tuyo.',
          'Elige libremente cualquiera de los 4 departamentos y la tarea que quieras; cada tarea se hace una sola vez.',
          'Cada tarea trae casos: lee la situación, investiga pidiendo registros de la empresa (hay un máximo por caso), decide y elige el hallazgo correcto.',
        ],
      },
      {
        title: 'Las 3 decisiones',
        lines: [
          'Cumple: los hechos demuestran que el control se está aplicando bien.',
          'No cumple: hay una falla o algo importante que falta. Es una no conformidad.',
          'No aplica: la situación no tiene relación con el control que revisas.',
        ],
      },
      {
        title: 'Tu hallazgo',
        lines: [
          'Además de decidir, elige entre 4 opciones el hallazgo que registrarías: qué se encontró y qué se recomienda.',
          'Solo hay una correcta: lee bien los registros que pediste para descartar las demás.',
          'Acertar la decisión y el hallazgo da puntos de razonamiento extra. En pantalla ves el marcador de todos.',
        ],
      },
      {
        title: 'No conformidades',
        lines: [
          `Menor: algún error en una tarea. Resta ${NC_RULES.penalty.minor} puntos de esa tarea.`,
          `Mayor: demasiados errores, no responder, o dar por conforme algo que incumplía. Resta ${NC_RULES.penalty.major} puntos.`,
          'Al final recibes un dictamen y una medalla: cuantas más no conformidades mayores, peor.',
        ],
      },
    ],
    practiceTitle: 'Práctica',
    practiceTag: 'PRÁCTICA, SIN PUNTOS',
    readyTitle: 'Todo listo',
    readyText:
      'Terminaste la práctica. Espera a que el docente inicie la partida: empezamos todos a la vez.',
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
    incidentTitle: 'ALERTA DE INCIDENTE',
    incidentText: (left: string) =>
      `Se publicó una versión sin aprobación: atiéndelo en Operaciones. Quedan ${left}.`,
    incidentJoined: 'Ya atendiste este incidente.',
    incidentOk: 'Incidente atendido: +3 % de cobertura y puntos extra.',
    incidentFail: 'El incidente se agotó sin atenderse. No pasa nada grave.',
    noIncident: 'Sin incidentes por ahora',
    tip: 'Elige el departamento que quieras: cada tarea se hace una sola vez.',
    paused: 'PARTIDA EN PAUSA',
    pausedText: 'El docente pausó la partida. Tu avance está guardado: seguirás cuando la reanude.',
    endConfirm: '¿Terminar tu auditoría ahora? Se calculará tu informe con lo que llevas.',
    levelUp: (name: string) => `Nivel: ${name}`,
    nc: (major: number, minor: number) =>
      `NC: ${major} ${major === 1 ? 'mayor' : 'mayores'} · ${minor} ${minor === 1 ? 'menor' : 'menores'}`,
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
    incidentTag: 'INCIDENTE',
    doneLabel: 'Completada: no se puede repetir',
    pendingLabel: 'Pendiente',
    doBtn: 'HACER',
    doneBtn: 'HECHA',
    ncTags: { none: 'SIN NC', minor: 'NC MENOR', major: 'NC MAYOR' } as Record<NcLevel, string>,
    caseTag: 'CASO',
    opening: 'Abriendo tarea…',
  },

  task: {
    control: 'CONTROL',
    whatAuditorLooks: 'QUÉ BUSCA UN AUDITOR',
    method: 'MÉTODO',
    caseOf: (i: number, n: number) => `Caso ${i} de ${n}`,
    oneAttempt: '1 SOLO INTENTO',
    investigate: 'INVESTIGAR: SOLICITA REGISTROS',
    queriesLeft: (left: number, limit: number) => `Consultas: ${left} de ${limit}`,
    request: 'Solicitar',
    decide: 'TU DECISIÓN',
    chooseFinding: 'TU HALLAZGO: ELIGE EL CORRECTO',
    needBoth: 'Decide y elige un hallazgo para continuar.',
    nextCase: 'SIGUIENTE CASO',
    submitTask: 'ENTREGAR TAREA',
    coverageOf: (dept: string) => `COBERTURA ${dept.toUpperCase()}`,
    coverageHint: 'Cada tarea suma a la cobertura aunque falles.',
    grading: 'Calificando…',
    incidentBadge: 'INCIDENTE',
    timeUp: 'Se acabó el tiempo',
  },

  result: {
    title: 'Resultado de la tarea',
    incidentTitle: 'Resultado del incidente',
    practiceTitle: 'Resultado de la práctica',
    yourAnswer: 'Tu decisión',
    correctAnswer: 'Correcta',
    why: 'Por qué',
    correct: 'ACIERTO',
    wrong: 'ERROR',
    points: 'PUNTOS',
    precision: 'Decisiones correctas',
    time: 'Tiempo',
    reasoning: 'Razonamiento',
    speedBonus: 'Bono de velocidad aplicado',
    noSpeedBonus: 'Sin bono de velocidad',
    practiceNote: 'Esto fue solo práctica: no suma puntos ni cobertura.',
    levelUp: (name: string) => `¡Subes de nivel! Ahora: ${name}`,
    incidentDone: 'Atendiste el incidente a tiempo.',
    incidentLate: 'Llegaste fuera de la ventana: no cuenta para el incidente.',
    gameEnded: 'La partida terminó mientras revisabas este resultado.',
    yourFinding: 'Tu hallazgo',
    noFinding: '(no elegiste un hallazgo)',
    correctFinding: 'Hallazgo correcto',
    findingOk: 'HALLAZGO ACERTADO',
    findingWrong: 'HALLAZGO ERRADO',
    findingVoid: 'El hallazgo solo cuenta si la decisión también es correcta.',
    recordsTitle: 'Registros del caso',
    keyRecord: 'CLAVE',
    consulted: 'CONSULTADO',
    reasoningPoints: (n: number, max: number) => `incluye +${n} de ${max} puntos por razonamiento`,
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
    title: 'INFORME DE TU AUDITORÍA',
    complete: 'AUDITORÍA COMPLETA',
    partial: 'AUDITORÍA PARCIAL',
    quality: (m: string) => `MEDALLA: ${m}`,
    deptAccuracy: 'Decisiones correctas por departamento',
    worstControls: 'Controles con más errores',
    noData: 'Sin datos',
    opinionLabel: 'DICTAMEN',
    opinion: {
      conforme: 'CONFORME',
      observaciones: 'CON OBSERVACIONES',
      no_conforme: 'NO CONFORME',
    } as Record<AuditOpinion, string>,
    ncTitle: 'Tus no conformidades',
    ncMajor: 'Mayores',
    ncMinor: 'Menores',
    ncNone: 'Ninguna registrada',
    endReasons: {
      complete: 'Cubriste las 20 tareas de la auditoría.',
      time: 'Se acabó el tiempo de la auditoría.',
      facilitator: 'La auditoría se terminó antes de tiempo.',
    },
    points: 'Puntos',
    accuracy: 'Decisiones correctas',
    reasoning: 'Razonamiento',
    coverage: 'Cobertura',
    tasks: 'Tareas hechas',
    time: 'Tiempo',
    thanks: 'Gracias por auditar SERRANEXO. Los resultados son solo formativos.',
    nothing: 'Todavía no hay resultados.',
  },

  medals: { oro: 'ORO', plata: 'PLATA', bronce: 'BRONCE' } as Record<Medal, string>,

  facilitator: {
    title: 'PANEL DEL DOCENTE',
    pinTitle: 'Acceso del docente',
    pinLabel: 'PIN',
    pinHint: 'El PIN aparece en la consola del servidor al arrancar.',
    connected: 'Conectados',
    playing: 'Jugando',
    finished: 'Terminaron',
    tasks: 'Tareas completadas',
    students: 'Estudiantes',
    colName: 'Estudiante',
    colState: 'Estado',
    colTasks: 'Tareas',
    colCoverage: 'Cobertura',
    colPts: 'Puntos',
    colAcc: 'Decisiones',
    colNc: 'NC mayor / menor',
    colTime: 'Tiempo',
    export: 'Resultados en Excel',
    exportError: 'No se pudo descargar el Excel.',
    exportNone: 'Todavía no hay resultados: nadie ha iniciado su auditoría.',
    confirmEnd: '¿Terminar la partida ahora? Cada estudiante verá su informe.',
    confirmClear:
      '¿Borrar todos los resultados? Descarga antes el Excel. Quienes estén jugando volverán a la pantalla de entrada.',
    cleanHint:
      'Los nombres reales quedan guardados en data/sessions. «Borrar resultados» los elimina del servidor.',
    noPlayers: 'Nadie ha entrado todavía.',
    offline: 'desconectado',
    howTo:
      'Los estudiantes entran a la sala de espera. Cuando estén todos, inicia la partida: empiezan a la vez con el mismo reloj, cada uno con su propio avance. Puedes pausar, terminar y abrir una nueva sala.',
    phaseLabel: 'PARTIDA',
    phases: {
      LOBBY: 'SALA DE ESPERA',
      PLAYING: 'EN JUEGO',
      PAUSED: 'EN PAUSA',
      ENDED: 'TERMINADA',
    } as Record<string, string>,
    clock: 'Tiempo restante',
    inLobby: (n: number, ready: number) =>
      `${n} en la sala · ${ready} ${ready === 1 ? 'listo' : 'listos'} (práctica terminada)`,
    startHint:
      'Inicia cuando los estudiantes hayan entrado: quien llegue tarde jugará el tiempo que quede.',
    confirmNew:
      '¿Abrir una sala nueva? Se borran los resultados actuales: descarga antes el Excel.',
    ready: 'Listo',
    notReady: 'En tutorial',
    tabPlayers: 'Estudiantes',
    tabSettings: 'Configuración',
  },

  settings: {
    intro:
      'Estas reglas se aplican a quienes están en la sala de espera y a quienes entren después. Una partida en marcha no cambia.',
    saved: 'Configuración guardada.',
    invalid: 'Hay valores que no son válidos.',
    min: 'min',
    sec: 's',
    match: 'Auditoría',
    duration: 'Duración',
    maxPlayers: 'Jugadores en la partida',
    levels: 'Niveles de dificultad',
    level: (n: number) => `Nivel ${n}`,
    evidences: 'Casos por tarea',
    seconds: 'Tiempo',
    advanced: 'Tareas hechas para pasar al nivel 2',
    critical: 'Tareas hechas para pasar al nivel 3',
    levelsNote: 'El tiempo de la tarea incluye leer, investigar, decidir y redactar cada caso.',
    incidents: 'Incidentes',
    incidentStarts: 'Minutos en que aparecen (separados por comas)',
    noIncidents: 'Vacío = sin incidentes',
    window: 'Tiempo para atenderlos',
    points: 'Puntos por atenderlos',
  },

  projection: {
    joinTitle: 'ENTRA A LA PARTIDA',
    joinText: 'Escanea el QR o escribe la dirección en tu navegador.',
    waiting: 'Esperando a los auditores…',
    summary: (playing: number, finished: number) => `${playing} auditando · ${finished} terminaron`,
  },

  lobby: {
    title: 'SALA DE ESPERA',
    waitingHost: 'Esperando a que el docente inicie la partida…',
    inRoom: (n: number) => (n === 1 ? '1 persona en la sala' : `${n} personas en la sala`),
    ready: 'LISTO',
    inTutorial: 'EN TUTORIAL',
    you: 'tú',
    ranking: 'MARCADOR',
    top: (n: number) => `Los ${n} primeros`,
    pts: 'pts',
    ended: 'LA PARTIDA TERMINÓ',
    endedText: 'El docente cerró la partida antes de que empezaras a jugar. Espera la siguiente.',
    finished: 'terminó',
  },

  stages: {
    lobby: 'Entrando',
    tutorial: 'Tutorial',
    practice: 'Práctica',
    ready: 'Listo',
    playing: 'Auditando',
  } as Record<PlayerStage, string>,

  states: {
    LOBBY: 'ENTRANDO',
    TUTORIAL: 'TUTORIAL',
    PRACTICE: 'PRÁCTICA',
    READY: 'LISTO',
    PLAYING: 'AUDITORÍA EN CURSO',
    PAUSED: 'EN PAUSA',
    ENDED: 'TERMINADA',
  } as Record<string, string>,

  errors: {
    INVALID_PAYLOAD: 'Los datos enviados no son válidos.',
    RATE_LIMIT: 'Vas demasiado rápido. Espera un momento.',
    NAME_REQUIRED: 'Escribe tu nombre oficial para entrar.',
    ROOM_FULL: 'La partida ya tiene el máximo de jugadores. Avisa a tu docente.',
    UNKNOWN_TOKEN: 'No se encontró tu partida. Entra de nuevo con tu nombre.',
    NOT_JOINED: 'Primero debes entrar con tu nombre.',
    NOT_AUTHORIZED: 'Esta acción es solo para el facilitador.',
    BAD_PIN: 'El PIN no es correcto.',
    INVALID_ACTION: 'Esa acción no está disponible ahora.',
    GAME_NOT_PLAYING: 'La partida todavía no ha empezado.',
    GAME_PAUSED: 'La partida está en pausa.',
    GAME_ENDED: 'La partida ya terminó.',
    NOT_IN_TUTORIAL: 'La práctica solo está disponible durante el tutorial.',
    TASK_NOT_FOUND: 'Esa tarea no existe.',
    INCIDENT_NOT_ACTIVE: 'El incidente ya no está activo.',
    INCIDENT_ALREADY_JOINED: 'Ya aportaste a este incidente.',
    INSTANCE_NOT_FOUND: 'Esa tarea ya no está abierta.',
    INSTANCE_NOT_YOURS: 'Esa tarea pertenece a otro jugador.',
    ALREADY_SUBMITTED: 'Esa tarea ya se envió.',
    TASK_DONE: 'Ya completaste esta tarea: no se puede repetir.',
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
