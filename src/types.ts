export type RenderJob = {
  frame: string;
  productPath: string;
  titleBarPath?: string;
  stickerSpec?: string;       // 可能是 name 或 path
  subtitle?: string;
  outputPath: string;
  skipBg: boolean;
  overwrite: boolean;
  writeSidecar: boolean;
  size?: number;
};

export type CompositeLayer = {
  buffer: Buffer;
  x: number;
  y: number;
};
