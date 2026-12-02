# language: Python, file: backend/app/services/media_probe.py
import base64
import functools
import json
import os
import re
import shutil
import subprocess
import threading
from collections import OrderedDict
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Optional, Dict, Any, Tuple


@dataclass(frozen=True)
class MediaInfo:
    has_audio: bool
    frame_rate: float
    width: int = 0
    height: int = 0


_PROBE_CACHE_LOCK = threading.Lock()
_PROBE_CACHE_MAX = 512
_UNIFIED_PROBE_CACHE: "OrderedDict[Tuple[str, int, int], Dict[str, Any]]" = OrderedDict()


def _file_cache_key(video_path: str) -> Optional[Tuple[str, int, int]]:
    try:
        p = Path(video_path)
        st = p.stat()
        return (str(p.resolve()), st.st_mtime_ns, st.st_size)
    except OSError:
        return None


def _cache_get(key: Tuple[str, int, int]) -> Optional[Dict[str, Any]]:
    with _PROBE_CACHE_LOCK:
        entry = _UNIFIED_PROBE_CACHE.get(key)
        if entry is not None:
            _UNIFIED_PROBE_CACHE.move_to_end(key)
            return entry
    return None


def _cache_set(key: Tuple[str, int, int], value: Dict[str, Any]) -> None:
    with _PROBE_CACHE_LOCK:
        _UNIFIED_PROBE_CACHE[key] = value
        _UNIFIED_PROBE_CACHE.move_to_end(key)
        while len(_UNIFIED_PROBE_CACHE) > _PROBE_CACHE_MAX:
            _UNIFIED_PROBE_CACHE.popitem(last=False)


def clear_probe_cache() -> None:
    with _PROBE_CACHE_LOCK:
        _UNIFIED_PROBE_CACHE.clear()


@functools.lru_cache(maxsize=1)
def get_ffmpeg_path() -> str:
    """
    Locates ffmpeg executable (cached for process lifetime):
    1. System PATH
    2. imageio_ffmpeg bundled binary
    """
    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg

    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        pass

    return "ffmpeg"


def _parse_ffprobe_payload(payload: Dict[str, Any]) -> Dict[str, Any]:
    streams = payload.get("streams", [])
    fmt = payload.get("format", {}) or {}
    video = next((s for s in streams if s.get("codec_type") == "video"), {})
    audio = next((s for s in streams if s.get("codec_type") == "audio"), {})

    detected_fps: Optional[float] = None
    for key in ("avg_frame_rate", "r_frame_rate"):
        raw_rate = video.get(key)
        if not raw_rate:
            continue
        try:
            fps = float(Fraction(raw_rate))
            if 0 < fps <= 240:
                detected_fps = fps
                break
        except (ValueError, ZeroDivisionError):
            continue

    raw_dur = fmt.get("duration") or video.get("duration") or 0.0
    try:
        duration = max(0.0, float(raw_dur))
    except (TypeError, ValueError):
        duration = 0.0

    return {
        "has_audio": bool(audio) or any(s.get("codec_type") == "audio" for s in streams),
        "frame_rate": detected_fps,
        "width": int(video.get("width") or 0),
        "height": int(video.get("height") or 0),
        "duration": duration,
        "videoCodec": str(video.get("codec_name") or "").lower(),
        "pixFmt": str(video.get("pix_fmt") or "").lower(),
        "audioCodec": str(audio.get("codec_name") or "").lower(),
    }


def _unified_ffprobe(video_path: str, ffmpeg_exe: str) -> Optional[Dict[str, Any]]:
    """Runs a single ffprobe invocation collecting all stream & format metadata."""
    system_probe = shutil.which("ffprobe")
    probe_exe = system_probe or str(
        Path(ffmpeg_exe).with_name("ffprobe.exe" if os.name == "nt" else "ffprobe")
    )
    if not (system_probe or Path(probe_exe).is_file()):
        return None
    try:
        proc = subprocess.run(
            [
                probe_exe, "-v", "error",
                "-show_entries",
                "format=duration:stream=codec_type,codec_name,pix_fmt,avg_frame_rate,r_frame_rate,width,height,duration",
                "-of", "json", video_path,
            ],
            capture_output=True, text=True, check=True, timeout=20,
        )
        return _parse_ffprobe_payload(json.loads(proc.stdout))
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, ZeroDivisionError):
        return None


def probe_media(video_path: str, ffmpeg_exe: str, fallback_fps: float = 30.0) -> MediaInfo:
    """Read audio presence, dimensions, and frame rate with one cached probe process."""
    cache_key = _file_cache_key(video_path)
    if cache_key is not None:
        cached = _cache_get(cache_key)
        if cached is not None:
            return MediaInfo(
                has_audio=cached["has_audio"],
                frame_rate=cached["frame_rate"] or fallback_fps,
                width=cached["width"],
                height=cached["height"],
            )

    parsed = _unified_ffprobe(video_path, ffmpeg_exe)
    if parsed is not None:
        if cache_key is not None:
            _cache_set(cache_key, parsed)
        return MediaInfo(
            has_audio=parsed["has_audio"],
            frame_rate=parsed["frame_rate"] or fallback_fps,
            width=parsed["width"],
            height=parsed["height"],
        )

    try:
        proc = subprocess.run(
            [ffmpeg_exe, "-hide_banner", "-i", video_path],
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=15,
        )
        match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s+fps", proc.stderr)
        frame_rate = float(match.group(1)) if match else fallback_fps
        if not 0 < frame_rate <= 240:
            frame_rate = fallback_fps
        dim_match = re.search(r"Video:.*?,\s*([0-9]{2,5})x([0-9]{2,5})", proc.stderr)
        width = int(dim_match.group(1)) if dim_match else 0
        height = int(dim_match.group(2)) if dim_match else 0
        return MediaInfo(has_audio="Audio:" in proc.stderr, frame_rate=frame_rate, width=width, height=height)
    except (OSError, subprocess.SubprocessError, ValueError):
        return MediaInfo(has_audio=True, frame_rate=fallback_fps)


