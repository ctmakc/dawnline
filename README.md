# Dawnline

**Land where the light stays.** Dawnline is a browser tool for comparing lunar landing sites and landing dates. It traces the real Sun and Earth over each site's measured horizon, hour by hour, using NASA LRO LOLA terrain.

Live app: https://dawnline.mmix.biz
Demo video (28 s screen recording of the live app): https://dawnline.mmix.biz/demo.mp4, also in this repo at `web/public/demo.mp4`
Built for the NASA Space Apps Challenge 2026, challenge "Lunar Landing Site Navigator". Team page: https://www.spaceappschallenge.org/2026/find-a-team/farmpulse-field-shift/

## What it answers

Near the lunar south pole the Sun circles the sky about 1.5° above or below the horizon. A crater rim 20 km away can hide it for days. For any of 45 sites and any landing day from 15 Nov 2026 to 14 Nov 2027, Dawnline shows:

- **Sunlight:** the share of the solar disk above the local skyline, as a mission average.
- **Solar energy:** in kWh/m² for a sun-tracking panel at 2 m, before cell efficiency.
- **Longest night:** the longest stretch with the Sun fully hidden.
- **Earth in view:** the share of hours when Earth's centre clears the skyline, which is the condition for direct-to-Earth radio.
- **Longest blackout:** the longest stretch without Earth in view.

Mission length can be 7 days, 14 days, one lunar day (709 h), 90 days or one year.

The page has four parts:

- **Horizon:** a 360° skyline panorama of the selected site. The Sun and Earth paths are drawn on it, terrain hides them where it should, and a mission timeline plays along.
- **Compare:** several sites side by side. Each site gets a 365-day "date slip" strip, so you can see which landing day gives the most light.
- **Map:** a south-pole map lit by the computed Sun. Tap anywhere within 250 km of the pole to drop your own pin. Its horizon is computed in the browser.
- **Elsewhere:** sites away from the pole, including historic landings from Apollo to Chang'e.

## Data

| Input | Source | Use |
|---|---|---|
| LOLA polar LDEM 20 m (to 87.5°S), 40 m, 80 m, 240 m | NASA PDS Geosciences Node, LRO-L-LOLA-4-GDR-V1.0 | Horizons of polar sites, pole map |
| LOLA global LDEM_16 | same | Horizons of non-polar sites |
| Sun and Earth positions | astronomy-engine (MIT), IAU Moon rotation model | Ephemeris for 17,544 hours, computed in the browser |
| Reference ephemeris | NASA JPL Horizons API | Validation: 80 site-hours, largest difference Sun 0.0026°, Earth 0.0023° |
| Landed hardware positions | LROC anthropogenic objects table (Wagner et al. 2017) | Historic sites |
| Artemis III candidate points | Wueller et al. 2026, JGR Planets, Table A1 | South-pole sites |
| Feature centres | IAU / USGS Gazetteer of Planetary Nomenclature | Craters and massifs |

Each site in `web/public/data/sites.json` carries its source URL, a source note and a precision flag. Rounded or proxy coordinates are marked as such.

## Method

1. **Horizon** (`pipeline/horizons.py`). For each site we cast 720 great-circle rays, one every 0.5°, out to 250 km from a 2 m mast. Along each ray we keep the highest terrain elevation angle, with lunar curvature included. The step grows with distance, and every step reads from the finest LOLA grid that covers that point.
2. **Ephemeris** (`web/src/lib/astro.ts`, `web/src/workers/eph.worker.ts`). A web worker computes the body-fixed Sun and Earth vectors for each hour. The browser turns them into local azimuth and elevation per site.
3. **Light and comms** (`web/src/lib/series.ts`). The visible fraction of the 0.27° solar disk is measured against the skyline at the Sun's azimuth. Earth counts as in view when its centre sits above the skyline. Prefix sums let any mission window and landing day be read in constant time.
4. **Pole map** (`pipeline/render_pole.py`). The 80 m LDEM is averaged to 240 m. It is then lit, with cast shadows, by the real Sun direction for the shown date. A 400 m tile, averaged from the same 80 m grid, is kept for pins dropped in the browser.
5. **Validation** (`validation/`). `fetch_horizons.py` pulls airless apparent azimuth and elevation from JPL Horizons for 5 sites at 8 times. `validate.ts` compares them with our numbers. The results are in `web/public/data/validation.json` and on the page.

### Limits

The Moon has no air, so there is no refraction to model. We ignore local slope, boulders, the lander's own shadow and dust on panels. The mast height is fixed at 2 m. Pins dropped on the map use a 400 m grid and can miss small nearby ridges. Use Dawnline for comparison and teaching. Mission operations need full-resolution terrain and a team check.

## Use of AI

We built Dawnline with an AI coding assistant, Claude Code by Anthropic, for code, the data pipeline and copy. A human set the theme and reviewed the work. Every number comes from LOLA terrain and astronomy-engine and is checked against JPL Horizons. No image, video or data in this project was AI-generated: the map and panoramas are rendered from LOLA elevation data, and the demo video is a screen recording of the app.

## Run it

```bash
cd web
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in web/dist
```

To rebuild the data, download the LOLA LDEM `.img` files listed above from the PDS into `raw/`, or point `DAWNLINE_RAW` to them. Then run:

```bash
cd pipeline
python3 horizons.py ../web/public/data/sites.json
python3 render_pole.py 2026-11-15T00:00
cd ../validation
python3 fetch_horizons.py horizons_raw.json
npx tsx validate.ts horizons_raw.json ../web/public/data/validation.json
```

The pipeline needs Python 3.10+ with numpy, Pillow and astronomy-engine.

## References

1. LRO LOLA Gridded Data Records, NASA PDS Geosciences Node: https://pds-geosciences.wustl.edu/missions/lro/lola.htm
2. JPL Horizons: https://ssd.jpl.nasa.gov/horizons/
3. astronomy-engine, D. Cross: https://github.com/cosinekitty/astronomy
4. LROC anthropogenic objects (Wagner et al. 2017, Icarus 283): https://data.lroc.im-ldi.com/lroc/view_rdr/SHAPEFILE_ANTHROPOGENIC_OBJECTS
5. Wueller et al. 2026, JGR Planets: https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2025JE009434
6. Glaser et al. 2018, illumination of the lunar south pole: https://ntrs.nasa.gov/citations/20170007365
7. Bussey et al. 2010, Icarus 208: https://doi.org/10.1016/j.icarus.2010.03.028
8. IAU / USGS Gazetteer of Planetary Nomenclature: https://planetarynames.wr.usgs.gov/
9. NASA, update on Moon base rovers, landers and missions: https://www.nasa.gov/news-release/nasa-provides-update-on-moon-base-rovers-landers-missions/

## License

Apache License 2.0, see `LICENSE`. LOLA data are NASA public domain. astronomy-engine is MIT-licensed.
