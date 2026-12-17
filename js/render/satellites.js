import { halo, disc } from './light.js';
import { project } from './projection.js';
import { ISS_ID, getSatName } from '../data/satellites.js';
import { formatDuration } from '../utils/time.js';

const DEG = Math.PI / 180;
const TWO_PI = 2 * Math.PI;

const COL_SAT = '#55dcef';
const COL_ISS = '#ffdf82';
const COL_STARLINK = '#ffb25c';

export function drawSatellites(ctx, state) {
  const { satellites, iss, layers, viewport, timestamp } = state;
  const { positions, starlinkIds, stationIds } = satellites;
  const markers = [];
  let station;
  ctx.save();
  ctx.lineCap = 'round';

  // Draw the paths first so even crowded orbital bands have distinct heads.
  for (const [id, pos] of positions) {
    const isStarlink = starlinkIds.has(id) && !stationIds.has(id);
    if (id === ISS_ID ? !layers.iss : isStarlink ? !layers.starlink : !layers.satellites) continue;
    const progress = isStarlink ? layers.starlinkFade : layers.satelliteFade;
    if (!progress) continue;
    const current = _interpolatePos(pos, timestamp);
    const pt = project(current.alt, current.az, viewport);
    if (!pt || pt.alpha <= 0) continue;
    // A wave from zenith to horizon, with stable per-object timing.
    // Only brightness changes. Orbital motion continues at normal speed.
    if (progress < 1) {
      const delay = 0.52 * (1 - current.alt / (Math.PI / 2)) + 0.16 * (Number(id) % 97) / 97;
      const t = Math.min(1, Math.max(0, (progress - delay) / 0.32));
      pt.alpha *= t * t * (3 - 2 * t);
      if (!pt.alpha) continue;
    }
    const colour = isStarlink ? COL_STARLINK : COL_SAT;
    if (id === ISS_ID) {
      station = pt;
    } else {
      drawTrail(ctx, pt, pos, colour, viewport);
      markers.push({ pt, colour, sunlit: pos.sunlit });
    }
    if (pt.alpha < 0.1) continue;
    state.renderedObjects.push({
      type: id === ISS_ID ? 'iss' : 'satellite',
      id, x: pt.x, y: pt.y,
      data: _buildSatData(id, pos, isStarlink, state),
    });
  }

  const size = viewport.wholeSky ? Math.min(1.55, 0.7 + viewport.radius / 500)
    : Math.min(2.4, Math.max(1.25, viewport.radius / 460) * viewport.zoom ** 0.2);
  for (const { pt, colour, sunlit } of markers) {
    const { x, y, alpha } = pt;
    if (x < -16 || y < -16 || x > 2 * viewport.cx + 16 || y > 2 * viewport.cy + 16) continue;
    if (sunlit === null) {
      ctx.globalAlpha = alpha * 0.7;
      disc(ctx, x, y, size, colour);
    } else if (sunlit) {
      ctx.globalAlpha = alpha;
      halo(ctx, x, y, size * 5, colour, 0.55);
      disc(ctx, x, y, size, colour);
      disc(ctx, x, y, size * 0.46, '#fffbea');
    } else {
      ctx.globalAlpha = alpha * 0.65;
      ctx.strokeStyle = colour;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, TWO_PI);
      ctx.stroke();
    }
  }
  if (station) {
    ctx.globalAlpha = station.alpha;
    _drawISS(ctx, station, iss, viewport, state);
  }
  ctx.restore();
}

// Follow the measured positions instead of extending a straight line
// beyond the available history. A stationary satellite has no streak.
function drawTrail(ctx, head, pos, colour, viewport) {
  if (pos.prevAlt == null) return;
  const prev = project(pos.prevAlt, pos.prevAz, viewport);
  if (!prev) return;
  const mid = pos.prev2Alt == null ? null : project(pos.prev2Alt, pos.prev2Az, viewport);
  const end = pos.prev3Alt == null ? null : project(pos.prev3Alt, pos.prev3Az, viewport);
  const tail = end || mid || prev;
  if (Math.hypot(head.x - tail.x, head.y - tail.y) < 2) return;
  const streak = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
  streak.addColorStop(0, colour + '00');
  streak.addColorStop(0.65, colour + '66');
  streak.addColorStop(1, colour + 'eb');
  ctx.strokeStyle = streak;
  ctx.lineWidth = 1.15;
  ctx.globalAlpha = head.alpha * (pos.sunlit ? 1 : 0.36);
  ctx.beginPath();
  ctx.moveTo(head.x, head.y);
  ctx.lineTo(prev.x, prev.y);
  if (mid) ctx.lineTo(mid.x, mid.y);
  if (end) ctx.lineTo(end.x, end.y);
  ctx.stroke();
}

