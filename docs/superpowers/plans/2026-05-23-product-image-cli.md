# 產品疊圖 CLI 實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 從零打造一個確定性的產品疊圖 CLI，給 AI agent 反覆迭代調整參數使用。

**Architecture:** Node.js + TypeScript 的 CLI 工具，採「圖框模板登錄制」（`frames/<name>/frame.png + layout.json`），透過 Sharp 合成 layers、@imgly 本地去背、text-to-svg 渲染文字。Pipeline 是純函式串接，每次出圖預設產 sidecar JSON 留底。

**Tech Stack:**
- Node.js 20+ / TypeScript 5.x
- Sharp 0.33+（影像合成）
- @imgly/background-removal-node 1.x（本地 ONNX 去背）
- text-to-svg 3.x（TTF → SVG path 確定性文字渲染）
- Zod 3.x（layout.json runtime 驗證）
- commander 12.x（CLI argv 解析）
- vitest 2.x + pixelmatch + pngjs（單元 / 整合 / 視覺迴歸測試）

**Spec reference:** `docs/superpowers/specs/2026-05-23-product-image-cli-design.md`

---

## File structure to be created

```
image_process/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── .gitignore
├── src/
│   ├── cli.ts                  # argv 解析、Task 9
│   ├── pipeline.ts             # 主流程編排、Task 8
│   ├── compositor.ts           # 純函數：layers → buffer、Task 4
│   ├── bg-removal.ts           # @imgly wrapper、Task 6
│   ├── text-renderer.ts        # text-to-svg wrapper、Task 5
│   ├── layout-loader.ts        # Zod schema + 載入、Task 2-3
│   ├── sidecar.ts              # JSON 寫入、Task 7
│   └── types.ts                # 型別、Task 1
├── frames/                     # 圖框模板資料（Task 11）
├── stickers/                   # 共用貼紙資料（Task 11）
├── fonts/
│   └── NotoSansTC-Bold.ttf     # 打包字型（Task 5）
└── test/
    ├── fixtures/               # 測試素材（Task 10）
    ├── golden/                 # 視覺迴歸 baseline（Task 10）
    └── *.spec.ts               # 各模組測試
```

---

## Task 0: 專案 bootstrap

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `.gitignore`
- Create: `src/index.ts`（暫時的 placeholder，讓 build 通過）

- [ ] **Step 0.1: 初始化 git**

```bash
git init
git branch -M main
```

- [ ] **Step 0.2: 建 package.json**

```bash
npm init -y
```

接著編輯 `package.json` 改寫成：

```json
{
  "name": "product-compose",
  "version": "0.1.0",
  "type": "module",
  "bin": {
    "product-compose": "dist/cli.js"
  },
  "scripts": {
    "build": "tsc",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:update-golden": "UPDATE_GOLDEN=1 vitest run test/visual",
    "prefetch-models": "node scripts/prefetch-models.js"
  },
  "dependencies": {
    "sharp": "^0.33.5",
    "@imgly/background-removal-node": "^1.4.5",
    "text-to-svg": "^3.1.5",
    "zod": "^3.23.8",
    "commander": "^12.1.0"
  },
  "devDependencies": {
    "typescript": "^5.6.3",
    "@types/node": "^22.9.0",
    "@types/text-to-svg": "^3.1.4",
    "vitest": "^2.1.5",
    "pixelmatch": "^6.0.0",
    "pngjs": "^7.0.0",
    "@types/pngjs": "^6.0.5",
    "@types/pixelmatch": "^5.2.6"
  }
}
```

- [ ] **Step 0.3: 安裝依賴**

```bash
npm install
```

Expected: 安裝完成，無錯誤。`node_modules/` 出現。

- [ ] **Step 0.4: 建 tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "esModuleInterop": true,
    "strict": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": false,
    "sourceMap": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist", "test"]
}
```

> **重要**：所有 src 內的 import 必須帶 `.js` 副檔名（如 `import { foo } from "./util.js"`），這是 NodeNext 模式的硬性要求。後續 task 的程式碼範例已遵循。

- [ ] **Step 0.5: 建 vitest.config.ts**

```typescript
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.spec.ts"],
    globals: false,
    testTimeout: 30000,
  },
});
```

- [ ] **Step 0.6: 建 .gitignore**

```
node_modules/
dist/
*.log
.DS_Store
out/
*.tsbuildinfo
```

- [ ] **Step 0.7: 建 src/index.ts placeholder**

```typescript
export const VERSION = "0.1.0";
```

- [ ] **Step 0.8: 驗證 build 跟 test 跑得起來**

```bash
npx tsc --noEmit
npx vitest run --passWithNoTests
```

Expected: 兩個都 exit 0。

- [ ] **Step 0.9: Commit**

```bash
git add .
git commit -m "chore: bootstrap project (package.json, tsconfig, vitest)"
```

---

## Task 1: 定義 types.ts

`types.ts` 集中所有跨模組共用的型別。其餘模組各自定義局部型別。

**Files:**
- Create: `src/types.ts`

- [ ] **Step 1.1: 建 src/types.ts**

```typescript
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
```

- [ ] **Step 1.2: tsc check**

```bash
npx tsc --noEmit
```

Expected: PASS, no output.

- [ ] **Step 1.3: Commit**

```bash
git add src/types.ts
git commit -m "feat(types): define RenderJob and CompositeLayer"
```

---

## Task 2: Layout schema 與驗證

實作 Zod schema 對 `layout.json` 的驗證，輸出 schema 違規時的明確錯誤訊息。

**Files:**
- Create: `src/layout-loader.ts`
- Create: `test/layout-loader.spec.ts`

- [ ] **Step 2.1: 先寫失敗測試**

`test/layout-loader.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { parseLayout } from "../src/layout-loader.js";

