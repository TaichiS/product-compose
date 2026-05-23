import { describe, it, expect } from "vitest";
import { parseArgsToJob } from "../src/cli.js";

describe("parseArgsToJob", () => {
  it("parses minimal required args", () => {
    const job = parseArgsToJob([
      "node", "cli",
      "--frame", "M18-leadway",
      "--product", "./p.jpg",
      "--output", "./out.png",
    ]);
    expect(job.frame).toBe("M18-leadway");
    expect(job.productPath).toBe("./p.jpg");
    expect(job.outputPath).toBe("./out.png");
    expect(job.skipBg).toBe(false);
    expect(job.writeSidecar).toBe(true);
    expect(job.overwrite).toBe(true);
  });

  it("parses all optional args", () => {
    const job = parseArgsToJob([
      "node", "cli",
      "--frame", "M18-leadway",
      "--product", "./p.jpg",
      "--output", "./out.png",
      "--title-bar", "./tb.png",
      "--sticker", "new-sale",
      "--subtitle", "中文",
      "--skip-bg",
      "--no-sidecar",
      "--no-overwrite",
      "--size", "1000",
    ]);
    expect(job.titleBarPath).toBe("./tb.png");
    expect(job.stickerSpec).toBe("new-sale");
    expect(job.subtitle).toBe("中文");
    expect(job.skipBg).toBe(true);
    expect(job.writeSidecar).toBe(false);
    expect(job.overwrite).toBe(false);
    expect(job.size).toBe(1000);
  });

  it("throws when required arg is missing", () => {
    expect(() =>
      parseArgsToJob([
        "node", "cli",
        "--frame", "x",
        "--product", "./p.jpg",
        // missing --output
      ])
    ).toThrow();
  });
});
