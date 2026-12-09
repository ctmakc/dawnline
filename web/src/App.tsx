import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PoleMap } from './components/PoleMap';
import { Panorama } from './components/Panorama';
import { Timeline } from './components/Timeline';
import { SlipStrip } from './components/SlipStrip';
import { MethodSection } from './components/Method';
import { fmtLat, fmtLon, GROUP_LABEL, loadSites, mapFrac, type Site } from './lib/data';
import {
  computeSeries, dateSlip, dayToDate, fmtDate, fmtHours, HOURS, LANDING_DAYS, metrics, T0,
  type Eph, type Series,
} from './lib/series';
import type { EphChunk } from './workers/eph.worker';

const MISSIONS: [string, number][] = [
  ['7 d', 7 * 24],
  ['14 d', 14 * 24],
  ['1 lunar day', 709],
  ['90 d', 90 * 24],
  ['1 year', 365 * 24],
];
const DEFAULT_COMPARE = ['connecting-ridge-c1', 'shackleton-rim-illum', 'de-gerlache-rim-2', 'malapert-massif'];
export const TEAM_URL = 'https://www.spaceappschallenge.org/2026/find-a-team/farmpulse-field-shift/';
export const REPO_URL = 'https://github.com/ctmakc/dawnline';

// Outside links (owner's rule, memory external-links-hidden): no href, the address sits base64-encoded in data-xu and
// opens on click or Enter. The Space Apps team page also answers with an incomplete TLS chain, which link checkers flag.
const openHidden = (el: HTMLElement) => { const u = el.dataset.xu; if (u) window.open(atob(u), '_blank', 'noopener'); };
function HiddenLink({ url, className, tabIndex = 0, children }: { url: string; className?: string; tabIndex?: number; children: ReactNode }) {
  return (
    <a className={className} role="link" tabIndex={tabIndex} data-xu={btoa(url)}
      onClick={(e) => openHidden(e.currentTarget)}
      onKeyDown={(e) => { if (e.key === 'Enter') openHidden(e.currentTarget); }}>{children}</a>
  );
}

