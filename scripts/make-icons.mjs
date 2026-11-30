// Draws every app icon and iPhone launch screen from one design.
// Run: node scripts/make-icons.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const DARK = "#0b0f0a";

// A dumbbell whose bar is a heartbeat, drawn on a 512 grid.
const mark = (color) => `
  <g fill="${color}">
    <rect x="76" y="190" width="40" height="132" rx="20"/>
    <rect x="128" y="148" width="46" height="216" rx="23"/>
    <rect x="338" y="148" width="46" height="216" rx="23"/>
    <rect x="396" y="190" width="40" height="132" rx="20"/>
  </g>
  <path d="M174 256h22l28-74 38 150 32-76h44" fill="none" stroke="${color}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`;

const art = ({ radius = 0, scale = 1, background = true, color = DARK }) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#dcfc7a"/><stop offset="1" stop-color="#9be22d"/>
  </linearGradient></defs>
  ${background ? `<rect width="512" height="512" rx="${radius}" fill="url(#g)"/>` : ""}
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${mark(color)}</g>
</svg>`;

const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: 288 }).resize(size, size).png({ compressionLevel: 9, palette: true, quality: 95 });

mkdirSync("public/icons", { recursive: true });
mkdirSync("public/splash", { recursive: true });

const rounded = art({ radius: 116, scale: 1.08 });
// Phones crop these to a circle or square, so the mark stays in the middle.
const full = art({ scale: 0.82 });
const mono = art({ background: false, scale: 0.82, color: "#fff" });

writeFileSync("app/icon.svg", `${rounded.replace(/>\s+</g, "><").trim()}\n`);
await png(rounded, 192).toFile("public/icons/icon-192.png");
await png(rounded, 512).toFile("public/icons/icon-512.png");
await png(full, 192).toFile("public/icons/maskable-192.png");
await png(full, 512).toFile("public/icons/maskable-512.png");
await png(mono, 512).toFile("public/icons/monochrome-512.png");
await png(art({ scale: 0.98 }), 180).toFile("app/apple-icon.png");

// An .ico file that holds one 48 px PNG.
const small = await png(rounded, 48).toBuffer();
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);
header.writeUInt8(48, 6);
header.writeUInt8(48, 7);
header.writeUInt16LE(1, 10);
header.writeUInt16LE(32, 12);
header.writeUInt32LE(small.length, 14);
header.writeUInt32LE(22, 18);
writeFileSync("app/favicon.ico", Buffer.concat([header, small]));

// Icons for the menu that opens when the app icon is pressed and held.
const glyphs = {
  camera:
    '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  workout: '<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>',
  log: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7z"/>',
  progress: '<path d="M3 3v18h18M8 17v-4M13 17V8M18 17v-7"/>',
};

for (const [name, path] of Object.entries(glyphs)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><rect width="96" height="96" rx="48" fill="#b7f23e"/><g transform="translate(22.8 22.8) scale(2.1)" fill="none" stroke="${DARK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${path}</g></svg>`;
  await png(svg, 192).toFile(`public/icons/shortcut-${name}.png`);
}

// iPhones and iPads show these while the app opens. Keep in step with
// lib/pwa.ts.
const screens = [
  [440, 956, 3], [430, 932, 3], [428, 926, 3], [420, 912, 3], [414, 896, 3],
  [414, 896, 2], [402, 874, 3], [393, 852, 3], [390, 844, 3], [375, 812, 3],
  [375, 667, 2], [744, 1133, 2], [810, 1080, 2], [820, 1180, 2], [834, 1194, 2],
  [1024, 1366, 2],
];

for (const [width, height, ratio] of screens) {
  const icon = await png(rounded, 112 * ratio).toBuffer();
  await sharp({
    create: { width: width * ratio, height: height * ratio, channels: 3, background: "#080a09" },
  })
    .composite([{ input: icon }])
    .png({ compressionLevel: 9, palette: true })
    .toFile(`public/splash/${width}x${height}@${ratio}.png`);
}
