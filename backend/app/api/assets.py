# language: Python, file: backend/app/api/assets.py
import asyncio
import re
import uuid
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, HTTPException

from ..config import ASSETS_DIR, MAX_UPLOAD_BYTES
from ..services.media_probe import get_ffmpeg_path, probe_video_details

router = APIRouter(prefix="/api/assets", tags=["Assets"])

VALID_AUDIO_EXTENSIONS = {".mp3", ".wav", ".aac", ".m4a", ".ogg", ".flac"}
VALID_CLIP_EXTENSIONS = {".mp4", ".mov", ".webm", ".mkv"}


def _safe_asset_name(original_name: str, allowed_exts: set[str], prefix: str) -> str:
    bare = Path(original_name or f"{prefix}.bin").name
    ext = Path(bare).suffix.lower()
    if ext not in allowed_exts:
        raise HTTPException(status_code=400, detail=f"Formato não suportado: {bare}")
    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(bare).stem).strip("_")[:48] or prefix
    return f"{prefix}_{uuid.uuid4().hex[:8]}_{stem}{ext}"


async def _write_asset(file: UploadFile, allowed_exts: set[str], prefix: str) -> tuple[Path, int]:
    unique_name = _safe_asset_name(file.filename or "", allowed_exts, prefix)
    dest = ASSETS_DIR / unique_name
    size = 0
    try:
        with open(dest, "wb") as buf:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(status_code=413, detail="Arquivo excede o tamanho máximo permitido.")
                buf.write(chunk)
        if size == 0:
            raise HTTPException(status_code=400, detail="Arquivo vazio.")
    except Exception:
        dest.unlink(missing_ok=True)
        raise
    return dest, size


@router.post("/upload-audio")
async def upload_background_audio(file: UploadFile = File(...)):
    """Uploads a background music track to ASSETS_DIR and returns its duration and URL."""
    dest, size = await _write_asset(file, VALID_AUDIO_EXTENSIONS, "bgm")
    loop = asyncio.get_running_loop()
    details = await loop.run_in_executor(None, probe_video_details, str(dest), get_ffmpeg_path())
    return {
        "filename": dest.name,
        "originalName": Path(file.filename or dest.name).name,
        "size": size,
        "duration": float(details.get("duration") or 0.0),
        "url": f"/assets/{dest.name}",
    }


@router.post("/upload-clip")
async def upload_bumper_clip(file: UploadFile = File(...)):
    """Uploads an intro or outro video clip to ASSETS_DIR and returns metadata."""
    dest, size = await _write_asset(file, VALID_CLIP_EXTENSIONS, "clip")
    loop = asyncio.get_running_loop()
    details = await loop.run_in_executor(None, probe_video_details, str(dest), get_ffmpeg_path())
    return {
        "filename": dest.name,
        "originalName": Path(file.filename or dest.name).name,
        "size": size,
        "duration": float(details.get("duration") or 0.0),
        "width": int(details.get("width") or 0),
        "height": int(details.get("height") or 0),
        "url": f"/assets/{dest.name}",
    }


@router.delete("/{filename}")
async def delete_asset(filename: str):
    if filename != Path(filename).name:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    target = ASSETS_DIR / filename
    if target.is_file():
        target.unlink(missing_ok=True)
        return {"deleted": True, "filename": filename}
    return {"deleted": False, "filename": filename}
