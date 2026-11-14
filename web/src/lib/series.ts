// Per-site hourly series and mission-window metrics.
import { diskFraction, enuFrame, SUN_RADIUS_DEG } from './astro';
import { hzAt, type Site } from './data';

export const T0 = Date.UTC(2026, 10, 15); // 2026-11-15T00:00Z, first selectable landing day
export const LANDING_DAYS = 365;
export const HOURS = (LANDING_DAYS + 366) * 24; // landing window + longest mission
export const SOLAR_CONSTANT_KW = 1.361;

export interface Eph { sun: Float32Array; earth: Float32Array; hours: number }

export interface Series {
  sunFrac: Float32Array;
  sunAz: Float32Array;
  sunEl: Float32Array;
  earthAz: Float32Array;
  earthEl: Float32Array;
  earthVis: Uint8Array;
  sunPre: Float64Array;
  earthPre: Float64Array;
}

const D = 180 / Math.PI;

export function computeSeries(site: Pick<Site, 'lat' | 'lon' | 'elev_m' | 'hz'>, eph: Eph): Series {
  const f = enuFrame(site.lat, site.lon, site.elev_m + 2);
  const N = eph.hours;
  const s: Series = {
    sunFrac: new Float32Array(N), sunAz: new Float32Array(N), sunEl: new Float32Array(N),
    earthAz: new Float32Array(N), earthEl: new Float32Array(N), earthVis: new Uint8Array(N),
    sunPre: new Float64Array(N + 1), earthPre: new Float64Array(N + 1),
  };
  const { e, n, u, pos } = f;
  for (let i = 0; i < N; i++) {
    const sx = eph.sun[3 * i], sy = eph.sun[3 * i + 1], sz = eph.sun[3 * i + 2];
    let x = e[0] * sx + e[1] * sy + e[2] * sz;
    let y = n[0] * sx + n[1] * sy + n[2] * sz;
    let z = u[0] * sx + u[1] * sy + u[2] * sz;
    let az = Math.atan2(x, y) * D; if (az < 0) az += 360;
    let el = Math.atan2(z, Math.hypot(x, y)) * D;
    s.sunAz[i] = az; s.sunEl[i] = el;
    s.sunFrac[i] = diskFraction(el, hzAt(site.hz, az), SUN_RADIUS_DEG);
    const ex = eph.earth[3 * i] - pos[0], ey = eph.earth[3 * i + 1] - pos[1], ez = eph.earth[3 * i + 2] - pos[2];
    x = e[0] * ex + e[1] * ey + e[2] * ez;
    y = n[0] * ex + n[1] * ey + n[2] * ez;
    z = u[0] * ex + u[1] * ey + u[2] * ez;
    az = Math.atan2(x, y) * D; if (az < 0) az += 360;
    el = Math.atan2(z, Math.hypot(x, y)) * D;
    s.earthAz[i] = az; s.earthEl[i] = el;
    s.earthVis[i] = el > hzAt(site.hz, az) ? 1 : 0;
    s.sunPre[i + 1] = s.sunPre[i] + s.sunFrac[i];
    s.earthPre[i + 1] = s.earthPre[i] + s.earthVis[i];
  }
  return s;
}

export interface Metrics {
  sunlitPct: number;
  energyKwh: number; // per m2 of sun-tracking panel, before conversion efficiency
  longestDarkH: number;
  earthPct: number;
  longestBlackoutH: number;
  darkStartH: number;
}

export function metrics(s: Series, i0: number, L: number): Metrics {
  const i1 = Math.min(i0 + L, s.sunFrac.length);
  const len = i1 - i0;
  const sunSum = s.sunPre[i1] - s.sunPre[i0];
  let run = 0, best = 0, bestStart = -1, runE = 0, bestE = 0;
  for (let i = i0; i < i1; i++) {
    if (s.sunFrac[i] < 0.01) { run++; if (run > best) { best = run; bestStart = i - run + 1 - i0; } } else run = 0;
    if (!s.earthVis[i]) { runE++; if (runE > bestE) bestE = runE; } else runE = 0;
  }
  return {
    sunlitPct: (100 * sunSum) / len,
    energyKwh: sunSum * SOLAR_CONSTANT_KW,
    longestDarkH: best,
    darkStartH: bestStart,
    earthPct: (100 * (s.earthPre[i1] - s.earthPre[i0])) / len,
    longestBlackoutH: bestE,
  };
}

/** Sunlit % of the mission window for every landing day. */
export function dateSlip(s: Series, L: number): Float32Array {
  const out = new Float32Array(LANDING_DAYS);
  for (let d = 0; d < LANDING_DAYS; d++) {
    const i0 = d * 24, i1 = Math.min(i0 + L, s.sunFrac.length);
    out[d] = (100 * (s.sunPre[i1] - s.sunPre[i0])) / (i1 - i0);
  }
  return out;
}

export function fmtHours(h: number): string {
  if (h <= 0) return '0 h';
  if (h < 48) return `${h} h`;
  const d = h / 24;
  return `${d < 10 ? d.toFixed(1) : Math.round(d)} d`;
}

export function dayToDate(d: number): Date {
  return new Date(T0 + d * 86400e3);
}
export function fmtDate(t: Date | number, withTime = false): string {
  const d = typeof t === 'number' ? new Date(t) : t;
  const iso = d.toISOString();
  return withTime ? `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC` : iso.slice(0, 10);
}