def check_has_audio(video_path: str, ffmpeg_exe: str) -> bool:
    return probe_media(video_path, ffmpeg_exe).has_audio


def get_video_frame_rate(video_path: str, ffmpeg_exe: str, fallback: float = 30.0) -> float:
    return probe_media(video_path, ffmpeg_exe, fallback).frame_rate


def probe_video_details(video_path: str, ffmpeg_exe: Optional[str] = None) -> Dict[str, Any]:
    """Reads video/audio codecs, pixel format, dimensions, and duration via cached unified ffprobe."""
    exe = ffmpeg_exe or get_ffmpeg_path()
    cache_key = _file_cache_key(video_path)
    if cache_key is not None:
        cached = _cache_get(cache_key)
        if cached is not None:
            return {
                "width": cached["width"],
                "height": cached["height"],
                "duration": cached["duration"],
                "videoCodec": cached["videoCodec"],
                "pixFmt": cached["pixFmt"],
                "audioCodec": cached["audioCodec"],
            }

    parsed = _unified_ffprobe(video_path, exe)
    if parsed is not None:
        if cache_key is not None:
            _cache_set(cache_key, parsed)
        return {
            "width": parsed["width"],
            "height": parsed["height"],
            "duration": parsed["duration"],
            "videoCodec": parsed["videoCodec"],
            "pixFmt": parsed["pixFmt"],
            "audioCodec": parsed["audioCodec"],
        }

    media = probe_media(video_path, exe)
    return {
        "width": media.width,
        "height": media.height,
        "duration": 0.0,
        "videoCodec": "",
        "pixFmt": "",
        "audioCodec": "",
    }


def extract_thumbnail_data_url(
    video_path: Path,
    duration: float = 0.0,
    ffmpeg_exe: Optional[str] = None,
) -> str:
    """Extracts a browser-safe JPEG thumbnail as a base64 data URL using FFmpeg."""
    exe = ffmpeg_exe or get_ffmpeg_path()
    seek_points = [min(1.0, duration * 0.25)] if duration > 0.2 else [0.0]
    if seek_points[0] > 0.0:
        seek_points.append(0.0)

    for seek_sec in seek_points:
        cmd = [
            exe, "-v", "error",
            "-ss", f"{seek_sec:.3f}",
            "-i", str(video_path),
            "-map", "0:v:0",
            "-frames:v", "1",
            "-vf", "scale='min(480,iw)':-2",
            "-q:v", "4",
            "-f", "image2pipe",
            "-vcodec", "mjpeg",
            "pipe:1",
        ]
        try:
            proc = subprocess.run(cmd, capture_output=True, timeout=20)
            if proc.returncode == 0 and proc.stdout:
                b64 = base64.b64encode(proc.stdout).decode("ascii")
                return f"data:image/jpeg;base64,{b64}"
        except (OSError, subprocess.SubprocessError):
            continue
    return ""


def transcode_browser_preview(source_path: Path, preview_path: Path) -> Dict[str, Any]:
    """
    Transcodes an incompatible video (e.g. HEVC/H.265, AV1, 10-bit, MKV) into a fast,
    universally browser-playable H.264 8-bit yuv420p MP4 preview and extracts metadata + thumbnail.
    """
    ffmpeg_exe = get_ffmpeg_path()
    details = probe_video_details(str(source_path), ffmpeg_exe)
    audio_codec = details.get("audioCodec", "")
    prefer_copy_audio = audio_codec in ("aac", "mp3")

    temp_preview = preview_path.with_suffix(".tmp.mp4")

    def _run(copy_audio: bool) -> subprocess.CompletedProcess:
        audio_flags = ["-c:a", "copy"] if copy_audio else ["-c:a", "aac", "-b:a", "192k"]
        cmd = [
            ffmpeg_exe, "-y", "-v", "error",
            "-i", str(source_path),
            "-map", "0:v:0",
            "-map", "0:a:0?",
            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2",
            "-c:v", "libx264",
            "-preset", "ultrafast",
            "-tune", "fastdecode",
            "-profile:v", "high",
            "-level", "4.1",
            "-crf", "23",
            "-pix_fmt", "yuv420p",
            "-tag:v", "avc1",
            *audio_flags,
            "-movflags", "+faststart",
            str(temp_preview),
        ]
        return subprocess.run(cmd, capture_output=True, text=True, timeout=180)

    try:
        res = _run(copy_audio=prefer_copy_audio)
        if res.returncode != 0 and prefer_copy_audio:
            res = _run(copy_audio=False)
        if res.returncode != 0 or not temp_preview.is_file():
            err_lines = (res.stderr or "").strip().splitlines()
            raise RuntimeError(" | ".join(err_lines[-3:]) or "Falha ao converter vídeo para prévia compatível.")
        os.replace(temp_preview, preview_path)
    finally:
        if temp_preview.exists():
            temp_preview.unlink(missing_ok=True)

    out_details = probe_video_details(str(preview_path), ffmpeg_exe)
    width = details["width"] or out_details["width"] or 1080
    height = details["height"] or out_details["height"] or 1920
    duration = details["duration"] or out_details["duration"] or 0.0
    thumbnail = extract_thumbnail_data_url(preview_path, duration, ffmpeg_exe)

    return {
        "width": width,
        "height": height,
        "duration": duration,
        "thumbnail": thumbnail,
        "originalCodec": details.get("videoCodec") or "unknown",
        "pixFmt": details.get("pixFmt") or "",
    }
