import { describe, it, expect, beforeAll } from "vitest";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import sharp from "sharp";
import { runPipeline } from "../src/pipeline.js";

const FRAMES_ROOT = "test/fixtures/frames";
const STICKERS_ROOT = "test/fixtures/stickers";

describe("runPipeline (integration)", () => {
  let outDir: string;
  beforeAll(async () => {
    outDir = await mkdtemp(join(tmpdir(), "pipeline-test-"));
  });

  it("renders a minimal job (frame + transparent product + subtitle)", async () => {
    const outputPath = join(outDir, "minimal.png");
    await runPipeline(
      {
        frame: "mini",
        productPath: "test/fixtures/products/red-square-transparent.png",
        subtitle: "測試",
        outputPath,
        skipBg: true,
        overwrite: true,
        writeSidecar: true,
      },
      { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT }
    );
    expect(existsSync(outputPath)).toBe(true);
    const meta = await sharp(outputPath).metadata();
    expect(meta.width).toBe(400);
    expect(meta.height).toBe(400);
  });

  it("writes a sidecar JSON next to output", async () => {
    const outputPath = join(outDir, "with-sidecar.png");
    await runPipeline(
      {
        frame: "mini",
        productPath: "test/fixtures/products/red-square-transparent.png",
        outputPath,
        skipBg: true,
        overwrite: true,
        writeSidecar: true,
      },
      { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT }
    );
    const sidecarPath = outputPath.replace(/\.png$/, ".json");
    expect(existsSync(sidecarPath)).toBe(true);
    const j = JSON.parse(await readFile(sidecarPath, "utf8"));
    expect(j.cli_args.frame).toBe("mini");
  });

  it("does NOT write a sidecar when writeSidecar=false", async () => {
    const outputPath = join(outDir, "no-sidecar.png");
    await runPipeline(
      {
        frame: "mini",
        productPath: "test/fixtures/products/red-square-transparent.png",
        outputPath,
        skipBg: true,
        overwrite: true,
        writeSidecar: false,
      },
      { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT }
    );
    expect(existsSync(outputPath.replace(/\.png$/, ".json"))).toBe(false);
  });

  it("rejects unknown frame", async () => {
    await expect(
      runPipeline(
        {
          frame: "ghost",
          productPath: "test/fixtures/products/red-square-transparent.png",
          outputPath: join(outDir, "x.png"),
          skipBg: true,
          overwrite: true,
          writeSidecar: false,
        },
        { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT }
      )
    ).rejects.toThrow(/layout\.json/);
  });

  it("rejects sticker when layout has no sticker slot", async () => {
    await expect(
      runPipeline(
        {
          frame: "mini",
          productPath: "test/fixtures/products/red-square-transparent.png",
          stickerSpec: "test-sticker",
          outputPath: join(outDir, "x.png"),
          skipBg: true,
          overwrite: true,
          writeSidecar: false,
        },
        { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT }
      )
    ).rejects.toThrow(/sticker/i);
  });
});
