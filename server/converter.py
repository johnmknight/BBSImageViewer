"""
BBSImageViewer - Image to ANSI Art Converter
Converts images to 256-color ANSI art using block/ASCII characters.
"""

import numpy as np
from PIL import Image
from typing import List, Dict, Tuple
import math


# Standard xterm 256-color palette (RGB values)
# Colors 0-15: Standard + bright colors
# Colors 16-231: 6x6x6 color cube
# Colors 232-255: Grayscale ramp
def _build_xterm256_palette() -> np.ndarray:
    """Build the full xterm 256-color palette as an Nx3 numpy array."""
    palette = []

    # 0-7: Standard colors
    standard = [
        (0, 0, 0),       # 0 Black
        (128, 0, 0),     # 1 Red
        (0, 128, 0),     # 2 Green
        (128, 128, 0),   # 3 Yellow/Brown
        (0, 0, 128),     # 4 Blue
        (128, 0, 128),   # 5 Magenta
        (0, 128, 128),   # 6 Cyan
        (192, 192, 192), # 7 White (light gray)
    ]
    # 8-15: Bright colors
    bright = [
        (128, 128, 128), # 8 Bright black (dark gray)
        (255, 0, 0),     # 9 Bright red
        (0, 255, 0),     # 10 Bright green
        (255, 255, 0),   # 11 Bright yellow
        (0, 0, 255),     # 12 Bright blue
        (255, 0, 255),   # 13 Bright magenta
        (0, 255, 255),   # 14 Bright cyan
        (255, 255, 255), # 15 Bright white
    ]
    palette.extend(standard)
    palette.extend(bright)

    # 16-231: 6x6x6 color cube
    cube_values = [0, 95, 135, 175, 215, 255]
    for r in range(6):
        for g in range(6):
            for b in range(6):
                palette.append((cube_values[r], cube_values[g], cube_values[b]))

    # 232-255: Grayscale ramp
    for i in range(24):
        v = 8 + i * 10
        palette.append((v, v, v))

    return np.array(palette, dtype=np.uint8)


XTERM256_PALETTE = _build_xterm256_palette()

# ASCII character density ramp (dark to light)
# Block characters + standard ASCII ordered by visual density
ASCII_RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$"

# Block character set for higher-fidelity rendering
BLOCK_CHARS = " ░▒▓█"


def _luminance(r: int, g: int, b: int) -> float:
    """Calculate perceived luminance (0.0 = black, 1.0 = white)."""
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255.0


def _nearest_color_index(r: int, g: int, b: int) -> int:
    """Find the nearest xterm-256 color index for an RGB value."""
    pixel = np.array([r, g, b], dtype=np.int32)
    distances = np.sum((XTERM256_PALETTE.astype(np.int32) - pixel) ** 2, axis=1)
    return int(np.argmin(distances))


def _char_for_luminance(lum: float, use_blocks: bool = True) -> str:
    """Select an ASCII/block character based on luminance value."""
    if use_blocks:
        idx = min(int(lum * (len(BLOCK_CHARS) - 1)), len(BLOCK_CHARS) - 1)
        return BLOCK_CHARS[idx]
    else:
        idx = min(int(lum * (len(ASCII_RAMP) - 1)), len(ASCII_RAMP) - 1)
        return ASCII_RAMP[idx]


def convert_image(
    image: Image.Image,
    cols: int = 80,
    rows: int = 25,
    use_blocks: bool = True,
) -> Dict:
    """
    Convert a PIL Image to ANSI art data.

    Args:
        image: PIL Image to convert
        cols: Number of character columns
        rows: Number of character rows
        use_blocks: Use block characters (░▒▓█) vs ASCII density ramp

    Returns:
        Dict with 'cols', 'rows', and 'cells' (list of {char, fg, bg} dicts)
    """
    # Convert to RGB if needed
    if image.mode != 'RGB':
        image = image.convert('RGB')

    # Resize image to target dimensions
    # Characters are roughly 2:1 height:width ratio, so we adjust
    resized = image.resize((cols, rows), Image.Resampling.LANCZOS)
    pixels = np.array(resized)

    cells = []
    for y in range(rows):
        for x in range(cols):
            r, g, b = int(pixels[y, x, 0]), int(pixels[y, x, 1]), int(pixels[y, x, 2])

            # Find nearest 256-color
            fg_index = _nearest_color_index(r, g, b)

            # Calculate luminance for character selection
            lum = _luminance(r, g, b)
            char = _char_for_luminance(lum, use_blocks)

            # For block characters, use black background
            # For ASCII, use nearest dark color as bg
            bg_index = 0  # black

            cells.append({
                "char": char,
                "fg": fg_index,
                "bg": bg_index,
                "r": r, "g": g, "b": b,
            })

    return {
        "cols": cols,
        "rows": rows,
        "cells": cells,
        "palette": "xterm256",
    }


def get_zoom_dimensions(
    img_width: int,
    img_height: int,
    zoom: float = 1.0,
    base_cols: int = 80,
    base_rows: int = 25,
) -> Tuple[int, int]:
    """
    Calculate columns and rows for a given zoom level.

    Args:
        img_width: Original image width
        img_height: Original image height
        zoom: Zoom multiplier (1.0 = fit to base, 2.0 = double resolution)
        base_cols: Base column count at zoom 1.0
        base_rows: Base row count at zoom 1.0

    Returns:
        Tuple of (cols, rows) adjusted for zoom and aspect ratio
    """
    cols = int(base_cols * zoom)

    # Maintain aspect ratio (chars are ~2:1 height:width)
    aspect = img_height / img_width
    rows = int(cols * aspect * 0.5)

    # Enforce minimums
    cols = max(cols, 10)
    rows = max(rows, 5)

    return cols, rows


def xterm256_to_rgb(index: int) -> Tuple[int, int, int]:
    """Convert xterm-256 color index to RGB tuple."""
    if 0 <= index < 256:
        return tuple(XTERM256_PALETTE[index])
    return (255, 255, 255)
