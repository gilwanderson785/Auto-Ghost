# language: Python, file: backend/app/services/video_encoder.py
import logging
import subprocess
from typing import Optional, Dict, Any, Tuple

from .media_probe import get_ffmpeg_path

logger = logging.getLogger(__name__)

QUALITY_PROFILES: Dict[str, Dict[str, Any]] = {
    "original": {
        "short_side": None,
        "crf": "22",
        "nvenc_cq": "23",
        "nvenc_bitrate": "8M",
        "nvenc_maxrate": "12M",
        "nvenc_bufsize": "16M",
        "qsv_quality": "23",
        "audio_bitrate": "192k",
    },
    "1080p": {
        "short_side": 1080,
        "crf": "22",
        "nvenc_cq": "23",
        "nvenc_bitrate": "8M",
        "nvenc_maxrate": "12M",
        "nvenc_bufsize": "16M",
        "qsv_quality": "23",
        "audio_bitrate": "192k",
    },
    "720p": {
        "short_side": 720,
        "crf": "23",
        "nvenc_cq": "25",
        "nvenc_bitrate": "4M",
        "nvenc_maxrate": "6M",
        "nvenc_bufsize": "8M",
        "qsv_quality": "25",
        "audio_bitrate": "160k",
    },
    "480p": {
        "short_side": 480,
        "crf": "25",
        "nvenc_cq": "27",
        "nvenc_bitrate": "1800k",
        "nvenc_maxrate": "2500k",
        "nvenc_bufsize": "3600k",
        "qsv_quality": "27",
        "audio_bitrate": "128k",
    },
    "360p": {
        "short_side": 360,
        "crf": "27",
        "nvenc_cq": "29",
        "nvenc_bitrate": "1000k",
        "nvenc_maxrate": "1500k",
        "nvenc_bufsize": "2000k",
        "qsv_quality": "29",
        "audio_bitrate": "96k",
    },
    "240p": {
        "short_side": 240,
        "crf": "30",
        "nvenc_cq": "32",
        "nvenc_bitrate": "500k",
        "nvenc_maxrate": "750k",
        "nvenc_bufsize": "1000k",
        "qsv_quality": "32",
        "audio_bitrate": "64k",
    },
    "144p": {
        "short_side": 144,
        "crf": "33",
        "nvenc_cq": "35",
        "nvenc_bitrate": "250k",
        "nvenc_maxrate": "400k",
        "nvenc_bufsize": "500k",
        "qsv_quality": "35",
        "audio_bitrate": "48k",
    },
}


def resolve_quality_profile(quality: Optional[str]) -> Dict[str, Any]:
    key = str(quality or "original").strip().lower()
    return QUALITY_PROFILES.get(key, QUALITY_PROFILES["original"])


