import { describe, it, expect } from "vitest";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeSidecar, sidecarPathFor } from "../src/sidecar.js";

describe("sidecarPathFor", () => {
  it("swaps .png to .json", () => {
    expect(sidecarPathFor("/out/foo.png")).toBe("/out/foo.json");
  });
  it("swaps .jpg to .json", () => {
    expect(sidecarPathFor("/out/foo.jpg")).toBe("/out/foo.json");
  });
  it("appends .json when no recognized extension", () => {
    expect(sidecarPathFor("/out/foo.tiff")).toBe("/out/foo.tiff.json");
  });
});

describe("writeSidecar", () => {
  it("writes a valid JSON file with cli_args + resolved_paths", async () => {
    const dir = await mkdtemp(join(tmpdir(), "sidecar-test-"));
    const outputPath = join(dir, "out.png");
    await writeFile(outputPath, Buffer.alloc(0)); // pretend output exists
    await writeSidecar({
      outputPath,
      cliArgs: { frame: "M18-leadway", product: "./p.jpg", output: outputPath, skipBg: false, size: 1600 },
      resolvedPaths: {
        frame_png: "frames/M18-leadway/frame.png",
        layout_json: "frames/M18-leadway/layout.json",
      },
      warnings: [],
    });
    const raw = await readFile(join(dir, "out.json"), "utf8");
    const json = JSON.parse(raw);
    expect(json.version).toBe(1);
    expect(json.cli_args.frame).toBe("M18-leadway");
    expect(json.resolved_paths.frame_png).toBe("frames/M18-leadway/frame.png");
    expect(typeof json.timestamp).toBe("string");
  });
});
