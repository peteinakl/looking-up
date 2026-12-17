// Reuse soft light profiles across the catalogue. Only palette colours are
// cached, so zoom, brightness and the number of objects don't grow the cache.
const halos = new Map();

export function halo(ctx, x, y, radius, colour, intensity) {
  let sprite = halos.get(colour);
  if (!sprite) {
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = 128;
    const paint = sprite.getContext('2d');
    const glow = paint.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [r, alpha] of [[0,'ff'], [.1,'a8'], [.24,'52'], [.5,'1b'], [1,'00']]) {
      glow.addColorStop(r, colour + alpha);
    }
    paint.fillStyle = glow;
    paint.fillRect(0, 0, 128, 128);
    halos.set(colour, sprite);
  }
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * intensity;
  ctx.drawImage(sprite, x - radius, y - radius, 2 * radius, 2 * radius);
  ctx.globalAlpha = alpha;
}

export function disc(ctx, x, y, radius, colour) {
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}
