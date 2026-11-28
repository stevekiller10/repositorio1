import type { CSSProperties } from 'react';

/** Dibuja una matriz de caracteres como rectángulos SVG nítidos (sin suavizado). */
interface PixelProps {
  rows: readonly string[];
  colors: Record<string, string>;
  /** Tamaño de cada píxel en px de escenario. */
  size?: number;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

export function Pixel({ rows, colors, size = 2, className, style, title }: PixelProps) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x]!;
      if (ch === '.' || ch === ' ' || !colors[ch]) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < row.length && row[x + run] === ch) run++;
      rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={run} height={1} fill={colors[ch]} />);
      x += run;
    }
  });
  return (
    <svg
      className={className}
      style={style}
      width={w * size}
      height={h * size}
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {rects}
    </svg>
  );
}
