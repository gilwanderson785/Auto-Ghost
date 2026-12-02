# language: Python, file: backend/app/services/whisper_service.py
import importlib.util
import re
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Dict, Any, List, Optional

import numpy as np

from .media_probe import get_ffmpeg_path

_MODEL_CACHE: Dict[tuple[str, str], Any] = {}
_STATUS_CACHE: Optional[Dict[str, Any]] = None

_SRT_TIME_RE = re.compile(
    r"(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})"
)


def _hms_to_seconds(h: str, m: str, s: str, ms: str) -> float:
    ms_padded = ms.ljust(3, "0")[:3]
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms_padded) / 1000.0


def parse_srt_text(content: str) -> List[Dict[str, Any]]:
    """Parses SRT (or WebVTT-like) subtitle text into CaptionCue dicts."""
    cleaned = (content or "").lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    blocks = re.split(r"\n{2,}", cleaned.strip())
    cues: List[Dict[str, Any]] = []

    for block in blocks:
        lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
        if not lines:
            continue
        time_line_idx = -1
        match = None
        for idx, ln in enumerate(lines):
            m = _SRT_TIME_RE.search(ln)
            if m:
                time_line_idx = idx
                match = m
                break
        if not match or time_line_idx < 0:
            continue
        start = _hms_to_seconds(*match.groups()[:4])
        end = _hms_to_seconds(*match.groups()[4:8])
        text_lines = lines[time_line_idx + 1 :]
        raw_text = "\n".join(text_lines)
        plain_text = re.sub(r"<[^>]+>", "", raw_text).strip()
        if plain_text and end > start:
            cues.append({
                "text": plain_text,
                "start": round(start, 3),
                "end": round(end, 3),
            })

    return cues


def get_whisper_status() -> Dict[str, Any]:
    """Reports whether faster-whisper or openai-whisper is installed and whether CUDA is available."""
    global _STATUS_CACHE
    if _STATUS_CACHE is not None:
        return dict(_STATUS_CACHE)

    has_faster = bool(importlib.util.find_spec("faster_whisper"))
    has_openai = bool(importlib.util.find_spec("whisper"))
    engine = "faster-whisper" if has_faster else ("openai-whisper" if has_openai else None)
    device = "cpu"
    if has_faster:
        try:
            import ctranslate2  # type: ignore
            if ctranslate2.get_cuda_device_count() > 0:
                device = "cuda"
        except Exception:
            device = "cpu"
    elif has_openai:
        try:
            import torch  # type: ignore
            if torch.cuda.is_available():
                device = "cuda"
        except Exception:
            device = "cpu"

    result = {
        "available": engine is not None,
        "engine": engine,
        "device": device,
        "models": ["tiny", "base", "small", "medium"],
        "installCommand": "pip install faster-whisper",
    }
    if engine is not None:
        _STATUS_CACHE = result
    return dict(result)


