#!/usr/bin/env python3
"""
Fix swapped brand assets and regenerate all icons properly.
Uses the original uploaded files as source.
"""
from PIL import Image, ImageDraw
import os

# Original uploaded files (source of truth)
ORIGINAL_LOGO = "CC_Logo_finalized_ee84e0cb.png"   # Horizontal banner (1878x592)
ORIGINAL_BANNER = "CC_Banner_7aff6134.png"         # Standalone emblem (1141x784)

# Output directories
BRAND_DIR = "public/brand"
ICONS_DIR = "public/icons"
PUBLIC_ROOT = "public"

os.makedirs(BRAND_DIR, exist_ok=True)
os.makedirs(ICONS_DIR, exist_ok=True)
os.makedirs(PUBLIC_ROOT, exist_ok=True)

def crop_whitespace(img, threshold=250):
    """Crop transparent/white borders from image."""
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    
    data = img.getdata()
    bbox = None
    width, height = img.size
    
    # Find top
    for y in range(height):
        for x in range(width):
            r, g, b, a = data[y * width + x]
            if a > 0 and (r < threshold or g < threshold or b < threshold):
                bbox = (0, y, width, height)
                break
        if bbox:
            break
    
    # Find bottom
    for y in range(height - 1, -1, -1):
        for x in range(width):
            r, g, b, a = data[y * width + x]
            if a > 0 and (r < threshold or g < threshold or b < threshold):
                bbox = (bbox[0], bbox[1], width, y + 1)
                break
        if bbox and bbox[3] > bbox[1]:
            break
    
    # Find left
    for x in range(width):
        for y in range(height):
            r, g, b, a = data[y * width + x]
            if a > 0 and (r < threshold or g < threshold or b < threshold):
                bbox = (x, bbox[1], width, bbox[3])
                break
        if bbox and bbox[2] > bbox[0]:
            break
    
    # Find right
    for x in range(width - 1, -1, -1):
        for y in range(height):
            r, g, b, a = data[y * width + x]
            if a > 0 and (r < threshold or g < threshold or b < threshold):
                bbox = (bbox[0], bbox[1], x + 1, bbox[3])
                break
        if bbox and bbox[2] > bbox[0]:
            break
    
    if bbox and bbox[2] > bbox[0] and bbox[3] > bbox[1]:
        return img.crop(bbox)
    return img

def white_to_transparent(img, threshold=250):
    """Convert white/near-white pixels to transparent."""
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    
    data = img.getdata()
    new_data = []
    for r, g, b, a in data:
        if a > 0 and r >= threshold and g >= threshold and b >= threshold:
            new_data.append((r, g, b, 0))
        else:
            new_data.append((r, g, b, a))
    
    img.putdata(new_data)
    return img

def add_white_rounded_bg(img, size, padding_ratio=0.12, radius_ratio=0.08):
    """
    Place logo on a white rounded-square background with padding.
    """
    canvas = Image.new('RGBA', (size, size), (255, 255, 255, 255))
    
    padding = int(size * padding_ratio)
    logo_size = size - 2 * padding
    
    logo_resized = img.resize((logo_size, logo_size), Image.LANCZOS)
    
    radius = int(size * radius_ratio)
    
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        [(0, 0), (size, size)],
        radius=radius,
        fill=(255, 255, 255, 255)
    )
    
    x = (size - logo_size) // 2
    y = (size - logo_size) // 2
    canvas.paste(logo_resized, (x, y), logo_resized)
    
    return canvas

def process_standalone_emblem():
    """
    The standalone emblem is in ORIGINAL_BANNER (1141x784).
    This should become cc-logo.png (the ~1:1 emblem).
    """
    print(f"Processing standalone emblem from: {ORIGINAL_BANNER}")
    img = Image.open(ORIGINAL_BANNER)
    print(f"  Original size: {img.size}, mode: {img.mode}")
    
    img = crop_whitespace(img)
    print(f"  After crop: {img.size}")
    
    img = white_to_transparent(img)
    
    # Save as cc-logo.png (the standalone emblem)
    logo_out = os.path.join(BRAND_DIR, "cc-logo.png")
    img.save(logo_out, "PNG", optimize=True)
    print(f"  Saved: {logo_out} ({img.size})")
    
    return img

def process_horizontal_banner():
    """
    The horizontal banner is in ORIGINAL_LOGO (1878x592).
    This should become cc-banner.png (horizontal: emblem + text).
    """
    print(f"Processing horizontal banner from: {ORIGINAL_LOGO}")
    img = Image.open(ORIGINAL_LOGO)
    print(f"  Original size: {img.size}, mode: {img.mode}")
    
    img = crop_whitespace(img)
    print(f"  After crop: {img.size}")
    
    img = white_to_transparent(img)
    
    # Save as cc-banner.png (horizontal banner)
    banner_out = os.path.join(BRAND_DIR, "cc-banner.png")
    img.save(banner_out, "PNG", optimize=True)
    print(f"  Saved: {banner_out} ({img.size})")
    
    return img

def generate_icons(emblem_img):
    """Generate all icon sizes from the standalone emblem."""
    for icon_size, out_name in [
        (64, "favicon.png"),
        (192, "icon-192.png"),
        (512, "icon-512.png"),
    ]:
        icon_img = add_white_rounded_bg(emblem_img, icon_size)
        icon_path = os.path.join(ICONS_DIR, out_name)
        icon_img.save(icon_path, "PNG", optimize=True)
        print(f"  Generated: {icon_path} ({icon_size}x{icon_size})")
        
        # Also copy favicon to public root
        if out_name == "favicon.png":
            public_favicon = os.path.join(PUBLIC_ROOT, "favicon.png")
            icon_img.save(public_favicon, "PNG", optimize=True)
            print(f"  Copied to: {public_favicon}")

if __name__ == "__main__":
    print("=" * 60)
    print("Fixing Swapped Brand Assets & Regenerating Icons")
    print("=" * 60)
    
    # Process standalone emblem -> cc-logo.png
    emblem = process_standalone_emblem()
    print()
    
    # Process horizontal banner -> cc-banner.png
    banner = process_horizontal_banner()
    print()
    
    # Generate icons from emblem
    print("Generating icons from standalone emblem...")
    generate_icons(emblem)
    
    print()
    print("=" * 60)
    print("Done!")
    print("=" * 60)
    
    # Verify final sizes
    print("\nFinal asset sizes:")
    for name in ["cc-logo.png", "cc-banner.png"]:
        img = Image.open(os.path.join(BRAND_DIR, name))
        print(f"  {name}: {img.size}")
    
    for name in ["favicon.png", "icon-192.png", "icon-512.png"]:
        img = Image.open(os.path.join(ICONS_DIR, name))
        print(f"  icons/{name}: {img.size}")