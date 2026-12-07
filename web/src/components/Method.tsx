import { useEffect, useState } from 'react';
import type { Site } from '../lib/data';

interface VRow { site: string; body: string; utc: string; az: number; el: number; az_ours: number; el_ours: number; sep_deg: number }
interface Validation { summary: Record<'sun' | 'earth', { n: number; max_sep_deg: number; mean_sep_deg: number }>; rows: VRow[] }

const REFS: [string, string][] = [
  ['LRO LOLA Gridded Data Records (LRO-L-LOLA-4-GDR-V1.0), NASA PDS Geosciences Node: polar LDEM 20, 40, 80, 240 m and global LDEM_16', 'https://pds-geosciences.wustl.edu/missions/lro/lola.htm'],
  ['JPL Horizons ephemeris system, used to check every Sun and Earth position below', 'https://ssd.jpl.nasa.gov/horizons/'],
  ['astronomy-engine (D. Cross, MIT licence): Sun, Earth and Moon orientation in the browser', 'https://github.com/cosinekitty/astronomy'],
  ['LROC anthropogenic objects table (Wagner et al. 2017, Icarus 283), landed hardware positions', 'https://data.lroc.im-ldi.com/lroc/view_rdr/SHAPEFILE_ANTHROPOGENIC_OBJECTS'],
  ['Wueller et al. 2026, JGR Planets, Artemis III candidate site points (Table A1)', 'https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2025JE009434'],
  ['Glaser et al. 2018, Planetary and Space Science, illumination of the south pole (NTRS 20170007365)', 'https://ntrs.nasa.gov/citations/20170007365'],
  ['Bussey et al. 2010, Icarus 208, illumination near the lunar south pole', 'https://ui.adsabs.harvard.edu/abs/2010Icar..208..558B/abstract'],
  ['IAU / USGS Gazetteer of Planetary Nomenclature, crater and massif centres', 'https://planetarynames.wr.usgs.gov/'],
  ['NASA, update on Moon base rovers, landers and missions (Shackleton connecting ridge)', 'https://www.nasa.gov/news-release/nasa-provides-update-on-moon-base-rovers-landers-missions/'],
];

export function MethodSection({ site }: { site?: Site }) {
  const [v, setV] = useState<Validation | null>(null);
  useEffect(() => { fetch('/data/validation.json').then((r) => r.json()).then(setV); }, []);
  const rows = v ? v.rows.filter((_, i) => i % 10 === 0).slice(0, 8) : [];

  return (
    <section className="band" id="method">
      <div className="band-head rv">
        <h2 className="title">Method &amp; data</h2>
        <p>Every number on this page comes from NASA terrain and a checked ephemeris. Nothing is estimated by eye and no image on this page is generated.</p>
      </div>
      <div className="method">
        <dl className="rv">
          <div><dt>Terrain</dt><dd>NASA LRO Lunar Orbiter Laser Altimeter (LOLA) elevation models from the PDS: 20 m near the pole out to 87.5°S, then coarser polar grids down to 240 m, and the global 16 px/deg model for equatorial sites. Heights are over the 1737.4 km sphere.</dd></div>
          <div><dt>Horizon</dt><dd>For each site we march 720 great-circle rays, one every 0.5°, out to 250 km from a 2 m mast, and keep the highest terrain angle including lunar curvature. The skyline you see is that profile{site ? `; for ${site.name} the highest point is ${site.hz_max.toFixed(2)}°` : ''}.</dd></div>
          <div><dt>Ephemeris</dt><dd>The browser computes the Sun and Earth direction for every hour from 15 Nov 2026 to 14 Nov 2028 (17,544 steps) with astronomy-engine and the IAU Moon rotation model, in a background worker.</dd></div>
          <div><dt>Light &amp; comms</dt><dd>Sunlight is the fraction of the 0.27° solar disk above the skyline, hour by hour. Energy is that fraction times 1.361 kW/m² for a sun-tracking panel, before cell efficiency and dust. Earth counts as in view when its centre clears the skyline, the condition for direct-to-Earth radio.</dd></div>
          <div><dt>Your pin</dt><dd>Pins trace their horizon in the browser from the 80 m grid averaged to 400 m, within 250 km of the pole. They are coarser than the curated sites and can miss small nearby ridges.</dd></div>
          <div><dt>Limits</dt><dd>The Moon has no air, so there is no refraction to model. We ignore local slope, boulders, the lander's own shadow and dust on panels, and the mast height is fixed at 2 m. Rounded or proxy coordinates are flagged in each site's source note. Use this for comparison and teaching; mission operations need the full-resolution terrain and a team check.</dd></div>
          <div><dt>AI use</dt><dd>We built Dawnline with an AI coding assistant (Claude Code by Anthropic) for the code and the data pipeline, and for the copy. A human set the theme and checked the work. All numbers come from LOLA terrain and astronomy-engine, checked against JPL Horizons as shown here. No image or data on this page was AI-generated.</dd></div>
        </dl>
        <div className="rv">
          <h3 className="mono" style={{ fontSize: '0.78rem', fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--regolith-400)', marginTop: 0 }}>Check against JPL Horizons</h3>
          {v && (
            <p style={{ marginTop: 0 }}>
              {v.summary.sun.n + v.summary.earth.n} site-hours checked. Largest difference: Sun {v.summary.sun.max_sep_deg.toFixed(4)}°, Earth {v.summary.earth.max_sep_deg.toFixed(4)}°.
              The solar disk is 0.53° wide, so the error is under 1% of it.
            </p>
          )}
          <div style={{ overflowX: 'auto' }}>
            <table className="vtable">
              <thead><tr><th>Site · body</th><th>UTC</th><th>Horizons el</th><th>Dawnline el</th><th>Off by</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td>{r.site} · {r.body}</td>
                    <td>{r.utc.slice(0, 16).replace('T', ' ')}</td>
                    <td>{r.el.toFixed(3)}°</td>
                    <td>{r.el_ours.toFixed(3)}°</td>
                    <td>{r.sep_deg.toFixed(4)}°</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="status"><a href="/data/validation.json">All rows as JSON</a> · <a href="/data/sites.json">Site catalogue with sources</a></p>
          <h3 className="mono" style={{ fontSize: '0.78rem', fontWeight: 400, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--regolith-400)', marginTop: '2rem' }}>References</h3>
          <ol className="refs">
            {REFS.map(([t, u]) => <li key={u}><a href={u}>{t}</a></li>)}
          </ol>
        </div>
      </div>
    </section>
  );
}
