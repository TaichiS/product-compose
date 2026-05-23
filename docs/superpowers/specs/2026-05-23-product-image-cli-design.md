# 產品疊圖 CLI 設計文件

- **日期**：2026-05-23
- **狀態**：Design approved, awaiting plan
- **目的**：將既有的 Python + HTML/JS 混合產品疊圖工具，重構為一個確定性的 CLI，供 AI agent 反覆迭代調整參數使用

---

## 1. 問題背景

現況工具是 `index.html` + 幾個 Python 腳本的混合：人類在瀏覽器中拖拉調整圖框、產品照、文字、貼紙的位置，再下載成品。問題：

1. 每張圖都要人類手動調，效率低
2. 拖拉位置難以重現一致的設計風格
3. AI agent 無法介入幫忙，因為流程綁在瀏覽器互動

**目標**：把疊圖流程變成「給一組參數 → 確定性產出一張圖」的 CLI，AI agent 可看輸出再調參數重跑。

**非目標**（YAGNI，明確不做，見章節 10）。

---

## 2. 需求總結

| 項目 | 結論 |
|------|------|
| 圖框種類 | 5-15 種，緩慢累積。「模板登錄制」：每個圖框是一份 `frame.png` + `layout.json` |
| 產品照來源 | 白底 JPG，CLI 自動去背；亦支援已去背 PNG（`--skip-bg`） |
| 文字結構 | 大標題以「樣式化 PNG」形式由設計師預製；小標題（中文）由 CLI 渲染 |
| 樣式化標題條 | 不由 CLI 生成樣式（紅色方塊、銀色背景等），由設計師在 PS/Illustrator/Canva 預製 |
| 品牌彈性 | 視覺身分下放到模板，CLI 對品牌無感 |
| 輸出 | 1:1 正方形（預設 1600×1600），PNG 或 JPG |
| AI 工作流 | 一次性傳完整參數，不滿意就重跑（無 stateful session） |
| 量級 | 一次一張，不需要批次優化 |

---

## 3. 技術選型

**Node.js + TypeScript + Sharp + @imgly/background-removal-node**

| 元件 | 用途 |
|------|------|
| Sharp | 合成 layers、輸出 PNG/JPG、內建 librsvg 用來 raster 文字 SVG |
| @imgly/background-removal-node | 本地 ONNX 模型去背，不依賴外部 API |
| Zod | runtime 驗證 `layout.json` |
| TypeScript | layout schema 用 TS 型別最自然 |

### 為什麼不是其他方案

- **Playwright + HTML/CSS**：啟動 1.5-2s，多 ~150MB Chromium 依賴。本專案不需要 CSS 級別的版面能力（樣式化標題條改由設計師預製，CLI 不渲染複雜樣式）。
- **Rust + tiny-skia + ort**：單一張用例下啟動時間優勢不明顯；文字 measure / autoFit、ONNX 載入皆要自寫，工程量大。
- **Python + Pillow**：跟現有方案太像，問題沒解決（文字排版與多元素疊圖弱）。
- **手刻 SVG 模板**：設計師不擅長 SVG，圖框改用設計軟體預製 PNG 更實際。

---

## 4. 專案結構

```
image_process/
├── package.json
├── tsconfig.json
├── src/
│   ├── cli.ts              # 參數解析、入口
│   ├── pipeline.ts         # 主流程編排
│   ├── compositor.ts       # 純函數：layers + layout → buffer
│   ├── bg-removal.ts       # wrap @imgly/background-removal-node
│   ├── text-renderer.ts    # 文字 → SVG → 透明 PNG buffer
│   ├── layout-loader.ts    # 讀並驗證 layout.json
│   └── types.ts            # Layout, Slot, RenderJob 型別
│
├── frames/                 # 圖框模板（資料）
│   ├── M18-leadway/
│   │   ├── frame.png
│   │   └── layout.json
│   └── ...
│
├── stickers/               # 可重用貼紙（資料）
│   └── new-sale.png
│
├── fonts/                  # 打包字型
│   └── NotoSansTC-Bold.ttf
│
├── docs/superpowers/specs/ # 本文件所在
│
└── test/
    ├── fixtures/
    ├── golden/             # 視覺迴歸 baseline
    └── *.spec.ts
```

### 模組職責邊界

