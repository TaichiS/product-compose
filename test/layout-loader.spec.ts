import { describe, it, expect } from "vitest";
import { parseLayout } from "../src/layout-loader.js";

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