describe("parseLayout (schema validation)", () => {
  it("accepts a minimal valid layout", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 100, y: 200, w: 1400, h: 1200 },
      },
    };
    const result = parseLayout(json);
    expect(result.canvas.width).toBe(1600);
    expect(result.slots.product.fit).toBe("contain"); // default
    expect(result.slots.product.anchor).toBe("center"); // default
  });

  it("rejects missing required field", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 100, y: 200, w: 1400 }, // missing h
      },
    };
    expect(() => parseLayout(json)).toThrow(/h/);
  });

  it("rejects slot exceeding canvas", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 500, y: 0, w: 1200, h: 100 }, // 500+1200=1700 > 1600
      },
    };
    expect(() => parseLayout(json)).toThrow(/exceeds canvas/);
  });

  it("rejects negative coords", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: -10, y: 0, w: 100, h: 100 },
      },
    };
    expect(() => parseLayout(json)).toThrow();
  });

  it("accepts subtitle with autoFit default", () => {
    const json = {
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: {
        product: { x: 0, y: 0, w: 100, h: 100 },
        subtitle: {
          x: 100, y: 100, w: 500,
          font: "NotoSansTC-Bold",
          size: 56,
          color: "#222",
        },
      },
    };
    const result = parseLayout(json);
    expect(result.slots.subtitle?.autoFit).toBe(true);
    expect(result.slots.subtitle?.align).toBe("left");
  });
});
```

- [ ] **Step 2.2: 跑測試確認 fail**

```bash
npx vitest run test/layout-loader.spec.ts
```

Expected: FAIL, "Cannot find module ../src/layout-loader.js".

- [ ] **Step 2.3: 實作 src/layout-loader.ts**

```typescript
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
```

- [ ] **Step 2.4: 跑測試確認 pass**

```bash
npx vitest run test/layout-loader.spec.ts
```

Expected: PASS, 5/5 tests green.

- [ ] **Step 2.5: Commit**

```bash
git add src/layout-loader.ts test/layout-loader.spec.ts
git commit -m "feat(layout-loader): Zod schema + semantic validation"
```

---

## Task 3: Layout 檔案載入

從磁碟讀 `frames/<name>/layout.json` 與 `frame.png`，解析並驗證。

**Files:**
- Modify: `src/layout-loader.ts`（加入 `loadFrame` 函式）
- Modify: `test/layout-loader.spec.ts`（加入 file IO 測試）

- [ ] **Step 3.1: 加新失敗測試**

在 `test/layout-loader.spec.ts` 底部追加：

```typescript
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFrame } from "../src/layout-loader.js";

describe("loadFrame (file IO)", () => {
  async function makeFrameDir(layoutJson: object, framePng = Buffer.alloc(100)): Promise<string> {
    const base = await mkdtemp(join(tmpdir(), "layout-test-"));
    const dir = join(base, "test-frame");
    await mkdir(dir);
    await writeFile(join(dir, "layout.json"), JSON.stringify(layoutJson));
    await writeFile(join(dir, "frame.png"), framePng);
    return base;
  }

  it("loads layout and frame buffer", async () => {
    const base = await makeFrameDir({
      canvas: { width: 1600, height: 1600 },
      frame: "frame.png",
      slots: { product: { x: 0, y: 0, w: 100, h: 100 } },
    });
    const result = await loadFrame("test-frame", base);
    expect(result.layout.canvas.width).toBe(1600);
    expect(result.frameBuffer.length).toBe(100);
  });

  it("reports missing layout.json with clear message", async () => {
    const base = await mkdtemp(join(tmpdir(), "layout-test-"));
    await mkdir(join(base, "ghost-frame"));
    await expect(loadFrame("ghost-frame", base)).rejects.toThrow(/layout\.json/);
  });

  it("reports invalid JSON syntax", async () => {
    const base = await mkdtemp(join(tmpdir(), "layout-test-"));
    const dir = join(base, "bad-json");
    await mkdir(dir);
    await writeFile(join(dir, "layout.json"), "{ not valid }");
    await writeFile(join(dir, "frame.png"), Buffer.alloc(0));
    await expect(loadFrame("bad-json", base)).rejects.toThrow(/invalid JSON/i);
  });
});
```

- [ ] **Step 3.2: 跑測試確認 fail**

```bash
npx vitest run test/layout-loader.spec.ts
```

Expected: 3 new tests FAIL with "loadFrame is not exported".

- [ ] **Step 3.3: 實作 loadFrame**

附加到 `src/layout-loader.ts`：

```typescript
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
```

- [ ] **Step 3.4: 跑測試確認 pass**

```bash
npx vitest run test/layout-loader.spec.ts
```

Expected: PASS, 8/8.

- [ ] **Step 3.5: Commit**

```bash
git add src/layout-loader.ts test/layout-loader.spec.ts
git commit -m "feat(layout-loader): loadFrame reads layout.json + frame.png"
```

---

## Task 4: Compositor 純函數

接受一張底圖 + 多個 layers，回傳合成後的 buffer。**純函數**：相同輸入永遠相同輸出。

**Files:**
- Create: `src/compositor.ts`
- Create: `test/compositor.spec.ts`

- [ ] **Step 4.1: 寫失敗測試**

`test/compositor.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { fitImageToSlot, compose } from "../src/compositor.js";

