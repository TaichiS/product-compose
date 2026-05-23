import { describe, it, expect, beforeAll } from "vitest";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { runPipeline } from "../../src/pipeline.js";

const GOLDEN_DIR = "test/golden";
const UPDATE = process.env.UPDATE_GOLDEN === "1";
const FRAMES_ROOT = "test/fixtures/frames";
const STICKERS_ROOT = "test/fixtures/stickers";
const THRESHOLD = 0.01; // 1% pixel diff tolerated

type Case = { name: string; job: Parameters<typeof runPipeline>[0] };

const cases: Case[] = [
  {
    name: "basic",
    job: {
      frame: "mini",
      productPath: "test/fixtures/products/red-square-transparent.png",
      outputPath: "", // filled per test
      skipBg: true,
      overwrite: true,
      writeSidecar: false,
    },
  },
  {
    name: "with-subtitle",
    job: {
      frame: "mini",
      productPath: "test/fixtures/products/red-square-transparent.png",
      subtitle: "視覺測試",
      outputPath: "",
      skipBg: true,
      overwrite: true,
      writeSidecar: false,
    },
  },
];

describe("visual regression", () => {
  let tmpOut: string;
  beforeAll(async () => {
    tmpOut = await mkdtemp(join(tmpdir(), "visual-"));
    if (!existsSync(GOLDEN_DIR)) await mkdir(GOLDEN_DIR, { recursive: true });
  });

  for (const c of cases) {
    it(`${c.name} matches golden`, async () => {
      const outPath = join(tmpOut, `${c.name}.png`);
      await runPipeline(
        { ...c.job, outputPath: outPath },
        { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT },
      );
      const actual = await readFile(outPath);

      const goldenPath = join(GOLDEN_DIR, `${c.name}.png`);

      if (UPDATE || !existsSync(goldenPath)) {
        await writeFile(goldenPath, actual);
        console.log(`Updated golden: ${goldenPath}`);
        return;
      }

      const expected = await readFile(goldenPath);
      const a = PNG.sync.read(actual);
      const b = PNG.sync.read(expected);
      expect(a.width).toBe(b.width);
      expect(a.height).toBe(b.height);
      const diff = new PNG({ width: a.width, height: a.height });
      const diffPixels = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
      const ratio = diffPixels / (a.width * a.height);
      expect(ratio).toBeLessThan(THRESHOLD);
    });
  }
});
