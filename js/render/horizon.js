// A dark chart even during the day. Only twilight warms the sunward limb.
export function drawHorizon(ctx, { viewport, planets }) {
  const { cx, cy, radius, rotation, zoom, panX, panY } = viewport;
  const x = cx + panX * zoom;
  const y = cy + panY * zoom;
  const r = radius * zoom;
  const sky = ctx.createRadialGradient(x, y, 0, x, y, r);
  sky.addColorStop(0, '#020510');
  sky.addColorStop(0.72, '#070e20');
  sky.addColorStop(1, '#101d31');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cx * 2, cy * 2);

  if (planets.sunAlt == null) return;
  const elevation = planets.sunAlt * 180 / Math.PI;
  if (elevation <= -18 || elevation > 0) return;
  const az = planets.sunAz - rotation;
  const sx = x + Math.sin(az) * r;
  const sy = y - Math.cos(az) * r;
  const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 0.65);
  glow.addColorStop(0, 'rgba(255,142,83,0.22)');
  glow.addColorStop(1, 'rgba(255,142,83,0)');
  ctx.globalAlpha = 1 + elevation / 18;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, cx * 2, cy * 2);
  ctx.globalAlpha = 1;
}