async function solidColor(w: number, h: number, color: { r: number; g: number; b: number; a: number }): Promise<Buffer> {
  return sharp({
    create: { width: w, height: h, channels: 4, background: color },
  }).png().toBuffer();
}

describe("fitImageToSlot", () => {
  it("resizes (contain) with transparent padding when aspect mismatches", async () => {
    const src = await solidColor(200, 100, { r: 255, g: 0, b: 0, a: 255 });
    const result = await fitImageToSlot(src, { x: 0, y: 0, w: 100, h: 100, fit: "contain", anchor: "center" });
    const meta = await sharp(result).metadata();
    expect(meta.width).toBe(100);
    expect(meta.height).toBe(100);
    expect(meta.channels).toBe(4);
  });

  it("returns identical bytes for identical inputs (deterministic)", async () => {
    const src = await solidColor(200, 200, { r: 0, g: 255, b: 0, a: 255 });
    const slot = { x: 0, y: 0, w: 150, h: 150, fit: "contain" as const, anchor: "center" as const };
    const a = await fitImageToSlot(src, slot);
    const b = await fitImageToSlot(src, slot);
    expect(a.equals(b)).toBe(true);
  });
});

describe("compose", () => {
  it("composites a single layer over base", async () => {
    const base = await solidColor(200, 200, { r: 255, g: 255, b: 255, a: 255 });
    const layer = await solidColor(50, 50, { r: 255, g: 0, b: 0, a: 255 });
    const result = await compose(base, [{ buffer: layer, x: 10, y: 10 }]);
    const meta = await sharp(result).metadata();
    expect(meta.width).toBe(200);
    expect(meta.height).toBe(200);

    // Pixel at (20, 20) should be red
    const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const idx = (20 * 200 + 20) * 4;
    expect(data[idx]).toBe(255);     // R
    expect(data[idx + 1]).toBe(0);   // G
    expect(data[idx + 2]).toBe(0);   // B
  });

  it("respects layer order (later layers on top)", async () => {
    const base = await solidColor(100, 100, { r: 0, g: 0, b: 0, a: 255 });
    const red = await solidColor(50, 50, { r: 255, g: 0, b: 0, a: 255 });
    const green = await solidColor(50, 50, { r: 0, g: 255, b: 0, a: 255 });
    const result = await compose(base, [
      { buffer: red, x: 10, y: 10 },
      { buffer: green, x: 10, y: 10 }, // 蓋在紅色上
    ]);
    const { data } = await sharp(result).raw().toBuffer({ resolveWithObject: true });
    const idx = (30 * 100 + 30) * 4;
    expect(data[idx]).toBe(0);       // R = 0
    expect(data[idx + 1]).toBe(255); // G = 255
  });
});
```

- [ ] **Step 4.2: 跑測試確認 fail**

```bash
npx vitest run test/compositor.spec.ts
```

Expected: FAIL, "Cannot find module compositor.js".

- [ ] **Step 4.3: 實作 src/compositor.ts**

```typescript
import sharp from "sharp";
import type { ImageSlot } from "./layout-loader.js";
import type { CompositeLayer } from "./types.js";

