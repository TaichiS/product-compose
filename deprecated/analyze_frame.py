from PIL import Image
import numpy as np
import json

def analyze_frame(frame_path):
    """
    分析外框圖片，找出透明區域的位置
    """
    img = Image.open(frame_path).convert("RGBA")
    width, height = img.size

    img_array = np.array(img)
    alpha = img_array[:, :, 3]

    # 找出透明區域（alpha < 128 視為透明）
    transparent_mask = alpha < 128

    print(f"外框圖片大小: {width}x{height}")
    print(f"透明像素數: {transparent_mask.sum()}")
    print(f"透明區域佔比: {transparent_mask.sum() / (width * height) * 100:.1f}%")

    # 找出透明區域的邊界
    rows = np.any(transparent_mask, axis=1)
    cols = np.any(transparent_mask, axis=0)

    if rows.any() and cols.any():
        y_indices = np.where(rows)[0]
        x_indices = np.where(cols)[0]

        y_min, y_max = y_indices[0], y_indices[-1]
        x_min, x_max = x_indices[0], x_indices[-1]

        trans_width = x_max - x_min + 1
        trans_height = y_max - y_min + 1

        print(f"\n透明區域邊界:")
        print(f"  X: {x_min} - {x_max} (寬度: {trans_width})")
        print(f"  Y: {y_min} - {y_max} (高度: {trans_height})")
        print(f"  中心點: ({(x_min + x_max) // 2}, {(y_min + y_max) // 2})")

        # 計算可用空間（留一些 padding）
        padding = 30
        usable_width = trans_width - padding * 2
        usable_height = trans_height - padding * 2
        usable_x = x_min + padding
        usable_y = y_min + padding

        print(f"\n建議可用區域 (padding={padding}):")
        print(f"  X: {usable_x} - {x_max - padding} (寬度: {usable_width})")
        print(f"  Y: {usable_y} - {y_max - padding} (高度: {usable_height})")

        result = {
            "frame_size": {"width": width, "height": height},
            "transparent_area": {
                "x": int(x_min),
                "y": int(y_min),
                "width": int(trans_width),
                "height": int(trans_height),
                "center_x": int((x_min + x_max) // 2),
                "center_y": int((y_min + y_max) // 2)
            },
            "usable_area": {
                "x": int(usable_x),
                "y": int(usable_y),
                "width": int(usable_width),
                "height": int(usable_height),
                "padding": padding
            }
        }

        print("\n===== JSON 格式 =====")
        print(json.dumps(result, indent=2))

        return result
    else:
        print("未找到透明區域！")
        return None

if __name__ == "__main__":
    analyze_frame("S__90800241_transparent.png")
