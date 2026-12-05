/**
 * Renders the AV Collections PWA icons (public/icons/av-*.png) from
 * scripts/assets/av-icon-source.png (the gold AV Collections logo).
 * Run after replacing the source: `node scripts/generate-av-icons.mjs`
 *
 * "any" icons are plain resizes. The maskable icon shrinks the logo to 72%
 * on the logo's own cream background so the ring survives the circular /
 * rounded-square crop that Android applies.
 */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const iconsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");
const source = await readFile(join(iconsDir, "..", "..", "scripts", "assets", "av-icon-source.png"));
const CREAM = { r: 253, g: 248, b: 238, alpha: 1 };

const plain = [
  { file: "av-192.png", size: 192 },
  { file: "av-512.png", size: 512 },
  { file: "av-apple-touch-icon.png", size: 180 },
];
for (const { file, size } of plain) {
  await writeFile(join(iconsDir, file), await sharp(source).resize(size, size).png().toBuffer());
  console.log(`✔ ${file}`);
}

const inner = Math.round(512 * 0.72);
const logo = await sharp(source).resize(inner, inner).png().toBuffer();
await writeFile(
  join(iconsDir, "av-maskable-512.png"),
  await sharp({ create: { width: 512, height: 512, channels: 4, background: CREAM } })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toBuffer(),
);
console.log("✔ av-maskable-512.png");