export async function fitImageToSlot(
  src: Buffer,
  slot: Pick<ImageSlot, "w" | "h" | "fit" | "anchor">
): Promise<Buffer> {
  const fit = slot.fit ?? "contain";
  const anchor = slot.anchor ?? "center";

  const sharpFit = fit === "fill" ? "fill" : fit; // sharp uses same names
  const position =
    anchor === "top-left"      ? "left top"
    : anchor === "bottom-center" ? "bottom"
    : "center";

  return sharp(src)
    .resize(slot.w, slot.h, {
      fit: sharpFit,
      position,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();
}

export async function compose(base: Buffer, layers: CompositeLayer[]): Promise<Buffer> {
  if (layers.length === 0) {
    return sharp(base).png().toBuffer();
  }
  return sharp(base)
    .composite(layers.map((l) => ({ input: l.buffer, top: l.y, left: l.x })))
    .png()
    .toBuffer();
}
```

- [ ] **Step 4.4: 跑測試確認 pass**

```bash
npx vitest run test/compositor.spec.ts
```

Expected: PASS 4/4.

- [ ] **Step 4.5: Commit**

```bash
git add src/compositor.ts test/compositor.spec.ts
git commit -m "feat(compositor): fitImageToSlot + compose pure functions"
```

---

## Task 5: Text renderer

`text-to-svg` 把 TTF 字型轉成 SVG path，再透過 Sharp 光柵化為透明 PNG。實作 `autoFit` 縮級。

**Files:**
- Download: `fonts/NotoSansTC-Bold.ttf`
- Create: `src/text-renderer.ts`
- Create: `test/text-renderer.spec.ts`

- [ ] **Step 5.1: 下載字型**

```bash
mkdir -p fonts
curl -L -o fonts/NotoSansTC-Bold.ttf \
  https://github.com/notofonts/noto-cjk/raw/main/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Bold.otf
```

Expected: 檔案存在，~10MB。如果這個 URL 失效，換 Google Fonts 的對應檔。**警告**：副檔名雖然是 `.ttf` 但實際格式是 OTF；`text-to-svg` 支援兩者。

> 註：如果 user 想用其他字型，把 `fonts/` 底下對應檔放好，且檔名與後續 `layout.json` 內 `font` 欄位對應即可。

- [ ] **Step 5.2: 寫失敗測試**

`test/text-renderer.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { renderText, FONT_DIR } from "../src/text-renderer.js";

describe("renderText", () => {
  it("renders text into a transparent PNG buffer", async () => {
    const slot = {
      x: 0, y: 0, w: 800,
      font: "NotoSansTC-Bold",
      size: 56,
      color: "#222222",
      align: "left" as const,
      weight: 700,
      autoFit: false,
    };
    const buf = await renderText("測試文字", slot);
    const meta = await sharp(buf).metadata();
    expect(meta.format).toBe("png");
    expect(meta.channels).toBe(4); // has alpha
    expect(meta.width).toBeLessThanOrEqual(800);
  });

  it("autoFit shrinks size when text overflows", async () => {
    const longText = "這是一段非常非常非常非常非常長的文字測試";
    const slot = {
      x: 0, y: 0, w: 300,
      font: "NotoSansTC-Bold",
      size: 56,
      color: "#222222",
      align: "left" as const,
      weight: 700,
      autoFit: true,
    };
    const buf = await renderText(longText, slot);
    const meta = await sharp(buf).metadata();
    // autoFit 縮級後寬度應該不超過 slot.w (或最多等於)
    expect(meta.width).toBeLessThanOrEqual(300);
  });

  it("throws for missing font", async () => {
    const slot = {
      x: 0, y: 0, w: 100,
      font: "DoesNotExist",
      size: 56, color: "#000",
      align: "left" as const,
      weight: 700, autoFit: false,
    };
    await expect(renderText("X", slot)).rejects.toThrow(/font/i);
  });

  it("FONT_DIR points to fonts/", () => {
    expect(FONT_DIR.endsWith("fonts")).toBe(true);
  });
});
```

- [ ] **Step 5.3: 跑測試確認 fail**

```bash
npx vitest run test/text-renderer.spec.ts
```

Expected: FAIL, "Cannot find module text-renderer.js".

- [ ] **Step 5.4: 實作 src/text-renderer.ts**

```typescript
import TextToSVG from "text-to-svg";
import sharp from "sharp";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import type { TextSlot } from "./layout-loader.js";

export const FONT_DIR = resolve("fonts");

const fontCache = new Map<string, TextToSVG>();

function loadFont(name: string): TextToSVG {
  if (fontCache.has(name)) return fontCache.get(name)!;
  const ttfPath = join(FONT_DIR, `${name}.ttf`);
  const otfPath = join(FONT_DIR, `${name}.otf`);
  const path = existsSync(ttfPath) ? ttfPath : existsSync(otfPath) ? otfPath : null;
  if (!path) {
    throw new Error(`font '${name}' not found in ${FONT_DIR} (tried .ttf, .otf)`);
  }
  const t2s = TextToSVG.loadSync(path);
  fontCache.set(name, t2s);
  return t2s;
}

export async function renderText(text: string, slot: TextSlot): Promise<Buffer> {
  const font = loadFont(slot.font);
  const minSize = slot.minSize ?? slot.size * 0.5;

  let size = slot.size;
  let metrics = font.getMetrics(text, { fontSize: size });

  if (slot.autoFit) {
    while (metrics.width > slot.w && size > minSize) {
      size -= 2;
      metrics = font.getMetrics(text, { fontSize: size });
    }
  }

  let renderedText = text;
  let truncated = false;
  if (metrics.width > slot.w) {
    // Still too long after autoFit -> truncate with …
    while (renderedText.length > 1) {
      renderedText = renderedText.slice(0, -1);
      metrics = font.getMetrics(renderedText + "…", { fontSize: size });
      if (metrics.width <= slot.w) {
        renderedText = renderedText + "…";
        truncated = true;
        break;
      }
    }
    if (truncated) {
      process.stderr.write(`warning: subtitle truncated to "${renderedText}"\n`);
    }
  }

  const svg = font.getSVG(renderedText, {
    fontSize: size,
    anchor: "left top",
    attributes: { fill: slot.color },
  });

  // Wrap in a viewport sized to the slot for stable raster
  const width = Math.ceil(metrics.width);
  const height = Math.ceil(metrics.height);

  const wrapped = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${svg.replace(/<svg[^>]*>|<\/svg>/g, "")}</svg>`;

  return sharp(Buffer.from(wrapped)).png().toBuffer();
}
```

- [ ] **Step 5.5: 跑測試確認 pass**

```bash
npx vitest run test/text-renderer.spec.ts
```

Expected: PASS 4/4.

如果 autoFit 測試 fail，調 size 步進（從 -2 改成 -4 或 -1）—— 視 font 而定。

- [ ] **Step 5.6: Commit**

```bash
git add fonts/ src/text-renderer.ts test/text-renderer.spec.ts
git commit -m "feat(text-renderer): TTF -> SVG path -> PNG with autoFit"
```

---

## Task 6: Background removal wrapper

**Files:**
- Create: `src/bg-removal.ts`
- Create: `test/bg-removal.spec.ts`
- Create: `scripts/prefetch-models.js`

- [ ] **Step 6.1: 寫測試**（不測模型本身，只測 wrapper 合約）

`test/bg-removal.spec.ts`:

```typescript
import { describe, it, expect } from "vitest";
import sharp from "sharp";
import { removeBackgroundIfNeeded } from "../src/bg-removal.js";

describe("removeBackgroundIfNeeded", () => {
  it("returns buffer unchanged when skip=true", async () => {
    const png = await sharp({
      create: { width: 10, height: 10, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
    }).png().toBuffer();
    const result = await removeBackgroundIfNeeded(png, true);
    expect(result.equals(png)).toBe(true);
  });

  it("runs bg removal when skip=false (slow, downloads model first time)", async () => {
    const jpg = await sharp({
      create: { width: 100, height: 100, channels: 3, background: { r: 255, g: 255, b: 255 } },
    }).jpeg().toBuffer();
    const result = await removeBackgroundIfNeeded(jpg, false);
    const meta = await sharp(result).metadata();
    expect(meta.channels).toBe(4); // alpha channel present
  }, 90000); // 90s timeout for first-time model download
});
```

- [ ] **Step 6.2: 跑測試確認 fail**

```bash
npx vitest run test/bg-removal.spec.ts
```

Expected: FAIL, "Cannot find module bg-removal.js".

- [ ] **Step 6.3: 實作 src/bg-removal.ts**

```typescript
import { removeBackground } from "@imgly/background-removal-node";

export async function removeBackgroundIfNeeded(input: Buffer, skip: boolean): Promise<Buffer> {
  if (skip) return input;

  const isFirstRun = !process.env.IMGLY_MODEL_CACHED;
  if (isFirstRun) {
    process.stderr.write("Downloading background removal model (first run, ~80MB)…\n");
    process.env.IMGLY_MODEL_CACHED = "1";
  }

  // @imgly accepts Blob | Buffer | URL | ArrayBuffer; node returns Blob
  const blob = await removeBackground(input);
  return Buffer.from(await blob.arrayBuffer());
}
```

- [ ] **Step 6.4: 跑測試確認 pass（首次會慢）**

```bash
npx vitest run test/bg-removal.spec.ts
```

Expected: PASS 2/2. 第一次跑會下載模型，~30-60s。

- [ ] **Step 6.5: 建 prefetch script**

`scripts/prefetch-models.js`:

```javascript
import { removeBackground } from "@imgly/background-removal-node";
import sharp from "sharp";

console.log("Prefetching @imgly background removal model…");
const dummy = await sharp({
  create: { width: 10, height: 10, channels: 3, background: { r: 255, g: 255, b: 255 } },
}).jpeg().toBuffer();
await removeBackground(dummy);
console.log("Done. Model cached.");
```

- [ ] **Step 6.6: Commit**

```bash
git add src/bg-removal.ts test/bg-removal.spec.ts scripts/prefetch-models.js
git commit -m "feat(bg-removal): wrap @imgly + skip flag + prefetch script"
```

---

## Task 7: Sidecar JSON writer

**Files:**
- Create: `src/sidecar.ts`
- Create: `test/sidecar.spec.ts`

- [ ] **Step 7.1: 寫測試**

`test/sidecar.spec.ts`:

```typescript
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
```

- [ ] **Step 7.2: 跑測試確認 fail**

```bash
npx vitest run test/sidecar.spec.ts
```

Expected: FAIL.

- [ ] **Step 7.3: 實作 src/sidecar.ts**

```typescript
import { writeFile } from "node:fs/promises";

const TOOL_VERSION = "0.1.0";

const IMG_EXT = /\.(png|jpg|jpeg|webp)$/i;

export function sidecarPathFor(outputPath: string): string {
  if (IMG_EXT.test(outputPath)) {
    return outputPath.replace(IMG_EXT, ".json");
  }
  return `${outputPath}.json`;
}

export type SidecarInput = {
  outputPath: string;
  cliArgs: Record<string, unknown>;
  resolvedPaths: Record<string, string>;
  warnings: string[];
};

export async function writeSidecar(input: SidecarInput): Promise<void> {
  const path = sidecarPathFor(input.outputPath);
  const json = {
    version: 1,
    timestamp: new Date().toISOString(),
    tool_version: TOOL_VERSION,
    cli_args: input.cliArgs,
    resolved_paths: input.resolvedPaths,
    warnings: input.warnings,
  };
  await writeFile(path, JSON.stringify(json, null, 2), "utf8");
}
```

- [ ] **Step 7.4: 跑測試確認 pass**

```bash
npx vitest run test/sidecar.spec.ts
```

Expected: PASS 4/4.

- [ ] **Step 7.5: Commit**

```bash
git add src/sidecar.ts test/sidecar.spec.ts
git commit -m "feat(sidecar): write JSON sidecar next to output"
```

---

## Task 8: Pipeline 編排

把 layout-loader、bg-removal、text-renderer、compositor、sidecar 串成一條流程。

**Files:**
- Create: `src/pipeline.ts`
- Create: `test/pipeline.spec.ts`
- Create: `test/fixtures/`（mini test assets）

- [ ] **Step 8.1: 建 test fixtures**

```bash
mkdir -p test/fixtures/frames/mini test/fixtures/products test/fixtures/stickers
```

寫一個小 helper script 產生 fixtures（一次性，做完可以丟掉）。建 `test/fixtures/generate.ts`：

```typescript
import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

const FIXTURE_DIR = "test/fixtures";

async function main() {
  // 400x400 mini frame: white with 200x200 transparent hole in center
  await mkdir(join(FIXTURE_DIR, "frames/mini"), { recursive: true });
  const frameOuter = await sharp({
    create: { width: 400, height: 400, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 255 } },
  }).png().toBuffer();
  const hole = await sharp({
    create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  }).png().toBuffer();
  const frame = await sharp(frameOuter)
    .composite([{ input: hole, top: 100, left: 100 }])
    .png()
    .toBuffer();
  await writeFile(join(FIXTURE_DIR, "frames/mini/frame.png"), frame);
  await writeFile(
    join(FIXTURE_DIR, "frames/mini/layout.json"),
    JSON.stringify(
      {
        canvas: { width: 400, height: 400 },
        frame: "frame.png",
        slots: {
          product: { x: 100, y: 100, w: 200, h: 200, fit: "contain" },
          subtitle: {
            x: 20, y: 350, w: 360, font: "NotoSansTC-Bold",
            size: 28, color: "#000000", align: "left", autoFit: true,
          },
        },
      },
      null,
      2
    )
  );

  // Clean white-bg product: 200x200 white with a 100x100 red square
  const productBase = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 255, g: 255, b: 255 } },
  }).jpeg().toBuffer();
  const redSquare = await sharp({
    create: { width: 100, height: 100, channels: 3, background: { r: 200, g: 30, b: 30 } },
  }).jpeg().toBuffer();
  const product = await sharp(productBase)
    .composite([{ input: redSquare, top: 50, left: 50 }])
    .jpeg()
    .toBuffer();
  await writeFile(join(FIXTURE_DIR, "products/red-square.jpg"), product);

  // Pre-de-backgrounded transparent product
  const transparentProduct = await sharp({
    create: { width: 200, height: 200, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: redSquare, top: 50, left: 50 }])
    .png()
    .toBuffer();
  await writeFile(join(FIXTURE_DIR, "products/red-square-transparent.png"), transparentProduct);

  // Sticker: 50x50 yellow circle (just a yellow square for simplicity)
  const sticker = await sharp({
    create: { width: 50, height: 50, channels: 4, background: { r: 255, g: 200, b: 0, alpha: 255 } },
  }).png().toBuffer();
  await writeFile(join(FIXTURE_DIR, "stickers/test-sticker.png"), sticker);

  console.log("fixtures generated.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

跑它：

```bash
npx tsx test/fixtures/generate.ts
```

Expected: 印出 "fixtures generated." 並產生：
- test/fixtures/frames/mini/{frame.png, layout.json}
- test/fixtures/products/{red-square.jpg, red-square-transparent.png}
- test/fixtures/stickers/test-sticker.png

如果 `tsx` 沒裝，先 `npm i -D tsx` 再跑。

- [ ] **Step 8.2: 寫 pipeline 測試**

`test/pipeline.spec.ts`:

```typescript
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
```

- [ ] **Step 8.3: 跑測試確認 fail**

```bash
npx vitest run test/pipeline.spec.ts
```

Expected: FAIL, "Cannot find module pipeline.js".

- [ ] **Step 8.4: 實作 src/pipeline.ts**

```typescript
import { readFile, access } from "node:fs/promises";
import { join, isAbsolute } from "node:path";
import sharp from "sharp";
import { loadFrame, type Layout } from "./layout-loader.js";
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
  try { await access(path); return true; } catch { return false; }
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

  // Write to output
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
```

- [ ] **Step 8.5: 跑測試確認 pass**

```bash
npx vitest run test/pipeline.spec.ts
```

Expected: PASS 5/5.

- [ ] **Step 8.6: Commit**

```bash
git add src/pipeline.ts test/pipeline.spec.ts test/fixtures/
git commit -m "feat(pipeline): orchestrate layout → bg-removal → text → compose → sidecar"
```

---

## Task 9: CLI entry point

`commander` 處理 argv，轉成 `RenderJob` 交給 pipeline，依錯誤型別給對應 exit code。

**Files:**
- Create: `src/cli.ts`
- Create: `test/cli.spec.ts`

- [ ] **Step 9.1: 寫測試**

`test/cli.spec.ts`:

```typescript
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
```

- [ ] **Step 9.2: 跑測試確認 fail**

```bash
npx vitest run test/cli.spec.ts
```

Expected: FAIL.

- [ ] **Step 9.3: 實作 src/cli.ts**

```typescript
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
```

- [ ] **Step 9.4: 跑測試確認 pass**

```bash
npx vitest run test/cli.spec.ts
```

Expected: PASS 3/3.

- [ ] **Step 9.5: 建一次 build 驗證 dist/cli.js 可執行**

```bash
npx tsc
node dist/cli.js --frame mini --product test/fixtures/products/red-square-transparent.png --output /tmp/cli-smoke.png --skip-bg
```

Expected: stdout 印 `OK: /tmp/cli-smoke.png`。

> 注意：執行時要在專案根目錄，因為 `frames/` 預設用相對路徑。或先設 `cd test/fixtures` 並改用對應路徑。

- [ ] **Step 9.6: Commit**

```bash
git add src/cli.ts test/cli.spec.ts
git commit -m "feat(cli): commander-based argv parsing + exit codes"
```

---

## Task 10: 視覺迴歸測試 + Golden images

**Files:**
- Create: `test/visual/visual-regression.spec.ts`
- Create: `test/golden/`（初次跑 `test:update-golden` 產生）

- [ ] **Step 10.1: 寫視覺迴歸測試**

`test/visual/visual-regression.spec.ts`:

```typescript
import { describe, it, expect, beforeAll } from "vitest";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync } from "node:fs";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";
import { runPipeline } from "../../src/pipeline.js";

const GOLDEN_DIR = "test/golden";
const UPDATE = process.env.UPDATE_GOLDEN === "1";
const FRAMES_ROOT = "test/fixtures/frames";
const STICKERS_ROOT = "test/fixtures/stickers";
const THRESHOLD = 0.01; // 1% pixel diff tolerated

type Case = { name: string; job: Parameters<typeof runPipeline>[0] };

const cases: Case[] = [
  {
    name: "basic",
    job: {
      frame: "mini",
      productPath: "test/fixtures/products/red-square-transparent.png",
      outputPath: "", // will be filled
      skipBg: true,
      overwrite: true,
      writeSidecar: false,
    },
  },
  {
    name: "with-subtitle",
    job: {
      frame: "mini",
      productPath: "test/fixtures/products/red-square-transparent.png",
      subtitle: "視覺測試",
      outputPath: "",
      skipBg: true,
      overwrite: true,
      writeSidecar: false,
    },
  },
];

describe("visual regression", () => {
  let tmpOut: string;
  beforeAll(async () => {
    tmpOut = await mkdtemp(join(tmpdir(), "visual-"));
    if (!existsSync(GOLDEN_DIR)) await mkdir(GOLDEN_DIR, { recursive: true });
  });

  for (const c of cases) {
    it(`${c.name} matches golden`, async () => {
      const outPath = join(tmpOut, `${c.name}.png`);
      await runPipeline({ ...c.job, outputPath: outPath }, { framesRoot: FRAMES_ROOT, stickersRoot: STICKERS_ROOT });
      const actual = await readFile(outPath);

      const goldenPath = join(GOLDEN_DIR, `${c.name}.png`);

      if (UPDATE || !existsSync(goldenPath)) {
        await writeFile(goldenPath, actual);
        console.log(`Updated golden: ${goldenPath}`);
        return;
      }

      const expected = await readFile(goldenPath);
      const a = PNG.sync.read(actual);
      const b = PNG.sync.read(expected);
      expect(a.width).toBe(b.width);
      expect(a.height).toBe(b.height);
      const diff = new PNG({ width: a.width, height: a.height });
      const diffPixels = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 });
      const ratio = diffPixels / (a.width * a.height);
      expect(ratio).toBeLessThan(THRESHOLD);
    });
  }
});
```

- [ ] **Step 10.2: 首次跑，產生 golden**

```bash
UPDATE_GOLDEN=1 npx vitest run test/visual
```

Expected: 印兩個 "Updated golden: test/golden/basic.png" 與 "test/golden/with-subtitle.png"，PASS。

```bash
ls test/golden/
```

Expected: `basic.png  with-subtitle.png`。**用 macOS Preview 或瀏覽器打開檢查兩張圖看起來符合預期**（黑底 + 白色挖空 + 紅方塊 + 可能的中文字）。**這一步是關鍵的人類審閱**——golden image 一旦進 git 就是真理基準，要先確認它對。

- [ ] **Step 10.3: 再次跑（這次比對 golden）**

```bash
npx vitest run test/visual
```

Expected: PASS 2/2，沒有 "Updated golden" 訊息。

- [ ] **Step 10.4: Commit**

```bash
git add test/visual/ test/golden/
git commit -m "test: visual regression + golden baselines"
```

---

## Task 11: 第一個真實 frame 模板 + E2E demo

用既有的 `S__90800241_transparent.png` 圖框（已在專案根目錄），建立 M18-leadway 模板，跑一次端到端真實 demo。

**Files:**
- Create: `frames/M18-leadway/frame.png`（從現有圖搬入並調整尺寸）
- Create: `frames/M18-leadway/layout.json`
- Create: `stickers/new-sale.png`（從現有 `new_sale.png`）

- [ ] **Step 11.1: 準備 frames/ 與 stickers/**

```bash
mkdir -p frames/M18-leadway stickers
cp S__90800241_transparent.png frames/M18-leadway/frame.png
cp new_sale.png stickers/new-sale.png
```

確認尺寸：

```bash
node -e "import('sharp').then(s=>s.default('frames/M18-leadway/frame.png').metadata().then(console.log))"
```

Expected: 印出寬高（應該是 800×800 或類似）。

- [ ] **Step 11.2: 建初版 layout.json**

座標**是初次估算**，後續會用 AI agent / 人工調整。原圖 800×800，所以 canvas 設 800×800。

`frames/M18-leadway/layout.json`：

```json
{
  "canvas": { "width": 800, "height": 800 },
  "frame": "frame.png",
  "slots": {
    "product": {
      "x": 100,
      "y": 200,
      "w": 600,
      "h": 400,
      "fit": "contain",
      "anchor": "center"
    },
    "sticker": {
      "x": 50,
      "y": 150,
      "w": 180,
      "h": 130
    },
    "subtitle": {
      "x": 100,
      "y": 130,
      "w": 600,
      "font": "NotoSansTC-Bold",
      "size": 32,
      "color": "#222222",
      "align": "left",
      "autoFit": true
    }
  }
}
```

> 注意：這裡沒給 `title_bar` slot，因為 spec 章節已經決定樣式化標題條留給未來「另一張預製 PNG」的工作流，現在不擺。

- [ ] **Step 11.3: 跑 E2E 真實 demo**

```bash
npx tsc
mkdir -p out
node dist/cli.js \
  --frame M18-leadway \
  --product S__90800241.jpg \
  --subtitle "M18 JS-2000 起動電源" \
  --sticker new-sale \
  --output out/M18-JS2000-demo.png
