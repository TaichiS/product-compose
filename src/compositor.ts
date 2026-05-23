import sharp from "sharp";
import type { ImageSlot } from "./layout-loader.js";
import type { CompositeLayer } from "./types.js";

export async function fitImageToSlot(
  src: Buffer,
  slot: Pick<ImageSlot, "x" | "y" | "w" | "h" | "fit" | "anchor">
): Promise<Buffer> {
  const fit = slot.fit ?? "contain";
  const anchor = slot.anchor ?? "center";

  const sharpFit = fit === "fill" ? "fill" : fit; // sharp uses same names
  const position =
    anchor === "top-left"        ? "left top"
    : anchor === "bottom-center" ? "bottom"
    : "center";

  return sharp(src)
    .resize(slot.w, slot.h, {
      fit: sharpFit,
      position,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

export async function compose(base: Buffer, layers: CompositeLayer[]): Promise<Buffer> {
  if (layers.length === 0) {
    return sharp(base).png().toBuffer();
  }
  return sharp(base)
    .composite(layers.map((l) => ({ input: l.buffer, top: l.y, left: l.x })))
    .png()
    .toBuffer();
}
