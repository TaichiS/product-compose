import TextToSVG from "text-to-svg";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import type { TextSlot } from "./layout-loader.js";

export const FONT_DIR = resolve("fonts");

const fontCache = new Map<string, TextToSVG>();

function loadFont(name: string): TextToSVG {
  if (fontCache.has(name)) return fontCache.get(name)!;
  const ttfPath = join(FONT_DIR, `${name}.ttf`);
  const otfPath = join(FONT_DIR, `${name}.otf`);
  const path = existsSync(ttfPath) ? ttfPath : existsSync(otfPath) ? otfPath : null;
  if (!path) {
    throw new Error(`font '${name}' not found in ${FONT_DIR} (tried .ttf, .otf)`);
  }
  const t2s = TextToSVG.loadSync(path);
  fontCache.set(name, t2s);
  return t2s;
}

export async function renderText(text: string, slot: TextSlot): Promise<Buffer> {
  const font = loadFont(slot.font);
  const minSize = slot.minSize ?? slot.size * 0.5;

  let size = slot.size;
  let metrics = font.getMetrics(text, { fontSize: size });

  if (slot.autoFit) {
    while (metrics.width > slot.w && size > minSize) {
      size -= 1;
      metrics = font.getMetrics(text, { fontSize: size });
    }
  }

  let renderedText = text;
  let truncated = false;
  if (metrics.width > slot.w) {
    // Still too long after autoFit -> truncate with …
    while (renderedText.length > 1) {
      renderedText = renderedText.slice(0, -1);
      metrics = font.getMetrics(renderedText + "…", { fontSize: size });
      if (metrics.width <= slot.w) {
        renderedText = renderedText + "…";
        truncated = true;
        break;
      }
    }
    if (truncated) {
      process.stderr.write(`warning: subtitle truncated to "${renderedText}"\n`);
    }
  }

  const svg = font.getSVG(renderedText, {
    fontSize: size,
    anchor: "left top",
    attributes: { fill: slot.color },
  });

  // Wrap in a viewport sized to text for stable raster
  const width = Math.max(1, Math.ceil(metrics.width));
  const height = Math.max(1, Math.ceil(metrics.height));

  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${svg.replace(/<svg[^>]*>|<\/svg>/g, "")}</svg>`;

  return sharp(Buffer.from(wrapped)).png().toBuffer();
}