```

Expected:
- stdout 印 "OK: out/M18-JS2000-demo.png"
- 首次跑會印 "Downloading background removal model…"，~30-60s
- 產出 `out/M18-JS2000-demo.png` 和 `out/M18-JS2000-demo.json`
- 用 Preview 開檔，**人工檢視**：產品照是否落在白框內？小標題是否在合理位置？貼紙是否在左上？

如果位置不對，調 `frames/M18-leadway/layout.json` 的座標重跑即可——這就是 AI agent 的 iteration loop 設計。

- [ ] **Step 11.4: Commit**

```bash
git add frames/ stickers/ out/M18-JS2000-demo.png out/M18-JS2000-demo.json
git commit -m "feat: first real frame template (M18-leadway) + E2E demo"
```

> 如果 `out/` 已加入 `.gitignore`，視情況決定 demo 圖要不要進 git。建議**進 git**，這是工具效果的 visual record。手動 `git add -f out/M18-JS2000-demo.png` 也可以。

---

## Task 12: README

**Files:**
- Create: `README.md`

- [ ] **Step 12.1: 寫 README**

`README.md`:

````markdown
# product-compose

確定性產品疊圖 CLI。供 AI agent 反覆迭代調整參數使用。

## Quickstart

```bash
npm install
npm run prefetch-models    # 首次：下載 @imgly 去背模型
npx tsc                    # build

