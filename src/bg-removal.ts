import { removeBackground } from "@imgly/background-removal-node";

/** Detect MIME type from buffer magic bytes. */
function detectMime(buf: Buffer): string {
  if (buf[0] === 0xff && buf[1] === 0xd8) return "image/jpeg";
  if (buf[0] === 0x89 && buf[1] === 0x50) return "image/png";
  if (buf[0] === 0x52 && buf[1] === 0x49) return "image/webp";
  return "application/octet-stream";
}

export async function removeBackgroundIfNeeded(input: Buffer, skip: boolean): Promise<Buffer> {
  if (skip) return input;

  if (!process.env.IMGLY_MODEL_CACHED) {
    process.stderr.write("Downloading background removal model (first run, ~80MB)…\n");
    process.env.IMGLY_MODEL_CACHED = "1";
  }

  // @imgly's imageDecode reads blob.type for MIME detection;
  // wrap Buffer as Blob with correct MIME so it hits the right decode branch.
  const mime = detectMime(input);
  const inputBlob = new Blob([new Uint8Array(input)], { type: mime });

  const resultBlob = await removeBackground(inputBlob);
  return Buffer.from(await resultBlob.arrayBuffer());
}
