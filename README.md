# product-compose

確定性產品疊圖 CLI。給 AI agent 反覆迭代調整參數使用，產出蝦皮主圖規格的產品圖（1:1 正方形）。

**核心承諾**：同樣的輸入永遠產出同樣的輸出。不是「AI 生成」那種會變形、字會亂掉的圖片，而是把預製的圖框、產品照、文字、貼紙精準合成在一起。

---

## 用一張圖看 demo

`out/M18-JS2000-demo.png` 是 E2E demo 的結果：用 `frames/M18-leadway/frame.png` 圖框、`samples/M18_JS2000-0--Hero_1.webp` 產品照、`stickers/new-sale.png` 貼紙、和「M18 JS-2000 起動電源」副標題合成。

兩個步驟（推薦路線 B，產品圖最突出）：

```bash
# 1. Python 預處理：去背 + 緊密裁切
uv run scripts/preprocess.py samples/M18_JS2000-0--Hero_1.webp /tmp/tight.png --padding 8

# 2. Node CLI 合成
node dist/cli.js \
  --frame M18-leadway \
  --product /tmp/tight.png \
  --subtitle "M18 JS-2000 起動電源" \
  --sticker new-sale \
  --skip-bg \
  --output out/M18-JS2000-demo.png
```

如果不想多裝 Python，也可以走 CLI 內建去背的單步路線（見下方「兩種去背工作流」一節）。

---

## 環境需求

| 項目 | 版本 |
|------|------|
| Node.js | >= 20.0.0 |
| macOS / Linux | 主要支援平台（Windows 沒測過） |
| 磁碟空間 | ~300MB（含 node_modules + 字型 + ONNX 模型快取） |
| 網路 | 首次跑去背時需要下載 ~80MB ONNX 模型 |

---

## 安裝與初始化

```bash
# 1. 安裝依賴
npm install

# 2.（可選但建議）預先下載去背模型 — 否則首次去背時會等 30-60s
npm run prefetch-models

# 3. 編譯 TypeScript
npx tsc

# 4. 驗證所有測試通過
npm test
```

驗證安裝成功的最快方法：

```bash
node dist/cli.js \
  --frame M18-leadway \
  --product samples/M18_JS2000-0--Hero_1.webp \
  --subtitle "測試" \
  --sticker new-sale \
  --output /tmp/test.png

# 應輸出："OK: /tmp/test.png"
```

---

## 兩種去背工作流

CLI 本身整合了 `@imgly/background-removal-node`（快速但**保留原圖 padding**，產品可能視覺上偏小）。如果產品需要更突出，建議走「**外部 Python preprocess**」路線——多一步、但效果好得多。

### 路線 A：CLI 內建去背（一步搞定）

```bash
node dist/cli.js \
  --frame M18-leadway \
  --product samples/photo.jpg \
  --subtitle "..." \
  --output out/result.png
```

產品填 slot 約 70%（取決於原圖 padding 比例）。

### 路線 B：Python 預處理（推薦）

先用 `scripts/preprocess.py` 做「去背 + 緊密裁切」，再用 `--skip-bg` 餵給 CLI：

```bash
# 1. 預處理（首次會下載 ~176MB 的 u2net 模型到 ~/.u2net/）
uv run scripts/preprocess.py samples/photo.jpg /tmp/tight.png --padding 8

# 2. 合成
node dist/cli.js \
  --frame M18-leadway \
  --product /tmp/tight.png \
  --subtitle "..." \
  --skip-bg \
  --output out/result.png
```

預處理步驟：
1. 用 `rembg`（U²-Net ONNX 模型）去背
2. 找出非透明像素的緊密邊界（bbox）
3. 裁切到該邊界加上 `--padding` 像素的留白
4. 輸出透明 PNG

需要 `uv`（macOS：`brew install uv`），第一次跑會自動安裝 `rembg` + `pillow` 依賴（uv inline script metadata）。

---

## AI Agent 使用指南

> 這一節寫給將要操作這個工具的 LLM agent。

### 基本工作流

```
1. 確認當前可用圖框：列出 frames/ 目錄
2. 讀對應 frames/<name>/layout.json 了解 slot 設計
3. 組 CLI 指令並執行
4. 讀輸出的 .png 結果（用 Read tool 看圖）
5. 不滿意 → 改 layout.json 座標 或 改 CLI 參數，重跑
6. 滿意 → 通報使用者
```

### CLI 完整參數

