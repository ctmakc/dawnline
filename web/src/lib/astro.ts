// Sun and Earth as seen from a point on the Moon.
// Ephemeris: astronomy-engine (VSOP87 + ELP/MPP02-derived lunar theory, IAU lunar orientation).
// Frames: EQJ (J2000 equatorial) -> lunar body-fixed via IAU rotation (ra, dec, spin W):
//   v_bf = Rz(W) · Rx(90° − dec) · Rz(90° + ra) · v_eqj   (passive rotations)
// Topocentric: local East-North-Up at the site; azimuth 0 = north, clockwise.
import { Body, GeoMoon, GeoVector, MakeTime, RotationAxis } from 'astronomy-engine';

export const MOON_R_KM = 1737.4;
export const AU_KM = 149597870.7;
export const SUN_RADIUS_DEG = 0.2666; // mean apparent radius at 1 AU
export const EARTH_RADIUS_KM = 6371.0;

export type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3];

const D2R = Math.PI / 180;

function rz(t: number): Mat3 {
  const c = Math.cos(t), s = Math.sin(t);
  return [[c, s, 0], [-s, c, 0], [0, 0, 1]];
}
function rx(t: number): Mat3 {
  const c = Math.cos(t), s = Math.sin(t);
  return [[1, 0, 0], [0, c, s], [0, -s, c]];
}
function mul(a: Mat3, b: Mat3): Mat3 {
  const o: Mat3 = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  return o;
}
function apply(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/** Rotation matrix EQJ -> Moon body-fixed at time t. */
export function moonMatrix(date: Date): Mat3 {
  const axis = RotationAxis(Body.Moon, MakeTime(date));
  const ra = axis.ra * 15 * D2R;
  const dec = axis.dec * D2R;
  const w = axis.spin * D2R;
  return mul(rz(w), mul(rx(Math.PI / 2 - dec), rz(Math.PI / 2 + ra)));
}

/** Sun unit vector and Earth vector (km) from the Moon's centre, in Moon body-fixed coordinates. */
export function bodyFixed(date: Date): { sun: Vec3; earth: Vec3; sunDistKm: number } {
  const t = MakeTime(date);
  const m = moonMatrix(date);
  const moon = GeoMoon(t); // AU, EQJ, Earth -> Moon
  const sunGeo = GeoVector(Body.Sun, t, true); // AU, EQJ, Earth -> Sun
  const sx = sunGeo.x - moon.x, sy = sunGeo.y - moon.y, sz = sunGeo.z - moon.z;
  const sl = Math.hypot(sx, sy, sz);
  const sun = apply(m, [sx / sl, sy / sl, sz / sl]);
  const earth = apply(m, [-moon.x * AU_KM, -moon.y * AU_KM, -moon.z * AU_KM]);
  return { sun, earth, sunDistKm: sl * AU_KM };
}

export interface Enu {
  e: Vec3;
  n: Vec3;
  u: Vec3;
  pos: Vec3; // km, body-fixed
}

export function enuFrame(latDeg: number, lonDeg: number, elevM: number): Enu {
  const p = latDeg * D2R, l = lonDeg * D2R;
  const cp = Math.cos(p), sp = Math.sin(p), cl = Math.cos(l), sl = Math.sin(l);
  const r = MOON_R_KM + elevM / 1000;
  return {
    u: [cp * cl, cp * sl, sp],
    e: [-sl, cl, 0],
    n: [-sp * cl, -sp * sl, cp],
    pos: [r * cp * cl, r * cp * sl, r * sp],
  };
}

/** Azimuth (deg, 0 = N, clockwise) and elevation (deg) of a direction vector in the local frame. */
export function azEl(f: Enu, v: Vec3): [number, number] {
  const x = f.e[0] * v[0] + f.e[1] * v[1] + f.e[2] * v[2];
  const y = f.n[0] * v[0] + f.n[1] * v[1] + f.n[2] * v[2];
  const z = f.u[0] * v[0] + f.u[1] * v[1] + f.u[2] * v[2];
  let az = Math.atan2(x, y) / D2R;
  if (az < 0) az += 360;
  return [az, Math.atan2(z, Math.hypot(x, y)) / D2R];
}

/** Earth topocentric vector (km) for a site. */
export function earthFromSite(f: Enu, earthBF: Vec3): Vec3 {
  return [earthBF[0] - f.pos[0], earthBF[1] - f.pos[1], earthBF[2] - f.pos[2]];
}

/** Fraction of the solar disk above a horizon line (flat-chord approximation). */
export function diskFraction(centerEl: number, horizonEl: number, radiusDeg = SUN_RADIUS_DEG): number {
  const h = (centerEl - horizonEl) / radiusDeg;
  if (h >= 1) return 1;
  if (h <= -1) return 0;
  // area of circle above a chord at signed distance h below the centre
  return 1 - (Math.acos(h) - h * Math.sqrt(1 - h * h)) / Math.PI;
}
