# Architecture

Vanilla JS, ES modules, no build step.

## Module Layout

```
index.html
css/style.css
js/
  app.js                    # Entry point, shared state, draw loop
  data/
    stars.js                # Loads stars.6.json + starnames.json (HIP names)
    constellations.js       # Loads constellations.lines.json + constellations.json
    satellites.js           # CelesTrak fetch, SGP4 propagation, horizon checks
    planets.js              # Planet/Moon position via astronomy-engine
    location.js             # Geolocation + fallback manual input
  render/
    canvas.js               # Canvas setup, render loop (setTimeout ~12.5fps)
    projection.js           # Alt/Az ↔ screen (stereographic zenithal)
    stars.js                # Star dots + constellation lines/names
    satellites.js           # Trails + dots for all sat types; ISS special render
    planets.js              # Planet and Moon dots
    horizon.js              # Sun-direction ambient glow (no ring, no compass)
  ui/
    hud.js                  # Top-left: location, time, sun, moon, satellite count
    reveal.js               # Sky comparison, loading status and reveal timing
    callout.js              # On-canvas callout anchored to selected object
    viewport.js             # Zoom/pan/rotation, hit-testing, gestures
  utils/
    time.js                 # Sidereal time, Julian date, formatting
    colour.js               # B-V colour index → RGB
data/
  stars.6.json              # d3-celestial/Hipparcos, ~5,044 stars (static)
  starnames.json            # HIP → {name, desig, constellation} (static)
  constellations.lines.json
  constellations.json
proxy.js                    # Local dev Node CORS proxy for CelesTrak
worker/
  index.js                  # Cloudflare Worker with Cache API (2hr TTL)
  wrangler.toml
```

## Coordinate Pipeline

```
Stars (RA/Dec J2000)  → Hour Angle → Alt/Az → screen
Satellites (SGP4 ECI) → eciToEcf() → ecfToLookAngles() → screen
Planets (ecliptic)    → RA/Dec → Hour Angle → Alt/Az → screen
                              ↑
                    Observer (lat/lon) + Local Sidereal Time
```

## Projection (Stereographic Zenithal)

```
radius = Math.hypot(w/2, h/2)   // screen diagonal — horizon maps to corners
r = cos(alt) / (1 + sin(alt))
x = cx + (r · sin(az) · radius + panX) · zoom
y = cy - (r · cos(az) · radius + panY) · zoom
```

North up, east right. The canvas is full-bleed sky — no circle boundary is
visible. Objects near the horizon fade over the bottom 5° of altitude.
Pan is allowed at any zoom level; at zoom=1 it is clamped to ±55% of radius.

## Key Library Choices

- **satellite.js v6** — SGP4 propagation. Use `json2satrec()` with CelesTrak OMM/JSON, not TLE strings (avoids 5-digit NORAD limit mid-2026).
- **astronomy-engine** — planet/Moon positions, lunar phase, sun position for satellite illumination.
- **d3-celestial data files** — star catalogue (`stars.6.json`), constellation geometry, star names (`starnames.json`). All static assets.

## Data Sources and Refresh Cadence

| Data | Source | TTL |
|---|---|---|
| Stars, constellations, star names | Static `/data/` JSON | Permanent |
| CelesTrak OMM | `/api/celestrak/*` → Worker → celestrak.org | 2 hrs (Worker Cache API + localStorage) |
| Planet/Moon | Computed client-side (astronomy-engine) | Every 60s |
| SGP4 positions (above-horizon sats) | In-memory | Every 3s |
| Full horizon check | In-memory, chunked for Starlink | Every 30s + on data load |

Worker cache is shared across all browser clients — CelesTrak sees ≤1 request per group per 2-hour window.

## Whole sky

The same stereographic projection fits the zero-altitude circle into
`#dome-frame`. This CSS box reserves space for controls on resize.
The renderer clips sky layers to the horizon and draws upright compass
labels outside it. Dragging changes rotation while zoom and pan are locked.
The previous full-screen view is saved separately and restored on exit.

## Satellite Groups

Stations and active satellites load in parallel. The dedicated Starlink feed
loads next. Active records named STARLINK are classified immediately, then
combined with the dedicated feed by NORAD ID. Every group keeps propagating
while hidden. The HUD total and Starlink count use the latest successful
above-horizon positions across the entire hemisphere.

## Live counts

Every 30 seconds the catalogue scan includes satellites down to −5° to
catch rising objects between scans. Every three seconds the propagation
pass keeps only positions above 0° and counts each NORAD ID once.
The renderer and headline share this snapshot regardless of zoom and
layer visibility. Missing solar data leaves illumination counts unknown.

Viewing candidates are sunlit, at least 20° above the horizon, and within
1,500 km of the observer while the Sun is at least 6° below the horizon.
These are display heuristics. Actual object brightness is unknown.

## Satellite trails

Each trail follows up to three previous positions at three-second intervals,
with a gradient fading towards the oldest point. The ISS has a separate
two-minute trail and dashed projection.

## Sky comparison

The sky starts in Natural sky and advances to Satellites after 2.2 seconds
once positions are available. A manual selection overrides this transition.
Starlink appears on request. Each wave varies opacity with altitude and
NORAD ID while orbital time continues. Reduced motion skips the waves.
Hold Space or the Natural sky button to compare, then release to restore
the selected view. The hint below the controls also reports loading errors.

## Compass Rose

`js/ui/compass.js` — fixed 52×52px circle, lower-right corner, above the scrubber slot.
The inner ring rotates via `transform: rotate(Xrad)` updated every 80ms from
`state.viewport.rotation`. N/E/S/W letters are positioned at the cardinal points;
N is always visually brightest. Dims to 0.35 opacity when north is up (default);
transitions to full opacity when the view is rotated more than ~5°.

## Colour Key

The key above the comparison controls identifies six object types.
A hollow ring indicates a satellite in Earth’s shadow.

## ISS Special Rendering

Gold dot (5px), always-visible "ISS" label, 2-min solid historical trail +
2-min dashed projected trail (10s intervals), next-rise azimuth indicator at
the screen edge when ISS is below the horizon.

## Callout System

Tap/click any object (stars, planets, moon, satellites, Starlink) → on-canvas
pulsing ring + floating info panel anchored to it, tracks as object moves. One
active at a time. Auto-dismisses 3s after tracked object sets below horizon.
Dismisses on Escape, ✕, or tap on empty sky. Hit-test tolerances are generous
(14–22px radius) to compensate for small rendered sizes.

## Star Names

`starnames.json` (d3-celestial, keyed by Hipparcos number) is loaded alongside
`stars.6.json`. Each star record carries `name` (e.g. "Sirius") and `desig`
(e.g. "α CMa"). Stars with mag < 4.5 (~450 stars) are registered for
hit-testing. The callout shows proper name > Bayer designation > generic "Star".

## v1 Scope

Time scrubber is **v2 only**. The `#scrubber-slot` div (30px, bottom of viewport)
is reserved. All time-dependent code accepts `state.timestamp` rather than
`Date.now()` directly, so v2 can substitute an arbitrary time without refactoring.
