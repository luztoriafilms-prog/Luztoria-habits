// Genera los íconos de la app redibujando en vector la apertura del logo de
// Luztoria (círculo dorado con 6 hojas y un hexágono al centro).
// Uso: node scripts/build-icons.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';

const GOLD = '#F7C917';
const BG = '#0B0B0C';

/** Apertura centrada en (c,c) con radio R. Medidas tomadas del logo original. */
function aperture(c, R, bg = BG) {
  const r = R * 0.66; // radio del hexágono central
  const gap = R * 0.065; // ancho de las ranuras entre hojas
  const V = Array.from({ length: 6 }, (_, k) => {
    const a = ((180 + 60 * k) * Math.PI) / 180;
    return [c + r * Math.cos(a), c + r * Math.sin(a)];
  });
  // El hexágono se dibuja un pelo más grande para tapar la costura con las ranuras.
  const grow = (r + gap * 0.35) / r;
  const hex = V.map((p) => [c + (p[0] - c) * grow, c + (p[1] - c) * grow]).map((p) => p.map((n) => n.toFixed(2)).join(',')).join(' ');
  const slits = V.map((p, k) => {
    const q = V[(k + 1) % 6];
    const d = [q[0] - p[0], q[1] - p[1]];
    const len = Math.hypot(...d);
    const u = [d[0] / len, d[1] / len];
    // La ranura continúa el lado del hexágono: su borde interior queda alineado con ese lado.
    let n = [-u[1], u[0]];
    const mid = [(p[0] + q[0]) / 2 - c, (p[1] + q[1]) / 2 - c];
    if (n[0] * mid[0] + n[1] * mid[1] < 0) n = [-n[0], -n[1]];
    const o = [n[0] * gap * 0.5, n[1] * gap * 0.5];
    const start = [p[0] + o[0], p[1] + o[1]];
    const end = [q[0] + u[0] * R * 2 + o[0], q[1] + u[1] * R * 2 + o[1]];
    return `<line x1="${start[0].toFixed(2)}" y1="${start[1].toFixed(2)}" x2="${end[0].toFixed(2)}" y2="${end[1].toFixed(2)}"/>`;
  }).join('');
  return `
    <clipPath id="ap"><circle cx="${c}" cy="${c}" r="${R}"/></clipPath>
    <g clip-path="url(#ap)">
      <circle cx="${c}" cy="${c}" r="${R}" fill="${GOLD}"/>
      <g stroke="${bg}" stroke-width="${gap.toFixed(2)}" stroke-linecap="butt">${slits}</g>
      <polygon points="${hex}" fill="${bg}"/>
    </g>`;
}

const svg = (size, R, { background = true, glow = true } = {}) => {
  const c = size / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <radialGradient id="g" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#C9A227" stop-opacity="0.28"/>
      <stop offset="100%" stop-color="#C9A227" stop-opacity="0"/>
    </radialGradient>
  </defs>
  ${background ? `<rect width="${size}" height="${size}" fill="${BG}"/>` : ''}
  ${glow ? `<circle cx="${c}" cy="${c}" r="${R * 1.45}" fill="url(#g)"/>` : ''}
  ${aperture(c, R, background ? BG : '#0B0B0C')}
</svg>`;
};

mkdirSync('public/icons', { recursive: true });
const out = async (name, s, size) => sharp(Buffer.from(s)).resize(size, size).png().toFile(`public/icons/${name}`);

// "any": la apertura grande sobre fondo oscuro
await out('icon-192.png', svg(512, 190), 192);
await out('icon-512.png', svg(512, 190), 512);
// "maskable": Android recorta en círculo o gota; la apertura queda dentro de la zona segura (40 %)
await out('maskable-512.png', svg(512, 150), 512);
await out('maskable-192.png', svg(512, 150), 192);
await out('apple-touch-icon.png', svg(512, 175), 180);
// Favicon vectorial, sin fondo
writeFileSync('public/icons/favicon.svg', svg(64, 30, { background: false, glow: false }));
await out('favicon-48.png', svg(512, 240, { glow: false }), 48);
console.log('Íconos listos en public/icons');
