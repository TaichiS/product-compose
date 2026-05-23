import { describe, it, expect } from "vitest";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseLayout, loadFrame } from "../src/layout-loader.js";

describe("parseLayout (schema validation)", () => {
  it("accepts a minimal valid layout", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 100, y: 200, w: 1400, h: 1200 },
      },
    };
    const result = parseLayout(json);
    expect(result.canvas.width).toBe(1600);
    expect(result.slots.product.fit).toBe("contain"); // default
    expect(result.slots.product.anchor).toBe("center"); // default
  });

  it("rejects missing required field", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 100, y: 200, w: 1400 }, // missing h
      },
    };
    expect(() => parseLayout(json)).toThrow(/h/);
  });

  it("rejects slot exceeding canvas", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 500, y: 0, w: 1200, h: 100 }, // 500+1200=1700 > 1600
      },
    };
    expect(() => parseLayout(json)).toThrow(/exceeds canvas/);
  });

  it("rejects negative coords", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: -10, y: 0, w: 100, h: 100 },
      },
    };
    expect(() => parseLayout(json)).toThrow();
  });

  it("accepts subtitle with autoFit default", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 0, y: 0, w: 100, h: 100 },
        subtitle: {
          x: 100, y: 100, w: 500,
          font: "NotoSansTC-Bold",
          size: 56,
          color: "#222",
        },
      },
    };
    const result = parseLayout(json);
    expect(result.slots.subtitle?.autoFit).toBe(true);
    expect(result.slots.subtitle?.align).toBe("left");
  });
});

describe("loadFrame (file IO)", () => {
  async function makeFrameDir(layoutJson: object, framePng = Buffer.alloc(100)): Promise<string> {
    const base = await mkdtemp(join(tmpdir(), "layout-test-"));
    const dir = join(base, "test-frame");
    await mkdir(dir);
    await writeFile(join(dir, "layout.json"), JSON.stringify(layoutJson));
    await writeFile(join(dir, "frame.png"), framePng);
    return base;
  }

  it("loads layout and frame buffer", async () => {
    const base = await makeFrameDir({
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: { product: { x: 0, y: 0, w: 100, h: 100 } },
    });
    const result = await loadFrame("test-frame", base);
    expect(result.layout.canvas.width).toBe(1600);
    expect(result.frameBuffer.length).toBe(100);
  });

  it("reports missing layout.json with clear message", async () => {
    const base = await mkdtemp(join(tmpdir(), "layout-test-"));
    await mkdir(join(base, "ghost-frame"));
    await expect(loadFrame("ghost-frame", base)).rejects.toThrow(/layout\.json/);
  });

  it("reports invalid JSON syntax", async () => {
    const base = await mkdtemp(join(tmpdir(), "layout-test-"));
    const dir = join(base, "bad-json");
    await mkdir(dir);
    await writeFile(join(dir, "layout.json"), "{ not valid }");
    await writeFile(join(dir, "frame.png"), Buffer.alloc(0));
    await expect(loadFrame("bad-json", base)).rejects.toThrow(/invalid JSON/i);
  });
});
