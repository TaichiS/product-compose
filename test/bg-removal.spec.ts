import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { removeBackgroundIfNeeded } from "../src/bg-removal.js";

describe("removeBackgroundIfNeeded", () => {
  it("returns buffer unchanged when skip=true", async () => {
    const png = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    }).png().toBuffer();
    const result = await removeBackgroundIfNeeded(png, true);
    expect(result.equals(png)).toBe(true);
  });

  it("runs bg removal when skip=false (slow, downloads model first time)", async () => {
    const jpg = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 255, b: 255 } },
    }).jpeg().toBuffer();
    const result = await removeBackgroundIfNeeded(jpg, false);
    const meta = await sharp(result).metadata();
    expect(meta.channels).toBe(4); // alpha channel present
  }, 120000); // 2min timeout for first-time model download
});
