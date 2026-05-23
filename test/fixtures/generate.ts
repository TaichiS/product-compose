import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const FIXTURE_DIR = "test/fixtures";

async function main() {
  // 400x400 mini frame: black outer with 200x200 transparent hole in center
  await mkdir(join(FIXTURE_DIR, "frames/mini"), { recursive: true });
  const frameOuter = await sharp({
    create: { width: 400, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 1 } },
  }).png().toBuffer();
  const hole = await sharp({
    create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).png().toBuffer();
  const frame = await sharp(frameOuter)
    .composite([{ input: hole, top: 100, left: 100 }])
    .png()
    .toBuffer();
  await writeFile(join(FIXTURE_DIR, "frames/mini/frame.png"), frame);
  await writeFile(
    join(FIXTURE_DIR, "frames/mini/layout.json"),
    JSON.stringify(
      {
        canvas: { width: 400, height: 400 },
        frame: "frame.png",
        slots: {
          product: { x: 100, y: 100, w: 200, h: 200, fit: "contain" },
          subtitle: {
            x: 20, y: 350, w: 360, font: "NotoSansTC-Bold",
            size: 28, color: "#FFFFFF", align: "left", autoFit: true,
          },
        },
      },
      null,
      2
    )
  );

  // Clean white-bg product: 200x200 white with 100x100 red square
  const productBase = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 255, g: 255, b: 255 } },
  }).jpeg().toBuffer();
  const redSquare = await sharp({
    create: { width: 100, height: 100, channels: 3, background: { r: 200, g: 30, b: 30 } },
  }).jpeg().toBuffer();
  const product = await sharp(productBase)
    .composite([{ input: redSquare, top: 50, left: 50 }])
    .jpeg()
    .toBuffer();
  await writeFile(join(FIXTURE_DIR, "products/red-square.jpg"), product);

  // Pre-de-backgrounded transparent product (PNG with alpha)
  const transparentProduct = await sharp({
    create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: redSquare, top: 50, left: 50 }])
    .png()
    .toBuffer();
  await writeFile(join(FIXTURE_DIR, "products/red-square-transparent.png"), transparentProduct);

  // Sticker: 50x50 yellow square
  const sticker = await sharp({
    create: { width: 50, height: 50, channels: 4, background: { r: 255, g: 200, b: 0, alpha: 1 } },
  }).png().toBuffer();
  await writeFile(join(FIXTURE_DIR, "stickers/test-sticker.png"), sticker);

  console.log("fixtures generated.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
