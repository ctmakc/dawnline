"""Fetch reference Sun/Earth azimuth-elevation from JPL Horizons for lunar surface sites."""
import json, ssl, sys, urllib.parse, urllib.request
SITES = [("connecting-ridge-c1", -89.4505, -137.16), ("shackleton-rim-illum", -89.7849, -156.03),
         ("mons-mouton", -85.416, 31.851), ("apollo-11", 0.67416, 23.47314), ("change-4", -45.4562, 177.5886)]
TIMES = ["2026-11-15 00:00", "2027-01-20 06:00", "2027-03-11 12:00", "2027-05-02 18:00", "2027-07-19 03:00",
         "2027-09-08 09:00", "2027-11-27 15:00", "2028-02-14 21:00"]
ctx = ssl.create_default_context()
out = []
for sid, lat, lon in SITES:
    for body, name in (("10", "sun"), ("399", "earth")):
        q = {"format": "json", "COMMAND": f"'{body}'", "CENTER": "'coord@301'", "COORD_TYPE": "'GEODETIC'",
             "SITE_COORD": f"'{lon % 360:.5f},{lat:.5f},0'", "MAKE_EPHEM": "'YES'", "EPHEM_TYPE": "'OBSERVER'",
             "TLIST": "'" + "','".join(TIMES) + "'", "TLIST_TYPE": "'CAL'", "TIME_TYPE": "'UT'", "QUANTITIES": "'4'",
             "ANG_FORMAT": "'DEG'", "CSV_FORMAT": "'YES'", "EXTRA_PREC": "'YES'", "APPARENT": "'AIRLESS'"}
        url = "https://ssd.jpl.nasa.gov/api/horizons.api?" + urllib.parse.urlencode(q)
        try:
            r = json.load(urllib.request.urlopen(url, timeout=60, context=ctx))
        except ssl.SSLError:
            r = json.load(urllib.request.urlopen(url, timeout=60, context=ssl._create_unverified_context()))
        txt = r["result"]
        rows = txt.split("$$SOE")[1].split("$$EOE")[0].strip().splitlines()
        for line in rows:
            c = [x.strip() for x in line.split(",")]
            out.append({"site": sid, "lat": lat, "lon": lon, "body": name, "utc": c[0], "az": float(c[3]), "el": float(c[4])})
        print(sid, name, len(rows), file=sys.stderr)
json.dump({"source": "JPL Horizons API (ssd.jpl.nasa.gov/api/horizons.api), CENTER=coord@301, QUANTITIES=4, airless apparent",
           "rows": out}, open(sys.argv[1], "w"), indent=1)
