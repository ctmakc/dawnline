"""Terrain horizon profiles for the curated site list.

For each site: 720 azimuths (0.5 deg, 0 = north, clockwise), march outwards along the
great circle and keep the maximum elevation angle of terrain seen by an observer whose
eye is MAST metres above the local surface.

  el = atan2(r1 cos(theta) - r0, r1 sin(theta))

r0 = R + h_site + MAST, r1 = R + h_terrain, theta = d / R.
Output: web/public/data/sites.json (horizon packed as base64 Int16 centidegrees).
"""
from __future__ import annotations

import base64
import json
import os
import sys
import time

import numpy as np

from dem import Moon, R

MAST = 2.0
N_AZ = 720
MAX_D = 250_000.0


def distances():
    d = [20.0]
    while d[-1] < MAX_D:
        d.append(d[-1] + max(20.0, 0.008 * d[-1]))
    return np.array(d)


D = distances()


def horizon(moon: Moon, lat, lon, near_step=None):
    phi1 = np.radians(lat)
    lam1 = np.radians(lon)
    h0 = float(moon.height(np.array([lat]), np.array([lon]))[0])
    r0 = R + h0 + MAST
    az = np.radians(np.arange(N_AZ) * (360.0 / N_AZ))
    th = D / R
    A, T = np.meshgrid(az, th, indexing="ij")  # (N_AZ, nD)
    sin_lat2 = np.sin(phi1) * np.cos(T) + np.cos(phi1) * np.sin(T) * np.cos(A)
    lat2 = np.arcsin(np.clip(sin_lat2, -1, 1))
    lon2 = lam1 + np.arctan2(np.sin(A) * np.sin(T) * np.cos(phi1), np.cos(T) - np.sin(phi1) * sin_lat2)
    h = moon.height(np.degrees(lat2).ravel(), np.degrees(lon2).ravel()).reshape(A.shape)
    r1 = R + h
    el = np.degrees(np.arctan2(r1 * np.cos(T) - r0, r1 * np.sin(T)))
    i = np.argmax(el, axis=1)
    hz = el[np.arange(N_AZ), i]
    dist = D[i]
    return h0, hz, dist


def pack(arr):
    v = np.round(np.asarray(arr) * 100).astype("<i2")
    return base64.b64encode(v.tobytes()).decode()


def main(out):
    moon = Moon()
    sites = json.load(open(os.environ.get("DAWNLINE_SITES", os.path.join(os.path.dirname(__file__), "sites_input.json"))))
    res = []
    t0 = time.time()
    for s in sites:
        h0, hz, dist = horizon(moon, s["lat"], s["lon"])
        res.append(
            {
                **{k: s[k] for k in ("id", "name", "group", "lat", "lon", "precision", "source_url", "source_note") if k in s},
                "elev_m": round(h0, 1),
                "dem": moon.best_grid(s["lat"]),
                "hz": pack(hz),
                "hz_dist": pack(dist / 10000.0),  # Int16 = distance in units of 0.1 km
                "hz_max": round(float(hz.max()), 2),
                "hz_mean": round(float(hz.mean()), 2),
            }
        )
        print(f"{s['id']:28s} h0={h0:8.1f} max={hz.max():6.2f} mean={hz.mean():6.2f} grid={moon.best_grid(s['lat'])} {time.time()-t0:5.1f}s", flush=True)
    meta = {
        "n_az": N_AZ,
        "mast_m": MAST,
        "max_range_km": MAX_D / 1000,
        "units": "hz = Int16 LE centidegrees, azimuth i*0.5 deg from north clockwise",
        "dem": "LOLA LDEM polar stereographic 20/40/80/240 m + LDEM_16 global",
    }
    json.dump({"meta": meta, "sites": res}, open(out, "w"), separators=(",", ":"))
    print("wrote", out)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "sites.json")
