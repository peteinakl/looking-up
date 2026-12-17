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

// Labels stay upright as the sky turns. Bearings increase clockwise from north.
export function drawBearings(ctx, { cx, cy, radius, rotation }) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#647e9e';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, 2 * Math.PI);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const bearings = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let deg = 0; deg < 360; deg += 5) {
    const az = deg * Math.PI / 180 - rotation;
    const x = Math.sin(az), y = -Math.cos(az);
    const major = deg % 45 === 0;
    const tick = radius + (major ? 10 : deg % 15 === 0 ? 7 : 5);
    ctx.strokeStyle = deg === 0 ? '#ffb25c' : major ? '#b6c9e4' : '#425671';
    ctx.beginPath();
    ctx.moveTo(x * (radius + 2), y * (radius + 2));
    ctx.lineTo(x * tick, y * tick);
    ctx.stroke();
    if (!major) continue;
    const cardinal = deg % 90 === 0;
    ctx.font = cardinal ? '500 13px "Azeret Mono", monospace' : '10px "Azeret Mono", monospace';
    ctx.fillStyle = deg === 0 ? '#ffb25c' : cardinal ? '#e4eeff' : '#839abd';
    ctx.fillText(bearings[deg / 45], x * (radius + 22), y * (radius + 22));
  }
  ctx.restore();
}
