from PIL import Image, ImageDraw
import sys

def process_image(input_path, output_path, tolerance=50):
    try:
        img = Image.open(input_path).convert("RGBA")
        width, height = img.size
        center_x, center_y = width // 2, height // 2

        # Get the color of the center pixel
        # We assume the center area is the one to be removed.
        # Seed point can be adjusted if the white area is not exactly at the center.
        seed_point = (center_x, center_y)

        print(f"Processing image: {input_path}")
        print(f"Size: {width}x{height}")
        print(f"Seed point: {seed_point}")

        # Flood fill with transparent color
        # thresh is the tolerance.
        # (0, 0, 0, 0) is fully transparent.
        ImageDraw.floodfill(img, seed_point, (0, 0, 0, 0), thresh=tolerance)

        img.save(output_path)
        print(f"Successfully saved to {output_path}")

    except Exception as e:
        print(f"Error: {e}")
        sys.exit(1)

if __name__ == "__main__":
    process_image("S__90800241.jpg", "S__90800241_transparent.png")
