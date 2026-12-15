// Genera las capas del logo de Luztoria a partir de branding/luztoria-original.webp:
//   src/assets/luztoria-logo.webp      logo completo, fondo transparente
//   src/assets/luztoria-text.webp      logo sin el diafragma (para animarlo aparte)
//   src/assets/luztoria-aperture.webp  solo el diafragma, recorte circular
// Uso: node scripts/build-logo.mjs
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';

const SRC = 'branding/luztoria-original.webp';
const OUT = 'src/assets';
mkdirSync(OUT, { recursive: true });

// Medidas tomadas del original (2000 × 2000).
const CROP = { left: 150, top: 740, width: 1700, height: 520 };
const AP = { cx: 1197.5 - CROP.left, cy: 992.5 - CROP.top, r: 127 };
const SCALE = 0.6; // 1700 → 1020 px de ancho, nítido en pantallas 2x

/** Fondo negro → transparente: alfa = brillo, color "des-premultiplicado". */
function keyOutBlack(data, w, h, keep = () => true) {
  const out = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const o = (y * w + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      let a = Math.max(r, g, b);
      if (a < 18) a = 0; // ruido de compresión
      if (!keep(x, y)) a = 0;
      const k = a ? 255 / a : 0;
      out[o] = Math.min(255, r * k);
      out[o + 1] = Math.min(255, g * k);
      out[o + 2] = Math.min(255, b * k);
      out[o + 3] = a;
    }
  }
  return out;
}

const { data, info } = await sharp(SRC).extract(CROP).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const inAperture = (x, y) => (x - AP.cx) ** 2 + (y - AP.cy) ** 2 <= AP.r ** 2;

const save = (buf, bw, bh, name, scale = SCALE) =>
  sharp(buf, { raw: { width: bw, height: bh, channels: 4 } })
    .resize(Math.round(bw * scale))
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(`${OUT}/${name}`);

await save(keyOutBlack(data, w, h), w, h, 'luztoria-logo.webp');
await save(keyOutBlack(data, w, h, (x, y) => !inAperture(x, y)), w, h, 'luztoria-text.webp');

// Diafragma: cuadrado centrado en el círculo.
const size = AP.r * 2 + 2;
const apCrop = {
  left: Math.round(CROP.left + AP.cx - size / 2),
  top: Math.round(CROP.top + AP.cy - size / 2),
  width: size,
  height: size,
};
const ap = await sharp(SRC).extract(apCrop).removeAlpha().raw().toBuffer();
const c = size / 2;
await save(
  keyOutBlack(ap, size, size, (x, y) => (x + 0.5 - c) ** 2 + (y + 0.5 - c) ** 2 <= AP.r ** 2),
  size,
  size,
  'luztoria-aperture.webp',
);

// Posiciones en % del logo recortado, para el CSS.
console.log({
  aperture: {
    left: (((AP.cx - AP.r) / w) * 100).toFixed(3) + '%',
    top: (((AP.cy - AP.r) / h) * 100).toFixed(3) + '%',
    width: (((AP.r * 2) / w) * 100).toFixed(3) + '%',
  },
  dot: { left: (((1553 - CROP.left) / w) * 100).toFixed(3) + '%', top: (((811 - CROP.top) / h) * 100).toFixed(3) + '%' },
  aspect: `${w} / ${h}`,
});
