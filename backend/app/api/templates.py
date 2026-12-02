# language: Python, file: backend/app/api/templates.py
from fastapi import APIRouter, UploadFile, File, HTTPException
import shutil
import uuid
from PIL import Image
from ..config import TEMPLATE_DIR

router = APIRouter(prefix="/api/templates", tags=["Templates"])

@router.post("/upload")
async def upload_template(file: UploadFile = File(...)):
    """
    Upload visual template image (PNG, JPG, WEBP).
    """
    valid_exts = {".png", ".jpg", ".jpeg", ".webp"}
    ext = file.filename[file.filename.rfind('.'):].lower() if '.' in file.filename else ''
    if ext not in valid_exts:
        raise HTTPException(status_code=400, detail="Formato não suportado. Use PNG, JPG ou WEBP.")

    unique_name = f"template_{uuid.uuid4().hex[:8]}{ext}"
    dest_path = TEMPLATE_DIR / unique_name

    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Read resolution
    width, height = 1080, 1920
    try:
        with Image.open(dest_path) as img:
            width, height = img.size
    except Exception:
        pass

    return {
        "id": f"tpl-{uuid.uuid4().hex[:6]}",
        "filename": unique_name,
        "originalName": file.filename,
        "url": f"/templates/{unique_name}",
        "width": width,
        "height": height
    }


@router.post("/upload-base64")
async def upload_template_base64(data: dict):
    """
    Accepts base64 image data URL and saves to templates.
    """
    import base64
    url = data.get("url", "")
    filename = data.get("filename", "template.png")
    if not url or "," not in url:
        raise HTTPException(status_code=400, detail="URL Base64 inválida.")

    _, b64data = url.split(",", 1)
    unique_name = f"template_{uuid.uuid4().hex[:8]}.png"
    dest_path = TEMPLATE_DIR / unique_name

    with open(dest_path, "wb") as buffer:
        buffer.write(base64.b64decode(b64data))

    width, height = 1080, 1920
    try:
        with Image.open(dest_path) as img:
            width, height = img.size
    except Exception:
        pass

    return {
        "id": f"tpl-{uuid.uuid4().hex[:6]}",
        "filename": unique_name,
        "originalName": filename,
        "url": f"/templates/{unique_name}",
        "width": width,
        "height": height
    }

