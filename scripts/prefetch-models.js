import { removeBackground } from "@imgly/background-removal-node";
import sharp from "sharp";

console.log("Prefetching @imgly background removal model…");
const dummy = await sharp({
  create: { width: 10, height: 10, channels: 3, background: { r: 255, g: 255, b: 255 } },
}).jpeg().toBuffer();
await removeBackground(new Blob([dummy], { type: "image/jpeg" }));
console.log("Done. Model cached.");