| 模組 | 知道 | 不知道 |
|------|------|--------|
| `cli.ts` | argv 解析、錯誤格式化 | 怎麼疊圖 |
| `pipeline.ts` | 步驟順序 | 每步怎麼做 |
| `compositor.ts` | Sharp API、座標數學 | 圖檔從哪來、誰要去背 |
| `bg-removal.ts` | ONNX 模型、imgly API | 誰要呼叫它 |
| `text-renderer.ts` | SVG `<text>`、字型、文字 measure | 文字語意 |
| `layout-loader.ts` | JSON schema、檔案路徑 | 座標怎麼用 |

`compositor` 必須是純函數（給相同 inputs → 永遠相同 output bytes），這是視覺迴歸測試成立的前提。

---

## 5. Layout JSON Schema

```typescript
type Layout = {
  canvas: { width: number; height: number };
  frame: string;                    // 相對於 layout.json 的路徑
  slots: {
    product:   ImageSlot;           // 必有
    title_bar?: ImageSlot;
    sticker?:  ImageSlot;
    subtitle?: TextSlot;
  };
};

type ImageSlot = {
  x: number; y: number;
  w: number; h: number;
  fit?: "contain" | "cover" | "fill";   // 預設 contain
  anchor?: "top-left" | "center" | "bottom-center";  // 預設 center
};

type TextSlot = {
  x: number; y: number; w: number; h?: number;
  font: string;                     // e.g. "NotoSansTC-Bold"
  size: number;                     // 起始字級
  color: string;                    // "#222"
  align?: "left" | "center" | "right";  // 預設 left
  weight?: number;                  // 預設 700
  autoFit?: boolean;                // 預設 true
  minSize?: number;                 // 預設 起始字級的 0.5x
};
```

### Fit 模式語意

| Fit | 行為 | 用途 |
|-----|------|------|
| `contain` | 等比縮放，全塞 slot 內，可有留白 | 預設，產品照 |
| `cover` | 等比縮放，填滿 slot，可能裁切 | 少用 |
| `fill` | 拉伸到 slot，可變形 | 幾乎不用 |

### Schema 驗證錯誤分三類

1. **JSON 語法錯誤** → exit 2 + "invalid JSON at line N"
2. **Schema 違規** → exit 2 + "slot 'product' missing required field 'w'"
3. **語意違規** → exit 2 + "slot 'sticker' exceeds canvas (x+w=1700 > canvas.width=1600)"

AI agent 用錯誤訊息自我修正座標，所以訊息要明確、可機讀。

### 為什麼 subtitle 必須由 CLI 渲染

`subtitle` 的內容因產品而異，無法事先做成 PNG。其他可選 layer（`title_bar`、`sticker`）皆允許「預製 PNG」或「不要」二選一。

### 完整 layout.json 範例

```json
{
  "canvas": { "width": 1600, "height": 1600 },
  "frame": "frame.png",
  "slots": {
    "product": {
      "x": 200, "y": 500, "w": 1200, "h": 900,
      "fit": "contain", "anchor": "center"
    },
    "title_bar": {
      "x": 240, "y": 200, "w": 1120, "h": 200
    },
    "sticker": {
      "x": 100, "y": 380, "w": 280, "h": 280
    },
    "subtitle": {
      "x": 300, "y": 420, "w": 1000,
      "font": "NotoSansTC-Bold",
      "size": 56,
      "color": "#222222",
      "align": "left",
      "autoFit": true
    }
  }
}
```

---

## 6. CLI 介面

```bash
product-compose \
  --frame M18-leadway \
  --product ./photos/M18-FID3.jpg \
  --title-bar ./bars/M18-FID3.png \
  --subtitle "M18 FID3 無刷衝擊起子機" \
  --sticker new-sale \
  --output ./out/M18-FID3.png
```

### 參數

