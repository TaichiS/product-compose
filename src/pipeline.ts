import { readFile, access } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { loadFrame } from "./layout-loader.js";
import { removeBackgroundIfNeeded } from "./bg-removal.js";
import { renderText } from "./text-renderer.js";
import { fitImageToSlot, compose } from "./compositor.js";
import { writeSidecar } from "./sidecar.js";
import type { RenderJob, CompositeLayer } from "./types.js";

export type PipelineOpts = {
  framesRoot?: string;
  stickersRoot?: string;
};

function resolveSticker(spec: string, stickersRoot: string): string {
  if (spec.includes("/") || spec.endsWith(".png")) return spec;
  return join(stickersRoot, `${spec}.png`);
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function runPipeline(job: RenderJob, opts: PipelineOpts = {}): Promise<void> {
  const framesRoot = opts.framesRoot ?? "frames";
  const stickersRoot = opts.stickersRoot ?? "stickers";

  // 1. Load layout + frame
  const { layout, frameBuffer } = await loadFrame(job.frame, framesRoot);

  // 2. Validate CLI inputs match layout slots
  if (job.stickerSpec && !layout.slots.sticker) {
    throw new Error(`CLI gave --sticker but layout '${job.frame}' has no sticker slot`);
  }
  if (job.titleBarPath && !layout.slots.title_bar) {
    throw new Error(`CLI gave --title-bar but layout '${job.frame}' has no title_bar slot`);
  }
  if (job.subtitle && !layout.slots.subtitle) {
    throw new Error(`CLI gave --subtitle but layout '${job.frame}' has no subtitle slot`);
  }

  // 3. Overwrite check
  if (!job.overwrite && (await fileExists(job.outputPath))) {
    throw new Error(`output already exists and --no-overwrite was set: ${job.outputPath}`);
  }

  // 4. Background removal
  const productRaw = await readFile(job.productPath);
  const productPng = await removeBackgroundIfNeeded(productRaw, job.skipBg);

  // 5. Build layers (z-order: product → title_bar → sticker → subtitle)
  const layers: CompositeLayer[] = [];
  const resolvedPaths: Record<string, string> = {
    frame_png: join(framesRoot, job.frame, layout.frame),
    layout_json: join(framesRoot, job.frame, "layout.json"),
  };

  layers.push({
    buffer: await fitImageToSlot(productPng, layout.slots.product),
    x: layout.slots.product.x,
    y: layout.slots.product.y,
  });

  if (job.titleBarPath && layout.slots.title_bar) {
    const buf = await readFile(job.titleBarPath);
    layers.push({
      buffer: await fitImageToSlot(buf, layout.slots.title_bar),
      x: layout.slots.title_bar.x,
      y: layout.slots.title_bar.y,
    });
    resolvedPaths.title_bar = job.titleBarPath;
  }

  if (job.stickerSpec && layout.slots.sticker) {
    const stickerPath = resolveSticker(job.stickerSpec, stickersRoot);
    const buf = await readFile(stickerPath);
    layers.push({
      buffer: await fitImageToSlot(buf, layout.slots.sticker),
      x: layout.slots.sticker.x,
      y: layout.slots.sticker.y,
    });
    resolvedPaths.sticker = stickerPath;
  }

  if (job.subtitle && layout.slots.subtitle) {
    const buf = await renderText(job.subtitle, layout.slots.subtitle);
    layers.push({
      buffer: buf,
      x: layout.slots.subtitle.x,
      y: layout.slots.subtitle.y,
    });
  }

  // 6. Compose & write
  let final = await compose(frameBuffer, layers);

  // Apply --size override (1:1 square enforced)
  if (job.size && job.size !== layout.canvas.width) {
    final = await sharp(final).resize(job.size, job.size, { fit: "fill" }).png().toBuffer();
  }

  await writeOutput(final, job.outputPath);

  // 7. Sidecar
  if (job.writeSidecar) {
    try {
      await writeSidecar({
        outputPath: job.outputPath,
        cliArgs: {
          frame: job.frame,
          product: job.productPath,
          title_bar: job.titleBarPath,
          sticker: job.stickerSpec,
          subtitle: job.subtitle,
          output: job.outputPath,
          skip_bg: job.skipBg,
          size: job.size,
        },
        resolvedPaths,
        warnings: [],
      });
    } catch (e) {
      process.stderr.write(`warning: sidecar write failed: ${(e as Error).message}\n`);
    }
  }
}

async function writeOutput(buffer: Buffer, outputPath: string): Promise<void> {
  const isJpeg = /\.jpe?g$/i.test(outputPath);
  const img = sharp(buffer);
  const out = isJpeg ? img.jpeg({ quality: 92 }) : img.png();
  await out.toFile(outputPath);
}
