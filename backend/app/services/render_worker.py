# language: Python, file: backend/app/services/render_worker.py
import asyncio
import functools
import io
import json
import logging
import os
import re
import time
from pathlib import Path
from typing import Dict, Any, List, Optional
from PIL import Image, ImageOps

from ..config import OUTPUT_DIR, UPLOAD_DIR, TEMPLATE_DIR, JOBS_DIR, ASSETS_DIR, MAX_GLOBAL_WORKERS
from ..models.project import ProjectConfig
from .ffmpeg_service import (
    build_render_command,
    compute_anti_fingerprint_variation,
    execute_ffmpeg_render,
    get_ffmpeg_path,
    probe_media,
    probe_video_details,
)

logger = logging.getLogger(__name__)


def render_instagram_cover_bytes(source: Path) -> bytes:
    """Renders a 1080x1920 vertical JPEG cover once into memory for reuse across a batch."""
    buf = io.BytesIO()
    with Image.open(source) as image:
        upright = ImageOps.exif_transpose(image).convert("RGB")
        ImageOps.fit(upright, (1080, 1920), method=Image.Resampling.LANCZOS).save(
            buf, "JPEG", quality=92, optimize=True
        )
    return buf.getvalue()


def export_instagram_cover(source: Path, destination: Path) -> None:
    destination.write_bytes(render_instagram_cover_bytes(source))


def resolve_overlays(raw_overlays: Optional[List[Any]]) -> List[Dict[str, Any]]:
    """Map overlay image entries (uploaded to TEMPLATE_DIR) to absolute paths for FFmpeg."""
    resolved: List[Dict[str, Any]] = []
    for entry in raw_overlays or []:
        item = entry.model_dump() if hasattr(entry, "model_dump") else dict(entry)
        name = str(item.get("filename") or "")
        if not name or name != Path(name).name:
            continue
        path = TEMPLATE_DIR / name
        if not path.is_file():
            raise FileNotFoundError(f"Imagem não encontrada no servidor: {name}. Adicione a imagem novamente.")
        resolved.append({
            "path": str(path),
            "x": item.get("x", 0),
            "y": item.get("y", 0),
            "width": item.get("width", 200),
            "opacity": item.get("opacity", 1.0),
        })
    return resolved


def resolve_asset_file(filename: Optional[str], local_path: Optional[str]) -> Optional[Path]:
    """Resolves a media asset from local disk path or backend ASSETS_DIR."""
    if local_path:
        candidate = Path(local_path)
        if candidate.is_file():
            return candidate
    if filename and filename == Path(filename).name:
        candidate = ASSETS_DIR / filename
        if candidate.is_file():
            return candidate
    return None


def sanitize_clean_stem(raw_name: str, fallback: str = "video") -> str:
    """Strips #hashtags, emojis and unsafe filename chars into a clean Windows-safe stem."""
    stem = Path(raw_name or fallback).stem
    # Remove trailing hashtag clusters like #fyp#viral#2024 while keeping main words
    stem = re.sub(r"#[A-Za-z0-9_\u00C0-\u024F]+", " ", stem)
    stem = re.sub(r"[^A-Za-z0-9_\-\u00C0-\u024F]+", "_", stem).strip("_-")
    stem = re.sub(r"_+", "_", stem)[:72].strip("_-")
    return stem or fallback


def build_batch_output_names(config: ProjectConfig) -> Dict[str, str]:
    """
    Precomputes unique `.mp4` output filenames for every video in the batch according
    to `config.exportNaming` (`clean`, `sequential`, or `prefix`).
    """
    naming = config.exportNaming
    mode = naming.mode
    raw_prefix = sanitize_clean_stem(naming.prefix or "video", fallback="video")
    start_num = max(0, int(naming.startNumber))
    pad = max(1, min(6, int(naming.padDigits)))

    used_lower: set[str] = set()
    result: Dict[str, str] = {}

    for idx, video in enumerate(config.videos):
        seq = str(start_num + idx).zfill(pad)
        if mode == "sequential":
            base = f"video_{seq}"
        elif mode == "prefix":
            base = f"{raw_prefix}_{seq}"
        else:
            base = sanitize_clean_stem(video.originalName or video.filename, fallback=f"video_{seq}")

        candidate = f"{base}.mp4"
        suffix = 2
        while candidate.lower() in used_lower:
            candidate = f"{base}_{suffix}.mp4"
            suffix += 1
        used_lower.add(candidate.lower())
        result[video.id] = candidate

    return result