| Flag | 必要 | 說明 |
|------|------|------|
| `--frame <name>` | ✅ | 模板名稱，解析為 `frames/<name>/` |
| `--product <path>` | ✅ | 產品照路徑（jpg/png/webp） |
| `--output <path>` | ✅ | 輸出檔路徑（PNG/JPG by 副檔名） |
| `--title-bar <path>` | ❌ | 預先做好的樣式化標題條 PNG |
| `--sticker <name\|path>` | ❌ | 不含 `/` 或 `.png` 則解析為 `stickers/<name>.png`；否則當路徑 |
| `--subtitle <text>` | ❌ | 動態渲染的中文小標題 |
| `--skip-bg` | ❌ | 跳過去背（產品照已透明） |
| `--no-sidecar` | ❌ | 不寫 sidecar JSON（預設會寫） |
| `--no-overwrite` | ❌ | 已存在則不覆寫 |
| `--size <px>` | ❌ | 覆寫輸出尺寸（1:1 強制），預設讀 `canvas.width` |

### Exit Code 對照表

| Code | 意義 | Agent 應對 |
|------|------|-----------|
| 0 | 成功 | 讀 output 進一步檢視 |
| 1 | 參數錯誤 / 檔案找不到 | 檢查 `--product`、`--frame` 路徑 |
| 2 | layout.json 錯誤（語法、schema、slot 越界） | 讀 stderr 訊息，修 layout.json |
| 3 | 去背模型失敗 | 試 `--skip-bg`，或檢查網路 |
| 4 | 字型找不到 | 檢查 `fonts/` 目錄有 `<name>.ttf` 或 `.otf` |
| 5 | CLI 給了某 layer 但 layout 沒對應 slot | 移除該 flag 或在 layout.json 加 slot |
| 6 | 輸出檔已存在 + `--no-overwrite` | 刪掉舊檔或別用此 flag |

### 微調工作流（Agent 改參數 → 重跑）

不滿意輸出時，主要可動的東西：

**改 layout.json**（座標微調）：
```bash
# 例如把產品放大一點、上移一點
# frames/M18-leadway/layout.json
"product": { "x": 80, "y": 180, "w": 640, "h": 440, ... }
```

**改 CLI 參數**：
- 換個 subtitle
- 拿掉 sticker / title-bar
- `--skip-bg` 略過去背（如果你已用其他工具去好背）

### 讀 sidecar 找上次設定

每次出圖會在 `--output` 旁產一份 `.json`：

```bash
# 例如 out/M18-JS2000-demo.png 旁邊有
out/M18-JS2000-demo.json
```

內容包含：
- `cli_args`：上次用的所有 CLI 參數
- `resolved_paths`：實際讀了哪些檔案
- `timestamp`：什麼時候出的
- `tool_version`：工具版本

Agent 要微調時可以讀回這個 JSON，改一兩個欄位，重組 CLI 指令再跑。

### Slot 座標心智模型

Layout JSON 用「畫布絕對座標」描述每個 slot 的位置：

```
canvas: 800x800（最終輸出尺寸）
  ↓
┌────────────────────────┐  ← (0, 0)
│                        │
│   slot (x, y)          │
│   ╔════════╗           │
│   ║        ║ h         │
│   ╚════════╝           │
│        w               │
└────────────────────────┘  ← (canvas.width, canvas.height)
```

- `x`, `y` 是 slot 左上角的座標（pixels，從左上算起）
- `w`, `h` 是 slot 的寬高
- `x + w` 不可超過 `canvas.width`（會 exit code 2 報錯）
- `fit: "contain"`（預設）會把圖等比例縮放塞入，留白透明
- 圖層 z-order 固定：frame（底）→ product → title_bar → sticker → subtitle（頂）

---

## 設計新圖框（給人類使用者）

新增一個圖框模板的流程：

1. **用設計軟體（PS、Illustrator、Canva）做圖框 PNG**
   - 1:1 比例（推薦 1600×1600 或 800×800）
   - 中間預留產品要放的「透明區域」或白色區域
   - 邊框、logo、裝飾都做好

2. **在 `frames/` 下建新目錄**
   ```bash
   mkdir frames/MY-NEW-FRAME
   cp design.png frames/MY-NEW-FRAME/frame.png
   ```