def compute_quality_dimensions(width: int, height: int, quality: Optional[str]) -> Tuple[int, int]:
    """
    Computes output dimensions for a target quality tier (1080p..144p) by scaling the
    shorter side to the tier value while preserving aspect ratio (rounded to even integers).
    """
    safe_w = max(2, ((int(width) + 1) // 2) * 2)
    safe_h = max(2, ((int(height) + 1) // 2) * 2)
    profile = resolve_quality_profile(quality)
    short_side = profile.get("short_side")
    if not short_side:
        return safe_w, safe_h

    current_short = min(safe_w, safe_h)
    if current_short == short_side:
        return safe_w, safe_h

    scale = short_side / current_short
    out_w = max(2, int(round((safe_w * scale) / 2.0)) * 2)
    out_h = max(2, int(round((safe_h * scale) / 2.0)) * 2)
    return out_w, out_h


_DETECTED_ENCODER_NAME: Optional[str] = None


def _build_encoder_flags(encoder_name: str, quality: str = "original") -> list[str]:
    profile = resolve_quality_profile(quality)
    if encoder_name == "h264_nvenc":
        return [
            "-c:v", "h264_nvenc",
            "-preset", "p4",
            "-profile:v", "high",
            "-rc", "vbr",
            "-cq", profile["nvenc_cq"],
            "-b:v", profile["nvenc_bitrate"],
            "-maxrate", profile["nvenc_maxrate"],
            "-bufsize", profile["nvenc_bufsize"],
            "-pix_fmt", "yuv420p",
            "-tag:v", "avc1",
        ]
    if encoder_name == "h264_qsv":
        return [
            "-c:v", "h264_qsv",
            "-preset", "veryfast",
            "-profile:v", "high",
            "-global_quality", profile["qsv_quality"],
            "-pix_fmt", "nv12",
            "-tag:v", "avc1",
        ]
    return [
        "-c:v", "libx264",
        "-preset", "veryfast",
        "-profile:v", "high",
        "-level", "4.1",
        "-crf", profile["crf"],
        "-pix_fmt", "yuv420p",
        "-tag:v", "avc1",
    ]


def get_best_video_encoder(force_cpu: bool = False, quality: str = "original") -> Tuple[str, list[str]]:
    """
    Detects hardware video acceleration (NVIDIA NVENC, Intel QSV).
    Falls back to libx264 CPU if hardware acceleration is unavailable or force_cpu is True.
    """
    global _DETECTED_ENCODER_NAME
    if force_cpu:
        return ("libx264", _build_encoder_flags("libx264", quality))

    if _DETECTED_ENCODER_NAME is not None:
        return (_DETECTED_ENCODER_NAME, _build_encoder_flags(_DETECTED_ENCODER_NAME, quality))

    ffmpeg_exe = get_ffmpeg_path()
    try:
        test_nvenc = subprocess.run(
            [ffmpeg_exe, "-v", "error", "-f", "lavfi", "-i", "color=black:s=256x256:d=1",
             "-c:v", "h264_nvenc", "-f", "null", "-"],
            capture_output=True, timeout=4
        )
        if test_nvenc.returncode == 0:
            logger.info("Aceleração de hardware GPU NVIDIA NVENC ativada!")
            _DETECTED_ENCODER_NAME = "h264_nvenc"
            return (_DETECTED_ENCODER_NAME, _build_encoder_flags(_DETECTED_ENCODER_NAME, quality))
    except Exception as e:
        logger.debug("NVENC probe: %s", e)

    try:
        test_qsv = subprocess.run(
            [ffmpeg_exe, "-v", "error", "-f", "lavfi", "-i", "color=black:s=256x256:d=1",
             "-c:v", "h264_qsv", "-f", "null", "-"],
            capture_output=True, timeout=4
        )
        if test_qsv.returncode == 0:
            logger.info("Aceleração de hardware GPU Intel QSV ativada!")
            _DETECTED_ENCODER_NAME = "h264_qsv"
            return (_DETECTED_ENCODER_NAME, _build_encoder_flags(_DETECTED_ENCODER_NAME, quality))
    except Exception as e:
        logger.debug("QSV probe: %s", e)

    _DETECTED_ENCODER_NAME = "libx264"
    return (_DETECTED_ENCODER_NAME, _build_encoder_flags(_DETECTED_ENCODER_NAME, quality))


def _convert_cmd_to_cpu(cmd: list[str], quality: str = "original") -> list[str]:
    """Replaces GPU encoder flags (NVENC / QSV) with CPU libx264 flags."""
    if "h264_nvenc" not in cmd and "h264_qsv" not in cmd:
        return list(cmd)

    cpu_flags = _build_encoder_flags("libx264", quality)
    new_cmd: list[str] = []
    i = 0
    gpu_options = {
        "-preset", "-profile:v", "-rc", "-cq", "-b:v",
        "-maxrate", "-bufsize", "-pix_fmt", "-global_quality", "-tag:v"
    }
    replaced = False
    while i < len(cmd):
        arg = cmd[i]
        if arg == "-c:v" and i + 1 < len(cmd) and cmd[i + 1] in ("h264_nvenc", "h264_qsv") and not replaced:
            new_cmd.extend(cpu_flags)
            replaced = True
            i += 2
            while i < len(cmd):
                next_arg = cmd[i]
                if next_arg in gpu_options:
                    i += 2
                else:
                    break
            continue
        new_cmd.append(arg)
        i += 1
    return new_cmd
