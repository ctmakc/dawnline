import { useEffect, useRef } from 'react';
import { LANDING_DAYS } from '../lib/series';

interface Props {
  slip: Float32Array; // sunlit % per landing day
  day: number;
  onDay: (d: number) => void;
  label: string;
}

/** 365 landing days, one column each; brightness = sunlit share of the mission window. */
export function SlipStrip({ slip, day, onDay, label }: Props) {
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
      const cw = W / LANDING_DAYS;
      for (let d = 0; d < LANDING_DAYS; d++) {
        const v = slip[d] / 100;
        g.fillStyle = `rgba(255,210,122,${0.04 + 0.96 * v * v})`;
        g.fillRect(d * cw, 0, cw + 0.6, H - 6);
      }
      // month ticks from 15 Nov: mark the 1st of each month
      g.fillStyle = '#2a2926';
      for (let d = 0; d < LANDING_DAYS; d++) {
        const dt = new Date(Date.UTC(2026, 10, 15) + d * 86400e3);
        if (dt.getUTCDate() === 1) g.fillRect(Math.round(d * cw), H - 5, 1, 5);
      }
      g.fillStyle = '#e8e4da';
      g.fillRect(Math.round(day * cw + cw / 2) - 1, 0, 2, H);
    };
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(cv);
    return () => ro.disconnect();
  }, [slip, day]);

  return (
    <canvas
      ref={ref}
      role="img"
      aria-label={label}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onDay(Math.max(0, Math.min(LANDING_DAYS - 1, Math.floor(((e.clientX - r.left) / r.width) * LANDING_DAYS))));
      }}
    />
  );
}
