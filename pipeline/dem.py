"""LOLA DEM access: nested south-polar stereographic grids + global cylindrical fallback.

Heights are metres relative to the 1737.4 km reference sphere (DN * 0.5).
Polar stereographic (south): rho = 2R tan(pi/4 + lat/2), x = rho sin(lon), y = rho cos(lon),
col = off + x/scale, row = off - y/scale  (verified on Shackleton floor vs rim).
"""
from __future__ import annotations

import os
import numpy as np

R = 1737400.0
RAW = os.environ.get("DAWNLINE_RAW", os.path.join(os.path.dirname(__file__), "..", "raw"))

# name, size, metres/pixel, projection offset (pixels)
POLAR = [
    ("ldem_875s_20m", 7584, 20.0, 3791.5),
    ("ldem_85s_40m", 7584, 40.0, 3791.5),
    ("ldem_80s_80m", 7600, 80.0, 3799.5),
    ("ldem_75s_240m", 3812, 240.0, 1905.5),
]


class PolarGrid:
    def __init__(self, name, n, scale, off):
        self.name, self.n, self.scale, self.off = name, n, scale, off
        self.a = np.memmap(os.path.join(RAW, name + ".img"), dtype="<i2", mode="r", shape=(n, n))
        # usable radius in metres (stay 2 px inside the square's inscribed circle)
        self.rmax = (off - 2) * scale

    def colrow(self, x, y):
        return self.off + x / self.scale, self.off - y / self.scale

    def bilinear(self, col, row):
        c0 = np.floor(col).astype(np.int64)
        r0 = np.floor(row).astype(np.int64)
        fc = col - c0
        fr = row - r0
        c0 = np.clip(c0, 0, self.n - 2)
        r0 = np.clip(r0, 0, self.n - 2)
        a = self.a
        h00 = a[r0, c0].astype(np.float64)
        h01 = a[r0, c0 + 1]
        h10 = a[r0 + 1, c0]
        h11 = a[r0 + 1, c0 + 1]
        top = h00 + (h01 - h00) * fc
        bot = h10 + (h11 - h10) * fc
        return (top + (bot - top) * fr) * 0.5


class GlobalGrid:
    """ldem_16: simple cylindrical, 16 px/deg, lon 0..360 east, line 0 at +90."""

    def __init__(self):
        self.res = 16.0
        self.a = np.memmap(os.path.join(RAW, "ldem_16.img"), dtype="<i2", mode="r", shape=(2880, 5760))

    def height(self, lat, lon):
        lon360 = np.mod(lon, 360.0)
        col = 2879.5 + (lon360 - 180.0) * self.res
        row = 1439.5 - lat * self.res
        c0 = np.floor(col).astype(np.int64)
        r0 = np.floor(row).astype(np.int64)
        fc = col - c0
        fr = row - r0
        r0 = np.clip(r0, 0, 2878)
        c1 = np.mod(c0 + 1, 5760)
        c0 = np.mod(c0, 5760)
        a = self.a
        h00 = a[r0, c0].astype(np.float64)
        h01 = a[r0, c1]
        h10 = a[r0 + 1, c0]
        h11 = a[r0 + 1, c1]
        top = h00 + (h01 - h00) * fc
        bot = h10 + (h11 - h10) * fc
        return (top + (bot - top) * fr) * 0.5


class Moon:
    def __init__(self):
        self.polar = [PolarGrid(*p) for p in POLAR]
        self.glob = GlobalGrid()

    def height(self, lat, lon):
        """Vectorised height (m) at planetocentric lat/lon in degrees, finest grid wins."""
        lat = np.asarray(lat, dtype=np.float64)
        lon = np.asarray(lon, dtype=np.float64)
        out = self.glob.height(lat, lon)
        done = np.zeros(lat.shape, dtype=bool)
        south = lat < -60
        if south.any():
            la = np.radians(lat)
            lo = np.radians(lon)
            rho = 2 * R * np.tan(np.pi / 4 + la / 2)
            x = rho * np.sin(lo)
            y = rho * np.cos(lo)
            for g in self.polar:
                m = south & ~done & (rho < g.rmax)
                if m.any():
                    col, row = g.colrow(x[m], y[m])
                    out[m] = g.bilinear(col, row)
                    done |= m
        return out

    def best_grid(self, lat):
        if lat < -60:
            la = np.radians(lat)
            rho = 2 * R * np.tan(np.pi / 4 + la / 2)
            for g in self.polar:
                if rho < g.rmax:
                    return g.name
        return "ldem_16"
