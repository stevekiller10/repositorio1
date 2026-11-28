import { Pixel } from './Pixel';

// Iconos de píxeles de 8 × 8 (03_UI_UX_AND_ASSETS.md §1.3, regla 4): check, cruz, guion, "!".
const CHECK = [
  '........',
  '......XX',
  '.....XX.',
  'XX..XX..',
  '.XXXX...',
  '..XX....',
  '........',
  '........',
];
const CROSS = [
  'XX....XX',
  '.XX..XX.',
  '..XXXX..',
  '...XX...',
  '...XX...',
  '..XXXX..',
  '.XX..XX.',
  'XX....XX',
];
const DASH = [
  '........',
  '........',
  '........',
  'XXXXXXXX',
  'XXXXXXXX',
  '........',
  '........',
  '........',
];
const ALERT = [
  '..XXXX..',
  '..XXXX..',
  '..XXXX..',
  '..XXXX..',
  '..XXXX..',
  '........',
  '..XXXX..',
  '..XXXX..',
];
const SPEAKER = [
  '...X......',
  '..XX..X...',
  'XXXX...X..',
  'XXXX.X.X..',
  'XXXX.X.X..',
  'XXXX...X..',
  '..XX..X...',
  '...X......',
];
const SPEAKER_OFF = [
  '...X......',
  '..XX......',
  'XXXX.X..X.',
  'XXXX..XX..',
  'XXXX..XX..',
  'XXXX.X..X.',
  '..XX......',
  '...X......',
];
const DOCUMENT_ROWS = [
  'WWWWWWWWWW',
  'WWWWWWWWWD',
  'WWNNNNWWWD',
  'WWWWWWWWWD',
  'WWNNNNNNWD',
  'WWWWWWWWWD',
  'WWNNNWWWWD',
  'WWWWWWWWWD',
  'WWRRRRWWWD',
  'WWWWWWWWWD',
  'WWWWWWWWWD',
  'DDDDDDDDDD',
];

interface IconProps {
  size?: number;
  color?: string;
  className?: string;
}

export function CheckIcon({ size = 3, color = '#0B0E1C', className }: IconProps) {
  return <Pixel rows={CHECK} colors={{ X: color }} size={size} className={className} />;
}
export function CrossIcon({ size = 3, color = '#0B0E1C', className }: IconProps) {
  return <Pixel rows={CROSS} colors={{ X: color }} size={size} className={className} />;
}
export function DashIcon({ size = 3, color = '#0B0E1C', className }: IconProps) {
  return <Pixel rows={DASH} colors={{ X: color }} size={size} className={className} />;
}
export function AlertIcon({ size = 3, color = '#0B0E1C', className }: IconProps) {
  return <Pixel rows={ALERT} colors={{ X: color }} size={size} className={className} />;
}
export function SpeakerIcon({ off, size = 2, color = '#F4F1E8' }: IconProps & { off?: boolean }) {
  return <Pixel rows={off ? SPEAKER_OFF : SPEAKER} colors={{ X: color }} size={size} />;
}
export function DocumentIcon({ size = 6 }: { size?: number }) {
  return (
    <Pixel
      rows={DOCUMENT_ROWS}
      colors={{ W: '#F4F1E8', N: '#3A4270', R: '#FF6B81', D: '#AEB4D6' }}
      size={size}
    />
  );
}

export function AnswerIcon({
  answer,
  size = 3,
  color,
}: {
  answer: string | null;
  size?: number;
  color?: string;
}) {
  if (answer === 'conformidad') return <CheckIcon size={size} color={color} />;
  if (answer === 'no_conformidad') return <CrossIcon size={size} color={color} />;
  if (answer === 'no_aplica') return <DashIcon size={size} color={color} />;
  return <DashIcon size={size} color={color ?? '#AEB4D6'} />;
}
