#!/usr/bin/env python3
"""
Normalise the Capacity Connect brand assets already in public/brand/.

The raw artwork is a raster image on a near-white paper background. This
script:
  1. Keys the white background out to clean transparent RGBA (with edge
     un-mixing so no white halo remains).
  2. Tightly crops to the visible artwork bounds.
  3. Centres the standalone emblem on a square transparent canvas.
  4. Regenerates the PWA icons from that emblem inside a white rounded-square
     badge with ~14% padding.

The script is idempotent: if a file is already transparent it is only
re-cropped / re-padded, never keyed a second time.
"""
from PIL import Image, ImageDraw
import numpy as np

BRAND_DIR = "public/brand"
ICONS_DIR = "public/icons"
PUBLIC_ROOT = "public"

ICON_SIZES = [
    (64, "favicon.png"),
    (192, "icon-192.png"),
    (512, "icon-512.png"),
]
ICON_PADDING_RATIO = 0.14
ICON_RADIUS_RATIO = 0.22


def key_white_background(img: Image.Image) -> Image.Image:
    """Turn the near-white paper background transparent and un-mix edges."""
    rgba = img.convert("RGBA")
    arr = np.asarray(rgba, dtype=np.float32)

    # Already keyed (for example a re-run of this script): keep alpha as-is.
    if arr[:, :, 3].min() < 250:
        return rgba

    rgb = arr[:, :, :3]
    min_channel = rgb.min(axis=2)

    # Standard white-matte removal: for a pixel C = alpha * F + (1-alpha) * W,
    # alpha is the largest channel distance from white and F is recovered by
    # un-mixing. Background paper noise (min-channel >= 247) is clamped to 0.
    darkness = 255.0 - min_channel
    alpha = np.where(min_channel >= 247, 0.0, darkness / 255.0)

    safe_alpha = np.where(alpha > 0, alpha, 1.0)[:, :, None]
    foreground = (rgb - (1.0 - alpha[:, :, None]) * 255.0) / safe_alpha
    foreground = np.clip(foreground, 0.0, 255.0)

    out = np.zeros_like(arr)
    out[:, :, :3] = np.where(alpha[:, :, None] > 0, foreground, 0.0)
    out[:, :, 3] = np.round(alpha * 255.0)
    return Image.fromarray(out.astype(np.uint8), "RGBA")


def tight_crop(img: Image.Image) -> Image.Image:
    """Crop to the bounds of pixels with any visible alpha."""
    alpha = np.asarray(img.getchannel("A"))
    ys, xs = np.where(alpha > 0)
    if len(xs) == 0:
        return img
    return img.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def square_canvas(img: Image.Image) -> Image.Image:
    """Centre an image on a square transparent canvas without scaling it."""
    side = max(img.size)
    if img.size == (side, side):
        return img
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(
        img,
        ((side - img.width) // 2, (side - img.height) // 2),
    )
    return canvas


def make_icon(emblem: Image.Image, size: int) -> Image.Image:
    """Place the emblem on a white rounded-square badge with ~14% padding."""
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        [(0, 0), (size - 1, size - 1)],
        radius=round(size * ICON_RADIUS_RATIO),
        fill=(255, 255, 255, 255),
    )

    padding = round(size * ICON_PADDING_RATIO)
    content = size - 2 * padding
    scale = min(content / emblem.width, content / emblem.height)
    target = (max(1, round(emblem.width * scale)), max(1, round(emblem.height * scale)))
    resized = emblem.resize(target, Image.LANCZOS)
    canvas.alpha_composite(
        resized,
        ((size - target[0]) // 2, (size - target[1]) // 2),
    )
    return canvas


def main() -> None:
    logo_path = f"{BRAND_DIR}/cc-logo.png"
    banner_path = f"{BRAND_DIR}/cc-banner.png"

    logo = key_white_background(Image.open(logo_path))
    logo = square_canvas(tight_crop(logo))
    logo.save(logo_path, "PNG", optimize=True)
    print(f"cc-logo.png: {logo.size}")

    banner = key_white_background(Image.open(banner_path))
    banner = tight_crop(banner)
    banner.save(banner_path, "PNG", optimize=True)
    print(f"cc-banner.png: {banner.size}")

    for size, name in ICON_SIZES:
        icon = make_icon(logo, size)
        icon.save(f"{ICONS_DIR}/{name}", "PNG", optimize=True)
        print(f"icons/{name}: {icon.size}")
        if name == "favicon.png":
            icon.save(f"{PUBLIC_ROOT}/favicon.png", "PNG", optimize=True)
            print(f"favicon.png: {icon.size}")


if __name__ == "__main__":
    main()
