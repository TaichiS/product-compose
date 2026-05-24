# product-compose

> **立威五金工具 蝦皮主圖製圖 CLI** — 內部工具，給經銷商系列商品產生一致風格的蝦皮主圖。

確定性產品疊圖工具：把預先設計好的圖框（含品牌邊框、Milwaukee/LEADWAY 等視覺身分）疊上產品照、選用的標題條、貼紙、中文副標題，輸出 1:1 蝦皮主圖規格。

**核心承諾**：同樣的輸入永遠產出同樣的輸出。不是「AI 生成」那種會變形、字會亂掉的圖片，而是把資產精準合成在一起。

---

## 給 AI Agent

完整操作手冊在 **[SKILL.md](./SKILL.md)** — 包含 CLI 參數、兩條工作流、Slot 座標模型、新增圖框流程、push 規則等。AI agent 只需要讀這份就能完整使用，不用讀 `src/`。

---

## Demo

`out/M18-JS2000-demo.png` 是真實 E2E demo：Milwaukee M18 JS-2000 起動電源 + LEADWAY 經銷商圖框 + 「新発售」貼紙。

```bash
# 兩步驟（推薦路線：產品圖最突出）
uv run scripts/preprocess.py samples/M18_JS2000-0--Hero_1.webp /tmp/tight.png --padding 8
node dist/cli.js \
  --frame M18-leadway \
  --product /tmp/tight.png \
  --subtitle "M18 JS-2000 起動電源" \
  --sticker new-sale \
  --skip-bg \
  --output out/M18-JS2000-demo.png
```

---

## 環境需求

| 項目 | 版本 |
|------|------|
| Node.js | >= 20.0.0 |
| Python（路線 B 需要） | >= 3.10，配 `uv`（`brew install uv`） |
| macOS / Linux | 主要支援平台（Windows 沒測過） |
| 磁碟空間 | ~500MB（含 node_modules + 字型 + ONNX 模型快取） |

---

## 安裝

```bash
# 1. Node 依賴
npm install

# 2.（可選）預先下載 @imgly 去背模型
npm run prefetch-models

# 3. 編譯 TypeScript
npx tsc

# 4. 驗證所有測試通過
npm test
```

---

## 專案結構

```
image_process/
├── SKILL.md                      # AI agent 操作手冊 ⭐
├── README.md                     # 本檔（人類用）
│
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
├── frames/                       # 圖框模板（資料）
│   └── M18-leadway/
│       ├── frame.png
│       └── layout.json
│
├── stickers/                     # 共用貼紙（資料）
│   └── new-sale.png
│
├── fonts/
│   └── NotoSansTC-Bold.ttf       # 副檔名沿用，實際是 OTF
│
├── scripts/
│   ├── prefetch-models.js        # 預下載 @imgly 模型
│   └── preprocess.py             # Python 去背 + 緊密裁切
│
├── samples/                      # 測試與 demo 用原始素材
│
├── test/
│   ├── fixtures/                 # 小尺寸測試素材
│   ├── golden/                   # 視覺迴歸基準圖
│   └── *.spec.ts                 # 單元 + 整合 + 視覺迴歸
│
├── out/                          # CLI 輸出（gitignored，demo 例外）
│
├── docs/superpowers/
│   ├── specs/                    # 設計文件
│   └── plans/                    # 實作計畫
│
└── deprecated/                   # 舊 Python + HTML 原型（考古用）
```

---

## 設計哲學

完整 spec：`docs/superpowers/specs/2026-05-23-product-image-cli-design.md`

核心原則：
1. **精準可控優於彈性** — 一張 layout.json 描述清楚每個 slot，AI agent 看得懂、人類設計師看得懂
2. **模板登錄制** — 圖框由設計師用 PS/Illustrator/Canva 預製，CLI 只做合成
3. **無 stateful session** — 每次跑都是一次性、確定性。sidecar JSON 是「歷史紀錄」不是「狀態」

明確不做的事（YAGNI）：
- Multi-sticker、batch mode、HTML preview server
- 自動偵測圖框白色區域
- 動態品牌主題、字型 fallback
- GUI 包裝

---

## 測試

```bash
npm test                       # 全部測試
npm run test:watch             # Watch mode
npm run test:update-golden     # 故意更動輸出後刷新視覺迴歸基準
```

視覺迴歸基準圖在 `test/golden/`，差異 > 1% 就 fail。修改了會影響輸出的東西（fixture、compositor 演算法、字型）後：
1. 跑 `npm test` → 視覺迴歸 fail（預期）
2. 用 `open test/golden/` 視覺檢視差異
3. 確認 OK → `npm run test:update-golden`
4. 把新的 `test/golden/*.png` commit

---

## 開發 workflow

### Remote 設定

已連到 `git@github.com:TaichiS/product-compose.git`（main 分支）。

```bash
git status                      # 看目前狀態
git log --oneline               # 看歷史

# 開發流程
# 1. 改檔案
# 2. 跑測試
npm test
# 3. 看 diff
git diff
# 4. 加入（建議列特定路徑）
git add src/some-file.ts test/some-file.spec.ts
# 5. Commit
git commit -m "feat(scope): 簡述"
# 6. 推 GitHub（AI agent：依 SKILL.md 規則先問使用者）
git push
```

### Commit 訊息格式（conventional commits）

```
<type>(<scope>): <subject>

types: feat, fix, refactor, test, docs, chore
scopes: layout-loader, compositor, text-renderer, bg-removal, pipeline, cli, sidecar, fixtures, ...
```

### Git 追蹤範圍

`.gitignore` 排除：`node_modules/`、`dist/`、`out/`、`*.tsbuildinfo`、`.DS_Store`、`*.log`。

會進 git 的：`frames/`、`stickers/`、`samples/`、`fonts/`、`src/`、`test/`、`docs/`、`scripts/`、`deprecated/`。

新增圖框 / 貼紙的詳細流程在 [SKILL.md](./SKILL.md)。

---

## Troubleshooting

### `objc[XXXXX]: Class GNotificationCenterDelegate ...` 警告

sharp 的 libvips 與 macOS 系統 glib 衝突警告，**無害**，可忽略。

### 去背模型下載超慢 / 失敗

- 路線 A 模型：`@imgly/background-removal-node` 抓到 `~/.cache/imgly/`（~80MB）
- 路線 B 模型：`rembg` 抓 U²-Net 到 `~/.u2net/`（~176MB）

加速：`npm run prefetch-models`。臨時繞過：用 `--skip-bg` 並自備透明 PNG。

### 視覺迴歸測試 fail 但看起來一樣

亞 pixel 級浮點誤差。檢查 `test/visual/visual-regression.spec.ts` 的 `THRESHOLD`（預設 1%）或 pixelmatch 的 per-pixel `threshold`。

### 字型 measure 不準（autoFit 縮太多或不夠）

text-to-svg 對某些 CJK 字型不夠精確。調 `src/text-renderer.ts` 的 step size（目前 -1 px/iter）。

### Frame 看起來下半部「空白」

很多圖框中央是**完全透明**的，preview 軟體把透明渲染成白底，誤導判斷。用 sharp 掃描 alpha 確認再調 layout（步驟見 [SKILL.md](./SKILL.md) 的「診斷視覺空白陷阱」一節）。

---

## License

未指定 — 私有專案（立威五金內部工具）。
