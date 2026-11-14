import { useEffect, useRef } from 'react';
import type { Series } from '../lib/series';
import { T0 } from '../lib/series';

interface Props {
  series: Series;
  i0: number;
  L: number;
  cursor: number;
  onCursor: (h: number) => void;
}

/** Two ribbons over the mission window: Sun disk fraction (amber) and Earth line of sight (blue). */
export function Timeline({ series, i0, L, cursor, onCursor }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = cv.clientWidth, H = cv.clientHeight;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      const g = cv.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#0b0b0a';
      g.fillRect(0, 0, W, H);
      const lane = (H - 18) / 2 - 2;
      const cols = Math.max(1, Math.floor(W));
      for (let c = 0; c < cols; c++) {
        const a = i0 + Math.floor((c / cols) * L), b = i0 + Math.max(Math.floor(((c + 1) / cols) * L), Math.floor((c / cols) * L) + 1);
        const sun = (series.sunPre[b] - series.sunPre[a]) / (b - a);
        const earth = (series.earthPre[b] - series.earthPre[a]) / (b - a);
        g.fillStyle = `rgba(255,210,122,${0.06 + 0.94 * sun})`;
        g.fillRect(c, 0, 1, lane);
        g.fillStyle = `rgba(111,182,255,${0.06 + 0.8 * earth})`;
        g.fillRect(c, lane + 4, 1, lane);
      }
      // day ticks
      g.fillStyle = '#8d8a82';
      g.font = '10px "Space Mono", monospace';
      const days = L / 24;
      const every = days <= 8 ? 1 : days <= 16 ? 2 : days <= 32 ? 7 : days <= 100 ? 14 : 60;
      for (let d = every; d < days; d += every) {
        const x = Math.round((d * 24 * W) / L) + 0.5;
        g.fillRect(x, 2 * lane + 6, 1, 4);
        if (x < W - 40) g.fillText(`+${d}d`, x + 3, H - 2);
      }
      const x = Math.round(((cursor + 0.5) * W) / L);
      g.fillStyle = '#e8e4da';
      g.fillRect(x - 0.5, 0, 1.5, 2 * lane + 6);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [series, i0, L, cursor]);

  const set = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    onCursor(Math.max(0, Math.min(L - 1, Math.floor(((e.clientX - r.left) / r.width) * L))));
  };

  return (
    <canvas
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Time in mission"
      aria-valuemin={0}
      aria-valuemax={L - 1}
      aria-valuenow={cursor}
      aria-valuetext={new Date(T0 + (i0 + cursor) * 3600e3).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); set(e); }}
      onPointerMove={(e) => { if (e.buttons) set(e); }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 24 : 1;
        if (e.key === 'ArrowRight') { onCursor(Math.min(L - 1, cursor + step)); e.preventDefault(); }
        if (e.key === 'ArrowLeft') { onCursor(Math.max(0, cursor - step)); e.preventDefault(); }
      }}
    />
  );
}
