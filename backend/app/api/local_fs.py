# language: Python, file: backend/app/api/local_fs.py
import asyncio
import hashlib
import mimetypes
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Dict, Any, List, Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from ..config import UPLOAD_DIR, MAX_VIDEOS
from ..services.border_detection import analyze_video_borders_multi_frame
from ..services.media_probe import (
    extract_thumbnail_data_url,
    get_ffmpeg_path,
    probe_video_details,
    transcode_browser_preview,
)

router = APIRouter(prefix="/api/local", tags=["LocalFS"])

VALID_VIDEO_EXTENSIONS = {".mp4", ".mov", ".webm", ".mkv"}
VALID_AUDIO_EXTENSIONS = {".mp3", ".wav", ".aac", ".m4a", ".ogg", ".flac"}
_PREVIEW_SEMAPHORE = asyncio.Semaphore(4)

# Maps opaque tokens -> absolute local paths registered during folder/file inspection
_LOCAL_MEDIA_REGISTRY: Dict[str, Path] = {}


def _natural_sort_key(path: Path):
    parts = re.split(r"(\d+)", path.name.lower())
    return [int(p) if p.isdigit() else p for p in parts]


def _register_local_path(file_path: Path) -> str:
    resolved = file_path.resolve()
    token = hashlib.sha256(str(resolved).lower().encode("utf-8")).hexdigest()[:24]
    _LOCAL_MEDIA_REGISTRY[token] = resolved
    return token


def _is_browser_incompatible(details: Dict[str, Any], ext: str) -> bool:
    codec = str(details.get("videoCodec") or "").lower()
    pix_fmt = str(details.get("pixFmt") or "").lower()
    if ext == ".mkv":
        return True
    if codec and codec not in ("h264", "vp8", "vp9"):
        return True
    if "10" in pix_fmt or "12" in pix_fmt or "yuv444" in pix_fmt:
        return True
    return False


def _run_tk_dialog(script: str) -> Optional[str]:
    """Runs a short isolated Python subprocess for Tkinter native Windows file/folder dialogs."""
    try:
        proc = subprocess.run(
            [sys.executable, "-c", script],
            capture_output=True,
            text=True,
            timeout=180,
        )
        if proc.returncode != 0:
            return None
        chosen = proc.stdout.strip()
        return chosen or None
    except (OSError, subprocess.SubprocessError):
        return None


class PickFolderRequest(BaseModel):
    title: str = "Escolher pasta"
    initialDir: Optional[str] = None


class PickFileRequest(BaseModel):
    kind: str = "audio"  # 'audio' | 'video' | 'srt'
    title: str = "Escolher arquivo"
    initialDir: Optional[str] = None


class ScanFolderRequest(BaseModel):
    folderPath: str
    limit: int = Field(default=MAX_VIDEOS, ge=1, le=MAX_VIDEOS)
    includeSubfolders: bool = False


class LocalPreviewRequest(BaseModel):
    localPath: str


class LocalBordersRequest(BaseModel):
    localPath: str
    detectBlack: bool = True
    detectWhite: bool = False
    sensitivity: float = 0.85


class OpenFolderRequest(BaseModel):
    folderPath: str


@router.post("/pick-folder")
async def pick_local_folder(req: PickFolderRequest):
    """Opens the native Windows folder chooser dialog."""
    initial = req.initialDir or ""
    if initial and not Path(initial).is_dir():
        initial = ""
    script = (
        "import tkinter as tk; from tkinter import filedialog; "
        "root = tk.Tk(); root.withdraw(); root.attributes('-topmost', True); "
        f"path = filedialog.askdirectory(title={req.title!r}, initialdir={initial!r} or None); "
        "root.destroy(); print(path or '')"
    )
    loop = asyncio.get_running_loop()
    chosen = await loop.run_in_executor(None, _run_tk_dialog, script)
    if not chosen:
        return {"cancelled": True, "path": None}
    return {"cancelled": False, "path": str(Path(chosen).resolve())}


@router.post("/pick-file")
async def pick_local_file(req: PickFileRequest):
    """Opens the native Windows file chooser dialog for audio, video, or SRT files."""
    filetypes_map = {
        "audio": [("Áudio", "*.mp3 *.wav *.m4a *.aac *.ogg *.flac"), ("Todos", "*.*")],
        "video": [("Vídeos", "*.mp4 *.mov *.webm *.mkv"), ("Todos", "*.*")],
        "srt": [("Legendas SRT", "*.srt"), ("Todos", "*.*")],
    }
    ftypes = filetypes_map.get(req.kind, [("Todos", "*.*")])
    initial = req.initialDir or ""
    if initial and not Path(initial).is_dir():
        initial = ""
    script = (
        "import tkinter as tk; from tkinter import filedialog; "
        "root = tk.Tk(); root.withdraw(); root.attributes('-topmost', True); "
        f"path = filedialog.askopenfilename(title={req.title!r}, initialdir={initial!r} or None, filetypes={ftypes!r}); "
        "root.destroy(); print(path or '')"
    )
    loop = asyncio.get_running_loop()
    chosen = await loop.run_in_executor(None, _run_tk_dialog, script)
    if not chosen:
        return {"cancelled": True, "path": None}

    p = Path(chosen).resolve()
    token = _register_local_path(p)
    info: Dict[str, Any] = {
        "cancelled": False,
        "path": str(p),
        "filename": p.name,
        "size": p.stat().st_size if p.is_file() else 0,
        "streamUrl": f"/api/local/stream/{token}",
    }
    if p.suffix.lower() in VALID_VIDEO_EXTENSIONS | VALID_AUDIO_EXTENSIONS:
        details = await loop.run_in_executor(None, probe_video_details, str(p), get_ffmpeg_path())
        info.update({
            "duration": details.get("duration", 0.0),
            "width": details.get("width", 0),
            "height": details.get("height", 0),
        })
    return info


