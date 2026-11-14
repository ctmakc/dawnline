// Terrain horizon for a user-placed pin, from the 400 m LOLA tile (south pole, radius 250 km).
// Same method as pipeline/horizons.py: 720 azimuths, great-circle march, 2 m mast, curvature included.
import { toXY, N_AZ, R_M } from '../lib/data';

const N = 1250, PX = 400, EDGE = 249880;
let tile: Int16Array | null = null;

async function load() {
  if (!tile) tile = new Int16Array(await (await fetch('/data/tile400.bin')).arrayBuffer());
  return tile;
}

function height(t: Int16Array, x: number, y: number): number {
  const c = (x + EDGE) / PX, r = (EDGE - y) / PX;
  if (c < 0 || r < 0 || c > N - 1 || r > N - 1) return NaN;
  const c0 = Math.min(Math.floor(c), N - 2), r0 = Math.min(Math.floor(r), N - 2);
  const fc = c - c0, fr = r - r0;
  const a = t[r0 * N + c0], b = t[r0 * N + c0 + 1], d = t[(r0 + 1) * N + c0], e = t[(r0 + 1) * N + c0 + 1];
  const top = a + (b - a) * fc, bot = d + (e - d) * fc;
  return top + (bot - top) * fr;
}

self.onmessage = async (ev: MessageEvent<{ lat: number; lon: number }>) => {
  const t = await load();
  const { lat, lon } = ev.data;
  const [x0, y0] = toXY(lat, lon);
  const h0 = height(t, x0, y0);
  if (Number.isNaN(h0)) {
    (self as unknown as Worker).postMessage({ error: 'outside' });
    return;
  }
  const r0 = R_M + h0 + 2;
  const p1 = (lat * Math.PI) / 180, l1 = (lon * Math.PI) / 180;
  const sp1 = Math.sin(p1), cp1 = Math.cos(p1);
  const ds: number[] = [];
  for (let d = 400; d < 250000; d += Math.max(400, 0.01 * d)) ds.push(d);
  const hz = new Float32Array(N_AZ), dist = new Float32Array(N_AZ);
  for (let k = 0; k < N_AZ; k++) {
    const A = (k * 0.5 * Math.PI) / 180, sA = Math.sin(A), cA = Math.cos(A);
    let best = -90, bestD = 0;
    for (const d of ds) {
      const th = d / R_M, ct = Math.cos(th), st = Math.sin(th);
      const s2 = sp1 * ct + cp1 * st * cA;
      const p2 = Math.asin(Math.max(-1, Math.min(1, s2)));
      const l2 = l1 + Math.atan2(sA * st * cp1, ct - sp1 * s2);
      const [x, y] = toXY((p2 * 180) / Math.PI, (l2 * 180) / Math.PI);
      const h = height(t, x, y);
      if (Number.isNaN(h)) break;
      const r1 = R_M + h;
      const el = (Math.atan2(r1 * ct - r0, r1 * st) * 180) / Math.PI;
      if (el > best) { best = el; bestD = d; }
    }
    hz[k] = best; dist[k] = bestD / 1000;
  }
  (self as unknown as Worker).postMessage({ h0, hz, dist }, [hz.buffer, dist.buffer]);
};
