import { z } from "zod";

const ImageSlotSchema = z.object({
  x: z.number().min(0),
  y: z.number().min(0),
  w: z.number().positive(),
  h: z.number().positive(),
  fit: z.enum(["contain", "cover", "fill"]).default("contain"),
  anchor: z.enum(["top-left", "center", "bottom-center"]).default("center"),
});

const TextSlotSchema = z.object({
  x: z.number().min(0),
  y: z.number().min(0),
  w: z.number().positive(),
  h: z.number().positive().optional(),
  font: z.string(),
  size: z.number().positive(),
  color: z.string(),
  align: z.enum(["left", "center", "right"]).default("left"),
  weight: z.number().default(700),
  autoFit: z.boolean().default(true),
  minSize: z.number().positive().optional(),
});

const LayoutSchema = z.object({
  canvas: z.object({
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  frame: z.string(),
  slots: z.object({
    product: ImageSlotSchema,
    title_bar: ImageSlotSchema.optional(),
    sticker: ImageSlotSchema.optional(),
    subtitle: TextSlotSchema.optional(),
  }),
});

export type Layout = z.infer<typeof LayoutSchema>;
export type ImageSlot = z.infer<typeof ImageSlotSchema>;
export type TextSlot = z.infer<typeof TextSlotSchema>;

export function parseLayout(input: unknown): Layout {
  const parsed = LayoutSchema.parse(input);
  // Semantic validation: slots must fit within canvas
  const { canvas, slots } = parsed;
  const imageSlots: Array<[string, ImageSlot]> = [
    ["product", slots.product],
    ...(slots.title_bar ? [["title_bar", slots.title_bar] as [string, ImageSlot]] : []),
    ...(slots.sticker ? [["sticker", slots.sticker] as [string, ImageSlot]] : []),
  ];
  for (const [name, s] of imageSlots) {
    if (s.x + s.w > canvas.width || s.y + s.h > canvas.height) {
      throw new Error(
        `slot '${name}' exceeds canvas (x+w=${s.x + s.w}, y+h=${s.y + s.h}, canvas=${canvas.width}x${canvas.height})`
      );
    }
  }
  if (slots.subtitle) {
    const s = slots.subtitle;
    if (s.x + s.w > canvas.width) {
      throw new Error(
        `slot 'subtitle' exceeds canvas (x+w=${s.x + s.w} > canvas.width=${canvas.width})`
      );
    }
  }
  return parsed;
}

import { readFile } from "node:fs/promises";
import { join } from "node:path";

export type LoadedFrame = {
  layout: Layout;
  frameBuffer: Buffer;
};

export async function loadFrame(name: string, framesRoot = "frames"): Promise<LoadedFrame> {
  const dir = join(framesRoot, name);
  const layoutPath = join(dir, "layout.json");

  let raw: string;
  try {
    raw = await readFile(layoutPath, "utf8");
  } catch (e) {
    throw new Error(`cannot read layout.json at ${layoutPath}: ${(e as Error).message}`);
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (e) {
    throw new Error(`invalid JSON in ${layoutPath}: ${(e as Error).message}`);
  }

  const layout = parseLayout(json);
  const framePath = join(dir, layout.frame);
  const frameBuffer = await readFile(framePath);
  return { layout, frameBuffer };
}
