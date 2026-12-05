/**
 * Renders the AV Collections PWA icons (public/icons/av-*.png) from an inline
 * SVG: a white gem on a maroon field, inside the maskable safe zone.
 * Run: `node scripts/generate-av-icons.mjs`
 */
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const iconsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <rect width="1024" height="1024" fill="#7a1f3d"/>
  <g fill="none" stroke="#fff" stroke-width="30" stroke-linejoin="round" stroke-linecap="round">
    <path d="M312 300h400l120 170-320 300-320-300z" fill="#fff" fill-opacity=".15"/>
    <path d="M192 470h640M432 300l-80 170 160 300 160-300-80-170"/>
  </g>
</svg>`;

const targets = [
  { file: "av-192.png", size: 192 },
  { file: "av-512.png", size: 512 },
  { file: "av-maskable-512.png", size: 512 },
  { file: "av-apple-touch-icon.png", size: 180 },
];
for (const { file, size } of targets) {
  await writeFile(join(iconsDir, file), await sharp(Buffer.from(svg)).resize(size, size).png().toBuffer());
  console.log(`✔ ${file}`);
}
