"""Download product cover photos + site photos from rower.in.ua and convert to optimized WebP.

Usage: python3 tools/fetch_images.py
Product covers -> src/static/img/p/<id>.webp (600x450, cover crop)
"""
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
BASE = "https://rower.in.ua"
OUT = ROOT / "src" / "static" / "img"


def get(path):
    for _ in range(4):
        try:
            req = urllib.request.Request(BASE + urllib.parse.quote(path), headers={"User-Agent": "Mozilla/5.0"})
            return urllib.request.urlopen(req, timeout=60).read()
        except Exception:
            pass
    return None


def save_webp(data, dest, size=None, width=None, q=72):
    im = Image.open(io.BytesIO(data))
    im = ImageOps.exif_transpose(im).convert("RGB")
    if size:
        im = ImageOps.fit(im, size, Image.LANCZOS, centering=(0.5, 0.5))
    elif width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=q, method=6)
    return im.size


def product_cover(p):
    dest = OUT / "p" / f"{p['id']}.webp"
    if dest.exists():
        return
    src = p["images"][0] if p["images"] else p["thumb"]
    data = get(src) or get(p["thumb"])
    if data:
        save_webp(data, dest, size=(600, 450), q=70)
    else:
        print("FAILED", p["id"])


SITE = {
    # shop photos (contacts page)
    "/images/20230301_095933.jpg": ("shop/exterior", 1600),
    "/images/20220803_112500.jpg": ("shop/hall-1", 1600),
    "/images/20220810_161806.jpg": ("shop/hall-2", 1600),
    "/images/20230110_164501.jpg": ("shop/kids", 1600),
    "/images/20220930_155324.jpg": ("shop/hall-3", 1600),
    "/images/vel_opt_ua.jpg": ("shop/details", 800),
}

if __name__ == "__main__":
    import urllib.parse  # noqa
    products = json.loads((ROOT / "src" / "data" / "products.json").read_text())
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(product_cover, products))
    for src, (name, w) in SITE.items():
        data = get(src)
        save_webp(data, OUT / f"{name}.webp", width=w, q=74)
        save_webp(data, OUT / f"{name}-sm.webp", width=760, q=70)
    for i in range(1, 25):
        data = get(f"/vidg/Screenshot_{i}.png")
        if data:
            save_webp(data, OUT / "reviews" / f"r{i}.webp", width=900, q=80)
    print("done")
