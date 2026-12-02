# language: Python, file: backend/app/api/system.py
import time
from pathlib import Path
from typing import Dict, Any, Optional

from fastapi import APIRouter
from pydantic import BaseModel

from ..config import UPLOAD_DIR, OUTPUT_DIR, TEMPLATE_DIR, JOBS_DIR, PROJECTS_DIR, ASSETS_DIR, PRESETS_DIR

router = APIRouter(prefix="/api/system", tags=["System"])


class CleanupRequest(BaseModel):
    previewsOnly: bool = False
    uploads: bool = False
    outputs: bool = True
    jobs: bool = True
    olderThanHours: Optional[float] = None


def _dir_stats(directory: Path) -> Dict[str, Any]:
    if not directory.is_dir():
        return {"files": 0, "bytes": 0, "mb": 0.0}
    count = 0
    total_bytes = 0
    for entry in directory.iterdir():
        if entry.is_file():
            count += 1
            try:
                total_bytes += entry.stat().st_size
            except OSError:
                pass
    return {"files": count, "bytes": total_bytes, "mb": round(total_bytes / (1024 * 1024), 2)}


def _clean_dir(
    directory: Path,
    only_prefix: Optional[str] = None,
    older_than_hours: Optional[float] = None,
) -> tuple[int, int]:
    if not directory.is_dir():
        return 0, 0
    cutoff = (time.time() - older_than_hours * 3600.0) if older_than_hours is not None else None
    removed_files = 0
    freed_bytes = 0
    for entry in directory.iterdir():
        if not entry.is_file():
            continue
        if only_prefix and not entry.name.startswith(only_prefix):
            continue
        try:
            st = entry.stat()
            if cutoff is not None and st.st_mtime > cutoff:
                continue
            size = st.st_size
            entry.unlink()
            removed_files += 1
            freed_bytes += size
        except OSError:
            continue
    return removed_files, freed_bytes


@router.get("/storage")
async def get_storage_stats():
    """Reports disk usage across uploads, outputs, templates, jobs, and saved projects."""
    uploads = _dir_stats(UPLOAD_DIR)
    previews_count = 0
    previews_bytes = 0
    if UPLOAD_DIR.is_dir():
        for entry in UPLOAD_DIR.iterdir():
            if entry.is_file() and entry.name.startswith("preview_"):
                previews_count += 1
                try:
                    previews_bytes += entry.stat().st_size
                except OSError:
                    pass
    outputs = _dir_stats(OUTPUT_DIR)
    templates = _dir_stats(TEMPLATE_DIR)
    jobs = _dir_stats(JOBS_DIR)
    projects = _dir_stats(PROJECTS_DIR)
    assets = _dir_stats(ASSETS_DIR)
    presets = _dir_stats(PRESETS_DIR)
    total_bytes = (
        uploads["bytes"]
        + outputs["bytes"]
        + templates["bytes"]
        + jobs["bytes"]
        + projects["bytes"]
        + assets["bytes"]
        + presets["bytes"]
    )

    return {
        "uploads": uploads,
        "previews": {"files": previews_count, "bytes": previews_bytes, "mb": round(previews_bytes / (1024 * 1024), 2)},
        "outputs": outputs,
        "templates": templates,
        "jobs": jobs,
        "projects": projects,
        "assets": assets,
        "presets": presets,
        "totalBytes": total_bytes,
        "totalMB": round(total_bytes / (1024 * 1024), 2),
    }


@router.post("/cleanup")
async def cleanup_storage(request: CleanupRequest):
    """Safely removes temporary previews, outputs, job metadata, and optionally uploaded cache files."""
    removed_files = 0
    freed_bytes = 0

    if request.uploads:
        rf, fb = _clean_dir(UPLOAD_DIR, older_than_hours=request.olderThanHours)
        removed_files += rf
        freed_bytes += fb
    elif request.previewsOnly:
        rf, fb = _clean_dir(UPLOAD_DIR, only_prefix="preview_", older_than_hours=request.olderThanHours)
        removed_files += rf
        freed_bytes += fb

    if request.outputs:
        rf, fb = _clean_dir(OUTPUT_DIR, older_than_hours=request.olderThanHours)
        removed_files += rf
        freed_bytes += fb

    if request.jobs:
        rf, fb = _clean_dir(JOBS_DIR, older_than_hours=request.olderThanHours)
        removed_files += rf
        freed_bytes += fb

    return {
        "removedFiles": removed_files,
        "freedBytes": freed_bytes,
        "freedMB": round(freed_bytes / (1024 * 1024), 2),
        "storage": await get_storage_stats(),
    }