3. **寫 `layout.json`**（複製現有的當範本，改座標）：
   ```json
   {
     "canvas": { "width": 800, "height": 800 },
     "frame": "frame.png",
     "slots": {
       "product": { "x": 100, "y": 200, "w": 600, "h": 400, "fit": "contain", "anchor": "center" }
     }
   }
   ```
   座標看設計圖估算。`product` 是必有 slot，其他都可選。

4. **跑一次驗證**
   ```bash
   node dist/cli.js --frame MY-NEW-FRAME --product some-photo.jpg --output /tmp/test.png
   ```
   不滿意就調 `layout.json` 座標重跑。

---

## 測試

```bash
# 跑全部測試
npm test

# Watch mode（開發時用）
npm run test:watch

# 視覺迴歸：故意更動輸出後刷新基準
npm run test:update-golden
```

### 視覺迴歸測試

`test/golden/*.png` 是「正確輸出」的基準圖。每次跑 `npm test` 時，產出新的圖會跟 golden 比對，差異 > 1% 就 fail。

**修改了會影響輸出的東西**（fixture、compositor 演算法、字型）後：
1. 跑 `npm test` → 視覺迴歸 fail（預期）
2. 手動檢視差異是否符合預期：用 `open test/golden/` 看
3. 確認 OK → 跑 `npm run test:update-golden` 重新產 golden
4. 把新的 `test/golden/*.png` commit 進 git

---

## 開發 workflow / 提交變更

### Remote 設定

已連到 `git@github.com:TaichiS/product-compose.git`（main 分支）。

```bash
# 看目前狀態
git status

# 看 commit 歷史
git log --oneline

# 一般開發流程
# 1. 改檔案
# 2. 跑測試確認沒壞
npm test

# 3. 看 diff
git diff

# 4. 加入欲提交的檔案（建議列出特定路徑，避免不小心 commit 到不該 commit 的東西）
git add src/some-file.ts test/some-file.spec.ts

# 5. Commit
git commit -m "feat(module): 簡述變更"

# 6. 推到 GitHub 備份
git push
```

### ⚠️ 給 AI Agent 的重要規則：push 前要先問

**Commit 是本地動作，可以自己做；但 `git push` 是把變更推到公開 GitHub，必須先問使用者。**

特別是以下情境，**一律先問再 push**：

- 一次有 **多個檔案** 變更（>2 個檔案）
- 新增了**圖框模板**（`frames/<new-name>/`）或**貼紙**（`stickers/*.png`）
- 修改了**任何 spec / plan / README**
- 修改了 `src/` 底下的程式碼
- 修改了**測試**（包括 golden images）

可以自己 push 而不問的情境（極少）：
- 純 `out/` 內的 demo 輸出更新（但這個目錄被 gitignore，通常不會 push）
- 使用者明確說「改完直接推」的當下指令範圍內

建議的 push 詢問格式：

> 「我做了以下變更：[列表]，跑過 `npm test` 全綠。是否推到 GitHub？」

讓使用者有機會 review diff 後再放行。

### Commit 訊息格式

沿用 conventional commits 風格：

```
<type>(<scope>): <subject>

types: feat, fix, refactor, test, docs, chore
scopes: layout-loader, compositor, text-renderer, bg-removal, pipeline, cli, sidecar, fixtures, ...
```

範例：
- `feat(cli): commander-based argv parsing + exit codes`
- `fix(fixtures): white subtitle on black border so visual diff is meaningful`
- `refactor(layout-loader): move all imports to top of file`

### 哪些檔案會被 git 追蹤

`.gitignore` 排除：`node_modules/`、`dist/`、`out/`、`*.tsbuildinfo`、`.DS_Store`、`*.log`。

**會進 git 的**（即新增時記得 add + commit + push 才有備份）：
- `frames/` — 新增的圖框模板會被追蹤
- `stickers/` — 新增的貼紙會被追蹤
- `samples/` — 範例素材會被追蹤
- `fonts/` — 字型檔會被追蹤

新增圖框 / 貼紙的標準流程：

```bash
# 1. 設計師做好 frame.png 放進新目錄
mkdir frames/BOSCH-eshop
cp ~/Desktop/bosch-design.png frames/BOSCH-eshop/frame.png

# 2. 寫對應 layout.json（複製 M18-leadway 的當範本改）
cp frames/M18-leadway/layout.json frames/BOSCH-eshop/layout.json
# 編輯座標...

# 3. 跑一次驗證
node dist/cli.js --frame BOSCH-eshop --product samples/some.jpg --output /tmp/test.png

# 4. 滿意後加入 git
git add frames/BOSCH-eshop/
git commit -m "feat(frames): add BOSCH-eshop template"

# 5. 推到 GitHub 備份（AI agent：依上面規則先問使用者）
git push
```

