# Looking Up

A fullscreen real-time sky viewer showing every satellite, star, and planet above you right now. The Starlink density is the point.

Stars, constellation lines, planets, the Moon, ISS with trail, active satellites, and the full Starlink constellation rendered on a zoomable, pannable canvas using your actual GPS position. Satellite trails, a rotating compass, and a colour key are included.

The view opens on the natural sky, then adds the ISS and other satellites. Select **+ Starlink** to reveal the constellation. Hold **Space** or press and hold **Natural sky** for a temporary comparison. Tap any view to keep it selected. The counts cover the whole sky above your horizon, including objects outside the current view and in Earth’s shadow.

**Whole sky** fits the entire horizon into one circle. The centre is directly overhead. Drag to rotate the compass bearings, or tap a point to inspect it. **Fill screen** restores your previous zoom, position and orientation.

**Sky details** shows the Starlink share, sunlight and shadow counts, and a shortlist of viewing candidates. The shortlist uses elevation, distance and local darkness. Whether you can see a satellite also depends on its brightness and your observing conditions.

![Looking Up over Auckland, NZ, with Starlink enabled and live satellite counts](looking_up.png)

## Status

**Desktop: working well.** Zoom, pan, rotate, click any object for details — all solid.

**Mobile: work in progress.** The core rendering works but the layout, touch interactions, and panel sizing need polish. Not ready for mobile use yet.

## Local development

```bash
node proxy.js   # Terminal 1 — CORS proxy for CelesTrak (local dev only)
npx serve .     # Terminal 2 — static file server → http://localhost:3000
```

No build step. No npm install for the frontend — `satellite.js` and `astronomy-engine` are loaded from CDN.

## Deploy

[Open Looking Up](https://looking-up.peter-mangin.workers.dev/)

The root Wrangler configuration deploys the viewer and the CelesTrak API together as the `looking-up` Worker. Wrangler runs `node build.mjs` to stage just the browser files in `dist/`. The Worker handles `/api/*` and caches satellite data for two hours.

For a manual deployment from the repository root, use Node.js 22 or newer and run:

```bash
npm ci
npm run worker:deploy
```

## Browser support

Desktop browsers with ES module support. Requires HTTPS (or localhost) for the Geolocation API — falls back to a manual location input if permission is denied.

## Data sources

| Layer | Source |
|---|---|
| Stars (~5,000) | d3-celestial / Hipparcos catalogue |
| Star names | d3-celestial `starnames.json` |
| Constellation lines + names | d3-celestial |
| Satellites (all groups) | CelesTrak OMM/JSON via `/api/celestrak/*` |
| Planets, Moon, Sun | astronomy-engine (client-side computation) |
