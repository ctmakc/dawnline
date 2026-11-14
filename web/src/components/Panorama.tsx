import { useEffect, useRef } from 'react';
import { SUN_RADIUS_DEG } from '../lib/astro';
import type { Series } from '../lib/series';

interface Props {
  hz: Float32Array;
  series: Series | null;
  i0: number;
  L: number;
  cursor: number; // hour index within window
}

const EARTH_RADIUS_DEG = 0.95;

function css(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** 360° skyline from LOLA with the Sun and Earth paths of the mission window. Terrain is drawn last, so it occludes the disks. */
export function Panorama({ hz, series, i0, L, cursor }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = cv.clientWidth;
      const H = W < 600 ? 230 : 300;
      cv.style.height = `${H}px`;
      cv.width = Math.round(W * dpr);
      cv.height = Math.round(H * dpr);
      const g = cv.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const C = { void: css('--void'), r9: css('--regolith-900'), r7: css('--regolith-700'), r4: css('--regolith-400'), dust: css('--dust'), sun: css('--sun'), earth: css('--earth') };

      // vertical range: skyline plus paths, rounded to whole degrees
      let lo = Infinity, hi = -Infinity;
      for (const v of hz) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      if (series) {
        for (let i = i0; i < i0 + L; i += 3) {
          hi = Math.max(hi, series.sunEl[i], series.earthEl[i]);
          lo = Math.min(lo, series.sunEl[i]);
        }
      }
      lo = Math.floor(Math.max(lo, -12) - 0.6);
      hi = Math.ceil(Math.min(hi, 40) + 0.8);
      const top = 18, bot = H - 22;
      const X = (az: number) => (az / 360) * W;
      const Y = (el: number) => bot - ((el - lo) / (hi - lo)) * (bot - top);
      const pxPerDeg = (bot - top) / (hi - lo);

      g.fillStyle = C.void;
      g.fillRect(0, 0, W, H);
      // elevation grid
      const step = hi - lo > 16 ? 5 : hi - lo > 7 ? 2 : 1;
      g.font = '10px "Space Mono", monospace';
      g.textBaseline = 'middle';
      for (let e = Math.ceil(lo / step) * step; e <= hi; e += step) {
        g.strokeStyle = e === 0 ? C.r7 : C.r9;
        g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, Math.round(Y(e)) + 0.5); g.lineTo(W, Math.round(Y(e)) + 0.5); g.stroke();
        g.fillStyle = C.r4;
        g.fillText(`${e > 0 ? '+' : ''}${e}°`, 6, Y(e) - 7);
      }

      if (series) {
        // paths: one dot per hour, bright where visible, faint where behind terrain or below horizon
        for (let k = 0; k < L; k++) {
          const i = i0 + k;
          const ea = series.earthAz[i], ee = series.earthEl[i];
          g.globalAlpha = series.earthVis[i] ? 0.55 : 0.12;
          g.fillStyle = C.earth;
          g.fillRect(X(ea) - 0.6, Y(ee) - 0.6, 1.2, 1.2);
          const sa = series.sunAz[i], se = series.sunEl[i];
          g.globalAlpha = 0.15 + 0.75 * series.sunFrac[i];
          g.fillStyle = C.sun;
          g.fillRect(X(sa) - 0.75, Y(se) - 0.75, 1.5, 1.5);
        }
        g.globalAlpha = 1;
        const i = i0 + Math.min(cursor, L - 1);
        // Earth disk
        const ex = X(series.earthAz[i]), ey = Y(series.earthEl[i]);
        const er = Math.max(3, EARTH_RADIUS_DEG * pxPerDeg);
        g.fillStyle = C.earth;
        g.beginPath(); g.arc(ex, ey, er, 0, Math.PI * 2); g.fill();
        // Sun glow + disk (true angular radius on the vertical scale)
        const sx = X(series.sunAz[i]), sy = Y(series.sunEl[i]);
        const sr = Math.max(3, SUN_RADIUS_DEG * pxPerDeg);
        const glow = g.createRadialGradient(sx, sy, sr, sx, sy, sr * 9);
        glow.addColorStop(0, 'rgba(255,210,122,0.35)');
        glow.addColorStop(1, 'rgba(255,210,122,0)');
        g.fillStyle = glow;
        g.fillRect(sx - sr * 9, sy - sr * 9, sr * 18, sr * 18);
        g.fillStyle = C.sun;
        g.beginPath(); g.arc(sx, sy, sr, 0, Math.PI * 2); g.fill();
      }

      // terrain (occludes)
      const grad = g.createLinearGradient(0, Y(hi), 0, bot);
      grad.addColorStop(0, '#3a3833');
      grad.addColorStop(1, C.r9);
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, H);
      for (let k = 0; k <= hz.length; k++) g.lineTo((k / hz.length) * W, Y(hz[k % hz.length]));
      g.lineTo(W, H);
      g.closePath();
      g.fill();
      g.strokeStyle = C.dust;
      g.lineWidth = 1.25;
      g.beginPath();
      for (let k = 0; k <= hz.length; k++) {
        const x = (k / hz.length) * W, y = Y(hz[k % hz.length]);
        if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();

      // azimuth labels
      g.fillStyle = C.r4;
      g.textBaseline = 'alphabetic';
      g.textAlign = 'center';
      const labels: [number, string][] = [[0, 'N'], [45, 'NE'], [90, 'E'], [135, 'SE'], [180, 'S'], [225, 'SW'], [270, 'W'], [315, 'NW'], [360, 'N']];
      for (const [a, t] of labels) {
        if (W < 600 && t.length === 2) continue;
        const x = Math.min(W - 8, Math.max(8, X(a)));
        g.fillText(t, x, H - 6);
      }
      g.textAlign = 'start';
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [hz, series, i0, L, cursor]);

  return <canvas ref={ref} role="img" aria-label="Panorama of the terrain horizon around the site with the Sun and Earth paths over the mission" />;
}
