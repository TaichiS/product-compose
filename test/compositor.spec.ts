import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { fitImageToSlot, compose } from "../src/compositor.js";

async function solidColor(w: number, h: number, color: { r: number; g: number; b: number; a: number }): Promise<Buffer> {
  return sharp({
    create: { width: w, height: h, channels: 4, background: { r: color.r, g: color.g, b: color.b, alpha: color.a / 255 } },
  }).png().toBuffer();
}

describe("fitImageToSlot", () => {
  it("resizes (contain) with transparent padding when aspect mismatches", async () => {
    const src = await solidColor(200, 100, { r: 255, g: 0, b: 0, a: 255 });
    const result = await fitImageToSlot(src, { x: 0, y: 0, w: 100, h: 100, fit: "contain", anchor: "center" });
    const meta = await sharp(result).metadata();
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(100);
    expect(meta.channels).toBe(4);
  });

  it("returns identical bytes for identical inputs (deterministic)", async () => {
    const src = await solidColor(200, 200, { r: 0, g: 255, b: 0, a: 255 });
    const slot = { x: 0, y: 0, w: 150, h: 150, fit: "contain" as const, anchor: "center" as const };
    const a = await fitImageToSlot(src, slot);
    const b = await fitImageToSlot(src, slot);
    expect(a.equals(b)).toBe(true);
  });
});

describe("compose", () => {
  it("composites a single layer over base", async () => {
    const base = await solidColor(200, 200, { r: 255, g: 255, b: 255, a: 255 });
    const layer = await solidColor(50, 50, { r: 255, g: 0, b: 0, a: 255 });
    const result = await compose(base, [{ buffer: layer, x: 10, y: 10 }]);
    const meta = await sharp(result).metadata();
    expect(meta.width).toBe(200);
    expect(meta.height).toBe(200);

    // Pixel at (20, 20) should be red
    const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const idx = (20 * 200 + 20) * 4;
    expect(data[idx]).toBe(255);     // R
    expect(data[idx + 1]).toBe(0);   // G
    expect(data[idx + 2]).toBe(0);   // B
  });

  it("respects layer order (later layers on top)", async () => {
    const base = await solidColor(100, 100, { r: 0, g: 0, b: 0, a: 255 });
    const red = await solidColor(50, 50, { r: 255, g: 0, b: 0, a: 255 });
    const green = await solidColor(50, 50, { r: 0, g: 255, b: 0, a: 255 });
    const result = await compose(base, [
      { buffer: red, x: 10, y: 10 },
      { buffer: green, x: 10, y: 10 }, // 蓋在紅色上
    ]);
    const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const idx = (30 * 100 + 30) * 4;
    expect(data[idx]).toBe(0);       // R = 0
    expect(data[idx + 1]).toBe(255); // G = 255
  });
});
