import type { DepartmentId } from '@auditas/shared';

// Mobiliario de oficina dibujado con rectángulos (marcadores de posición sustituibles).
// El escenario de cada departamento mide 400 × 396 y se dibuja sin suavizado.

const WOOD = '#7b5139';
const WOOD_TOP = '#93653f';
const SCREEN_FRAME = '#262d52';
const DARK = '#0b0e1c';

type RectProps = { x: number; y: number; w: number; h: number; c: string };
const R = ({ x, y, w, h, c }: RectProps) => <rect x={x} y={y} width={w} height={h} fill={c} />;

function Desk({ x, y, w = 130 }: { x: number; y: number; w?: number }) {
  return (
    <g>
      <R x={x} y={y} w={w} h={12} c={WOOD_TOP} />
      <R x={x} y={y + 12} w={w} h={40} c={WOOD} />
      <R x={x + 4} y={y + 52} w={8} h={8} c={DARK} />
      <R x={x + w - 12} y={y + 52} w={8} h={8} c={DARK} />
    </g>
  );
}

function Monitor({ x, y, screen }: { x: number; y: number; screen: string }) {
  return (
    <g>
      <R x={x} y={y} w={52} h={40} c={DARK} />
      <R x={x + 4} y={y + 4} w={44} h={28} c={screen} />
      <R x={x + 20} y={y + 40} w={12} h={6} c={SCREEN_FRAME} />
    </g>
  );
}

/** Gerencia General: despacho con pizarra de políticas y plantas. */
function GerenciaScene() {
  return (
    <g>
      <Monitor x={40} y={22} screen="#b48cff" />
      <Desk x={22} y={64} />
      <R x={166} y={22} w={120} h={76} c={DARK} />
      <R x={170} y={26} w={112} h={68} c="#f4f1e8" />
      <R x={178} y={36} w={22} h={14} c="#ffc857" />
      <R x={206} y={36} w={22} h={14} c="#ff9f5a" />
      <R x={234} y={36} w={22} h={14} c="#b48cff" />
      <R x={178} y={64} w={84} h={4} c="#3a4270" />
      <R x={178} y={74} w={56} h={4} c="#3a4270" />
      <Monitor x={314} y={22} screen="#b48cff" />
      <Desk x={296} y={64} w={104} />
      <R x={12} y={290} w={34} h={34} c="#5be37d" />
      <R x={20} y={324} w={18} h={22} c={WOOD} />
      <R x={348} y={250} w={40} h={80} c="#8f97c9" />
      <R x={354} y={270} w={28} h={4} c={DARK} />
      <R x={354} y={296} w={28} h={4} c={DARK} />
    </g>
  );
}

/** Seguridad de la Información: puerta con cerradura, cámara y panel de alertas. */
function SeguridadScene() {
  return (
    <g>
      <R x={20} y={20} w={40} h={22} c={SCREEN_FRAME} />
      <R x={28} y={26} w={14} h={10} c="#5ab8ff" />
      <R x={46} y={26} w={8} h={10} c="#ff6b81" />
      <R x={348} y={20} w={32} h={50} c={SCREEN_FRAME} />
      <R x={358} y={30} w={12} h={12} c="#ff6b81" />
      <R x={110} y={86} w={190} h={14} c={WOOD_TOP} />
      <R x={110} y={100} w={190} h={52} c={WOOD} />
      <R x={150} y={38} w={64} h={50} c={DARK} />
      <R x={154} y={42} w={56} h={36} c="#ff9f5a" />
      <R x={220} y={66} w={20} h={20} c="#ffc857" />
      <R x={18} y={250} w={30} h={46} c={SCREEN_FRAME} />
      <R x={22} y={244} w={22} h={8} c="#f4f1e8" />
      <R x={336} y={238} w={56} h={64} c="#8f97c9" />
      <R x={348} y={256} w={32} h={28} c={DARK} />
      <R x={356} y={264} w={12} h={12} c="#8f97c9" />
    </g>
  );
}

function TecnologiaScene({ alert }: { alert: boolean }) {
  const rack = (x: number, i: number, hot = false) => (
    <g key={x}>
      <R x={x - 4} y={16} w={60} h={120} c={hot ? '#ffc857' : DARK} />
      <R x={x} y={20} w={52} h={112} c={SCREEN_FRAME} />
      {[0, 1, 2, 3, 4].map((k) => (
        <R
          key={k}
          x={x + 6}
          y={28 + k * 20}
          w={40}
          h={6}
          c={hot && k % 2 === 0 ? '#ff6b81' : (i + k) % 5 === 2 ? '#ff6b81' : '#4fe0d0'}
        />
      ))}
    </g>
  );
  return (
    <g>
      {rack(20, 0)}
      {rack(90, 1)}
      {rack(160, 2, alert)}
      <Monitor x={252} y={30} screen="#0b0e1c" />
      <R x={260} y={38} w={36} h={4} c="#4fe0d0" />
      <R x={260} y={46} w={22} h={4} c="#4fe0d0" />
      <Monitor x={314} y={30} screen="#0b0e1c" />
      <R x={322} y={38} w={36} h={4} c="#5be37d" />
      <R x={322} y={46} w={28} h={4} c="#5be37d" />
      <Desk x={238} y={80} w={162} />
      <Desk x={22} y={290} w={110} />
      <R x={44} y={266} w={40} h={22} c="#8f97c9" />
    </g>
  );
}

/** Operaciones: pizarra de despliegues por columnas y puestos de control. */
function OperacionesScene({ alert }: { alert: boolean }) {
  const card = (x: number, y: number, c: string) => (
    <R key={`${x}-${y}`} x={x} y={y} w={80} h={14} c={c} />
  );
  return (
    <g>
      <R x={24} y={18} w={352} h={118} c={DARK} />
      <R x={30} y={24} w={340} h={106} c="#f4f1e8" />
      {[0, 1, 2].map((i) => (
        <R key={i} x={40 + i * 112} y={32} w={96} h={8} c="#3a4270" />
      ))}
      {card(48, 50, '#6ea8ff')}
      {card(48, 72, '#6ea8ff')}
      {card(160, 50, '#ffc857')}
      {card(272, 50, '#5be37d')}
      {card(272, 72, '#5be37d')}
      {card(272, 94, alert ? '#ffc857' : '#ff6b81')}
      <Monitor x={46} y={246} screen="#6ea8ff" />
      <Desk x={26} y={288} w={140} />
      <Monitor x={248} y={246} screen="#0b0e1c" />
      <R x={256} y={254} w={36} h={4} c="#6ea8ff" />
      <R x={256} y={262} w={24} h={4} c="#5be37d" />
      <Desk x={230} y={288} w={140} />
    </g>
  );
}

export function DepartmentScene({ dept, alert }: { dept: DepartmentId; alert?: boolean }) {
  return (
    <svg
      className="scene"
      viewBox="0 0 400 396"
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {dept === 'gerencia' && <GerenciaScene />}
      {dept === 'seguridad' && <SeguridadScene />}
      {dept === 'operaciones' && <OperacionesScene alert={!!alert} />}
      {dept === 'tecnologia' && <TecnologiaScene alert={false} />}
    </svg>
  );
}
