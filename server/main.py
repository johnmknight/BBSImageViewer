"""
BBSImageViewer - FastAPI Backend
Serves the DOS-style UI and handles image conversion to ANSI art.
"""

import os
import uuid
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, UploadFile, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse
from PIL import Image

from converter import convert_image, get_zoom_dimensions, xterm256_to_rgb

app = FastAPI(title="BBSImageViewer", version="0.1.0")

# Paths
BASE_DIR = Path(__file__).parent
CLIENT_DIR = BASE_DIR.parent / "client"
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

# In-memory store of uploaded images {session_id: filepath}
image_store: dict = {}


# --- Static files & UI ---

app.mount("/css", StaticFiles(directory=str(CLIENT_DIR / "css")), name="css")
app.mount("/js", StaticFiles(directory=str(CLIENT_DIR / "js")), name="js")


@app.get("/")
async def serve_index():
    return FileResponse(str(CLIENT_DIR / "index.html"))


# --- API Endpoints ---

@app.post("/api/upload")
async def upload_image(file: UploadFile = File(...)):
    """Upload an image file and return a session ID."""
    # Validate file type
    allowed_types = {"image/png", "image/jpeg", "image/gif", "image/bmp", "image/webp"}
    if file.content_type not in allowed_types:
        raise HTTPException(400, f"Unsupported file type: {file.content_type}")

    # Save file
    session_id = str(uuid.uuid4())[:8]
    ext = Path(file.filename).suffix or ".png"
    filepath = UPLOAD_DIR / f"{session_id}{ext}"

    content = await file.read()
    if len(content) > 20 * 1024 * 1024:  # 20MB limit
        raise HTTPException(400, "File too large (max 20MB)")

    with open(filepath, "wb") as f:
        f.write(content)

    # Validate it's a real image
    try:
        with Image.open(filepath) as img:
            width, height = img.size
    except Exception:
        filepath.unlink(missing_ok=True)
        raise HTTPException(400, "Invalid image file")

    image_store[session_id] = str(filepath)

    return {
        "session_id": session_id,
        "filename": file.filename,
        "width": width,
        "height": height,
    }


@app.get("/api/render/{session_id}")
async def render_image(
    session_id: str,
    zoom: float = Query(1.0, ge=0.25, le=10.0),
    cols: Optional[int] = Query(None, ge=10, le=320),
    rows: Optional[int] = Query(None, ge=5, le=200),
    blocks: bool = Query(True),
):
    """Render an uploaded image as ANSI art at the given zoom level."""
    filepath = image_store.get(session_id)
    if not filepath or not Path(filepath).exists():
        raise HTTPException(404, "Image not found. Upload an image first.")

    try:
        with Image.open(filepath) as img:
            img_w, img_h = img.size

            # Calculate dimensions from zoom if not explicitly provided
            if cols is None or rows is None:
                cols, rows = get_zoom_dimensions(img_w, img_h, zoom)

            result = convert_image(img, cols=cols, rows=rows, use_blocks=blocks)
            result["zoom"] = zoom
            result["original_width"] = img_w
            result["original_height"] = img_h
            return result
    except Exception as e:
        raise HTTPException(500, f"Render error: {str(e)}")


@app.get("/api/palette")
async def get_palette():
    """Return the full xterm-256 color palette as RGB values."""
    colors = []
    for i in range(256):
        r, g, b = xterm256_to_rgb(i)
        colors.append({"index": i, "r": r, "g": g, "b": b, "hex": f"#{r:02x}{g:02x}{b:02x}"})
    return {"colors": colors}


@app.delete("/api/image/{session_id}")
async def delete_image(session_id: str):
    """Delete an uploaded image."""
    filepath = image_store.pop(session_id, None)
    if filepath:
        Path(filepath).unlink(missing_ok=True)
    return {"status": "deleted"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8200)
