# SKILL: 立威五金工具蝦皮製圖 CLI

> AI agent 專用操作手冊。讀這份就能完整使用，不需要讀 `src/` 程式碼。
>
> 給人類看的專案介紹、安裝、開發流程在 `README.md`。

---

## 你的任務

幫使用者（立威五金五金工具蝦皮賣家）製作蝦皮商品主圖。每張圖是 1:1 正方形（800×800 起跳），把預先設計好的圖框（含品牌邊框與裝飾）疊上產品照、選用的標題條、貼紙、和中文副標題。

整個流程是**確定性**的：相同輸入永遠相同輸出。沒有變形、沒有亂碼。

---

## 一行範例（最常用）

```bash
node dist/cli.js \
  --frame M18-leadway \
  --product samples/photo.jpg \
  --subtitle "M18 JS-2000 起動電源" \
  --sticker new-sale \
  --output out/result.png
```

成功會輸出 `OK: out/result.png` 並產生對應 `.json` sidecar。

---

## 兩條工作流：先選一條

### 路線 A：CLI 內建去背（一步）

最快，產品 padding 可能讓視覺份量偏小。適合快速試作。

```bash
node dist/cli.js \
  --frame M18-leadway \
  --product samples/photo.jpg \
  --subtitle "..." \
  --output out/result.png
```

首次跑會下載 ~80MB ONNX 模型到 `~/.cache/imgly/`，後續秒回。

### 路線 B：Python preprocess + CLI（兩步，推薦）

先用 `scripts/preprocess.py` 緊密裁切，產品視覺份量最大。

```bash
# 1. 預處理：去背 + 裁到非透明邊界 + padding
uv run scripts/preprocess.py samples/photo.jpg /tmp/tight.png --padding 8

# 2. 合成（用 --skip-bg 避免重複去背）
node dist/cli.js \
  --frame M18-leadway \
  --product /tmp/tight.png \
  --subtitle "..." \
  --skip-bg \
  --output out/result.png
```

Python 端首次跑會下載 ~176MB U²-Net 模型到 `~/.u2net/`。

---

## CLI 完整參數

| Flag | 必要 | 說明 |
|------|------|------|
| `--frame <name>` | ✅ | 模板名稱，解析為 `frames/<name>/` |
| `--product <path>` | ✅ | 產品照路徑（jpg/png/webp） |
| `--output <path>` | ✅ | 輸出檔路徑（PNG/JPG by 副檔名） |
| `--title-bar <path>` | ❌ | 預先做好的樣式化標題條 PNG |
| `--sticker <name\|path>` | ❌ | 不含 `/` 或 `.png` 則解析為 `stickers/<name>.png`；否則當路徑 |
| `--subtitle <text>` | ❌ | 動態渲染的中文小標題（CLI 用 text-to-svg 渲染） |
| `--skip-bg` | ❌ | 跳過去背（產品照已透明），路線 B 必加 |
| `--no-sidecar` | ❌ | 不寫 sidecar JSON（預設會寫） |
| `--no-overwrite` | ❌ | 已存在則不覆寫 |
| `--size <px>` | ❌ | 覆寫輸出尺寸（1:1 強制），預設讀 layout.json 的 `canvas.width` |

---

## Exit Codes

| Code | 意義 | 處理 |
|------|------|------|
| 0 | 成功 | 讀 output 進一步檢視 |
| 1 | 參數錯誤 / 檔案找不到 | 檢查 `--product`、`--frame` 路徑 |
| 2 | layout.json 錯誤（語法、schema、slot 越界） | 讀 stderr，修 layout.json |
| 3 | 去背模型失敗 | 試 `--skip-bg`，或檢查網路 |
| 4 | 字型找不到 | 檢查 `fonts/` 目錄 |
| 5 | CLI 給了某 layer 但 layout 沒對應 slot | 移除該 flag 或在 layout.json 加 slot |
| 6 | 輸出檔已存在 + `--no-overwrite` | 刪舊檔或別用此 flag |

---

## Slot 座標心智模型

`layout.json` 用「畫布絕對座標」描述每個 slot：