@router.post("/scan-folder")
async def scan_local_folder(req: ScanFolderRequest):
    """
    Scans a local Windows folder and returns video metadata + thumbnails + direct
    stream URLs (zero upload / zero file duplication).
    """
    raw = (req.folderPath or "").strip().strip('"')
    if not raw:
        raise HTTPException(status_code=400, detail="Informe o caminho da pasta.")
    folder = Path(raw).expanduser()
    if not folder.is_dir():
        raise HTTPException(status_code=404, detail=f"Pasta não encontrada: {raw}")

    iterator = folder.rglob("*") if req.includeSubfolders else folder.iterdir()
    files = sorted(
        (p for p in iterator if p.is_file() and p.suffix.lower() in VALID_VIDEO_EXTENSIONS),
        key=_natural_sort_key,
    )
    total_found = len(files)
    selected = files[: req.limit]
    ffmpeg_exe = get_ffmpeg_path()

    def _inspect_one(video_path: Path) -> Dict[str, Any]:
        resolved = video_path.resolve()
        token = _register_local_path(resolved)
        details = probe_video_details(str(resolved), ffmpeg_exe)
        duration = float(details.get("duration") or 0.0)
        width = int(details.get("width") or 0)
        height = int(details.get("height") or 0)
        codec = str(details.get("videoCodec") or "")
        ext = resolved.suffix.lower()
        needs_transcode = _is_browser_incompatible(details, ext)
        thumb = extract_thumbnail_data_url(resolved, duration, ffmpeg_exe)
        size = resolved.stat().st_size
        return {
            "id": f"loc-{token[:12]}",
            "token": token,
            "localPath": str(resolved),
            "filename": resolved.name,
            "originalName": resolved.name,
            "size": size,
            "duration": duration,
            "width": width or 1080,
            "height": height or 1920,
            "thumbnail": thumb,
            "streamUrl": f"/api/local/stream/{token}",
            "originalCodec": codec,
            "needsTranscode": needs_transcode,
        }

    loop = asyncio.get_running_loop()

    def _run_pool() -> List[Dict[str, Any]]:
        if not selected:
            return []
        with ThreadPoolExecutor(max_workers=min(6, len(selected))) as pool:
            return list(pool.map(_inspect_one, selected))

    videos = await loop.run_in_executor(None, _run_pool)
    return {
        "folderPath": str(folder.resolve()),
        "totalFound": total_found,
        "count": len(videos),
        "videos": videos,
    }


@router.get("/stream/{token}")
async def stream_local_media(token: str):
    """Streams a registered local media file directly to the browser (supports Range requests)."""
    target = _LOCAL_MEDIA_REGISTRY.get(token)
    if not target or not target.is_file():
        raise HTTPException(status_code=404, detail="Arquivo local não encontrado ou sessão expirada.")
    media_type, _ = mimetypes.guess_type(str(target))
    return FileResponse(path=target, media_type=media_type or "application/octet-stream")


@router.post("/prepare-preview")
async def prepare_local_video_preview(req: LocalPreviewRequest):
    """Generates a browser-compatible H.264 preview directly from a local disk video (zero upload)."""
    source_path = Path(req.localPath).expanduser()
    if not source_path.is_file() or source_path.suffix.lower() not in VALID_VIDEO_EXTENSIONS:
        raise HTTPException(status_code=404, detail="Vídeo local não encontrado.")

    digest = hashlib.sha256(str(source_path.resolve()).encode("utf-8")).hexdigest()[:16]
    preview_name = f"preview_local_{digest}.mp4"
    preview_path = UPLOAD_DIR / preview_name

    try:
        async with _PREVIEW_SEMAPHORE:
            loop = asyncio.get_running_loop()
            meta = await loop.run_in_executor(None, transcode_browser_preview, source_path, preview_path)
    except Exception as exc:
        preview_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail=f"Falha ao gerar prévia H.264 do vídeo local: {exc}",
        ) from exc

    return {
        "localPath": str(source_path.resolve()),
        "previewFilename": preview_name,
        "previewUrl": f"/uploads/{preview_name}",
        "width": meta["width"],
        "height": meta["height"],
        "duration": meta["duration"],
        "thumbnail": meta["thumbnail"],
        "originalCodec": meta["originalCodec"],
        "converted": True,
    }


@router.post("/detect-borders")
async def detect_local_video_borders(req: LocalBordersRequest):
    """Runs OpenCV 6-frame border detection directly on a local disk video."""
    source_path = Path(req.localPath).expanduser()
    if not source_path.is_file():
        raise HTTPException(status_code=404, detail="Vídeo local não encontrado.")
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(
        None,
        analyze_video_borders_multi_frame,
        str(source_path),
        req.detectBlack,
        req.detectWhite,
        req.sensitivity,
    )


@router.post("/open-folder")
async def open_local_folder(req: OpenFolderRequest):
    """Opens the specified folder in Windows Explorer (or creates it if requested path exists)."""
    raw = (req.folderPath or "").strip().strip('"')
    if not raw:
        raise HTTPException(status_code=400, detail="Caminho de pasta vazio.")
    target = Path(raw).expanduser()
    if target.is_file():
        target = target.parent
    if not target.is_dir():
        raise HTTPException(status_code=404, detail=f"Pasta não encontrada: {raw}")

    if os.name == "nt":
        os.startfile(str(target.resolve()))
    return {"opened": True, "path": str(target.resolve())}