# 跑一張
node dist/cli.js \
  --frame M18-leadway \
  --product photos/M18-JS2000.jpg \
  --subtitle "M18 JS-2000 起動電源" \
  --sticker new-sale \
  --output out/M18-JS2000.png
```

## 概念

- **frame template**：`frames/<name>/frame.png` + `frames/<name>/layout.json`。設計師用 PS/Illustrator/Canva 預先做好 frame.png，配上 layout.json 描述每個 slot 在哪。
- **CLI 職責**：對 frame.png 疊上產品照（自動去背）、可選的樣式化標題條 PNG、可選的貼紙、可選的純文字小標題。
- **不負責**：圖框設計、樣式化標題條的視覺生成、批次模式、GUI。

## 完整參數

見 `src/cli.ts`，或執行 `node dist/cli.js --help`。

## 設計文件

`docs/superpowers/specs/2026-05-23-product-image-cli-design.md`

## 測試

```bash
npm test                       # 全部
npm run test:update-golden     # 故意更動後刷新 golden
```
````

- [ ] **Step 12.2: Commit**

```bash
git add README.md
git commit -m "docs: README quickstart"
```

---

## Self-Review（撰寫者自查記錄）

**Spec coverage 對照：**

| Spec 章節 | 對應 Task |
|----------|----------|
| §3 技術選型 | Task 0（裝依賴） |
| §4 專案結構 | Task 0-9（按模組逐 task 建） |
| §5 Layout schema | Task 2 |
| §6 CLI 介面 | Task 9 |
| §7 Pipeline | Task 8 |
| §8 Sidecar | Task 7 |
| §9 邊界案例（exit codes、CLI vs layout 一致性） | Task 8（pipeline 檢查）+ Task 9（exit code 映射） |
| §10 YAGNI | 全程未做不必要功能 |
| §11 測試策略 | Task 2-10（各 task 內含測試）+ Task 10（視覺迴歸） |
| §13 里程碑 | M1=Task 2-4, M2=Task 5, M3=Task 6+8, M4=Task 7, M5=Task 10, M6=Task 11 |

**Placeholder scan：** 無 TBD/TODO/「依需求調整」等占位符。每段 code 完整可貼上。

**Type consistency：**
- `RenderJob` 在 Task 1 定義，Task 8/9 沿用，欄位名一致（`skipBg`, `writeSidecar`, `overwrite`, `outputPath`, `productPath` 等）
- `Layout`, `ImageSlot`, `TextSlot` 在 Task 2 定義，Task 4/5/8 沿用
- `CompositeLayer` 在 Task 1 定義（`{ buffer, x, y }`），Task 4/8 沿用

**已知細節風險（保留供執行階段觀察）：**
1. `text-to-svg` 對 CJK 字型 metrics 的精確度 — Task 5 的 autoFit 二分搜尋假設 metrics 跟實際 raster 一致，可能需要微調步進
2. `sharp` 處理大 SVG（長中文字串）會慢，但場景是「一次一張」，可接受
3. `@imgly/background-removal-node` 在 macOS arm64 / x64 / Linux 都應該能跑，但 Windows 沒測過——本專案使用者是 macOS 應該 OK
4. `commander --no-X` flag 的 `o.X !== false` 判斷邏輯在 commander 12.x 是正確的，但版本升級時要注意
