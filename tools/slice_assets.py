"""Cắt sprite sheet (nền trong suốt) thành từng file ảnh riêng.

Chạy:  python tools/slice_assets.py
Đọc assets/raw/sheet-cats-items.webp, ghi ra assets/cats/*.webp và assets/ui/*.webp.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
SHEET = ROOT / "assets/raw/sheet-cats-items.webp"
CAT_NAMES = ["orange", "white", "gray", "black", "calico", "siamese", "bluegray", "cream", "fluffy"]
ITEM_ROW_Y = 812  # phía dưới dòng này là hàng đồ vật


def components(alpha, dilate):
    lab, _ = nd.label(nd.binary_dilation(alpha, iterations=dilate))
    boxes = []
    for s in nd.find_objects(lab):
        h, w = s[0].stop - s[0].start, s[1].stop - s[1].start
        if h * w > 2000:
            boxes.append((s[0].start, s[1].start, s[0].stop, s[1].stop))
    return boxes


def save(img, box, path, size):
    y0, x0, y1, x1 = box
    crop = img.crop((x0, y0, x1, y1))
    crop.thumbnail((size, size), Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    crop.save(path, quality=90)
    print("saved", path.relative_to(ROOT), crop.size)


def main():
    img = Image.open(SHEET).convert("RGBA")
    alpha = np.array(img)[..., 3] > 20

    cat_alpha = alpha.copy()
    cat_alpha[ITEM_ROW_Y:] = False
    cats = components(cat_alpha, 6)
    # sắp theo hàng (y làm tròn) rồi theo x
    cats.sort(key=lambda b: (round(b[0] / 100), b[1]))
    assert len(cats) == 18, f"expected 18 cat sprites, got {len(cats)}"
    for i, box in enumerate(cats):
        name = CAT_NAMES[i // 2]
        state = "awake" if i % 2 == 0 else "asleep"
        save(img, box, ROOT / f"assets/cats/{name}-{state}.webp", 192)

    item_alpha = alpha.copy()
    item_alpha[:ITEM_ROW_Y] = False
    items = components(item_alpha, 2)
    named = {"house": None, "tray": None, "bed": None, "paw": None, "coin": None, "fish": None, "heart": None}
    for box in items:
        y0, x0, y1, x1 = box
        if x1 - x0 > 300:
            named["tray"] = box
        elif 780 < x0 < 830:
            named["house"] = box
        elif x0 < 50:
            named["bed"] = box
        elif 600 < x0 < 650:
            named["paw"] = box
        elif 1040 < x0 < 1060 and y1 - y0 < 100:
            named["coin"] = box
        elif 1140 < x0 < 1170:
            named["fish"] = box
        elif 1240 < x0 < 1270:
            named["heart"] = box
    for name, box in named.items():
        if box:
            save(img, box, ROOT / f"assets/ui/{name}.webp", 512 if name == "tray" else 256)


# Tile tường (sheet-tiles.webp): toạ độ đo tay vì các tấm viền dính liền nhau
TILE_SHEET = ROOT / "assets/raw/sheet-tiles.webp"
TILE_BOXES = {
    "stone": (515, 29, 627, 103),
    "plank-h1": (627, 29, 738, 103),
    "plank-h2": (292, 29, 403, 103),
    "plank-h3": (515, 665, 627, 750),
    "plank-v1": (101, 329, 180, 440),
    "plank-v2": (101, 216, 180, 328),
    "plank-v3": (1075, 104, 1162, 215),
}


def slice_tiles():
    img = Image.open(TILE_SHEET).convert("RGBA")
    for name, (x0, y0, x1, y1) in TILE_BOXES.items():
        out = ROOT / f"assets/tiles/{name}.webp"
        out.parent.mkdir(parents=True, exist_ok=True)
        img.crop((x0, y0, x1, y1)).save(out, quality=90)
        print("saved", out.relative_to(ROOT))
    # khối vuông bên trong: các mảnh rời nhau, tách theo vùng alpha
    alpha = np.array(img)[..., 3] > 40
    lab, _ = nd.label(alpha)
    k = 0
    for sl in nd.find_objects(lab):
        h, w = sl[0].stop - sl[0].start, sl[1].stop - sl[1].start
        if 80 < w < 140 and 80 < h < 140:
            k += 1
            img.crop((sl[1].start, sl[0].start, sl[1].stop, sl[0].stop)).save(ROOT / f"assets/tiles/block{k}.webp", quality=90)
            print("saved", f"assets/tiles/block{k}.webp")


def save_background():
    bg = Image.open(ROOT / "assets/raw/bg-garden.webp").convert("RGB")
    bg.save(ROOT / "assets/ui/bg-garden.webp", quality=82)
    print("saved assets/ui/bg-garden.webp", bg.size)


if __name__ == "__main__":
    main()
    slice_tiles()
    save_background()