```
canvas: 800×800（最終輸出尺寸）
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

- `x`, `y` 是 slot 左上角座標（pixels）
- `w`, `h` 是 slot 寬高
- `x + w` 不可超過 `canvas.width`（會 exit 2）
- `fit: "contain"`（預設）等比例縮放塞入，留白透明
- 圖層 z-order 固定：frame（底）→ product → title_bar → sticker → subtitle（頂）

### 範例 layout.json

```json
{
  "canvas": { "width": 800, "height": 800 },
  "frame": "frame.png",
  "slots": {
    "product": {
      "x": 120, "y": 170, "w": 560, "h": 500,
      "fit": "contain", "anchor": "center"
    },
    "sticker": {
      "x": 50, "y": 150, "w": 180, "h": 130
    },
    "subtitle": {
      "x": 410, "y": 105, "w": 330,
      "font": "NotoSansTC-Bold", "size": 32,
      "color": "#FFFFFF", "align": "left", "autoFit": true
    }
  }
}
```

---

## 微調工作流

不滿意輸出？兩種改法：

### 改 layout.json（座標微調）

```bash
# 例如把產品再大一點、稍微下移
# frames/M18-leadway/layout.json
"product": { "x": 100, "y": 200, "w": 600, "h": 500, ... }
```

改完直接重跑 CLI 即可，沒有 build 步驟（layout.json 是 runtime 載入的資料）。

### 改 CLI 參數

- 換 subtitle 文字
- 拿掉 sticker 或 title-bar
- 加 `--skip-bg`（產品照已去背）

### 觀察輸出

每次重跑後讀回 `--output` 路徑的 PNG 看效果。一張圖跑 1-5s（含去背），可以快速迭代。

---

## Sidecar JSON：讀回上次設定

每次出圖會在 `--output` 旁產一份 `.json`：

```
out/M18-JS2000-demo.png
out/M18-JS2000-demo.json
```

JSON 內容：
- `cli_args`：上次用的所有 CLI 參數
- `resolved_paths`：實際讀了哪些檔案
- `timestamp`：什麼時候出的

微調時可以讀回此 JSON，改一兩個欄位，重組 CLI 指令再跑。

---

## 重要：診斷「視覺空白」陷阱

如果使用者抱怨「圖片下半部有大量空白」，**別馬上動 layout**——先確認 frame.png 的實際內容分布。

常見情況：很多圖框的中央區域是**完全透明**的（不是白色），preview 軟體把透明渲染成白底而誤導判斷。

```bash
# 用 sharp 掃描中央列的 alpha 分布
node -e "
import('sharp').then(async s => {
  const { data, info } = await s.default('frames/M18-leadway/frame.png').raw().toBuffer({resolveWithObject: true});
  for (let y = 0; y < info.height; y += 20) {
    const idx = (y * info.width + 400) * 4;
    console.log('y=' + y, 'alpha=' + data[idx+3]);
  }
});
"
```

如果中央 alpha=0 範圍很大，product slot 可以放心向下擴展（例如 `h: 500` 而非 `h: 380`），讓產品填滿透明區。

---

## 新增圖框模板

```bash
# 1. 設計師（人類）做好 frame.png 放進新目錄
mkdir frames/BOSCH-eshop
cp ~/Desktop/bosch-design.png frames/BOSCH-eshop/frame.png

# 2. 複製現有 layout.json 當範本，改座標
cp frames/M18-leadway/layout.json frames/BOSCH-eshop/layout.json

# 3. 跑驗證
node dist/cli.js --frame BOSCH-eshop --product samples/some.jpg --output /tmp/test.png

# 4. 加入 git
git add frames/BOSCH-eshop/
git commit -m "feat(frames): add BOSCH-eshop template"
```

---

## ⚠️ 重要規則：push 前要先問使用者

**Commit 是本地動作，可以自己做；但 `git push` 是把變更推到公開 GitHub，必須先問使用者。**

特別是以下情境，**一律先問再 push**：

- 一次有 **多個檔案** 變更（>2 個檔案）
- 新增了**圖框模板**（`frames/<new-name>/`）或**貼紙**（`stickers/*.png`）
- 修改了**任何 spec / plan / README / SKILL.md**
- 修改了 `src/` 底下的程式碼
- 修改了**測試**（包括 golden images）

建議的 push 詢問格式：

> 「我做了以下變更：[列表]，跑過 `npm test` 全綠。是否推到 GitHub？」

讓使用者有機會 review diff 後再放行。

---

## 其他文件位置

- **設計文件 (Spec)**：`docs/superpowers/specs/2026-05-23-product-image-cli-design.md`
- **實作計畫 (Plan)**：`docs/superpowers/plans/2026-05-23-product-image-cli.md`
- **人類專案介紹**：`README.md`
