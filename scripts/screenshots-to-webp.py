#!/usr/bin/env python3
"""One-off: convert the homepage screenshots in public/screenshots/ from PNG to WebP (quality 85).

Run it AFTER every PNG has passed the privacy gate in docs/homepage-rebuild/README.md (no real names or emails, no
passwords, tokens or keys, no card or bank numbers, no address bar or bookmarks, no account banners). It never edits
pixels: it only re-encodes them, and drops metadata (EXIF, text chunks) on the way.

    python3 scripts/screenshots-to-webp.py            # convert, and remove each PNG whose WebP is smaller
    python3 scripts/screenshots-to-webp.py --keep-png # convert, keep the PNGs
    python3 scripts/screenshots-to-webp.py --dir some/folder

It prints each file's real width and height and a PRODUCT_SHOTS entry to paste into src/lib/productShots.ts. The alt
text and caption are left empty on purpose: write them after looking at the image (say what the screen shows).
Needs Pillow with WebP support (pip install pillow); no runtime dependency is added to the app.
"""
import argparse
import os
import sys

from PIL import Image

# Keep in step with SHOT_FILES in src/lib/productShots.ts.
EXPECTED = {"crm": "crm.png", "projects": "projects.png", "quotes": "quotes.png", "invoices": "invoices.png", "team": "team.png"}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dir", default=os.path.join(os.path.dirname(__file__), "..", "public", "screenshots"))
    ap.add_argument("--keep-png", action="store_true", help="keep each PNG even when its WebP is smaller")
    ap.add_argument("--quality", type=int, default=85)
    args = ap.parse_args()
    folder = os.path.abspath(args.dir)

    entries, missing = [], []
    for shot_id, png_name in EXPECTED.items():
        png = os.path.join(folder, png_name)
        if not os.path.exists(png):
            missing.append(png_name)
            continue
        webp = png[:-4] + ".webp"
        with Image.open(png) as im:
            width, height = im.size
            rgb = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
            rgb.save(webp, "WEBP", quality=args.quality, method=6)  # no exif= argument: metadata is not copied
        png_size, webp_size = os.path.getsize(png), os.path.getsize(webp)
        kept = args.keep_png or webp_size >= png_size
        if not kept:
            os.remove(png)
        print(f"{png_name}: {width}x{height}, PNG {png_size // 1024} KB -> WebP {webp_size // 1024} KB"
              f" ({'PNG kept' if kept else 'PNG removed'})")
        entries.append(f"  {{ id: '{shot_id}', file: '{os.path.basename(webp)}', alt: '', caption: '', width: {width}, height: {height} }},")

    if missing:
        print("Missing (skipped): " + ", ".join(missing))
    if entries:
        print("\nPaste into PRODUCT_SHOTS in src/lib/productShots.ts, then write each alt and caption:\n")
        print("\n".join(entries))
    else:
        print("No screenshots found in " + folder)
    return 0


if __name__ == "__main__":
    sys.exit(main())
