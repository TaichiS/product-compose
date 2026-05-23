import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { renderText, FONT_DIR } from "../src/text-renderer.js";

describe("renderText", () => {
  it("renders text into a transparent PNG buffer", async () => {
    const slot = {
      x: 0, y: 0, w: 800,
      font: "NotoSansTC-Bold",
      size: 56,
      color: "#222222",
      align: "left" as const,
      weight: 700,
      autoFit: false,
    };
    const buf = await renderText("測試文字", slot);
    const meta = await sharp(buf).metadata();
    expect(meta.format).toBe("png");
    expect(meta.channels).toBe(4); // has alpha
    expect(meta.width).toBeLessThanOrEqual(800);
  });

  it("autoFit shrinks size when text overflows", async () => {
    const longText = "這是一段非常非常非常非常非常長的文字測試";
    const slot = {
      x: 0, y: 0, w: 300,
      font: "NotoSansTC-Bold",
      size: 56,
      color: "#222222",
      align: "left" as const,
      weight: 700,
      autoFit: true,
    };
    const buf = await renderText(longText, slot);
    const meta = await sharp(buf).metadata();
    // autoFit 縮級後寬度應該不超過 slot.w (或最多等於)
    expect(meta.width).toBeLessThanOrEqual(300);
  });

  it("throws for missing font", async () => {
    const slot = {
      x: 0, y: 0, w: 100,
      font: "DoesNotExist",
      size: 56, color: "#000",
      align: "left" as const,
      weight: 700, autoFit: false,
    };
    await expect(renderText("X", slot)).rejects.toThrow(/font/i);
  });

  it("FONT_DIR points to fonts/", () => {
    expect(FONT_DIR.endsWith("fonts")).toBe(true);
  });
});
