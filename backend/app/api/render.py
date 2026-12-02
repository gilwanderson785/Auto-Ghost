# language: Python, file: backend/app/api/render.py
from fastapi import APIRouter, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse
import asyncio
import hashlib
import os
import time
import uuid
import zipfile
from pathlib import Path
from ..models.project import RenderJobRequest
from ..services.render_worker import render_manager
from ..config import OUTPUT_DIR

router = APIRouter(prefix="/api/render", tags=["Render"])


def resolve_output_path(filename: str) -> Path:
    if filename != Path(filename).name or Path(filename).suffix.lower() not in {".mp4", ".jpg", ".zip"}:
        raise ValueError("Nome de saída inválido")
    return OUTPUT_DIR / filename


@router.post("/batch")
async def start_batch_render(request: RenderJobRequest, bg_tasks: BackgroundTasks):
    """
    Submits a batch rendering job. Runs asynchronously in background workers.
    """
    out_dir = (request.projectConfig.outputDirectory or "").strip() or None
    if request.forceRebuild:
        job_id = f"job-{uuid.uuid4().hex[:12]}"
        state = render_manager.create_job(
            job_id, len(request.projectConfig.videos), force_new=True, output_directory=out_dir
        )
    else:
        fingerprint = hashlib.sha256(
            request.projectConfig.model_dump_json(
                exclude={"videos": {"__all__": {"status", "progress", "errorMessage"}}}
            ).encode("utf-8")
        ).hexdigest()[:16]
        job_id = f"job-{fingerprint}"
        state = render_manager.create_job(job_id, len(request.projectConfig.videos), output_directory=out_dir)

    if state.finished + state.errors < state.total or state.errors or request.forceRebuild:
        bg_tasks.add_task(
            render_manager.run_batch,
            job_id=job_id,
            config=request.projectConfig,
            concurrent_workers=request.concurrentWorkers,
            force_rebuild=request.forceRebuild,
        )

    return {"jobId": job_id, "status": "started", "total": len(request.projectConfig.videos)}


@router.post("/cancel/{job_id}")
async def cancel_batch(job_id: str):
    if not render_manager.cancel_job(job_id):
        raise HTTPException(status_code=404, detail="Job não encontrado.")
    return {"jobId": job_id, "status": "cancelling"}


@router.get("/status/{job_id}")
async def get_job_status(job_id: str):
    """
    Returns live progress for batch rendering job.
    """
    state = render_manager.get_job(job_id)
    if not state:
        raise HTTPException(status_code=404, detail="Job não encontrado.")

    if state.total > 0:
        in_flight_fraction = sum(
            max(0.0, min(99.0, float(item.get("progress", 0) or 0))) / 100.0
            for item in state.items.values()
            if item.get("status") == "processing"
        )
        effective_done = min(float(state.total), state.finished + state.errors + in_flight_fraction)
        pct = round((effective_done / state.total) * 100)
    else:
        effective_done = 0.0
        pct = 0

    elapsed = max(0.0, time.time() - getattr(state, "started_at", time.time()))
    remaining_units = max(0.0, state.total - effective_done)
    if effective_done >= 0.15 and remaining_units > 0.01 and not state.cancelled:
        eta_seconds = round((elapsed / effective_done) * remaining_units)
    else:
        eta_seconds = 0 if remaining_units <= 0.01 else None

    return {
        "jobId": state.job_id,
        "total": state.total,
        "finished": state.finished,
        "processing": state.processing,
        "waiting": state.waiting,
        "errors": state.errors,
        "cancelled": state.cancelled,
        "percentage": pct,
        "elapsedSeconds": round(elapsed, 1),
        "etaSeconds": eta_seconds,
        "outputDirectory": state.output_directory,
        "items": state.items,
    }


@router.get("/download/{filename}")
async def download_rendered_file(filename: str):
    """Downloads an individual rendered video from backend OUTPUT_DIR."""
    try:
        path = resolve_output_path(filename)
    except ValueError:
        raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
    return FileResponse(path=path, filename=filename, media_type="video/mp4")


@router.get("/download-job/{job_id}/{video_id}")
async def download_job_rendered_file(job_id: str, video_id: str):
    """Downloads an individual rendered video for jobs written to a custom local folder."""
    state = render_manager.get_job(job_id)
    if not state or video_id not in state.items:
        raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
    item = state.items[video_id]
    path = Path(item.get("outputPath") or "")
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Arquivo não encontrado.")
    return FileResponse(path=path, filename=item.get("outputFilename") or path.name, media_type="video/mp4")


@router.get("/download-job-cover/{job_id}/{video_id}")
async def download_job_cover(job_id: str, video_id: str):
    state = render_manager.get_job(job_id)
    if not state or video_id not in state.items:
        raise HTTPException(status_code=404, detail="Capa não encontrada.")
    item = state.items[video_id]
    path = Path(item.get("coverPath") or "")
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Capa não encontrada.")
    return FileResponse(path=path, filename=item.get("coverFilename") or path.name, media_type="image/jpeg")


@router.get("/download-cover/{filename}")
async def download_cover(filename: str):
    try:
        path = resolve_output_path(filename)
    except ValueError:
        raise HTTPException(status_code=404, detail="Capa não encontrada.")
    if not filename.endswith("_capa.jpg") or filename != Path(filename).name or not path.is_file():
        raise HTTPException(status_code=404, detail="Capa não encontrada.")
    return FileResponse(path=path, filename=filename, media_type="image/jpeg")


@router.get("/download-zip/{job_id}")
async def download_all_zip(job_id: str):
    """Bundles all finished outputs into a zip file and serves it."""
    state = render_manager.get_job(job_id)
    if not state:
        raise HTTPException(status_code=404, detail="Job não encontrado.")

    zip_filename = f"batch_{job_id}.zip"
    zip_path = OUTPUT_DIR / zip_filename
    items_snapshot = list(state.items.values())

    def _build_zip() -> None:
        tmp_zip = zip_path.with_suffix(".zip.tmp")
        try:
            with zipfile.ZipFile(tmp_zip, "w", zipfile.ZIP_STORED) as zipf:
                for data in items_snapshot:
                    if data.get("status") == "done" and "outputFilename" in data:
                        f_path = Path(data.get("outputPath") or (OUTPUT_DIR / data["outputFilename"]))
                        if f_path.is_file():
                            zipf.write(f_path, arcname=data["outputFilename"])
                        cover_name = data.get("coverFilename")
                        if cover_name:
                            cover_path = Path(data.get("coverPath") or (OUTPUT_DIR / cover_name))
                            if cover_path.is_file():
                                zipf.write(cover_path, arcname=cover_name)
            os.replace(tmp_zip, zip_path)
        finally:
            if tmp_zip.exists():
                tmp_zip.unlink(missing_ok=True)

    loop = asyncio.get_running_loop()
    await loop.run_in_executor(None, _build_zip)

    return FileResponse(path=zip_path, filename=zip_filename, media_type="application/zip")
