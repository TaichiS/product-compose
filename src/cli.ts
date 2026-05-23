#!/usr/bin/env node
import { Command, InvalidArgumentError } from "commander";
import { runPipeline } from "./pipeline.js";
import type { RenderJob } from "./types.js";

export function parseArgsToJob(argv: string[]): RenderJob {
  const program = new Command();
  program
    .name("product-compose")
    .exitOverride() // throw instead of process.exit (so tests can catch)
    .configureOutput({ writeErr: () => {}, writeOut: () => {} })
    .requiredOption("--frame <name>", "frame template name")
    .requiredOption("--product <path>", "product photo path")
    .option("--title-bar <path>", "pre-rendered title bar PNG")
    .option("--sticker <spec>", "sticker name or path")
    .option("--subtitle <text>", "Chinese subtitle text")
    .requiredOption("--output <path>", "output file path")
    .option("--skip-bg", "skip background removal")
    .option("--no-sidecar", "do not write sidecar JSON")
    .option("--no-overwrite", "do not overwrite existing output")
    .option("--size <px>", "override output size (1:1)", (v) => {
      const n = parseInt(v, 10);
      if (isNaN(n) || n <= 0) throw new InvalidArgumentError("--size must be positive int");
      return n;
    });

  program.parse(argv);
  const o = program.opts();

  return {
    frame: o.frame,
    productPath: o.product,
    titleBarPath: o.titleBar,
    stickerSpec: o.sticker,
    subtitle: o.subtitle,
    outputPath: o.output,
    skipBg: !!o.skipBg,
    writeSidecar: o.sidecar !== false, // --no-sidecar inverts
    overwrite: o.overwrite !== false,
    size: o.size,
  };
}

function exitCodeFor(err: Error): number {
  const m = err.message;
  if (/layout\.json|invalid JSON|exceeds canvas|missing required field/i.test(m)) return 2;
  if (/font/i.test(m)) return 4;
  if (/exists.*--no-overwrite/i.test(m)) return 6;
  if (/--sticker|--title-bar|--subtitle/i.test(m)) return 5;
  if (/background removal|model/i.test(m)) return 3;
  if (/cannot read|ENOENT/i.test(m)) return 1;
  return 1;
}

export async function main(argv: string[]): Promise<number> {
  let job: RenderJob;
  try {
    job = parseArgsToJob(argv);
  } catch (e) {
    const err = e as Error;
    process.stderr.write(`${err.message}\n`);
    return 1;
  }
  try {
    await runPipeline(job);
    process.stdout.write(`OK: ${job.outputPath}\n`);
    return 0;
  } catch (e) {
    const err = e as Error;
    process.stderr.write(`error: ${err.message}\n`);
    return exitCodeFor(err);
  }
}

// Run only when invoked directly
const invokedDirectly = process.argv[1]?.endsWith("cli.js") || process.argv[1]?.endsWith("cli.ts");
if (invokedDirectly) {
  main(process.argv).then((code) => process.exit(code));
}
