#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.10"
# dependencies = [
#   "rembg[cpu]>=2.0",
#   "pillow>=10.0",
# ]
# ///
"""
Preprocess a product photo for product-compose CLI:
  1. Background removal (via rembg / U²-Net or similar ONNX model)
  2. Tight crop to non-transparent pixel bounds (with configurable padding)

Output is a transparent PNG ready to feed into product-compose with --skip-bg.

Usage:
  uv run scripts/preprocess.py <input> <output> [--padding N]

Example:
  uv run scripts/preprocess.py samples/M18_JS2000-0--Hero_1.webp /tmp/tight.png --padding 8
"""

import argparse
import io
import sys
from pathlib import Path

from rembg import remove
from PIL import Image


def preprocess(input_path: Path, output_path: Path, padding: int = 10) -> None:
    src_bytes = input_path.read_bytes()
    removed = remove(src_bytes)
    img = Image.open(io.BytesIO(removed)).convert("RGBA")

    bbox = img.getbbox()
    if bbox is None:
        print(f"warning: '{input_path}' is fully transparent after bg removal", file=sys.stderr)
        img.save(output_path)
        return

    left, top, right, bottom = bbox
    left = max(0, left - padding)
    top = max(0, top - padding)
    right = min(img.width, right + padding)
    bottom = min(img.height, bottom + padding)

    cropped = img.crop((left, top, right, bottom))
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cropped.save(output_path)
    print(f"OK: {output_path} ({cropped.width}x{cropped.height}, "
          f"trimmed from {img.width}x{img.height})")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="input photo (jpg/png/webp)")
    parser.add_argument("output", type=Path, help="output PNG (transparent, tight-cropped)")
    parser.add_argument("--padding", type=int, default=10,
                        help="pixels of transparent padding around content (default 10)")
    args = parser.parse_args()

    if not args.input.exists():
        print(f"error: input not found: {args.input}", file=sys.stderr)
        return 1

    preprocess(args.input, args.output, args.padding)
    return 0


if __name__ == "__main__":
    sys.exit(main())