| Flag | 必要 | 說明 |
|------|------|------|
| `--frame <name>` | ✅ | 模板名稱，解析為 `frames/<name>/`（讀其 `frame.png` + `layout.json`） |
| `--product <path>` | ✅ | 產品照路徑（jpg 或 png） |
| `--title-bar <path>` | ❌ | 預製樣式化標題條 PNG 路徑 |
| `--sticker <name\|path>` | ❌ | 不含 `/` 或 `.png` 則解析為 `stickers/<name>.png`；否則當路徑 |
| `--subtitle <text>` | ❌ | 動態渲染的中文小標題 |
| `--output <path>` | ✅ | 輸出檔路徑（PNG/JPG by 副檔名） |
| `--skip-bg` | ❌ | 跳過去背，假設 `--product` 已透明 |
| `--no-overwrite` | ❌ | 已存在則不覆寫，回非 0 exit |
| `--size <px>` | ❌ | 覆寫輸出尺寸（width=height，1:1 強制），預設讀 `canvas.width` |
| `--no-sidecar` | ❌ | 不寫 sidecar JSON（預設會寫） |

---

## 7. Pipeline 資料流

```
1. CLI parse           → RenderJob 物件
2. layout-loader.load  → Layout + frame buffer
3. bg-removal (or skip)→ product buffer (transparent)
4. text-renderer       → subtitle buffer (transparent)
5. compositor.compose  → final buffer
6. 寫 output 檔
7. 寫 sidecar JSON     → 除非 --no-sidecar
8. exit 0
```

### Layer z-order（底 → 頂）

```
frame → product → title_bar → sticker → subtitle
```

如未來需要客製順序，可在 `layout.json` 增 `z` 欄位；YAGNI，現在不做。

### Caching

- **去背模型**：`@imgly` 自動 cache 在 `~/.cache/imgly`
- **去背結果**：不 cache（避免換照片時看不出來）
- **frame buffer**：不 cache（一次一張）

---

## 8. Sidecar JSON 留存

### 目的

每次出圖預設在 `--output` 旁邊產一份 `.json`，記錄當時用了哪些參數。讓 AI agent 與人類都能讀回上次的設定，修改後重新組 args 跑一次。

**不**提供 `--replay` flag——agent 自己讀 JSON 並組 args 即可，沒必要做封裝。

### 位置與命名

```
out/M18-FID3.png      # 輸出圖片（--output 指定）
out/M18-FID3.json     # 自動產生的 sidecar（同名 .json）
```

如果 `--output` 結尾不是 `.png/.jpg/.jpeg/.webp`，則 sidecar 為 `<output>.json`（直接加 `.json`）。

### Sidecar JSON 格式

```json
{
  "version": 1,
  "timestamp": "2026-05-23T14:30:00Z",
  "tool_version": "1.0.0",
  "cli_args": {
    "frame": "M18-leadway",
    "product": "./photos/M18-FID3.jpg",
    "title_bar": "./bars/M18-FID3.png",
    "sticker": "new-sale",
    "subtitle": "M18 FID3 無刷衝擊起子機",
    "output": "./out/M18-FID3.png",
    "skip_bg": false,
    "size": 1600
  },
  "resolved_paths": {
    "frame_png":   "frames/M18-leadway/frame.png",
    "layout_json": "frames/M18-leadway/layout.json",
    "sticker":     "stickers/new-sale.png"
  },
  "warnings": []
}
```

**設計選擇：**

- **不存檔案 hash**：YAGNI——沒有 `--replay` 自動偵測 source 變動的需求
- **不存 `layout_snapshot`**：YAGNI——沒有 `--replay` 忠實重現的需求；當前磁碟上的 layout.json 才是真實狀態
- **存 `resolved_paths`**：方便 agent / 人類知道「`--frame M18-leadway` 實際讀了哪些檔案」，debug 時有用
- **`tool_version`**：未來改變預設行為時可警告或迁移

### AI agent 使用模式

```
1. agent 讀 out/M18-FID3.json
2. 解析出 cli_args
3. 修改某個欄位（例如 subtitle）
4. 用完整 args 跑 CLI
5. 新的 sidecar 自動產生在新的 output 旁
```

Sidecar 是「可讀的歷史紀錄」，不是 stateful session。

---

## 9. 邊界案例與錯誤處理

### Exit codes

| Code | 含意 |
|------|------|
| 0 | 成功 |
| 1 | 必要參數缺、frame 不存在 |
| 2 | layout.json 錯誤（語法 / schema / 語意） |
| 3 | 去背失敗（模型下載 / 超時 / 圖檔讀取錯） |
| 4 | 字型找不到 |
| 5 | slot 越界、CLI 給的 layer 在 layout 找不到對應 slot |
| 6 | 寫檔失敗 / `--no-overwrite` 衝突 |

