"""Render the lunar south pole with physically placed sunlight and cast shadows from LOLA.

Input: ldem_80s_80m (block-averaged to 240 m), Sun direction from astronomy-engine for a UTC moment.
Output: web/public/img/pole-<w>.webp + web/public/data/pole.json (geometry for markers),
        web/public/data/tile400.bin (Int16 heights, 400 m, for in-browser custom-site horizons).
Shadows: march toward the Sun in the map plane; terrain blocks if
  h(q) - d^2/(2R) > h(p) + d*tan(el_sun(p)); partial disk from the max blocking angle.
"""
from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone

import astronomy as ae
import numpy as np
from PIL import Image

from dem import R, PolarGrid, POLAR

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "web", "public")
SUN_R = np.radians(0.2666)


def sun_bf(utc: datetime):
    t = ae.Time.Make(utc.year, utc.month, utc.day, utc.hour, utc.minute, utc.second)
    ax = ae.RotationAxis(ae.Body.Moon, t)
    ra, dec, w = np.radians(ax.ra * 15), np.radians(ax.dec), np.radians(ax.spin)

    def rz(a):
        c, s = np.cos(a), np.sin(a)
        return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])

    def rx(a):
        c, s = np.cos(a), np.sin(a)
        return np.array([[1, 0, 0], [0, c, s], [0, -s, c]])

    m = rz(w) @ rx(np.pi / 2 - dec) @ rz(np.pi / 2 + ra)
    moon = ae.GeoMoon(t)
    sun = ae.GeoVector(ae.Body.Sun, t, True)
    v = np.array([sun.x - moon.x, sun.y - moon.y, sun.z - moon.z])
    v /= np.linalg.norm(v)
    return m @ v


def block_mean(a, k):
    n = (a.shape[0] // k) * k
    a = a[:n, :n].astype(np.float32).reshape(n // k, k, n // k, k)
    return a.mean(axis=(1, 3))


def crop80(radius_m, k):
    g = PolarGrid(*POLAR[2])  # 80 m
    half = int(radius_m / g.scale)
    c = int(g.off)
    sub = np.asarray(g.a[c - half : c + half, c - half : c + half]) * 0.5
    return block_mean(sub, k), g.scale * k


def render(utc: datetime, radius_m=200_000, k=3, sizes=(1600, 900)):
    h, scale = crop80(radius_m, k)
    n = h.shape[0]
    off = (n - 1) / 2
    cols, rows = np.meshgrid(np.arange(n), np.arange(n))
    x = (cols - off) * scale
    y = (off - rows) * scale
    rho = np.hypot(x, y)
    lat = -np.pi / 2 + 2 * np.arctan(rho / (2 * R))  # south: rho = 2R tan(pi/4 + lat/2)
    lon = np.arctan2(x, y)
    up = np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)
    s = sun_bf(utc)
    el = np.arcsin(np.clip(up @ s, -1, 1))
    # sun direction in pixel space: map x <- body y, map y <- body x
    dx, dy = s[1], s[0]
    nrm = np.hypot(dx, dy)
    dcol, drow = dx / nrm, -dy / nrm

    # max blocking angle toward the Sun
    block = np.full(h.shape, -np.pi / 2, dtype=np.float32)
    t = 1.0
    while t * scale < 160_000:
        cq = cols + dcol * t
        rq = rows + drow * t
        inside = (cq >= 0) & (cq <= n - 1) & (rq >= 0) & (rq <= n - 1)
        ci = np.clip(np.round(cq).astype(np.int32), 0, n - 1)
        ri = np.clip(np.round(rq).astype(np.int32), 0, n - 1)
        d = t * scale
        ang = np.arctan2(h[ri, ci] - h - d * d / (2 * R), d)
        block = np.where(inside, np.maximum(block, ang), block)
        t = t + max(1.0, t * 0.02)
    hh = (el - block) / SUN_R
    hh = np.clip(hh, -1, 1)
    frac = 1 - (np.arccos(hh) - hh * np.sqrt(1 - hh * hh)) / np.pi

    # Lambert on local slope (sun vector expressed in map-plane east/north/up approx)
    gy, gx = np.gradient(h, scale)  # gy along rows (down), gx along cols
    nx, ny, nz = -gx, gy, np.ones_like(h)
    nn = np.sqrt(nx * nx + ny * ny + nz * nz)
    sx, sy, sz = dcol * np.cos(el), -drow * np.cos(el), np.sin(el)
    lam = np.clip((nx * sx + ny * sy + nz * sz) / nn, 0, 1)
    shade = frac * lam
    # tone: gamma lift so grazing light reads, tiny ambient so shadowed relief is faintly visible
    lit = np.clip(shade * 9.0, 0, 1) ** 0.55
    amb = np.clip((np.clip((-gx + gy) / 12.0, -1, 1) + 1) * 0.5, 0, 1) * 0.06 + 0.035
    v = np.maximum(lit, amb)
    # palette: void #0B0B0A -> regolith #8D8A82 -> dust #E8E4DA, sunlit edge tint #FFD27A
    void = np.array([11, 11, 10], np.float32)
    mid = np.array([141, 138, 130], np.float32)
    dust = np.array([232, 228, 218], np.float32)
    sunc = np.array([255, 210, 122], np.float32)
    v3 = v[..., None]
    rgb = np.where(v3 < 0.5, void + (mid - void) * (v3 / 0.5), mid + (dust - mid) * ((v3 - 0.5) / 0.5))
    edge = np.clip(frac * (1 - frac) * 4, 0, 1)[..., None] * 0.35
    rgb = rgb * (1 - edge) + sunc * edge
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
    for w in sizes:
        img.resize((w, w), Image.LANCZOS).save(f"{OUT}/img/pole-{w}.webp", quality=82, method=6)
    lit_frac = float((frac > 0.5).mean())
    return {
        "utc": utc.strftime("%Y-%m-%dT%H:%MZ"),
        "radius_km": radius_m / 1000,
        "px_m": scale,
        "n": n,
        "sun_bf": [float(v) for v in s],
        "lit_fraction": round(lit_frac, 4),
        "projection": "south polar stereographic, image centre = pole, up = 0 deg E, right = 90 deg E",
    }


def tile(radius_m=250_000, k=5):
    h, scale = crop80(radius_m, k)
    a = np.round(h).astype("<i2")
    a.tofile(f"{OUT}/data/tile400.bin")
    return {"n": int(a.shape[0]), "px_m": scale, "radius_km": radius_m / 1000, "dtype": "int16le metres vs 1737.4 km",
            "projection": "south polar stereographic, row 0 = +y (0 deg E side), col 0 = -x"}


if __name__ == "__main__":
    utc = datetime.fromisoformat(sys.argv[1]).replace(tzinfo=timezone.utc) if len(sys.argv) > 1 else datetime(2027, 1, 20, 6, tzinfo=timezone.utc)
    import os
    os.makedirs(f"{OUT}/img", exist_ok=True)
    meta = render(utc)
    meta["tile"] = tile()
    json.dump(meta, open(f"{OUT}/data/pole.json", "w"), indent=1)
    print(json.dumps(meta, indent=1))
