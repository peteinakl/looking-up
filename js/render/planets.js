import { halo, disc } from './light.js';
import { project } from './projection.js';
import { updatePlanets } from '../data/planets.js';

const TWO_PI = 2 * Math.PI;

/**
 * Draw all planets and the Moon.
 */
export function drawPlanets(ctx, state) {
  const { planets, viewport, timestamp } = state;

  // Trigger recompute if due
  updatePlanets(timestamp);

  // ─── Planets ──────────────────────────────────────────────────────────────
  for (const body of planets.bodies) {
    const pt = project(body.alt, body.az, viewport);
    if (!pt) continue;

    ctx.save();
    ctx.globalAlpha = pt.alpha;

    const radius = body.radius * (viewport.wholeSky ? 0.58 : 0.8);
    halo(ctx, pt.x, pt.y, radius * 8, body.colour, 0.66);
    disc(ctx, pt.x, pt.y, radius, body.colour);
    disc(ctx, pt.x, pt.y, radius * 0.54, '#fffefa');

    ctx.restore();
    drawLabel(ctx, pt, radius, body.name, viewport);

    // Hit-testing
    state.renderedObjects.push({
      type: 'planet',
      id:   body.name,
      x:    pt.x,
      y:    pt.y,
      data: {
        name: body.name,
        alt:  body.alt,
        az:   body.az,
      },
    });
  }

  // ─── Moon ─────────────────────────────────────────────────────────────────
  const moon = planets.moon;
  if (moon && moon.alt > 0) {
    const pt = project(moon.alt, moon.az, viewport);
    if (pt) {
      const radius = viewport.wholeSky ? 7 : Math.min(22, 10 * Math.sqrt(viewport.zoom));
      _drawMoon(ctx, pt, moon, planets, viewport.rotation, radius);

      drawLabel(ctx, pt, radius, `Moon · ${Math.round(moon.illumination * 100)}%`, viewport);

      state.renderedObjects.push({
        type: 'moon',
        id:   'moon',
        x:    pt.x,
        y:    pt.y,
        data: {
          name:         'Moon',
          alt:          moon.alt,
          az:           moon.az,
          phaseName:    moon.phaseName,
          illumination: moon.illumination,
        },
      });
    }
  }
}

function drawLabel(ctx, pt, radius, text, viewport) {
  const { cx, cy } = viewport;
  if (viewport.wholeSky && viewport.radius < 245) return;
  if (pt.x < 0 || pt.x > 2 * cx || pt.y < 0 || pt.y > 2 * cy) return;
  ctx.save();
  ctx.globalAlpha = pt.alpha;
  ctx.font = '11px "Azeret Mono", monospace';
  ctx.fillStyle = '#e0e7fa';
  const offset = radius + 6;
  const left = viewport.wholeSky ? pt.x > cx : pt.x + offset + ctx.measureText(text).width > 2 * cx - 4;
  if (viewport.wholeSky) {
    const end = pt.x + (left ? -1 : 1) * (offset + ctx.measureText(text).width);
    if (Math.hypot(end - cx, Math.abs(pt.y - cy) + 14) > viewport.radius) return;
  }
  ctx.textAlign = left ? 'right' : 'left';
  ctx.textBaseline = pt.y < 16 ? 'top' : 'bottom';
  ctx.fillText(text, pt.x + (left ? -offset : offset), pt.y);
  ctx.restore();
}

function _drawMoon(ctx, pt, moon, { sunAlt, sunAz }, rotation, radius) {
  // Resolve the Sun into the local tangent plane at the Moon. Increasing
  // altitude points inward on the chart, increasing azimuth clockwise.
  const delta = sunAz - moon.az;
  const east = Math.cos(sunAlt) * Math.sin(delta);
  const up = Math.sin(sunAlt) * Math.cos(moon.alt)
    - Math.cos(sunAlt) * Math.sin(moon.alt) * Math.cos(delta);
  const angle = moon.az - rotation + Math.atan2(up, east);
  const fraction = moon.illumination;
  ctx.save();
  ctx.globalAlpha = pt.alpha;
  ctx.translate(pt.x, pt.y);
  ctx.rotate(angle);
  halo(ctx, 0, 0, radius * 6, '#b9d6ff', 0.8 * fraction);
  disc(ctx, 0, 0, radius, '#24334d');

  // The terminator is half an ellipse. Its signed width changes sides
  // at quarter phase, leaving exactly the illuminated fraction in light.
  const width = radius * (1 - 2 * fraction);
  const half = Math.PI / 2;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -half, half);
  if (Math.abs(width) < 0.001) ctx.lineTo(0, -radius);
  else ctx.ellipse(0, 0, Math.abs(width), radius, 0, half, -half, width > 0);
  const light = ctx.createRadialGradient(radius * 0.42, 0, 0, 0, 0, radius);
  light.addColorStop(0, '#fffef0');
  light.addColorStop(1, '#cbd7e6');
  ctx.fillStyle = light;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TWO_PI);
  ctx.strokeStyle = 'rgba(193,215,255,0.42)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.restore();
}