### 重要邊界規則

- **產品照長寬比與 slot 不符** → `fit: contain` 等比塞入，留白透明。**永不變形**。
- **去背半透明殘留** → CLI 不做後處理；不滿意請改 source 或 `--skip-bg`。
- **subtitle 超長** → `autoFit` 縮級到 `minSize`，仍太長則截斷加 `…`，stderr warning（exit 仍為 0）。
- **CLI 給了 layer 但 layout 無對應 slot** → exit 5（嚴格行為，不默默忽略）。
- **字型缺失** → exit 4，列可用字型。**不做 fallback**（fallback 違反「精準可控」）。
- **輸出檔已存在** → 預設覆寫；`--no-overwrite` 則 exit 6。
- **去背模型首次下載** → stderr 印 "Downloading background removal model (first run)…"；提供 `npm run prefetch-models` 暖機。
- **Sidecar 寫入失敗** → stderr warning，exit 仍為 0（主輸出已成功）。

---

## 10. 明確不做（YAGNI）

以下功能討論過但**刻意**排除。未來真需要再加，**不要默默加進來**：

- Multi-sticker / multi-product layer
- Batch mode（CSV / glob 一次處理多張）
- HTML 預覽 server（人類用瀏覽器調位置）
- 自動偵測 frame 內白色區域（已改走「模板登錄制」）
- 動態品牌主題（M18 紅、M12 黑）— 視覺身分下放到 frame 設計師
- 字型 fallback
- 去背結果 cache
- Plugin 系統 / 可替換去背引擎
- GUI 包裝
- 中央 history log（如 `.product-compose-history.jsonl`）— sidecar 本身已足夠
- `--replay` flag — agent 自己讀 JSON 組 args 即可
- Sidecar 留存 input 檔案副本、hash、layout snapshot — 沒有 --replay 就用不到

---

## 11. 測試策略

### 三個層級

1. **單元測試**（vitest）
   - `layout-loader.spec.ts`：Zod 各種錯誤路徑
   - `compositor.spec.ts`：固定 inputs → 輸出 hash 永遠相同
   - `text-renderer.spec.ts`：autoFit 縮級邏輯、字型 measure
   - `bg-removal.spec.ts`：wrapper 合約（不測模型品質）

2. **整合測試**
   - `pipeline.spec.ts`：用真實 fixtures 跑完整 pipeline

3. **視覺迴歸測試（核心保護網）**
   - 對照 `test/golden/*.png`，用 `pixelmatch` 比對
   - **Threshold 1%**（容忍亞 pixel 差異與 ONNX 浮點誤差）
   - Golden images 進 git，PR review 看 diff
   - 故意更動輸出時：`npm run test:update-golden` 重產 + 手動 review diff

### 不測什麼

- 不測 `@imgly` 的模型品質（上游責任）
- 不測 Sharp 內部行為
- 不測「人類覺得好不好看」（設計師責任）

### CI（GitHub Actions）

```yaml
- npm ci
- npm run prefetch-models   # cache ONNX 模型
- npm run test
```

模型 cache 在 Actions cache 內，避免每次重抓。

---

## 12. 風險與緩解

| 風險 | 緩解 |
|------|------|
| `@imgly/background-removal` 維護中斷 | wrap 在 `bg-removal.ts`，未來可換 rembg-python 或其他 |
| 視覺迴歸 1% threshold 過於寬鬆 | 收到使用者抱怨「圖變了沒抓到」時再收緊 |
| ONNX 模型在不同 OS 浮點誤差過大 | CI 固定 OS；本機 dev 跑也 OK |
| Sharp 內建 librsvg 字型支援不全 | 把字型 ttf 打包進 `fonts/`，明示載入 |

---

## 13. 開發里程碑（粗略）

1. **M1**：`compositor.ts` + `layout-loader.ts` 完成單元測試（純合成、無去背、無文字）
2. **M2**：`text-renderer.ts` 加入 subtitle，整合測試通過
3. **M3**：`bg-removal.ts` 整合，端到端 pipeline 通過
4. **M4**：Sidecar JSON 寫入
5. **M5**：視覺迴歸測試 + golden images + CI
6. **M6**：第一個真實 frame 模板（M18-leadway）+ 第一張產品圖 e2e demo

詳細實作計畫由 writing-plans 階段產出。