class JobState:
    def __init__(self, job_id: str, total: int, output_directory: Optional[str] = None):
        self.job_id = job_id
        self.total = total
        self.finished = 0
        self.processing = 0
        self.waiting = total
        self.errors = 0
        self.items: Dict[str, Dict[str, Any]] = {}
        self.cancelled = False
        self.started_at: float = time.time()
        self.output_directory: Optional[str] = output_directory

    def as_dict(self) -> Dict[str, Any]:
        return {
            "job_id": self.job_id,
            "total": self.total,
            "finished": self.finished,
            "processing": self.processing,
            "waiting": self.waiting,
            "errors": self.errors,
            "items": self.items,
            "cancelled": self.cancelled,
            "started_at": self.started_at,
            "output_directory": self.output_directory,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "JobState":
        state = cls(
            str(data["job_id"]),
            int(data["total"]),
            output_directory=data.get("output_directory"),
        )
        for field in ("finished", "processing", "waiting", "errors"):
            setattr(state, field, int(data.get(field, getattr(state, field))))
        state.items = dict(data.get("items", {}))
        state.cancelled = bool(data.get("cancelled", False))
        state.started_at = float(data.get("started_at", time.time()))
        return state


class BatchRenderManager:
    def __init__(self, max_global_workers: int = 4, jobs_dir: Path = JOBS_DIR):
        self.jobs: Dict[str, JobState] = {}
        self._global_semaphore = asyncio.Semaphore(max_global_workers)
        self.jobs_dir = jobs_dir
        self.jobs_dir.mkdir(parents=True, exist_ok=True)
        self._load_jobs()

    def _load_jobs(self) -> None:
        for path in self.jobs_dir.glob("*.json"):
            try:
                state = JobState.from_dict(json.loads(path.read_text(encoding="utf-8")))
                state.processing = 0
                self.jobs[state.job_id] = state
            except (OSError, ValueError, KeyError, TypeError, json.JSONDecodeError):
                logger.warning("job_state_ignored path=%s", path)

    def persist_job(self, state: JobState) -> None:
        destination = self.jobs_dir / f"{state.job_id}.json"
        temporary = destination.with_suffix(".json.tmp")
        temporary.write_text(json.dumps(state.as_dict(), ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(temporary, destination)

    def create_job(
        self,
        job_id: str,
        total_videos: int,
        force_new: bool = False,
        output_directory: Optional[str] = None,
    ) -> JobState:
        if not force_new and job_id in self.jobs:
            return self.jobs[job_id]
        state = JobState(job_id, total_videos, output_directory=output_directory)
        self.jobs[job_id] = state
        self.persist_job(state)
        return state

    def get_job(self, job_id: str) -> Optional[JobState]:
        return self.jobs.get(job_id)

    async def run_batch(
        self,
        job_id: str,
        config: ProjectConfig,
        concurrent_workers: int = 3,
        force_rebuild: bool = True,
    ):
        state = self.jobs.get(job_id)
        if not state:
            return

        # Resolve target output directory (local Windows folder or default backend OUTPUT_DIR)
        target_output_dir = OUTPUT_DIR
        using_local_output = False
        raw_out_dir = (config.outputDirectory or "").strip()
        if raw_out_dir:
            try:
                candidate_dir = Path(raw_out_dir).expanduser()
                candidate_dir.mkdir(parents=True, exist_ok=True)
                if candidate_dir.is_dir():
                    target_output_dir = candidate_dir.resolve()
                    using_local_output = True
            except OSError as exc:
                for video in config.videos:
                    state.items[video.id] = {
                        "status": "error",
                        "progress": 0,
                        "error": f"Pasta de saída inválida ({raw_out_dir}): {exc}",
                    }
                state.errors = len(config.videos)
                state.waiting = 0
                self.persist_job(state)
                return

        state.output_directory = str(target_output_dir) if using_local_output else None
        state.cancelled = False
        state.started_at = time.time()

        if force_rebuild:
            valid_done = set()
            state.finished = 0
            state.items = {}
        else:
            valid_done = {
                video.id
                for video in config.videos
                if state.items.get(video.id, {}).get("status") == "done"
                and Path(state.items[video.id].get("outputPath") or (target_output_dir / state.items[video.id].get("outputFilename", ""))).is_file()
            }
            state.finished = len(valid_done)

        state.errors = 0
        state.processing = 0
        state.waiting = state.total - state.finished
        self.persist_job(state)
        semaphore = asyncio.Semaphore(concurrent_workers)

        is_direct_mode = config.editorMode == "direct"

        # Resolve template path if available (ignored in direct / no-template mode)
        template_file = None
        if not is_direct_mode and config.template and config.template.filename:
            target_path = TEMPLATE_DIR / config.template.filename
            if target_path.exists():
                template_file = str(target_path)
            elif config.template.url and "data:image/" in config.template.url and "," in config.template.url:
                try:
                    import base64
                    _, b64data = config.template.url.split(",", 1)
                    with open(target_path, "wb") as f:
                        f.write(base64.b64decode(b64data))
                    template_file = str(target_path)
                except Exception as e:
                    logger.error("Error saving template base64: %s", e)

        if not is_direct_mode and config.template and not template_file:
            for video in config.videos:
                state.items[video.id] = {
                    "status": "error",
                    "progress": 0,
                    "error": f"Template não encontrado no servidor: {config.template.filename or 'arquivo sem nome'}",
                }
            state.errors = len(config.videos)
            state.waiting = 0
            self.persist_job(state)
            return

        cover_file = None
        if config.cover:
            cover_name = config.cover.filename
            candidate = TEMPLATE_DIR / cover_name
            if cover_name == Path(cover_name).name and candidate.is_file():
                cover_file = candidate
            if cover_file is None:
                for video in config.videos:
                    state.items[video.id] = {
                        "status": "error",
                        "progress": 0,
                        "error": "Capa não encontrada no servidor. Envie a imagem novamente.",
                    }
                state.errors = len(config.videos)
                state.waiting = 0
                self.persist_job(state)
                return

        # Resolve optional background music & intro/outro bumper clips
        bg_music_payload: Optional[Dict[str, Any]] = None
        if config.bgMusic and config.bgMusic.enabled:
            bg_path = resolve_asset_file(config.bgMusic.filename, config.bgMusic.localPath)
            if bg_path:
                bg_music_payload = {
                    "enabled": True,
                    "path": str(bg_path),
                    "volume": config.bgMusic.volume,
                    "loop": config.bgMusic.loop,
                    "fadeOutSeconds": config.bgMusic.fadeOutSeconds,
                }

        intro_file = resolve_asset_file(
            config.introOutro.introFilename if config.introOutro else None,
            config.introOutro.introLocalPath if config.introOutro else None,
        )
        outro_file = resolve_asset_file(
            config.introOutro.outroFilename if config.introOutro else None,
            config.introOutro.outroLocalPath if config.introOutro else None,
        )

        loop_main = asyncio.get_running_loop()
        cached_cover_bytes: Optional[bytes] = None
        if cover_file is not None:
            cached_cover_bytes = await loop_main.run_in_executor(None, render_instagram_cover_bytes, cover_file)

        ffmpeg_exe = get_ffmpeg_path()
        bumper_extra_dur = 0.0
        if intro_file:
            intro_details = await loop_main.run_in_executor(None, probe_video_details, str(intro_file), ffmpeg_exe)
            bumper_extra_dur += float(intro_details.get("duration") or 0.0)
        if outro_file:
            outro_details = await loop_main.run_in_executor(None, probe_video_details, str(outro_file), ffmpeg_exe)
            bumper_extra_dur += float(outro_details.get("duration") or 0.0)

        output_names = build_batch_output_names(config)

        async def process_item(idx: int, video_item):
            if video_item.id in valid_done or state.cancelled:
                return
            async with semaphore, self._global_semaphore:
                if state.cancelled:
                    return
                vid_id = video_item.id
                state.waiting -= 1
                state.processing += 1
                state.items[vid_id] = {"status": "processing", "progress": 0}
                self.persist_job(state)
                started = time.monotonic()
                try:
                    video_file: Optional[Path] = None
                    if video_item.localPath:
                        local_candidate = Path(video_item.localPath)
                        if local_candidate.is_file():
                            video_file = local_candidate

                    if video_file is None:
                        if video_item.filename != Path(video_item.filename).name:
                            raise ValueError("Nome de arquivo de vídeo inválido")
                        candidate = UPLOAD_DIR / video_item.filename
                        if not candidate.exists():
                            safe_original = Path(video_item.originalName).name
                            matches = list(UPLOAD_DIR.glob(f"*_{safe_original}"))
                            if matches:
                                candidate = matches[0]
                        if candidate.is_file():
                            video_file = candidate

                    if video_file is None or not video_file.is_file():
                        raise FileNotFoundError(
                            f"Arquivo de vídeo não encontrado: {video_item.localPath or video_item.filename}"
                        )

                    out_name = output_names.get(vid_id) or f"rendered_{vid_id}.mp4"
                    output_file = target_output_dir / out_name
                    ind_settings = config.individualSettings.get(vid_id, {})
                    active_settings = {**config.videoSettings.model_dump(), **ind_settings}
                    if isinstance(ind_settings.get("watermark"), dict):
                        active_settings["watermark"] = {
                            **config.videoSettings.watermark.model_dump(),
                            **ind_settings["watermark"],
                        }

                    overlay_items = resolve_overlays(active_settings.get("overlays"))
                    raw_filters = config.individualFilters.get(vid_id, config.filters)
                    video_filters_dict = (
                        raw_filters.model_dump() if hasattr(raw_filters, "model_dump") else dict(raw_filters)
                    )
                    video_audio = config.individualAudio.get(vid_id, config.audio)

                    # Apply per-video Anti-Fingerprint micro-variations if enabled
                    afp = compute_anti_fingerprint_variation(config.antiFingerprint, vid_id, idx)
                    grain_strength = 0
                    if afp["enabled"]:
                        base_speed = float(active_settings.get("speed", 1.0) or 1.0)
                        active_settings["speed"] = max(0.25, min(4.0, round(base_speed * afp["speedMult"], 4)))
                        if active_settings.get("fit") != "auto" and afp["zoomDelta"] > 0:
                            base_zoom = float(active_settings.get("zoom", 1.0) or 1.0)
                            active_settings["zoom"] = round(base_zoom + afp["zoomDelta"], 4)
                        video_filters_dict["brightness"] = max(
                            -100.0, min(100.0, float(video_filters_dict.get("brightness", 0.0)) + afp["brightnessDelta"])
                        )
                        video_filters_dict["contrast"] = max(
                            -100.0, min(100.0, float(video_filters_dict.get("contrast", 0.0)) + afp["contrastDelta"])
                        )
                        video_filters_dict["saturation"] = max(
                            -100.0, min(100.0, float(video_filters_dict.get("saturation", 0.0)) + afp["saturationDelta"])
                        )
                        grain_strength = int(afp["grainStrength"])

                    crop_data = None
                    ind_manual = ind_settings.get("manualCrop")
                    global_manual = config.borderDetection.manualCrop.model_dump() if config.borderDetection.manualCrop else None
                    detected_crop = video_item.detectedCrop.model_dump() if video_item.detectedCrop else None

                    def _has_crop(c: Optional[Dict[str, Any]]) -> bool:
                        return bool(c and any(int(c.get(k, 0) or 0) > 0 for k in ("top", "bottom", "left", "right")))

                    if _has_crop(ind_manual):
                        crop_data = ind_manual
                    elif _has_crop(global_manual):
                        crop_data = global_manual
                    elif config.borderDetection.enabled and _has_crop(detected_crop):
                        crop_data = detected_crop

                    loop = asyncio.get_running_loop()

                    ref_w = max(2, int(config.project.resolution.width or 1080))
                    ref_h = max(2, int(config.project.resolution.height or 1920))
                    src_w = int(video_item.width or 0)
                    src_h = int(video_item.height or 0)

                    if is_direct_mode and config.useOriginalResolution:
                        if src_w <= 0 or src_h <= 0:
                            probed = await loop.run_in_executor(None, probe_media, str(video_file), ffmpeg_exe)
                            src_w = probed.width or ref_w
                            src_h = probed.height or ref_h
                        out_w = max(2, ((src_w + 1) // 2) * 2)
                        out_h = max(2, ((src_h + 1) // 2) * 2)
                    else:
                        out_w = max(2, ((ref_w + 1) // 2) * 2)
                        out_h = max(2, ((ref_h + 1) // 2) * 2)

                    scale_x = out_w / ref_w
                    scale_y = out_h / ref_h
                    needs_proportional_scale = (
                        is_direct_mode
                        and config.useOriginalResolution
                        and (out_w != ref_w or out_h != ref_h)
                    )

                    if is_direct_mode and config.fillFrame:
                        effective_slot = {"x": 0, "y": 0, "width": out_w, "height": out_h}
                    elif needs_proportional_scale:
                        raw_slot = config.videoSlot.model_dump()
                        effective_slot = {
                            "x": round(raw_slot["x"] * scale_x),
                            "y": round(raw_slot["y"] * scale_y),
                            "width": max(2, round(raw_slot["width"] * scale_x)),
                            "height": max(2, round(raw_slot["height"] * scale_y)),
                        }
                    else:
                        effective_slot = config.videoSlot.model_dump()

                    if needs_proportional_scale:
                        min_scale = min(scale_x, scale_y)
                        overlay_items = [
                            {
                                **item,
                                "x": item["x"] * scale_x,
                                "y": item["y"] * scale_y,
                                "width": max(2.0, item["width"] * scale_x),
                            }
                            for item in overlay_items
                        ]
                        if active_settings.get("captionX") is not None:
                            active_settings["captionX"] = round(float(active_settings["captionX"]) * scale_x)
                        if active_settings.get("captionY") is not None:
                            active_settings["captionY"] = round(float(active_settings["captionY"]) * scale_y)
                        if active_settings.get("captionFontSize"):
                            active_settings["captionFontSize"] = max(
                                12, min(240, round(float(active_settings["captionFontSize"]) * min_scale))
                            )
                        if isinstance(active_settings.get("watermark"), dict):
                            wm = dict(active_settings["watermark"])
                            wm["fontSize"] = max(12, min(160, round(float(wm.get("fontSize", 34)) * min_scale)))
                            wm["margin"] = max(0, min(240, round(float(wm.get("margin", 28)) * min_scale)))
                            active_settings["watermark"] = wm
                        if active_settings.get("offsetX"):
                            active_settings["offsetX"] = round(float(active_settings["offsetX"]) * scale_x)
                        if active_settings.get("offsetY"):
                            active_settings["offsetY"] = round(float(active_settings["offsetY"]) * scale_y)
                        if active_settings.get("cornerRadius"):
                            active_settings["cornerRadius"] = round(float(active_settings["cornerRadius"]) * min_scale)
                        if active_settings.get("borderWidth"):
                            active_settings["borderWidth"] = round(float(active_settings["borderWidth"]) * min_scale)

                    cmd = await loop.run_in_executor(
                        None,
                        functools.partial(
                            build_render_command,
                            video_path=str(video_file),
                            template_path=template_file,
                            output_path=str(output_file),
                            slot=effective_slot,
                            settings=active_settings,
                            crop=crop_data,
                            template_resolution={"width": out_w, "height": out_h},
                            strip_metadata=config.stripMetadata,
                            filters=video_filters_dict,
                            source_duration=video_item.duration,
                            source_resolution={"width": src_w or video_item.width, "height": src_h or video_item.height},
                            audio=video_audio,
                            overlays=overlay_items,
                            background_color=config.backgroundColor,
                            export_quality=config.exportQuality,
                            grain_strength=grain_strength,
                            bg_music=bg_music_payload,
                            intro_path=str(intro_file) if intro_file else None,
                            outro_path=str(outro_file) if outro_file else None,
                        ),
                    )

                    speed_val = max(0.25, min(4.0, float(active_settings.get("speed", 1.0) or 1.0)))
                    trim_on = bool(active_settings.get("trimEnabled", True))
                    t_start = max(0.0, float(active_settings.get("trimStart", 0.5) or 0.0))
                    t_end = max(0.0, float(active_settings.get("trimEnd", 0.5) or 0.0))
                    raw_dur = float(video_item.duration or 0.0)
                    if trim_on and raw_dur > (t_start + t_end + 0.1):
                        expected_dur = max(0.1, (raw_dur - t_start - t_end) / speed_val)
                    else:
                        expected_dur = max(0.0, raw_dur / speed_val)
                    expected_dur += bumper_extra_dur

                    def _on_progress(pct: int) -> None:
                        if state.items.get(vid_id, {}).get("status") == "processing":
                            state.items[vid_id]["progress"] = pct

                    success, ffmpeg_error = await loop.run_in_executor(
                        None,
                        execute_ffmpeg_render,
                        cmd,
                        expected_dur,
                        _on_progress,
                        lambda: state.cancelled,
                        config.exportQuality,
                    )

                    cover_name = None
                    cover_path = None
                    render_error = ffmpeg_error or "Falha na codificação FFmpeg"
                    if success and cover_file:
                        cover_name = f"{Path(out_name).stem}_capa.jpg"
                        cover_path = target_output_dir / cover_name
                        if cached_cover_bytes is not None:
                            await loop.run_in_executor(None, cover_path.write_bytes, cached_cover_bytes)
                        else:
                            await loop.run_in_executor(None, export_instagram_cover, cover_file, cover_path)

                    duration = round(time.monotonic() - started, 3)
                    if success:
                        state.finished += 1
                        item_entry: Dict[str, Any] = {
                            "status": "done",
                            "progress": 100,
                            "durationSeconds": duration,
                            "outputFilename": out_name,
                            "outputPath": str(output_file),
                            "downloadUrl": (
                                f"/api/render/download-job/{job_id}/{vid_id}"
                                if using_local_output
                                else f"/api/render/download/{out_name}"
                            ),
                        }
                        if cover_name and cover_path:
                            item_entry["coverFilename"] = cover_name
                            item_entry["coverPath"] = str(cover_path)
                            item_entry["coverUrl"] = (
                                f"/api/render/download-job-cover/{job_id}/{vid_id}"
                                if using_local_output
                                else f"/api/render/download-cover/{cover_name}"
                            )
                        state.items[vid_id] = item_entry
                        logger.info("render_finished job_id=%s video_id=%s duration_seconds=%s", job_id, vid_id, duration)
                    else:
                        raise RuntimeError(render_error)
                except Exception as error:
                    state.errors += 1
                    state.items[vid_id] = {
                        "status": "error",
                        "progress": 0,
                        "durationSeconds": round(time.monotonic() - started, 3),
                        "error": str(error) or error.__class__.__name__,
                    }
                    logger.error("render_failed job_id=%s video_id=%s error=%s", job_id, vid_id, error)
                finally:
                    state.processing -= 1
                    self.persist_job(state)

        tasks = [process_item(idx, v) for idx, v in enumerate(config.videos)]
        await asyncio.gather(*tasks)

    def cancel_job(self, job_id: str) -> bool:
        state = self.jobs.get(job_id)
        if not state:
            return False
        state.cancelled = True
        self.persist_job(state)
        return True


render_manager = BatchRenderManager(max_global_workers=MAX_GLOBAL_WORKERS)
