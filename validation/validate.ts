import { readFileSync, writeFileSync } from 'node:fs';
import { bodyFixed, enuFrame, azEl, earthFromSite } from '../web/src/lib/astro';
const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const rows = raw.rows.map((r: any) => {
  const d = new Date(r.utc.replace(/(\d{4})-(\w{3})-(\d{2}) (.*)/, (_: string, y: string, m: string, dd: string, t: string) => `${dd} ${m} ${y} ${t} UTC`));
  const f = enuFrame(r.lat, r.lon, 0);
  const bf = bodyFixed(d);
  const v = r.body === 'sun' ? bf.sun : earthFromSite(f, bf.earth);
  const [az, el] = azEl(f, v);
  let daz = az - r.az; if (daz > 180) daz -= 360; if (daz < -180) daz += 360;
  // great-circle separation
  const k = Math.PI / 180;
  const sep = Math.acos(Math.min(1, Math.sin(el * k) * Math.sin(r.el * k) + Math.cos(el * k) * Math.cos(r.el * k) * Math.cos(daz * k))) / k;
  return { ...r, utc: d.toISOString(), az_ours: +az.toFixed(4), el_ours: +el.toFixed(4), d_el: +(el - r.el).toFixed(4), d_az: +daz.toFixed(4), sep_deg: +sep.toFixed(4) };
});
const stat = (b: string) => { const s = rows.filter((r: any) => r.body === b); return { n: s.length, max_sep_deg: Math.max(...s.map((r: any) => r.sep_deg)), max_abs_del: Math.max(...s.map((r: any) => Math.abs(r.d_el))), mean_sep_deg: +(s.reduce((a: number, r: any) => a + r.sep_deg, 0) / s.length).toFixed(4) }; };
const out = { source: raw.source, generated: new Date().toISOString(), summary: { sun: stat('sun'), earth: stat('earth') }, rows };
writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
console.log(JSON.stringify(out.summary));
for (const r of rows) if (r.sep_deg > 0.05) console.log('BIG', r.site, r.body, r.utc, r.az, r.el, r.az_ours, r.el_ours);
