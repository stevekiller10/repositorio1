import { AVATAR_PALETTE_COUNT } from '@auditas/shared';
import { Pixel } from './Pixel';

// Sprite de auditor de 12 × 14 píxeles: H pelo, S piel, K ojos, C camisa, T corbata, D pantalón.
const AUDITOR = [
  '....HHHH....',
  '...HHHHHH...',
  '...HSSSSH...',
  '...SSSSSS...',
  '...SKSSKS...',
  '...SSSSSS...',
  '....SSSS....',
  '..CCCTTCCC..',
  '.CCCCTTCCCC.',
  '.CCCCTTCCCC.',
  '..CCCTTCCC..',
  '...DDDDDD...',
  '...DD..DD...',
  '...DD..DD...',
];

interface AvatarPalette {
  skin: string;
  hair: string;
  shirt: string;
}

const PALETTES: AvatarPalette[] = [
  { skin: '#F7D2B0', hair: '#3B2A20', shirt: '#4FE0D0' },
  { skin: '#D9A27A', hair: '#E0652B', shirt: '#B48CFF' },
  { skin: '#8A5A3B', hair: '#14182B', shirt: '#FF9F5A' },
  { skin: '#F7D2B0', hair: '#F2D56B', shirt: '#5AB8FF' },
  { skin: '#C98A62', hair: '#6B3A1F', shirt: '#5BE37D' },
  { skin: '#F0C08A', hair: '#AEB4D6', shirt: '#FF6B81' },
];

export function paletteOf(index: number): AvatarPalette {
  return PALETTES[((index % AVATAR_PALETTE_COUNT) + AVATAR_PALETTE_COUNT) % AVATAR_PALETTE_COUNT]!;
}

interface AvatarProps {
  palette: number;
  size?: number;
  className?: string;
  title?: string;
}

export function Avatar({ palette, size = 3, className, title }: AvatarProps) {
  const p = paletteOf(palette);
  return (
    <Pixel
      rows={AUDITOR}
      size={size}
      className={className}
      title={title}
      colors={{ H: p.hair, S: p.skin, K: '#0B0E1C', C: p.shirt, T: '#FFC857', D: '#262D52' }}
    />
  );
}