def _extract_wav_16k(video_path: Path, wav_path: Path) -> None:
    ffmpeg_exe = get_ffmpeg_path()
    cmd = [
        ffmpeg_exe,
        "-y",
        "-v",
        "error",
        "-i",
        str(video_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        "-acodec",
        "pcm_s16le",
        "-f",
        "wav",
        str(wav_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if proc.returncode != 0 or not wav_path.is_file():
        raise RuntimeError(proc.stderr.strip() or "Falha ao extrair áudio do vídeo para transcrição.")


def _load_wav_16k_float32(wav_path: Path) -> np.ndarray:
    """
    Loads a 16 kHz mono 16-bit PCM WAV directly into a float32 NumPy array in [-1, 1].
    Passing an ndarray directly to faster-whisper / openai-whisper bypasses PyAV's
    `av.open(..., metadata_errors=...)` incompatibility across PyAV versions (e.g. av 19+).
    """
    with wave.open(str(wav_path), "rb") as wf:
        raw_frames = wf.readframes(wf.getnframes())
    if not raw_frames:
        return np.zeros(0, dtype=np.float32)
    return np.frombuffer(raw_frames, dtype=np.int16).astype(np.float32) / 32768.0


def _group_words_to_cues(words: List[Dict[str, Any]], max_words: int = 5) -> List[Dict[str, Any]]:
    cues: List[Dict[str, Any]] = []
    buf: List[Dict[str, Any]] = []
    limit = max(1, min(14, int(max_words)))

    def _flush():
        nonlocal buf
        if not buf:
            return
        text = " ".join(str(w["word"]).strip() for w in buf).strip()
        text = re.sub(r"\s+([,.!?;:])", r"\1", text)
        start = float(buf[0]["start"])
        end = max(start + 0.1, float(buf[-1]["end"]))
        if text:
            cues.append({"text": text, "start": round(start, 3), "end": round(end, 3)})
        buf = []

    for w in words:
        token = str(w.get("word") or "").strip()
        if not token:
            continue
        if buf and (float(w["start"]) - float(buf[-1]["end"]) > 0.75):
            _flush()
        buf.append(w)
        if len(buf) >= limit or token.endswith((".", "!", "?", ";")):
            _flush()
    _flush()
    return cues


def _collect_faster_whisper_cues(
    model: Any,
    audio_array: np.ndarray,
    lang: Optional[str],
    max_words_per_cue: int,
    use_vad: bool,
) -> tuple[List[Dict[str, Any]], str]:
    segments, info = model.transcribe(
        audio_array,
        language=lang,
        word_timestamps=True,
        vad_filter=use_vad,
    )
    detected_lang = getattr(info, "language", lang or "auto") or (lang or "auto")
    all_words: List[Dict[str, Any]] = []
    fallback_segs: List[Dict[str, Any]] = []
    for seg in segments:
        if getattr(seg, "words", None):
            for w in seg.words:
                all_words.append({"word": w.word, "start": w.start, "end": w.end})
        else:
            txt = (seg.text or "").strip()
            if txt:
                fallback_segs.append({
                    "text": txt,
                    "start": round(float(seg.start), 3),
                    "end": round(float(seg.end), 3),
                })
    cues = _group_words_to_cues(all_words, max_words_per_cue) if all_words else fallback_segs
    return cues, detected_lang


def transcribe_video_to_cues(
    video_path: Path,
    model_size: str = "base",
    language: Optional[str] = "pt",
    max_words_per_cue: int = 5,
) -> Dict[str, Any]:
    """Transcribes speech from a video file into timed Reels/TikTok-style caption cues."""
    status = get_whisper_status()
    if not status["available"]:
        raise RuntimeError(
            "Whisper local não instalado. Execute `pip install faster-whisper` no ambiente Python do backend ou importe um arquivo .srt."
        )

    safe_model = model_size if model_size in {"tiny", "base", "small", "medium"} else "base"
    lang = None if not language or language == "auto" else language
    engine = status["engine"]
    device = status["device"]

    with tempfile.TemporaryDirectory() as tmpdir:
        wav_path = Path(tmpdir) / "audio_16k.wav"
        _extract_wav_16k(video_path, wav_path)
        audio_array = _load_wav_16k_float32(wav_path)

        if audio_array.size == 0:
            return {
                "cues": [],
                "count": 0,
                "language": lang or "auto",
                "engine": engine,
                "device": device,
            }

        cues: List[Dict[str, Any]] = []
        detected_lang = lang or "auto"

        if engine == "faster-whisper":
            from faster_whisper import WhisperModel  # type: ignore

            def _run_faster(run_device: str) -> tuple[List[Dict[str, Any]], str]:
                cache_key = (safe_model, run_device)
                model = _MODEL_CACHE.get(cache_key)
                if model is None:
                    compute_type = "float16" if run_device == "cuda" else "int8"
                    model = WhisperModel(safe_model, device=run_device, compute_type=compute_type)
                    _MODEL_CACHE[cache_key] = model

                has_onnx = bool(importlib.util.find_spec("onnxruntime"))
                found_cues, found_lang = _collect_faster_whisper_cues(
                    model, audio_array, lang, max_words_per_cue, use_vad=has_onnx
                )
                if not found_cues and has_onnx:
                    found_cues, found_lang = _collect_faster_whisper_cues(
                        model, audio_array, lang, max_words_per_cue, use_vad=False
                    )
                return found_cues, found_lang

            try:
                cues, detected_lang = _run_faster(device)
            except Exception:
                if device == "cuda":
                    device = "cpu"
                    if _STATUS_CACHE is not None:
                        _STATUS_CACHE["device"] = "cpu"
                    cues, detected_lang = _run_faster("cpu")
                else:
                    raise
        else:
            import whisper  # type: ignore

            cache_key = (safe_model, device)
            model = _MODEL_CACHE.get(cache_key)
            if model is None:
                model = whisper.load_model(safe_model, device=device)
                _MODEL_CACHE[cache_key] = model
            result = model.transcribe(audio_array, language=lang, word_timestamps=True)
            detected_lang = str(result.get("language") or detected_lang)
            all_words = []
            for seg in result.get("segments") or []:
                if seg.get("words"):
                    for w in seg["words"]:
                        all_words.append({"word": w["word"], "start": w["start"], "end": w["end"]})
                elif (seg.get("text") or "").strip():
                    cues.append({
                        "text": seg["text"].strip(),
                        "start": round(float(seg["start"]), 3),
                        "end": round(float(seg["end"]), 3),
                    })
            if all_words:
                cues = _group_words_to_cues(all_words, max_words_per_cue)

        return {
            "cues": cues,
            "count": len(cues),
            "language": detected_lang,
            "engine": engine,
            "device": device,
        }

# >>> fast-anything: app.services.whisper_service.parse_srt_text >>>
# Uses the verified Rust port. FAST_ANYTHING_DISABLE=1 runs the Python above instead.
# Undo with:  fast-anything disable app.services.whisper_service.parse_srt_text
def _fast_anything_load():
    import os, sys
    if os.environ.get("FAST_ANYTHING_DISABLE"):
        return None
    lib = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.fast/lib"))
    if lib not in sys.path:
        sys.path.append(lib)
    try:
        from fa_app_services_whisper_service_parse_srt_text import parse_srt_text
    except ImportError:
        return None
    return parse_srt_text
parse_srt_text = _fast_anything_load() or parse_srt_text
del _fast_anything_load
# <<< fast-anything: app.services.whisper_service.parse_srt_text <<<
