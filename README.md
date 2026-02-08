# BBSImageViewer

A DOS-style image viewer that converts images to 256-color ANSI art — the kind of graphics you'd see on a BBS in the late 80s and early 90s.

## Features

- **256-color xterm palette** — full ANSI color rendering
- **Block character mode** — ░▒▓█ for high-fidelity output
- **ASCII density mode** — classic character ramp for text-art style
- **Zoom in/out** — re-renders at any resolution with LANCZOS resampling
- **DOS-style UI** — menu bar, keyboard shortcuts, dialog boxes, status bar
- **Drag & drop** — drop an image file to convert instantly

## Tech Stack

- **Backend:** Python / FastAPI / Pillow / NumPy
- **Frontend:** Vanilla HTML/CSS/JS — no frameworks
- **Font:** IBM Plex Mono (monospaced, DOS aesthetic)

## Quick Start

```bash
# Run the startup script
start.bat

# Or manually:
cd server
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

Open http://127.0.0.1:8200 in your browser.

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| Ctrl+O | Open image |
| +/= | Zoom in |
| - | Zoom out |
| F5 | Fit to screen |
| Tab | Toggle block/ASCII mode |
| F1 | Keyboard help |
| Alt+X | Quit |

## Supported Formats

PNG, JPG, GIF, BMP, WebP (max 20MB)
