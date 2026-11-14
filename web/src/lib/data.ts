// Site catalogue and map geometry.
export interface SiteRaw {
  id: string;
  name: string;
  group: 'artemis-candidate' | 'polar-feature' | 'historic' | 'upcoming' | 'custom';
  lat: number;
  lon: number;
  precision: string;
  source_url: string;
  source_note: string;
  elev_m: number;
  dem: string;
  hz: string;
  hz_dist: string;
  hz_max: number;
  hz_mean: number;
}

export interface Site extends Omit<SiteRaw, 'hz' | 'hz_dist'> {
  hz: Float32Array; // degrees, 720 azimuths, i * 0.5 deg from north, clockwise
  hzDistKm: Float32Array;
}

export const N_AZ = 720;
export const R_M = 1737400;

function unpack(b64: string, scale: number): Float32Array {
  const bin = atob(b64);
  const out = new Float32Array(bin.length / 2);
  for (let i = 0; i < out.length; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v & 0x8000) v -= 0x10000;
    out[i] = v * scale;
  }
  return out;
}

export async function loadSites(): Promise<Site[]> {
  const r = await fetch('/data/sites.json');
  const j = (await r.json()) as { sites: SiteRaw[] };
  return j.sites.map((s) => ({ ...s, hz: unpack(s.hz, 0.01), hzDistKm: unpack(s.hz_dist, 0.1) }));
}

/** Horizon elevation (deg) at azimuth (deg), linear between 0.5 deg bins. */
export function hzAt(hz: Float32Array, az: number): number {
  const f = (((az % 360) + 360) % 360) / (360 / hz.length);
  const i = Math.floor(f);
  const t = f - i;
  const a = hz[i % hz.length];
  const b = hz[(i + 1) % hz.length];
  return a + (b - a) * t;
}

// South polar stereographic (sphere R): rho = 2R tan(pi/4 + lat/2), x = rho sin lon, y = rho cos lon.
export function toXY(latDeg: number, lonDeg: number): [number, number] {
  const la = (latDeg * Math.PI) / 180, lo = (lonDeg * Math.PI) / 180;
  const rho = 2 * R_M * Math.tan(Math.PI / 4 + la / 2);
  return [rho * Math.sin(lo), rho * Math.cos(lo)];
}
export function fromXY(x: number, y: number): [number, number] {
  const rho = Math.hypot(x, y);
  const lat = -90 + (2 * Math.atan(rho / (2 * R_M)) * 180) / Math.PI;
  let lon = (Math.atan2(x, y) * 180) / Math.PI;
  if (lon > 180) lon -= 360;
  return [lat, lon];
}

// pole-*.webp: 1666 px of 240 m, pixel j centre at x = -199960 + 240 j, y = 199960 - 240 j
export const MAP = { n: 1666, px: 240, edge: 199960 };
/** Map fraction (0..1, left/top) for a site. */
export function mapFrac(latDeg: number, lonDeg: number): [number, number] {
  const [x, y] = toXY(latDeg, lonDeg);
  return [((x + MAP.edge) / MAP.px + 0.5) / MAP.n, ((MAP.edge - y) / MAP.px + 0.5) / MAP.n];
}
export function fracToLatLon(fx: number, fy: number): [number, number] {
  const x = (fx * MAP.n - 0.5) * MAP.px - MAP.edge;
  const y = MAP.edge - (fy * MAP.n - 0.5) * MAP.px;
  return fromXY(x, y);
}

export const GROUP_LABEL: Record<Site['group'], string> = {
  'artemis-candidate': 'Artemis III candidate region',
  'polar-feature': 'Polar ridge or crater',
  historic: 'Past landing',
  upcoming: 'Planned landing',
  custom: 'Your pin',
};

export function fmtLat(lat: number) {
  return `${Math.abs(lat).toFixed(2)}°${lat < 0 ? 'S' : 'N'}`;
}
export function fmtLon(lon: number) {
  const l = ((lon + 540) % 360) - 180;
  return `${Math.abs(l).toFixed(2)}°${l < 0 ? 'W' : 'E'}`;
}