注意：`fonts/NotoSansTC-Bold.ttf` 是 17MB 的字型檔，**有**進 git。如果未來覺得太大，可以考慮：
- 改放 Git LFS
- 或改寫成「初次 npm install 時用 postinstall script 下載」

但 v1 先這樣保持簡單。

---

## 專案結構

```
image_process/
├── src/                          # CLI 主程式
│   ├── cli.ts                    # argv parse + exit codes
│   ├── pipeline.ts               # 串接 layout → bg-removal → text → compose → sidecar
│   ├── compositor.ts             # sharp 純函數合成
│   ├── bg-removal.ts             # @imgly wrapper
│   ├── text-renderer.ts          # text-to-svg + autoFit
│   ├── layout-loader.ts          # Zod schema + 讀檔
│   ├── sidecar.ts                # JSON sidecar 寫入
│   └── types.ts                  # 跨模組型別
│
├── frames/                       # 圖框模板（使用者資料）
│   └── M18-leadway/
│       ├── frame.png
│       └── layout.json
│
├── stickers/                     # 共用貼紙（使用者資料）
│   └── new-sale.png
│
├── fonts/                        # 打包字型
│   └── NotoSansTC-Bold.ttf       # 實際是 OTF，副檔名沿用
│
├── scripts/
│   ├── prefetch-models.js        # 預下載 @imgly 模型
│   └── preprocess.py             # Python 去背 + 緊密裁切（uv inline deps）
│
├── test/
│   ├── fixtures/                 # 測試素材（小尺寸 fake assets）
│   ├── golden/                   # 視覺迴歸基準圖
│   └── *.spec.ts                 # 單元 + 整合 + 視覺迴歸測試
│
├── out/                          # CLI 輸出（gitignored，但 demo 有 -f 強制加入）
│
├── docs/superpowers/
│   ├── specs/                    # 設計文件（spec）
│   └── plans/                    # 實作計畫（plan）
│
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## 設計哲學（為什麼做這樣的選擇）

完整設計文件：`docs/superpowers/specs/2026-05-23-product-image-cli-design.md`

**核心原則**：
1. **精準可控優於彈性** — 一張 layout.json 描述清楚每個 slot，AI agent 看得懂、人類設計師看得懂
2. **模板登錄制** — 圖框由設計師用 PS/Illustrator/Canva 預製，CLI 只做合成。視覺身分下放
3. **無 stateful session** — 每次跑 CLI 都是一次性、確定性。sidecar JSON 是「歷史紀錄」不是「狀態」

**明確不做的事**（YAGNI）：
- Multi-sticker
- Batch mode（一次處理多張）
- HTML preview server
- 自動偵測圖框白色區域
- 字型 fallback
- 動態品牌主題（M18 紅、M12 黑）— 視覺身分下放到 frame
- `--replay` flag（agent 自己讀 sidecar JSON 重組 args 即可）
- GUI 包裝

---

## Troubleshooting

### 跑 CLI 出現 `objc[XXXXX]: Class GNotificationCenterDelegate is implemented in both ...`

這是 sharp 的 libvips 與 macOS 系統 glib 的衝突警告，**無害**，可忽略。

### 去背模型下載超慢 / 失敗

`@imgly/background-removal-node` 第一次跑會從 GitHub 抓 ~80MB 的 ONNX 模型到 `~/.cache/`。網路慢可能要 1-2 分鐘。

加速做法：
```bash
npm run prefetch-models
```

如果完全抓不下來，臨時可用 `--skip-bg` 跳過去背步驟，自己準備已透明的產品 PNG。

### 視覺迴歸測試 fail，但畫面看起來一樣

可能是亞 pixel 級的浮點誤差。檢查 `test/visual/visual-regression.spec.ts` 的 `THRESHOLD`，預設 1% 容忍度。如果差異 < 1% 還 fail，pixelmatch 的 per-pixel `threshold` 也可以調寬。

### 字型 measure 不準（autoFit 縮太多或不夠）

text-to-svg 的 `getMetrics` 對某些 CJK 字型可能不夠精確。可以調 `src/text-renderer.ts` 的 step size（目前 -1 px/迭代）。

---

## License

未指定 — 私有專案。