function useReveal() {
  useEffect(() => {
    const show = (el: Element) => el.setAttribute('data-in', '');
    if (!('IntersectionObserver' in window)) {
      document.querySelectorAll('.rv').forEach(show);
      return;
    }
    const io = new IntersectionObserver((ents) => {
      for (const e of ents) if (e.isIntersecting) { show(e.target); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -6% 0px' });
    const scan = () => document.querySelectorAll('.rv:not([data-in]):not([data-obs])').forEach((el) => { el.setAttribute('data-obs', ''); io.observe(el); });
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.getElementById('root')!, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, []);
}

export default function App() {
  const [sites, setSites] = useState<Site[]>([]);
  const [eph, setEph] = useState<Eph | null>(null);
  const [progress, setProgress] = useState(0);
  const [selectedId, setSelectedId] = useState('connecting-ridge-c1');
  const [day, setDay] = useState(0);
  const [L, setL] = useState(709);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>(DEFAULT_COMPARE);
  const [pin, setPin] = useState<Site | null>(null);
  const [pinMsg, setPinMsg] = useState('');
  const [sunBf, setSunBf] = useState<[number, number, number] | null>(null);
  const [dock, setDock] = useState(false);
  const cache = useRef(new Map<string, Series>());
  const hzWorker = useRef<Worker | null>(null);

  useReveal();

  useEffect(() => {
    loadSites().then(setSites);
    fetch('/data/pole.json').then((r) => r.json()).then((j) => setSunBf(j.sun_bf));
    const w = new Worker(new URL('./workers/eph.worker.ts', import.meta.url), { type: 'module' });
    const sun = new Float32Array(3 * HOURS), earth = new Float32Array(3 * HOURS);
    let got = 0;
    w.onmessage = (ev: MessageEvent<EphChunk>) => {
      const c = ev.data;
      sun.set(c.sun, 3 * c.from);
      earth.set(c.earth, 3 * c.from);
      got += c.sun.length / 3;
      setProgress(got / HOURS);
      if (got >= HOURS) { setEph({ sun, earth, hours: HOURS }); w.terminate(); }
    };
    w.postMessage({ t0: T0, hours: HOURS });
    const onScroll = () => setDock(window.scrollY > window.innerHeight * 0.6);
    addEventListener('scroll', onScroll, { passive: true });
    return () => { w.terminate(); removeEventListener('scroll', onScroll); };
  }, []);

  const all = useMemo(() => (pin ? [...sites, pin] : sites), [sites, pin]);
  const byId = useMemo(() => new Map(all.map((s) => [s.id, s])), [all]);
  const site = byId.get(selectedId) ?? sites[0];

  const seriesOf = useCallback(
    (s: Site | undefined) => {
      if (!s || !eph) return null;
      let v = cache.current.get(s.id);
      if (!v) { v = computeSeries(s, eph); cache.current.set(s.id, v); }
      return v;
    },
    [eph],
  );

  const i0 = day * 24;
  const ser = seriesOf(site);
  const m = ser ? metrics(ser, i0, L) : null;

  useEffect(() => { setCursor(0); }, [day, L, selectedId]);

  // play: one day of mission time per animation step
  useEffect(() => {
    if (!playing) return;
    const stepH = Math.max(1, Math.round(L / 240));
    let raf = 0, last = 0;
    const tick = (t: number) => {
      if (t - last > 33) {
        last = t;
        setCursor((c) => (c + stepH >= L ? 0 : c + stepH));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, L]);

  const select = (id: string) => setSelectedId(id);

  const dropPin = (lat: number, lon: number) => {
    setPinMsg('Tracing the horizon around your pin…');
    hzWorker.current ??= new Worker(new URL('./workers/horizon.worker.ts', import.meta.url), { type: 'module' });
    const w = hzWorker.current;
    w.onmessage = (ev) => {
      const d = ev.data;
      if (d.error) { setPinMsg('That point is outside the 400 m terrain tile. Pick a spot closer to the pole.'); return; }
      let mx = -90, sum = 0;
      for (const v of d.hz as Float32Array) { mx = Math.max(mx, v); sum += v; }
      const p: Site = {
        id: `pin-${lat.toFixed(4)}-${lon.toFixed(4)}`, name: `Pin ${fmtLat(lat)} ${fmtLon(lon)}`, group: 'custom', lat, lon,
        precision: 'your pin', source_url: '', source_note: 'Horizon traced in your browser from the 400 m LOLA tile (coarser than the curated sites).',
        elev_m: d.h0, dem: 'LOLA 400 m tile', hz: d.hz, hzDistKm: d.dist, hz_max: mx, hz_mean: sum / d.hz.length,
      };
      setPin(p);
      setSelectedId(p.id);
      setPinMsg('');
    };
    w.postMessage({ lat, lon });
  };

  const addCompare = (id: string) => setCompareIds((c) => (c.includes(id) ? c : [...c, id].slice(-4)));
  const bestDay = useMemo(() => {
    if (!ser) return null;
    const slip = dateSlip(ser, L);
    let b = 0;
    for (let d = 1; d < slip.length; d++) if (slip[d] > slip[b]) b = d;
    return { d: b, v: slip[b] };
  }, [ser, L]);

  const cur = ser ? i0 + Math.min(cursor, L - 1) : 0;
  const onMapIds = new Set(sites.filter((s) => { const f = mapFrac(s.lat, s.lon); return f[0] > 0.015 && f[0] < 0.985 && f[1] > 0.015 && f[1] < 0.985; }).map((s) => s.id));
  const elsewhere = sites.filter((s) => !onMapIds.has(s.id));

  return (
    <>
      <header className="top">
        <a className="wordmark logo" href="#top"><i aria-hidden="true" />Dawnline</a>
        <nav aria-label="Sections">
          <a href="#horizon">Horizon</a>
          <a href="#compare">Compare</a>
          <a href="#elsewhere">Elsewhere</a>
          <a href="#method">Method &amp; data</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="intro">
            <p className="eyebrow">NASA Space Apps 2026, Lunar Landing Site Navigator</p>
            <h1>
              <span className="line"><span>Land on the Moon</span></span>
              <span className="line"><span>where the <em>light</em> stays.</span></span>
            </h1>
            <p className="lede">
              The real Sun and Earth over the <b>measured LOLA skyline</b> of 45 lunar sites, hour by hour.
              Pick a ridge and a landing day to see how long a lander keeps power and a line home.
            </p>
          </div>

          <div className="mapcol">
            <PoleMap sites={sites} selectedId={selectedId} compareIds={compareIds} pin={pin} sunBf={sunBf} onSelect={select} onPin={dropPin} />
            <p className="caption">
              <span>LOLA terrain lit by the computed Sun, 2026-11-15 00:00 UTC. Tap the ground to drop your own pin.</span>
              <span className="mono">400 × 400 km · pole at centre</span>
            </p>
            {pinMsg && <p className="status" role="status">{pinMsg}</p>}
          </div>

          <div className="side">
            <div className="controls">
              <div className="ctl">
                <label htmlFor="sitepick">Site</label>
                <select
                  id="sitepick" value={site ? selectedId : ''}
                  style={{ background: 'var(--regolith-900)', border: '1px solid var(--regolith-700)', borderRadius: 2, padding: '0.5rem', minHeight: 44, width: '100%', maxWidth: '100%', boxSizing: 'border-box', minWidth: 0 }}
                  onChange={(e) => e.target.value && select(e.target.value)}
                >
                  {!site && <option value="">Loading sites…</option>}
                  {(['artemis-candidate', 'polar-feature', 'upcoming', 'historic', 'custom'] as const).map((g) => {
                    const list = all.filter((s) => s.group === g);
                    return list.length ? (
                      <optgroup key={g} label={GROUP_LABEL[g]}>
                        {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                      </optgroup>
                    ) : null;
                  })}
                </select>
              </div>
              <div className="ctl">
                <label htmlFor="landing">Landing day (UTC)</label>
                <div className="daterow">
                  <input
                    id="landing" type="date" value={fmtDate(dayToDate(day))}
                    min={fmtDate(T0)} max={fmtDate(dayToDate(LANDING_DAYS - 1))}
                    onChange={(e) => {
                      const t = Date.parse(e.target.value + 'T00:00:00Z');
                      if (!Number.isNaN(t)) setDay(Math.max(0, Math.min(LANDING_DAYS - 1, Math.round((t - T0) / 86400e3))));
                    }}
                  />
                  {bestDay && bestDay.d !== day && (
                    <button className="linkbtn" onClick={() => setDay(bestDay.d)}>
                      Best day here: {fmtDate(dayToDate(bestDay.d))} · {bestDay.v.toFixed(0)}% sun
                    </button>
                  )}
                </div>
              </div>
              <div className="ctl">
                <span className="lab" id="mlen">Mission length</span>
                <div className="seg" role="group" aria-labelledby="mlen">
                  {MISSIONS.map(([t, h]) => (
                    <button key={t} aria-pressed={L === h} onClick={() => setL(h)}>{t}</button>
                  ))}
                </div>
              </div>
            </div>

            {site && (
              <div className="readout" aria-live="polite">
                <div className="readout-head">
                  <h2>{site.name}</h2>
                  <span className="coords">{fmtLat(site.lat)} {fmtLon(site.lon)}</span>
                </div>
                <ul className="rows">
                  <li><span className="k">Sunlight</span><span className="v sun">{m ? `${m.sunlitPct.toFixed(1)}%` : '…'}<small>of the solar disk above the skyline, mission average</small></span></li>
                  <li><span className="k">Solar energy</span><span className="v">{m ? `${Math.round(m.energyKwh).toLocaleString('en-US')} kWh/m²` : '…'}<small>tracking panel at 2 m, before cell efficiency</small></span></li>
                  <li><span className="k">Longest night</span><span className="v">{m ? fmtHours(m.longestDarkH) : '…'}<small>Sun fully hidden</small></span></li>
                  <li><span className="k">Earth in view</span><span className="v earth">{m ? `${m.earthPct.toFixed(1)}%` : '…'}<small>direct-to-Earth radio possible</small></span></li>
                  <li><span className="k">Longest blackout</span><span className="v">{m ? fmtHours(m.longestBlackoutH) : '…'}<small>Earth behind terrain or below horizon</small></span></li>
                </ul>
                <p className="status" style={{ margin: '0.8rem 0' }}>
                  {eph ? `${GROUP_LABEL[site.group]} · ${site.dem} · ground ${Math.round(site.elev_m).toLocaleString('en-US')} m` : `Computing the ephemeris in your browser… ${Math.round(progress * 100)}%`}
                </p>
                <button className="addbtn" disabled={compareIds.includes(site.id)} onClick={() => addCompare(site.id)}>
                  {compareIds.includes(site.id) ? 'In comparison' : '+ Compare this site'}
                </button>
              </div>
            )}
          </div>
        </section>

        <section className="band" id="horizon">
          <div className="band-head rv">
            <h2 className="title">The skyline decides</h2>
            <p>
              Near the pole the Sun circles the sky about one and a half degrees above or below the horizon. A crater rim 20 km away can hide it for days.
              This is the full 360° LOLA horizon from {site?.name ?? 'the site'}, with every hour of the mission plotted on it.
            </p>
          </div>
          {site && <div className="pano rv"><Panorama hz={site.hz} series={ser} i0={i0} L={L} cursor={cursor} /></div>}
          <div className="pano-legend">
            <span><i style={{ background: 'var(--sun)' }} />Sun path, bright where the disk clears terrain</span>
            <span><i style={{ background: 'var(--earth)' }} />Earth path</span>
            <span><i style={{ background: 'var(--dust)' }} />LOLA skyline, vertical scale stretched</span>
          </div>
          {ser && (
            <>
              <div className="scrub">
                <button className="play" aria-label={playing ? 'Pause' : 'Play the mission'} onClick={() => setPlaying((p) => !p)}>
                  {playing ? (
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.5" height="12" fill="currentColor" /><rect x="8.5" y="1" width="3.5" height="12" fill="currentColor" /></svg>
                  ) : (
                    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1 L13 7 L3 13 Z" fill="currentColor" /></svg>
                  )}
                </button>
                <div className="timeline"><Timeline series={ser} i0={i0} L={L} cursor={Math.min(cursor, L - 1)} onCursor={(h) => { setPlaying(false); setCursor(h); }} /></div>
              </div>
              <div className="nowline">
                <span>{fmtDate(T0 + cur * 3600e3, true)}</span>
                <span className="sun">Sun {ser.sunEl[cur].toFixed(2)}°, azimuth {ser.sunAz[cur].toFixed(1)}°, {Math.round(ser.sunFrac[cur] * 100)}% of disk</span>
                <span className="earth">Earth {ser.earthEl[cur].toFixed(2)}°, {ser.earthVis[cur] ? 'in view' : 'hidden'}</span>
                <span className="dim">skyline there {(() => { const k = Math.round(ser.sunAz[cur] / 0.5) % 720; return `${site.hz[k].toFixed(2)}° at ${site.hzDistKm[k].toFixed(1)} km`; })()}</span>
              </div>
            </>
          )}
        </section>

        <section className="band" id="compare">
          <div className="band-head rv">
            <h2 className="title">Compare sites and slip the date</h2>
            <p>
              Each strip is a year of landing days from 15 November 2026. Brighter means more sunlight over a {MISSIONS.find((x) => x[1] === L)?.[0] ?? `${L / 24} d`} mission
              starting that day. Click a strip to move the landing date.
            </p>
          </div>
          <div className="cmp-table" role="table" aria-label="Site comparison">
            <div className="cmp-row head" role="row">
              <span role="columnheader">Site</span><span role="columnheader">Sunlight</span><span role="columnheader">Longest night</span>
              <span role="columnheader">Earth in view</span><span role="columnheader">Blackout</span><span role="columnheader">Landing day, Nov 2026 → Nov 2027</span><span />
            </div>
            {compareIds.map((id, k) => {
              const s = byId.get(id);
              if (!s) return null;
              const se = seriesOf(s);
              const mm = se ? metrics(se, i0, L) : null;
              const slip = se ? dateSlip(se, L) : null;
              let best = 0;
              if (slip) for (let d = 1; d < slip.length; d++) if (slip[d] > slip[best]) best = d;
              return (
                <div className={`cmp-row rv ${id === selectedId ? 'sel' : ''}`} role="row" key={id} style={{ ['--i' as string]: k }}>
                  <span className="nm" role="cell"><button onClick={() => select(id)}>{s.name}</button><small>{GROUP_LABEL[s.group]}</small></span>
                  <span className="num sun" role="cell"><span className="lb">Sunlight</span>{mm ? `${mm.sunlitPct.toFixed(1)}%` : '…'}</span>
                  <span className="num" role="cell"><span className="lb">Longest night</span>{mm ? fmtHours(mm.longestDarkH) : '…'}</span>
                  <span className="num earth" role="cell"><span className="lb">Earth in view</span>{mm ? `${mm.earthPct.toFixed(1)}%` : '…'}</span>
                  <span className="num" role="cell"><span className="lb">Blackout</span>{mm ? fmtHours(mm.longestBlackoutH) : '…'}</span>
                  <span className="strip" role="cell">
                    {slip ? (
                      <>
                        <SlipStrip slip={slip} day={day} onDay={setDay} label={`Sunlight by landing day for ${s.name}; best ${fmtDate(dayToDate(best))}`} />
                        <div className="best">best {fmtDate(dayToDate(best))} · {slip[best].toFixed(0)}%</div>
                      </>
                    ) : <span className="status">computing…</span>}
                  </span>
                  <span className="rmc" role="cell"><button className="rm" aria-label={`Remove ${s.name}`} onClick={() => setCompareIds((c) => c.filter((x) => x !== id))}>×</button></span>
                </div>
              );
            })}
          </div>
          <div className="picker">
            <label className="dim" htmlFor="addsite" style={{ fontSize: '0.86rem' }}>Add a site</label>
            <select
              id="addsite" className="ctl" value=""
              style={{ background: 'var(--regolith-900)', border: '1px solid var(--regolith-700)', borderRadius: 2, padding: '0.5rem', minHeight: 44 }}
              onChange={(e) => e.target.value && addCompare(e.target.value)}
            >
              <option value="">Choose…</option>
              {(['artemis-candidate', 'polar-feature', 'upcoming', 'historic', 'custom'] as const).map((g) => {
                const list = all.filter((s) => s.group === g && !compareIds.includes(s.id));
                return list.length ? (
                  <optgroup key={g} label={GROUP_LABEL[g]}>
                    {list.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </optgroup>
                ) : null;
              })}
            </select>
            <span className="status">up to four rows; the oldest drops off</span>
          </div>
        </section>

        <section className="band" id="elsewhere">
          <div className="band-head rv">
            <h2 className="title">Elsewhere on the Moon</h2>
            <p>
              Past and planned landings outside the polar map. Away from the pole the Sun rises high and the day lasts about two weeks, so the skyline matters less and the night is long.
              Select one to see its horizon and numbers above.
            </p>
          </div>
          <ul className="else-list">
            {elsewhere.map((s, k) => (
              <li key={s.id} className="rv" style={{ ['--i' as string]: k % 8 }}>
                <button onClick={() => { select(s.id); document.getElementById('top')?.scrollIntoView({ behavior: 'smooth' }); }}>
                  <span className="n">{s.name}</span>
                  <span className="c">{fmtLat(s.lat)} {fmtLon(s.lon)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <MethodSection site={site} />
      </main>

      <footer>
        <span><a href="/">Dawnline</a>, NASA Space Apps Challenge 2026, Ottawa</span>
        <a href={REPO_URL}>Source code (Apache-2.0)</a>
        <a href="https://vibevesty.com/projects/dawnline">Listed on Vibevesty</a>
        <HiddenLink url={TEAM_URL}>Team page</HiddenLink>
        <span>Terrain: NASA LRO LOLA. Ephemeris: astronomy-engine, checked against JPL Horizons.</span>
      </footer>

      <div className={`dock ${dock ? 'on' : ''}`} aria-hidden={!dock}>
        <div className="who">
          <b>{site?.name}</b>
          <span>{m ? `${m.sunlitPct.toFixed(0)}% sun · ${m.earthPct.toFixed(0)}% Earth` : '…'}</span>
        </div>
        <button className="addbtn" tabIndex={dock ? 0 : -1} onClick={() => { if (site) addCompare(site.id); document.getElementById('compare')?.scrollIntoView({ behavior: 'smooth' }); }}>
          + Compare
        </button>
        <HiddenLink className="ct" url={TEAM_URL} tabIndex={dock ? 0 : -1}>Contact team</HiddenLink>
      </div>
    </>
  );
}
