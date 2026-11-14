// Hourly Sun and Earth vectors in Moon body-fixed coordinates, computed in the browser.
import { bodyFixed } from '../lib/astro';

export interface EphRequest { t0: number; hours: number }
export interface EphChunk { type: 'chunk'; from: number; sun: Float32Array; earth: Float32Array }
export interface EphProgress { type: 'progress'; done: number; total: number }

self.onmessage = (ev: MessageEvent<EphRequest>) => {
  const { t0, hours } = ev.data;
  const CH = 2190; // three months per chunk so the first window renders early
  for (let from = 0; from < hours; from += CH) {
    const n = Math.min(CH, hours - from);
    const sun = new Float32Array(3 * n);
    const earth = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) {
      const b = bodyFixed(new Date(t0 + (from + i) * 3600e3));
      sun[3 * i] = b.sun[0]; sun[3 * i + 1] = b.sun[1]; sun[3 * i + 2] = b.sun[2];
      earth[3 * i] = b.earth[0]; earth[3 * i + 1] = b.earth[1]; earth[3 * i + 2] = b.earth[2];
    }
    (self as unknown as Worker).postMessage({ type: 'chunk', from, sun, earth } as EphChunk, [sun.buffer, earth.buffer]);
  }
};
