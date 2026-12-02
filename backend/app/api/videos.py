# language: Python, file: backend/app/api/videos.py
import asyncio
import re
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, UploadFile, File, HTTPException

from ..config import UPLOAD_DIR, MAX_VIDEOS, MAX_UPLOAD_BYTES
from ..services.border_detection import analyze_video_borders_multi_frame
from ..services.ffmpeg_service import transcode_browser_preview

router = APIRouter(prefix="/api/videos", tags=["Videos"])

VALID_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm", ".mkv"}
_PREVIEW_SEMAPHORE = asyncio.Semaphore(4)


def sanitize_upload_filename(original_name: str) -> str:
    """Builds a URL-safe and filesystem-safe unique filename (strips #, ?, %, emojis, spaces)."""
    bare_name = Path(original_name or "video.mp4").name
    ext = Path(bare_name).suffix.lower()
    if ext not in VALID_VIDEO_EXTENSIONS:
        raise HTTPException(status_code=400, detail=f"Formato de vídeo inválido: {bare_name}")
    raw_stem = Path(bare_name).stem
    safe_stem = re.sub(r"[^A-Za-z0-9_-]+", "_", raw_stem).strip("_")[:64] or "video"
    return f"{uuid.uuid4().hex[:8]}_{safe_stem}{ext}"


async def _save_upload_file(file: UploadFile) -> tuple[Path, int]:
    unique_name = sanitize_upload_filename(file.filename or "video.mp4")
    dest_path = UPLOAD_DIR / unique_name
    size = 0
    try:
        with open(dest_path, "wb") as buffer:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_UPLOAD_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Vídeo excede o limite: {Path(file.filename or 'video').name}",
                    )
                buffer.write(chunk)
        if size == 0:
            raise HTTPException(
                status_code=400,
                detail=f"Vídeo vazio: {Path(file.filename or 'video').name}",
            )
    except Exception:
        dest_path.unlink(missing_ok=True)
        raise
    return dest_path, size


@router.post("/upload")
async def upload_videos(files: List[UploadFile] = File(...)):
    """
    Handles upload of up to 100 video files.
    """
    if len(files) > MAX_VIDEOS:
        raise HTTPException(status_code=400, detail="Limite máximo de 100 vídeos por lote.")

    uploaded = []
    written_paths: list[Path] = []
    try:
        for file in files:
            dest_path, size = await _save_upload_file(file)
            written_paths.append(dest_path)
            uploaded.append({
                "id": f"vid-{uuid.uuid4().hex[:6]}",
                "filename": dest_path.name,
                "originalName": file.filename,
                "size": size,
                "url": f"/uploads/{dest_path.name}",
            })
    except Exception:
        for path in written_paths:
            path.unlink(missing_ok=True)
        raise

    return {"uploaded": uploaded, "count": len(uploaded)}


@router.post("/prepare-preview")
async def prepare_video_preview(file: UploadFile = File(...)):
    """
    Uploads a video whose codec is incompatible with browser playback (e.g. HEVC/H.265,
    AV1, 10-bit, MKV) and transcodes a fast H.264 8-bit (avc1/yuv420p) preview + thumbnail.
    The original file is kept under `serverFilename` for full-quality batch rendering.
    """
    dest_path, size = await _save_upload_file(file)
    preview_name = f"preview_{dest_path.stem}.mp4"
    preview_path = UPLOAD_DIR / preview_name

    try:
        async with _PREVIEW_SEMAPHORE:
            loop = asyncio.get_running_loop()
            meta = await loop.run_in_executor(None, transcode_browser_preview, dest_path, preview_path)
    except Exception as exc:
        preview_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail=f"Falha ao converter vídeo para prévia compatível: {exc}",
        ) from exc

    return {
        "serverFilename": dest_path.name,
        "previewFilename": preview_name,
        "previewUrl": f"/uploads/{preview_name}",
        "size": size,
        "width": meta["width"],
        "height": meta["height"],
        "duration": meta["duration"],
        "thumbnail": meta["thumbnail"],
        "originalCodec": meta["originalCodec"],
        "converted": True,
    }


@router.post("/prepare-preview-existing/{filename}")
async def prepare_existing_video_preview(filename: str):
    """
    Generates a browser-compatible H.264 preview for a video already uploaded on disk.
    """
    if filename != Path(filename).name:
        raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
    source_path = UPLOAD_DIR / filename
    if not source_path.is_file():
        raise HTTPException(status_code=404, detail="Arquivo de vídeo não encontrado no servidor.")

    safe_stem = re.sub(r"[^A-Za-z0-9_-]+", "_", source_path.stem).strip("_")[:64] or "video"
    preview_name = f"preview_{safe_stem}.mp4"
    preview_path = UPLOAD_DIR / preview_name

    try:
        async with _PREVIEW_SEMAPHORE:
            loop = asyncio.get_running_loop()
            meta = await loop.run_in_executor(None, transcode_browser_preview, source_path, preview_path)
    except Exception as exc:
        preview_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail=f"Falha ao converter vídeo para prévia compatível: {exc}",
        ) from exc

    return {
        "serverFilename": source_path.name,
        "previewFilename": preview_name,
        "previewUrl": f"/uploads/{preview_name}",
        "width": meta["width"],
        "height": meta["height"],
        "duration": meta["duration"],
        "thumbnail": meta["thumbnail"],
        "originalCodec": meta["originalCodec"],
        "converted": True,
    }


@router.get("/{filename}/detect-borders")
async def detect_borders(
    filename: str,
    detect_black: bool = True,
    detect_white: bool = False,
    sensitivity: float = 0.85,
):
    """
    OpenCV multi-frame border detection across 5%, 20%, 40%, 60%, 80%, 95% frames.
    """
    file_path = UPLOAD_DIR / filename
    if filename != Path(filename).name or not file_path.is_file():
        raise HTTPException(status_code=404, detail="Arquivo de vídeo não encontrado.")

    loop = asyncio.get_running_loop()
    result = await loop.run_in_executor(
        None,
        analyze_video_borders_multi_frame,
        str(file_path),
        detect_black,
        detect_white,
        sensitivity,
    )
    return result
