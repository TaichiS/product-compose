from PIL import Image
import numpy as np
import json

def detect_product_bounds(image_path, white_threshold=240, edge_padding=5):
    """
    偵測產品圖片中實際產品的邊界框（支援白色背景）

    Args:
        image_path: 圖片路徑
        white_threshold: 白色閾值（0-255），高於此值視為白色背景
        edge_padding: 邊界額外padding（像素）

    Returns:
        dict: 包含邊界框信息和建議縮放比例
    """
    img = Image.open(image_path).convert("RGB")  # 轉為 RGB
    width, height = img.size

    # 轉換為 numpy array
    img_array = np.array(img)

    # 方法 1: 使用顏色距離判斷（距離純白色的距離）
    white = np.array([255, 255, 255])
    color_distance = np.sqrt(np.sum((img_array - white) ** 2, axis=2))

    # 非白色區域
    mask_color = color_distance > (255 - white_threshold)

    # 方法 2: 使用灰度值（可選）
    gray = np.mean(img_array, axis=2)
    mask_gray = gray < white_threshold

    # 組合兩種方法
    mask = mask_color | mask_gray

    print(f"偵測到 {mask.sum()} 個非白色像素 (總共 {width * height} 像素)")
    print(f"產品像素佔比: {mask.sum() / (width * height) * 100:.1f}%")

    # 找出所有非背景像素的行和列
    rows = np.any(mask, axis=1)
    cols = np.any(mask, axis=0)

    if not rows.any() or not cols.any():
        print("警告：未偵測到產品區域，使用整張圖片")
        return create_default_result(width, height)

    # 找出邊界
    y_indices = np.where(rows)[0]
    x_indices = np.where(cols)[0]

    y_min, y_max = y_indices[0], y_indices[-1]
    x_min, x_max = x_indices[0], x_indices[-1]

    # 加上 padding（但不超出圖片範圍）
    y_min = max(0, y_min - edge_padding)
    y_max = min(height - 1, y_max + edge_padding)
    x_min = max(0, x_min - edge_padding)
    x_max = min(width - 1, x_max + edge_padding)

    # 計算邊界框
    bounds_width = x_max - x_min + 1
    bounds_height = y_max - y_min + 1

    # 計算產品佔圖片的比例
    content_ratio = (bounds_width * bounds_height) / (width * height)

    # 判斷產品形狀（瘦高或矮胖）
    aspect_ratio = bounds_width / bounds_height
    is_tall = aspect_ratio < 0.8  # 高度明顯大於寬度
    is_wide = aspect_ratio > 1.2  # 寬度明顯大於高度

    # 計算建議的縮放比例
    # 假設目標顯示區域是 600x600，並且要留一些邊距
    target_container = 800  # 整個畫布大小
    target_size = 600  # 希望產品佔用的最大空間
    padding = 50  # 留一些邊距

    # 計算需要的縮放比例，使得產品的最長邊填滿目標區域
    max_product_dimension = max(bounds_width, bounds_height)
    min_product_dimension = min(bounds_width, bounds_height)

    # 策略：讓最長邊佔滿 target_size - padding*2
    suggested_scale = (target_size - padding * 2) / max_product_dimension
    suggested_display_size = int(max_product_dimension * suggested_scale)

    # 計算縮放後產品在畫布中的建議位置（居中偏上）
    scaled_width = bounds_width * suggested_scale
    scaled_height = bounds_height * suggested_scale
    suggested_x = (target_container - scaled_width) / 2
    suggested_y = (target_container - scaled_height) / 2 - 50  # 偏上一點

    result = {
        "original_size": {
            "width": width,
            "height": height
        },
        "bounds": {
            "x": int(x_min),
            "y": int(y_min),
            "width": int(bounds_width),
            "height": int(bounds_height)
        },
        "center": {
            "x": int((x_min + x_max) / 2),
            "y": int((y_min + y_max) / 2)
        },
        "content_ratio": float(content_ratio),
        "aspect_ratio": float(aspect_ratio),
        "is_tall": bool(is_tall),
        "is_wide": bool(is_wide),
        "suggested_scale": float(suggested_scale),
        "suggested_display_size": suggested_display_size,
        "suggested_position": {
            "x": int(suggested_x),
            "y": int(suggested_y)
        },
        "scaled_dimensions": {
            "width": int(scaled_width),
            "height": int(scaled_height)
        }
    }

    return result

def create_default_result(width, height):
    """創建預設結果（當無法偵測到產品時）"""
    return {
        "original_size": {"width": width, "height": height},
        "bounds": {"x": 0, "y": 0, "width": width, "height": height},
        "center": {"x": width // 2, "y": height // 2},
        "content_ratio": 1.0,
        "aspect_ratio": 1.0,
        "is_tall": False,
        "is_wide": False,
        "suggested_scale": 1.0,
        "suggested_display_size": max(width, height),
        "suggested_position": {"x": 100, "y": 150},
        "scaled_dimensions": {"width": width, "height": height}
    }

if __name__ == "__main__":
    import sys

    image_path = "M18_JS2000-0--Hero_1.webp"
    if len(sys.argv) > 1:
        image_path = sys.argv[1]

    # 可以調整閾值
    threshold = 240
    if len(sys.argv) > 2:
        threshold = int(sys.argv[2])

    result = detect_product_bounds(image_path, white_threshold=threshold)

    print("\n===== 產品邊界偵測結果 =====")
    print(f"原始圖片大小: {result['original_size']['width']}x{result['original_size']['height']}")
    print(f"產品邊界框: x={result['bounds']['x']}, y={result['bounds']['y']}, "
          f"寬={result['bounds']['width']}, 高={result['bounds']['height']}")
    print(f"產品中心點: ({result['center']['x']}, {result['center']['y']})")
    print(f"內容佔比: {result['content_ratio']*100:.1f}%")
    print(f"寬高比: {result['aspect_ratio']:.2f}")

    if result['is_tall']:
        print("產品形狀: 瘦高型 📏")
    elif result['is_wide']:
        print("產品形狀: 矮胖型 ↔️")
    else:
        print("產品形狀: 接近正方形 ⬜")

    print(f"\n===== 自動化建議 =====")
    print(f"建議縮放比例: {result['suggested_scale']:.2f}x")
    print(f"建議顯示大小: {result['suggested_display_size']}px")
    print(f"建議位置: ({result['suggested_position']['x']}, {result['suggested_position']['y']})")
    print(f"縮放後尺寸: {result['scaled_dimensions']['width']}x{result['scaled_dimensions']['height']}")

    # 輸出 JSON 格式（方便前端使用）
    print("\n===== JSON 格式 =====")
    print(json.dumps(result, indent=2))
