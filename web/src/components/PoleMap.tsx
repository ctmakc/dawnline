import { useMemo } from 'react';
import { fracToLatLon, mapFrac, type Site } from '../lib/data';

interface Props {
  sites: Site[];
  selectedId: string;
  compareIds: string[];
  pin: Site | null;
  sunBf: [number, number, number] | null;
  onSelect: (id: string) => void;
  onPin: (lat: number, lon: number) => void;
}

export function PoleMap({ sites, selectedId, compareIds, pin, sunBf, onSelect, onPin }: Props) {
  const onMap = useMemo(
    () =>
      sites
        .map((s) => ({ s, f: mapFrac(s.lat, s.lon) }))
        .filter(({ f }) => f[0] > 0.015 && f[0] < 0.985 && f[1] > 0.015 && f[1] < 0.985),
    [sites],
  );
  // light sweep travels away from the Sun of the rendered moment (map x <- body y, map y <- -body x)
  const sweepAngle = useMemo(() => {
    if (!sunBf) return 294;
    const dx = -sunBf[1], dy = sunBf[0]; // direction away from the Sun on screen (x right, y down)
    return ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
  }, [sunBf]);

  const click = (e: React.MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    const r = e.currentTarget.getBoundingClientRect();
    const [lat, lon] = fracToLatLon((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    onPin(lat, lon);
  };
  const pinF = pin ? mapFrac(pin.lat, pin.lon) : null;
  // dedupe identical coordinates (Blue Moon proxy point shares C1)
  const seen = new Set<string>();

  return (
    <div
      className="map sweep"
      style={{ ['--sweep-angle' as string]: `${sweepAngle.toFixed(1)}deg` }}
      onClick={click}
      role="group"
      aria-label="South polar map, 400 by 400 km. Select a site marker or tap the terrain to drop your own pin."
    >
      <img
        src="/img/pole-900.webp"
        srcSet="/img/pole-900.webp 900w, /img/pole-1600.webp 1600w"
        sizes="(max-width: 900px) 100vw, 58vw"
        width={1600}
        height={1600}
        alt="Lunar south pole from LOLA laser altimetry, lit by the real Sun position on 15 November 2026 00:00 UTC: half the terrain in sunlight, crater floors in shadow."
        fetchPriority="high"
        decoding="async"
      />
      <span className="compass t">0°</span>
      <span className="compass r">90°E</span>
      <span className="compass b">180°</span>
      <span className="compass l">90°W</span>
      <span className="scalebar" aria-hidden="true">
        <i />
        50 km
      </span>
      {onMap.map(({ s, f }) => {
        const key = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
        const dup = seen.has(key);
        seen.add(key);
        if (dup && s.id !== selectedId) return null;
        const cls = ['mk', s.id === selectedId ? 'sel' : '', compareIds.includes(s.id) ? 'cmp' : '', f[0] > 0.5 ? 'left' : '']
          .filter(Boolean)
          .join(' ');
        return (
          <button
            key={s.id}
            className={cls}
            style={{ left: `${f[0] * 100}%`, top: `${f[1] * 100}%` }}
            onClick={() => onSelect(s.id)}
            aria-label={s.name}
            aria-pressed={s.id === selectedId}
          >
            <span className="tag">{s.name.replace(/, (point|high-illumination point)/, ' ·')}</span>
          </button>
        );
      })}
      {pin && pinF && (
        <button
          className={`mk pin ${pin.id === selectedId ? 'sel' : ''} ${pinF[0] > 0.5 ? 'left' : ''}`}
          style={{ left: `${pinF[0] * 100}%`, top: `${pinF[1] * 100}%` }}
          onClick={() => onSelect(pin.id)}
          aria-label="Your pin"
        >
          <span className="tag">Your pin</span>
        </button>
      )}
    </div>
  );
}
