import type { SpotDef } from '@auditas/shared';
import { Pixel } from './Pixel';

// Objetos de oficina de 12 × 11 píxeles para la plantilla `hotspots`.
// El estado del objeto (bien o mal) lo cuenta el texto, no el dibujo.

type Icon = { rows: readonly string[]; colors: Record<string, string> };

const DARK = '#0B0E1C';

const ICONS: Record<SpotDef['kind'], Icon> = {
  screen: {
    rows: [
      'DDDDDDDDDDDD',
      'DSSSSSSSSSSD',
      'DSBBBBBBBBSD',
      'DSBLLLLLBBSD',
      'DSBBBBBBBBSD',
      'DSBLLLBBBBSD',
      'DSBBBBBBBBSD',
      'DSSSSSSSSSSD',
      'DDDDDDDDDDDD',
      '.....DD.....',
      '...DDDDDD...',
    ],
    colors: { D: DARK, S: '#3A4270', B: '#5AB8FF', L: '#F4F1E8' },
  },
  note: {
    rows: [
      '............',
      '..YYYYYYYY..',
      '..YYYYYYYY..',
      '..YKKKKKKY..',
      '..YYYYYYYY..',
      '..YKKKKYYY..',
      '..YYYYYYYY..',
      '..YKKKKKKY..',
      '..YYYYYYYY..',
      '..YYYYYYYO..',
      '..YYYYYYOO..',
    ],
    colors: { Y: '#FFC857', K: '#8A6A1F', O: '#FF9F5A' },
  },
  paper: {
    rows: [
      '..DDDDDDDD..',
      '..DWWWWWWD..',
      '..DWKKKKWD..',
      '..DWWWWWWD..',
      '..DWKKKKWD..',
      '..DWWWWWWD..',
      '..DWKKKWWD..',
      '..DWWWWWWD..',
      '..DWRRRRWD..',
      '..DWWWWWWD..',
      '..DDDDDDDD..',
    ],
    colors: { D: DARK, W: '#F4F1E8', K: '#7C84B8', R: '#FF6B81' },
  },
  usb: {
    rows: [
      '............',
      '...MMMMMM...',
      '...M.MM.M...',
      '...MMMMMM...',
      '..DDDDDDDD..',
      '..DBBBBBBD..',
      '..DBWWWWBD..',
      '..DBBBBBBD..',
      '..DBBBBBBD..',
      '..DDDDDDDD..',
      '............',
    ],
    colors: { D: DARK, M: '#AEB4D6', B: '#5AB8FF', W: '#F4F1E8' },
  },
  door: {
    rows: [
      '..DDDDDDDD..',
      '..DNNNNNND..',
      '..DNPPPPND..',
      '..DNPPPPND..',
      '..DNNNNNND..',
      '..DNNNNNYD..',
      '..DNPPPPND..',
      '..DNPPPPND..',
      '..DNNNNNND..',
      '..DNNNNNND..',
      '..DDDDDDDD..',
    ],
    colors: { D: DARK, N: '#A8612B', P: '#7B4519', Y: '#FFC857' },
  },
  cabinet: {
    rows: [
      '..DDDDDDDD..',
      '..DGGGGGGD..',
      '..DGHHHHGD..',
      '..DGGGGGGD..',
      '..DDDDDDDD..',
      '..DGGGGGGD..',
      '..DGHHHHGD..',
      '..DGGGGGGD..',
      '..DDDDDDDD..',
      '..DD....DD..',
      '............',
    ],
    colors: { D: DARK, G: '#8F97C9', H: '#3A4270' },
  },
  badge: {
    rows: [
      '....R..R....',
      '.....R.R....',
      '......RR....',
      '..DDDDDDDD..',
      '..DWWWWWWD..',
      '..DWBBWKKD..',
      '..DWBBWKKD..',
      '..DWWWWWWD..',
      '..DWKKKKWD..',
      '..DWWWWWWD..',
      '..DDDDDDDD..',
    ],
    colors: { D: DARK, R: '#FF6B81', W: '#F4F1E8', B: '#5AB8FF', K: '#7C84B8' },
  },
  camera: {
    rows: [
      '............',
      '..DDDDDDDD..',
      '.DGGGGGGRGD.',
      '.DGGLLLLGGD.',
      '.DGLKKKKLGD.',
      '.DGLKKKKLGD.',
      '.DGGLLLLGGD.',
      '.DGGGGGGGGD.',
      '..DDDDDDDD..',
      '.....DD.....',
      '...DDDDDD...',
    ],
    colors: { D: DARK, G: '#3A4270', R: '#FF6B81', L: '#5AB8FF', K: '#0B0E1C' },
  },
  laptop: {
    rows: [
      '............',
      '..DDDDDDDD..',
      '..DBBBBBBD..',
      '..DBLLLBBD..',
      '..DBBBBBBD..',
      '..DBBBBBBD..',
      '..DDDDDDDD..',
      '.DGGGGGGGGD.',
      '.DDDDDDDDDD.',
      '............',
      '............',
    ],
    colors: { D: DARK, B: '#5AB8FF', L: '#F4F1E8', G: '#AEB4D6' },
  },
  server: {
    rows: [
      '..DDDDDDDD..',
      '..DGGGGGLD..',
      '..DGHHHHGD..',
      '..DDDDDDDD..',
      '..DGGGGGLD..',
      '..DGHHHHGD..',
      '..DDDDDDDD..',
      '..DGGGGGRD..',
      '..DGHHHHGD..',
      '..DDDDDDDD..',
      '............',
    ],
    colors: { D: DARK, G: '#8F97C9', H: '#3A4270', L: '#5BE37D', R: '#FF6B81' },
  },
};

export function SpotIcon({ kind, size = 5 }: { kind: SpotDef['kind']; size?: number }) {
  const icon = ICONS[kind];
  return <Pixel rows={icon.rows} colors={icon.colors} size={size} />;
}
