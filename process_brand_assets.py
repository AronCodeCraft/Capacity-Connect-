#!/usr/bin/env python3
"""
Process brand assets for Capacity Connect:
1. Crop excess whitespace around both images
2. Convert white (#FFFFFF) background to transparent
3. Save optimized versions
4. Generate icon sizes from logo with white rounded-square background
"""
from PIL import Image, ImageDraw
import os

# Input files (copied from uploads)
LOGO_INPUT = "CC_Logo_finalized_ee84e0cb.png"
BANNER_INPUT = "CC_Banner_7aff6134.png"

# Output directories
BRAND_DIR = "public/brand"
ICONS_DIR = "public/icons"

os.makedirs(BRAND_DIR, exist_ok=True)
os.makedirs(ICONS_DIR, exist_ok=True)

def crop_whitespace(img, threshold=250):
    """Crop transparent/white borders from image."""
    # Convert to RGBA if not already
    if img.mode != 'RGBA':
        img = img.convert('RGBA')
    
    # Get bounding box of non-white/non-transparent pixels
    # White threshold: pixels where R,G,B all > threshold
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
            new_data.append((r, g, b, 0))  # Make transparent
        else:
            new_data.append((r, g, b, a))
    
    img.putdata(new_data)
    return img

def add_white_rounded_bg(img, size, padding_ratio=0.12):
    """
    Place logo on a white rounded-square background with padding.
    img: RGBA image (cropped logo)
    size: output size (width=height)
    padding_ratio: padding as fraction of size (12% = 0.12)
    """
    # Create output canvas
    canvas = Image.new('RGBA', (size, size), (255, 255, 255, 255))
    
    # Calculate logo size with padding
    padding = int(size * padding_ratio)
    logo_size = size - 2 * padding
    
    # Resize logo to fit
    logo_resized = img.resize((logo_size, logo_size), Image.LANCZOS)
    
    # Create rounded rectangle mask for the white background
    # Corner radius: ~8% of size (adjustable)
    radius = int(size * 0.08)
    
    # Draw rounded white background
    draw = ImageDraw.Draw(canvas)
    draw.rounded_rectangle(
        [(0, 0), (size, size)],
        radius=radius,
        fill=(255, 255, 255, 255)
    )
    
    # Paste logo centered
    x = (size - logo_size) // 2
    y = (size - logo_size) // 2
    canvas.paste(logo_resized, (x, y), logo_resized)
    
    return canvas

def process_logo():
    print(f"Processing logo: {LOGO_INPUT}")
    img = Image.open(LOGO_INPUT)
    print(f"  Original size: {img.size}, mode: {img.mode}")
    
    # Crop whitespace
    img = crop_whitespace(img)
    print(f"  After crop: {img.size}")
    
    # Convert white to transparent
    img = white_to_transparent(img)
    
    # Save optimized logo (transparent background)
    logo_out = os.path.join(BRAND_DIR, "cc-logo.png")
    img.save(logo_out, "PNG", optimize=True)
    print(f"  Saved: {logo_out}")
    
    # Generate icons with white rounded-square background
    for icon_size, out_name in [
        (192, "icon-192.png"),
        (512, "icon-512.png"),
        (64, "favicon.png"),
    ]:
        icon_img = add_white_rounded_bg(img, icon_size)
        icon_path = os.path.join(ICONS_DIR, out_name)
        icon_img.save(icon_path, "PNG", optimize=True)
        print(f"  Generated: {icon_path} ({icon_size}x{icon_size})")
    
    return img

def process_banner():
    print(f"Processing banner: {BANNER_INPUT}")
    img = Image.open(BANNER_INPUT)
    print(f"  Original size: {img.size}, mode: {img.mode}")
    
    # Crop whitespace
    img = crop_whitespace(img)
    print(f"  After crop: {img.size}")
    
    # Convert white to transparent
    img = white_to_transparent(img)
    
    # Save optimized banner
    banner_out = os.path.join(BRAND_DIR, "cc-banner.png")
    img.save(banner_out, "PNG", optimize=True)
    print(f"  Saved: {banner_out}")
    
    return img

if __name__ == "__main__":
    print("=" * 50)
    print("Processing Capacity Connect Brand Assets")
    print("=" * 50)
    
    process_logo()
    print()
    process_banner()
    
    print()
    print("=" * 50)
    print("Done!")
    print("=" * 50)