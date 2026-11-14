# Dawnline — design decision

Subject: a planning tool for lunar south-pole landings. Its real world is the terminator: at the pole the Sun skims the horizon at about 1.5°, so a 300 m ridge decides whether a lander lives or freezes. Mission planners read horizon masks, illumination maps and ephemeris tables. The page should feel like that working material: one real-lit terrain map, one horizon trace and numbers in ruled rows.

## Three directions considered

1. **Terminator (locked).** Near-black void ground, grey regolith, dust-white type, sunlight amber used only where the Sun actually is, Earth blue used only where Earth is. Jost (geometric, 1920s Futura lineage, period-correct for space signage) + Space Mono for every number. Layout primitive: ruled rows on a 12-column grid, asymmetric 5/7 hero. Signature: the 360° horizon panorama with the Sun disk physically clipped by the LOLA skyline. Motion: a light sweep that reveals the map along the real Sun azimuth, the Sun crawling along its path on play; everything else holds still.
2. **Flight plan paper.** Off-white chart paper, blue-black ink, grid ticks, condensed grotesk, signature = printed contour map with pencil-orange route marks. Rejected: paper reads as print artefact, and a bright page fights the dark terrain image that carries the data.
3. **Telemetry console.** Pure monospace, green-on-black tiles, blinking cursors, dense dashboard cards. Rejected: card-grid dashboard is the template skeleton; green phosphor is a cliché for "space software" and adds no meaning.

Tests on direction 1: swap (replace the subject with any SaaS: the panorama and lit pole make no sense elsewhere) · squint (black field, one amber band, one blue band) · signature (horizon panorama with clipped Sun disk) · token (6 colours, 2 families, radius 2 px only on controls).

Ledger: Jost appeared once (crmius: cold paper, lavender). Background void black, accent amber-as-light with Earth blue second, panorama signature and light-sweep motion: no ledger row shares 3 of 5 axes.

## Tokens

| token | value | use |
|---|---|---|
| --void | #0B0B0A | page ground |
| --regolith-900 | #1A1A18 | rules, panels |
| --regolith-700 | #2A2926 | terrain fill, borders |
| --regolith-400 | #8D8A82 | secondary text, axes |
| --dust | #E8E4DA | primary text |
| --sun | #FFD27A | Sun only: path, disk, sunlit metrics |
| --earth | #6FB6FF | Earth only: path, comm metrics |

Type: Jost 300/400/500 for display and prose; Space Mono 400/700 for every number, coordinate and unit. Display sizes clamp(2.4rem, 6vw, 5.2rem), line-height 0.95, tracking -0.02em. Body 1rem/1.55.

Radius: 2 px on buttons and inputs, 0 everywhere else. No shadows; separation by 1 px rules in --regolith-700.

Motion tokens: --ease-out cubic-bezier(0.16, 1, 0.3, 1) (expo-out), 220 ms micro, 900 ms hero. Hero: map revealed by a mask gradient travelling along the Sun azimuth of the rendered moment, headline lines rise from masks with 80 ms stagger. Rows reveal once with 40 ms stagger. prefers-reduced-motion: no sweep, no stagger, panorama plays only on demand.

## Imagery rule

Only renders of real data: LOLA terrain lit by the real Sun position. No generated imagery and no NASA insignia.
