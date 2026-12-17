import { halo, disc } from './light.js';
import { lst } from '../utils/time.js';
import { bvToRgb, magToRadius } from '../utils/colour.js';
import { raDecToAltAz, project } from './projection.js';

// Cache alt/az positions (NOT screen positions) — recomputed every 30s.
// Each frame reprojects from alt/az through the current viewport, so
// pan/zoom/rotation always work correctly.

const RECOMPUTE_INTERVAL_MS = 30000;

let _cachedAltAz  = null;  // [{altRad, azRad, radius, colour}]
let _lastComputeTs = 0;
let _haze;

/**
 * Draw all stars above the horizon.
 */
export function drawStars(ctx, stars, state) {
  const { observer, timestamp, viewport } = state;
  const latRad = observer.lat * Math.PI / 180;
  const lstNow = lst(timestamp, observer.lon);

  const needRecompute = !_cachedAltAz
    || (timestamp - _lastComputeTs) > RECOMPUTE_INTERVAL_MS;

  if (needRecompute) {
    _cachedAltAz   = _computeAltAz(stars, latRad, lstNow);
    _lastComputeTs = timestamp;
    _haze = stellarHaze(_cachedAltAz);
  }

  const { cx, cy, zoom, radius, rotation, panX, panY } = viewport;
  const fade = ctx.globalAlpha;
  const scale = viewport.wholeSky ? Math.min(0.95, 0.6 + radius / 1300) : Math.min(1.55, Math.pow(zoom, 0.23));
  ctx.save();
  ctx.translate(cx + panX * zoom, cy + panY * zoom);
  ctx.rotate(-rotation);
  const r = radius * zoom;
  ctx.drawImage(_haze, -r, -r, r * 2, r * 2);
  ctx.restore();

  // Reproject from alt/az through current viewport every frame.
  // altAzToScreen() applies zoom, pan, and rotation, so all layers stay in sync.
  for (const s of _cachedAltAz) {
    const pt = project(s.altRad, s.azRad, viewport);
    if (!pt || pt.alpha <= 0) continue;

    if (pt.x < -48 || pt.y < -48 || pt.x > 2 * cx + 48 || pt.y > 2 * cy + 48) continue;
    const size = s.radius * scale;
    ctx.globalAlpha = fade * pt.alpha * Math.min(1, 0.49 + (6 - s.mag) * 0.19);
    if (s.mag < 3.8) {
      const tint = s.bv > 0.8 ? '#ffbc91' : '#94bcff';
      halo(ctx, pt.x, pt.y, 10 * size, tint, Math.min(1, (4 - s.mag) * 0.21));
    }
    disc(ctx, pt.x, pt.y, size, s.colour);
    if (s.mag < 2.5) disc(ctx, pt.x, pt.y, size * 0.65, '#ffffff');

    // Register stars for hit-testing (mag < 4.5 — all easily visible stars)
    if (s.mag < 4.5) {
      state.renderedObjects.push({
        type: 'star',
        id:   `star_${s.desig || s.mag.toFixed(2)}_${s.altRad.toFixed(3)}`,
        x:    pt.x,
        y:    pt.y,
        data: { alt: s.altRad, az: s.azRad, mag: s.mag, bv: s.bv, name: s.name, desig: s.desig },
      });
    }
  }

  ctx.globalAlpha = 1;
}

// Diffuse light follows actual star concentrations. Cache a north-up
// hemisphere alongside the stars and transform it with the viewport.
function stellarHaze(stars) {
  const map = document.createElement('canvas');
  map.width = map.height = 768;
  const ctx = map.getContext('2d');
  const dome = { cx: 384, cy: 384, radius: 384, zoom: 1, rotation: 0, panX: 0, panY: 0 };
  for (const star of stars) {
    const pt = project(star.altRad, star.azRad, dome);
    const spread = 58 / (1 + Math.sin(star.altRad));
    halo(ctx, pt.x, pt.y, spread, '#80a9ef', pt.alpha * 0.032);
  }
  return map;
}

function _computeAltAz(stars, latRad, lstRad) {
  const results = [];
  for (const star of stars) {
    const { alt, az } = raDecToAltAz(star.raRad, star.decRad, latRad, lstRad);
    if (alt < 0) continue;
    results.push({
      altRad: alt,
      azRad:  az,
      radius: magToRadius(star.mag),
      colour: bvToRgb(star.bv),
      mag:    star.mag,
      bv:     star.bv,
      name:   star.name,
      desig:  star.desig,
    });
  }
  return results;
}

// ─── Constellation Lines ──────────────────────────────────────────────────────

export function drawConstellationLines(ctx, constellations, state) {
  const { observer, timestamp, viewport } = state;
  const latRad = observer.lat * Math.PI / 180;
  const lstNow = lst(timestamp, observer.lon);

  ctx.save();
  ctx.strokeStyle = 'rgba(151, 195, 245, 0.26)';
  ctx.lineWidth   = 0.8;

  for (const { segments } of constellations.lines) {
    for (const line of segments) {
      let started = false;
      ctx.beginPath();

      for (const [raRad, decRad] of line) {
        const { alt, az } = raDecToAltAz(raRad, decRad, latRad, lstNow);
        if (alt < 0) { started = false; continue; }
        const pt = project(alt, az, viewport);
        if (!pt) { started = false; continue; }

        if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawConstellationNames(ctx, constellations, state) {
  const { observer, timestamp, viewport } = state;
  if (viewport.wholeSky || viewport.cx * viewport.zoom < 360) return;

  const latRad = observer.lat * Math.PI / 180;
  const lstNow = lst(timestamp, observer.lon);

  ctx.save();
  ctx.font      = '10px "Azeret Mono", monospace';
  ctx.letterSpacing = '1.4px';
  ctx.fillStyle = '#a5bedb';
  const fade = ctx.globalAlpha * Math.min(0.85, 0.46 * viewport.zoom);
  ctx.textAlign = 'center';

  for (const { raRad, decRad, name } of constellations.names) {
    const { alt, az } = raDecToAltAz(raRad, decRad, latRad, lstNow);
    if (alt < 5 * Math.PI / 180) continue;
    const pt = project(alt, az, viewport);
    if (!pt) continue;

    ctx.globalAlpha = pt.alpha * fade;
    ctx.fillText(name.toUpperCase(), pt.x, pt.y);
  }

  ctx.restore();
  ctx.globalAlpha = 1;
}