// ─── ISS ─────────────────────────────────────────────────────────────────────

function _drawISS(ctx, pt, iss, viewport, state) {
  const { timestamp } = state;

  // Trail (historical — solid)
  if (iss.trail.length > 1) {
    ctx.save();
    ctx.strokeStyle = COL_ISS;
    let last = pt;
    for (let i = iss.trail.length - 1; i >= 0; i--) {
      const p = iss.trail[i];
      const next = project(p.alt, p.az, viewport);
      if (!next) break;
      const weight = (i + 1) / iss.trail.length;
      ctx.globalAlpha = pt.alpha * weight * 0.9;
      ctx.lineWidth = 0.5 + weight * 1.4;
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(next.x, next.y);
      ctx.stroke();
      last = next;
    }
    ctx.restore();
  }

  // Projection (future — dashed)
  if (iss.projection.length > 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 215, 0, 0.15)';
    ctx.lineWidth   = 0.8;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    let started = true;
    for (const p of iss.projection) {
      const tp = project(p.alt, p.az, viewport);
      if (!tp) { started = false; continue; }
      if (!started) { ctx.moveTo(tp.x, tp.y); started = true; }
      else ctx.lineTo(tp.x, tp.y);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // ISS dot
  ctx.globalAlpha = pt.alpha;
  halo(ctx, pt.x, pt.y, 36, COL_ISS, 0.85);
  disc(ctx, pt.x, pt.y, 5, COL_ISS);
  disc(ctx, pt.x, pt.y, 3.5, '#fffff6');

  // ISS label
  ctx.font         = '9px "Azeret Mono", monospace';
  ctx.fillStyle    = 'rgba(255, 215, 0, 0.8)';
  ctx.textAlign    = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText('ISS', pt.x + 7, pt.y - 2);

  ctx.globalAlpha = 1;

  // Next-rise indicator
  if (iss.nextRise) {
    _drawISSNextRise(ctx, iss.nextRise, viewport);
  }
}

function _drawISSNextRise(ctx, nextRise, viewport) {
  const { cx, cy, radius, rotation } = viewport;
  const az = nextRise.azDeg * DEG - rotation;
  const sx = cx + Math.sin(az) * (radius - 4);
  const sy = cy - Math.cos(az) * (radius - 4);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 215, 0, 0.5)';
  ctx.lineWidth   = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, 5, 0, TWO_PI);
  ctx.stroke();

  const eta = formatDuration(nextRise.etaMs);
  ctx.font      = '8px "Azeret Mono", monospace';
  ctx.fillStyle = 'rgba(255, 215, 0, 0.5)';
  ctx.textAlign = 'center';
  ctx.fillText(`ISS ${eta}`, sx, sy - 10);
  ctx.restore();
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function _interpolatePos(pos, ts) {
  if (!pos.propTime) return pos;
  const frac = Math.min(1, (ts - pos.propTime) / 3000);
  if (frac < 0 || frac === 1) return pos;

  // Interpolate in Cartesian unit-sphere space to avoid azimuth wraparound
  const a1 = pos.prevAlt ?? pos.alt, az1 = pos.prevAz ?? pos.az;
  const a2  = pos.alt,               az2  = pos.az;

  const x1 = Math.cos(a1) * Math.sin(az1), y1 = Math.cos(a1) * Math.cos(az1), z1 = Math.sin(a1);
  const x2 = Math.cos(a2) * Math.sin(az2), y2 = Math.cos(a2) * Math.cos(az2), z2 = Math.sin(a2);

  const xi = x1 + (x2 - x1) * frac;
  const yi = y1 + (y2 - y1) * frac;
  const zi = z1 + (z2 - z1) * frac;

  const alt = Math.asin(Math.max(-1, Math.min(1, zi / Math.sqrt(xi * xi + yi * yi + zi * zi))));
  const az  = ((Math.atan2(xi, yi) + TWO_PI) % TWO_PI);

  return { alt, az };
}

function _buildSatData(id, pos, isStarlink, state) {
  const altKm = pos.height ? pos.height.toFixed(0) : '—';
  const r     = (pos.height || 400) + 6371;
  const speed = Math.sqrt(398600 / r).toFixed(1);
  const name  = getSatName(id) || (id === ISS_ID ? 'ISS (ZARYA)' : `NORAD ${id}`);

  return {
    name,
    norad:     id,
    altKm,
    speed,
    sunlit:    pos.sunlit,
    alt:       pos.alt,
    az:        pos.az,
    isStarlink,
    crew:      id === ISS_ID ? state.iss.crewCount : null,
  };
}
