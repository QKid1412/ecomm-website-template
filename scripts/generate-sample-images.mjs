#!/usr/bin/env node
/**
 * Draws the sample catalogue's artwork (public/sample/*.webp): flat, neutral illustrations so a
 * fresh store looks finished without shipping anyone's product photography. Run again after
 * changing a drawing: `node scripts/generate-sample-images.mjs`. Replace them by uploading real
 * photographs in the studio.
 */
import fs from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

const OUT = path.join(process.cwd(), 'public', 'sample');
const W = 1200;
const H = 1500; // 4:5, the product frame

const INK = '#2b2724';

/** Each drawing is SVG markup centred on (600, 760) for a 1200×1500 canvas. */
const shapes = {
  mug: (fill) => `
    <path d="M820 640 h40 a90 90 0 0 1 0 220 h-40" fill="none" stroke="${fill}" stroke-width="44"/>
    <rect x="390" y="560" width="440" height="420" rx="36" fill="${fill}"/>
    <ellipse cx="610" cy="560" rx="220" ry="34" fill="${INK}" opacity="0.18"/>`,
  bowl: (fill) => `
    <path d="M300 640 h600 a300 300 0 0 1 -600 0 z" fill="${fill}"/>
    <ellipse cx="600" cy="640" rx="300" ry="54" fill="${INK}" opacity="0.14"/>
    <rect x="500" y="925" width="200" height="34" rx="12" fill="${fill}"/>`,
  throw: (fill) => `
    <rect x="330" y="520" width="540" height="140" rx="28" fill="${fill}"/>
    <rect x="310" y="650" width="580" height="150" rx="30" fill="${fill}" opacity="0.88"/>
    <rect x="290" y="790" width="620" height="160" rx="32" fill="${fill}" opacity="0.76"/>
    <g stroke="${INK}" stroke-opacity="0.18" stroke-width="6">
      <line x1="360" y1="590" x2="840" y2="590"/><line x1="340" y1="725" x2="860" y2="725"/>
      <line x1="320" y1="870" x2="880" y2="870"/></g>`,
  candle: (fill) => `
    <rect x="450" y="620" width="300" height="380" rx="26" fill="${fill}"/>
    <ellipse cx="600" cy="620" rx="150" ry="30" fill="${INK}" opacity="0.15"/>
    <line x1="600" y1="620" x2="600" y2="560" stroke="${INK}" stroke-width="8"/>
    <path d="M600 470 c40 50 40 90 0 100 c-40 -10 -40 -50 0 -100 z" fill="#d9a441"/>`,
  tote: (fill) => `
    <path d="M470 600 v-90 a130 130 0 0 1 260 0 v90" fill="none" stroke="${fill}" stroke-width="30"/>
    <path d="M360 600 h480 l40 440 h-560 z" fill="${fill}"/>
    <rect x="520" y="740" width="160" height="90" rx="8" fill="${INK}" opacity="0.12"/>`,
  card: (fill) => `
    <rect x="380" y="560" width="440" height="300" rx="34" fill="${fill}"/>
    <rect x="410" y="600" width="380" height="64" rx="14" fill="${INK}" opacity="0.14"/>
    <rect x="410" y="690" width="380" height="64" rx="14" fill="${INK}" opacity="0.1"/>
    <g stroke="#ffffff" stroke-opacity="0.35" stroke-width="5" stroke-dasharray="14 12" fill="none">
      <rect x="396" y="576" width="408" height="268" rx="26"/></g>`,
  frame: (fill) => `
    <rect x="390" y="470" width="420" height="560" rx="18" fill="${fill}"/>
    <rect x="440" y="520" width="320" height="460" rx="8" fill="#ffffff" opacity="0.65"/>
    <circle cx="560" cy="680" r="54" fill="${INK}" opacity="0.18"/>
    <path d="M460 940 l120 -150 l90 100 l60 -60 l70 110 z" fill="${INK}" opacity="0.18"/>`,
  placeholder: () => `
    <rect x="460" y="620" width="280" height="220" rx="24" fill="none" stroke="${INK}" stroke-opacity="0.25" stroke-width="14"/>
    <circle cx="545" cy="700" r="26" fill="${INK}" opacity="0.25"/>
    <path d="M480 820 l90 -80 l60 50 l40 -30 l50 60 z" fill="${INK}" opacity="0.25"/>`,
};

/** [file, shape, product colour, background, zoom] */
const images = [
  ['placeholder', 'placeholder', null, '#ece7df', 1],
  ['mug-sand', 'mug', '#cdb89a', '#efe9e0', 1],
  ['mug-charcoal', 'mug', '#4a4643', '#e7e2da', 1.18],
  ['bowl', 'bowl', '#b9a58c', '#f1ece4', 1],
  ['bowl-detail', 'bowl', '#b9a58c', '#e3ddd3', 1.3],
  ['throw-oat', 'throw', '#d8cbb3', '#eee8df', 1],
  ['throw-sage', 'throw', '#9fae97', '#e8ebe3', 1.12],
  ['candle-fig', 'candle', '#c9a9a0', '#f0e9e4', 1],
  ['candle-cedar', 'candle', '#a7957a', '#ebe5dc', 1.15],
  ['tote', 'tote', '#d6c8ae', '#eeeae2', 1],
  ['tote-detail', 'tote', '#d6c8ae', '#e2dcd1', 1.28],
  ['card-tan', 'card', '#b07b4f', '#f0e9e1', 1],
  ['card-black', 'card', '#2f2c2a', '#e6e1d9', 1.15],
  ['frame', 'frame', '#8c7a66', '#efeae3', 1],
  ['frame-detail', 'frame', '#8c7a66', '#e4ded5', 1.25],
  // Collection covers (wider crop, same frame size).
  ['collection-kitchen', 'bowl', '#b9a58c', '#e9e2d7', 0.9],
  ['collection-living', 'throw', '#9fae97', '#e6e9e1', 0.9],
  ['collection-carry', 'tote', '#d6c8ae', '#ebe6dd', 0.9],
];

function svg([, shape, fill, background, zoom]) {
  const t = `translate(600 760) scale(${zoom}) translate(-600 -760)`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${background}"/>
  <ellipse cx="600" cy="1060" rx="${330 * zoom}" ry="${36 * zoom}" fill="${INK}" opacity="0.08"/>
  <g transform="${t}">${shapes[shape](fill)}</g>
</svg>`;
}

await fs.mkdir(OUT, { recursive: true });
for (const image of images) {
  const file = path.join(OUT, `${image[0]}.webp`);
  await sharp(Buffer.from(svg(image)))
    .webp({ quality: 82 })
    .toFile(file);
}
console.log(`Wrote ${images.length} images to ${path.relative(process.cwd(), OUT)}`);
