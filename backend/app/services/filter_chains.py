# language: Python, file: backend/app/services/filter_chains.py
import functools
import hashlib
import os
import random
import re
from pathlib import Path
from typing import Optional, Dict, Any

# 10-band equalizer: same centre frequencies as frontend/src/utils/audio.ts (1 octave wide each).
EQ_BANDS_HZ = (31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)

_LUMA = ((0.299, 0.587, 0.114),) * 3
_SEPIA = ((0.393, 0.769, 0.189), (0.349, 0.686, 0.168), (0.272, 0.534, 0.131))


def _num(value: Any, default: float, low: float, high: float) -> float:
    try:
        return max(low, min(high, float(value)))
    except (TypeError, ValueError):
        return default


def _rounded_rect_mask(inset: int, radius: int) -> str:
    if radius <= 0:
        return fr"if(lte(abs(X-W/2),W/2-{inset})*lte(abs(Y-H/2),H/2-{inset})\,1\,0)"

    corner_x = f"W/2-{inset}-{radius}"
    corner_y = f"H/2-{inset}-{radius}"
    corner_test = f"gt(abs(X-W/2),{corner_x})*gt(abs(Y-H/2),{corner_y})"
    circle_test = (
        f"lte(pow(abs(X-W/2)-({corner_x})\\,2)+"
        f"pow(abs(Y-H/2)-({corner_y})\\,2)\\,{radius}*{radius})"
    )
    return f"if({corner_test}\\,if({circle_test}\\,1\\,0)\\,1)"


@functools.lru_cache(maxsize=16)
def _caption_font_file(font_family: str, bold: bool) -> str:
    font_files = {
        "Arial": ("arial.ttf", "arialbd.ttf"),
        "Verdana": ("verdana.ttf", "verdanab.ttf"),
        "Georgia": ("georgia.ttf", "georgiab.ttf"),
        "Times New Roman": ("times.ttf", "timesbd.ttf"),
    }
    regular_name, bold_name = font_files.get(font_family, font_files["Arial"])
    if os.name == "nt":
        font_path = Path(os.environ.get("WINDIR", r"C:\Windows")) / "Fonts" / (bold_name if bold else regular_name)
        if font_path.exists():
            return str(font_path).replace("\\", "/").replace(":/", r"\:/")
    return ""


def _wrap_caption(text: str, max_chars: int) -> str:
    lines = []
    for paragraph in text.splitlines() or [text]:
        words = paragraph.split()
        line = ""
        for word in words:
            candidate = f"{line} {word}".strip()
            if line and len(candidate) > max_chars:
                lines.append(line)
                line = word
            else:
                line = candidate
        if line:
            lines.append(line)
    return "\n".join(lines)


def _escape_drawtext(text: str) -> str:
    return (
        text.replace("\\", r"\\")
        .replace("'", r"\'")
        .replace(":", r"\:")
        .replace(",", r"\,")
        .replace("%", r"\%")
        .replace("\n", r"\n")
    )


def _attach_caption_filters(
    filter_complex: str,
    video_label: str,
    settings: Dict[str, Any],
    slot: Dict[str, int],
    source_resolution: Optional[Dict[str, int]],
    crop: Optional[Dict[str, int]],
    source_duration: float,
    trim_enabled: bool,
    trim_start_sec: float = 0.5,
    speed: float = 1.0,
    trim_end_sec: Optional[float] = None,
) -> tuple[str, str]:
    captions = settings.get("captions") or []
    cues = [cue for cue in captions if isinstance(cue, dict) and str(cue.get("text", "")).strip()]
    if not cues:
        return filter_complex, video_label

    slot_x = int(slot.get("x", 0))
    slot_y = int(slot.get("y", 0))
    slot_w = max(2, int(slot.get("width", 2)))
    slot_h = max(2, int(slot.get("height", 2)))
    region_x, region_y, region_w, region_h = slot_x, slot_y, slot_w, slot_h
    if settings.get("fit") == "contain" and source_resolution:
        src_w = max(2, int(source_resolution.get("width", slot_w)))
        src_h = max(2, int(source_resolution.get("height", slot_h)))
        if crop:
            src_w = max(2, src_w - max(0, int(crop.get("left", 0))) - max(0, int(crop.get("right", 0))))
            src_h = max(2, src_h - max(0, int(crop.get("top", 0))) - max(0, int(crop.get("bottom", 0))))
        rotation = int(settings.get("rotation", 0))
        if rotation in (90, 270):
            src_w, src_h = src_h, src_w
        scale = min(slot_w / src_w, slot_h / src_h) * float(settings.get("zoom", 1.0))
        region_w, region_h = src_w * scale, src_h * scale
        region_x += (slot_w - region_w) / 2 + float(settings.get("offsetX", 0))
        region_y += (slot_h - region_h) / 2 + float(settings.get("offsetY", 0))

    font_family = str(settings.get("captionFontFamily", "Arial"))
    if font_family not in {"Arial", "Verdana", "Georgia", "Times New Roman"}:
        font_family = "Arial"
    font_size = max(12, min(240, int(settings.get("captionFontSize", 48))))
    bold = bool(settings.get("captionBold", True))
    font_file = _caption_font_file(font_family, bold)
    color = str(settings.get("captionColor", "#ffffff")).lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", color):
        color = "FFFFFF"

    position = settings.get("captionPosition", "bottom")
    caption_x = settings.get("captionX")
    caption_y = settings.get("captionY")
    margin = max(10, round(font_size * 0.25))

    if (position == "custom" or caption_y is not None) and caption_y is not None:
        y_expr = f"{slot_y + int(caption_y)}"
    else:
        y_expr = {
            "top": f"{region_y + margin}",
            "center": f"{region_y}+({region_h}-text_h)/2",
            "bottom": f"{region_y}+{region_h}-text_h-{margin}",
        }.get(position, f"{region_y}+{region_h}-text_h-{margin}")

    if (position == "custom" or caption_x is not None) and caption_x is not None:
        x_expr = f"{slot_x + int(caption_x)}"
    else:
        x_expr = f"{region_x}+( {region_w}-text_w )/2"

    max_chars = max(8, int(region_w / (font_size * 0.56)))
    speed = max(0.25, min(4.0, speed or 1.0))
    trim_offset = trim_start_sec if trim_enabled else 0.0
    effective_source_end = trim_end_sec if (trim_enabled and trim_end_sec is not None) else source_duration
    final_end = ((effective_source_end - trim_offset) / speed) if trim_enabled else (source_duration / speed)

    input_label = f"caption_source_{video_label}"
    filter_complex = filter_complex.replace(f"[{video_label}]", f"[{input_label}]", 1)
    previous_label = input_label
    for index, cue in enumerate(cues):
        text = _wrap_caption(str(cue.get("text", "")).strip(), max_chars)
        escaped_text = _escape_drawtext(text)
        try:
            cue_start = max(0.0, (float(cue.get("start", 0.0)) - trim_offset) / speed)
            cue_end = min((float(cue.get("end", source_duration or 60.0)) - trim_offset) / speed, final_end or 1_000_000.0)
        except (TypeError, ValueError):
            continue
        if cue_end <= cue_start:
            continue
        next_label = f"caption_{index}_{video_label}"
        font_option = f":fontfile='{font_file}'" if font_file else f":font='{font_family}'"
        box_option = ":box=1:boxcolor=black@0.55:boxborderw=12" if settings.get("captionBackground", True) else ":box=0"
        drawtext = (
            f"[{previous_label}]drawtext=text='{escaped_text}'{font_option}"
            f":fontsize={font_size}:fontcolor=0x{color}:borderw=2:bordercolor=black@0.9:expansion=none"
            f":x='{x_expr}':y='{y_expr}'{box_option}"
            f":enable='between(t\\,{cue_start:.3f}\\,{cue_end:.3f})'[{next_label}]"
        )
        filter_complex += f";{drawtext}"
        previous_label = next_label
    return filter_complex, previous_label


def _attach_watermark_filter(
    filter_complex: str,
    video_label: str,
    watermark: Optional[Dict[str, Any]],
) -> tuple[str, str]:
    """Attaches a fixed or smoothly moving text watermark (@handle) via FFmpeg drawtext."""
    if not watermark or not isinstance(watermark, dict):
        return filter_complex, video_label
    if not watermark.get("enabled"):
        return filter_complex, video_label
    text = str(watermark.get("text") or "").strip()
    if not text:
        return filter_complex, video_label

    font_family = str(watermark.get("fontFamily", "Arial"))
    if font_family not in {"Arial", "Verdana", "Georgia", "Times New Roman"}:
        font_family = "Arial"
    font_size = max(12, min(160, int(watermark.get("fontSize", 34) or 34)))
    font_file = _caption_font_file(font_family, True)
    color = str(watermark.get("color", "#ffffff")).lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", color):
        color = "FFFFFF"
    opacity = _num(watermark.get("opacity"), 0.65, 0.05, 1.0)
    margin = max(0, min(240, int(watermark.get("margin", 28) or 28)))
    position = str(watermark.get("position", "bottom-right"))

    if position == "top-left":
        x_expr, y_expr = f"{margin}", f"{margin}"
    elif position == "top-right":
        x_expr, y_expr = f"w-text_w-{margin}", f"{margin}"
    elif position == "bottom-left":
        x_expr, y_expr = f"{margin}", f"h-text_h-{margin}"
    elif position == "center":
        x_expr, y_expr = "(w-text_w)/2", "(h-text_h)/2"
    elif position == "moving":
        x_expr = f"(w-text_w)/2+max(0\\,(w-text_w-{margin * 2})/2)*sin(t*0.55)"
        y_expr = f"(h-text_h)/2+max(0\\,(h-text_h-{margin * 2})/2)*cos(t*0.41)"
    else:
        x_expr, y_expr = f"w-text_w-{margin}", f"h-text_h-{margin}"

    escaped_text = _escape_drawtext(text)
    font_option = f":fontfile='{font_file}'" if font_file else f":font='{font_family}'"
    border_alpha = round(opacity * 0.75, 3)
    box_alpha = round(opacity * 0.45, 3)
    box_option = f":box=1:boxcolor=black@{box_alpha:.3f}:boxborderw=10" if watermark.get("background") else ":box=0"

    out_label = f"{video_label}_wm"
    drawtext = (
        f"[{video_label}]drawtext=text='{escaped_text}'{font_option}"
        f":fontsize={font_size}:fontcolor=0x{color}@{opacity:.3f}"
        f":borderw=2:bordercolor=black@{border_alpha:.3f}:expansion=none"
        f":x='{x_expr}':y='{y_expr}'{box_option}[{out_label}]"
    )
    return f"{filter_complex};{drawtext}", out_label


def compute_anti_fingerprint_variation(
    anti_fp: Optional[Any],
    video_id: str,
    index: int = 0,
) -> Dict[str, Any]:
    """
    Computes controlled per-video micro-variations (speed, brightness, contrast,
    saturation, extra zoom, temporal grain) so every exported video in a batch
    has a distinct visual and temporal fingerprint.
    """
    raw: Dict[str, Any] = {}
    if hasattr(anti_fp, "model_dump"):
        raw = anti_fp.model_dump()
    elif isinstance(anti_fp, dict):
        raw = dict(anti_fp)

    if not raw.get("enabled"):
        return {
            "enabled": False,
            "speedMult": 1.0,
            "brightnessDelta": 0.0,
            "contrastDelta": 0.0,
            "saturationDelta": 0.0,
            "zoomDelta": 0.0,
            "grainStrength": 0,
        }

    seed_val = int(raw.get("seed") or 0)
    if seed_val > 0:
        digest = hashlib.sha256(f"{seed_val}:{video_id}:{index}".encode("utf-8")).digest()
        rng = random.Random(int.from_bytes(digest[:8], "big"))
    else:
        rng = random.SystemRandom()

    speed_j = _num(raw.get("speedJitter"), 0.03, 0.0, 0.15)
    bright_j = _num(raw.get("brightnessJitter"), 3.0, 0.0, 20.0)
    contrast_j = _num(raw.get("contrastJitter"), 4.0, 0.0, 20.0)
    sat_j = _num(raw.get("saturationJitter"), 4.0, 0.0, 20.0)
    zoom_j = _num(raw.get("zoomJitter"), 0.03, 0.0, 0.10)
    grain = max(0, min(20, int(raw.get("grainStrength", 4) or 0)))

    return {
        "enabled": True,
        "speedMult": round(1.0 + rng.uniform(-speed_j, speed_j), 4) if speed_j > 0 else 1.0,
        "brightnessDelta": round(rng.uniform(-bright_j, bright_j), 2) if bright_j > 0 else 0.0,
        "contrastDelta": round(rng.uniform(-contrast_j, contrast_j), 2) if contrast_j > 0 else 0.0,
        "saturationDelta": round(rng.uniform(-sat_j, sat_j), 2) if sat_j > 0 else 0.0,
        "zoomDelta": round(rng.uniform(0.0, zoom_j), 4) if zoom_j > 0 else 0.0,
        "grainStrength": grain,
    }


def resolve_filters(filters: Optional[Any]) -> Dict[str, Any]:
    """Normalize visual filter settings (same ranges as frontend/src/utils/filters.ts)."""
    raw: Dict[str, Any] = {}
    if hasattr(filters, "model_dump"):
        raw = filters.model_dump()
    elif isinstance(filters, dict):
        raw = dict(filters)

    edge = raw.get("edgeCrop") or {}
    return {
        "brightness": _num(raw.get("brightness"), 0.0, -100.0, 100.0),
        "contrast": _num(raw.get("contrast"), 0.0, -100.0, 100.0),
        "saturation": _num(raw.get("saturation"), 0.0, -100.0, 100.0),
        "temperature": _num(raw.get("temperature"), 0.0, -100.0, 100.0),
        "grayscale": _num(raw.get("grayscale"), 0.0, 0.0, 100.0),
        "sepia": _num(raw.get("sepia"), 0.0, 0.0, 100.0),
        "vignette": _num(raw.get("vignette"), 0.0, 0.0, 100.0),
        "sharpness": _num(raw.get("sharpness"), 0.0, 0.0, 100.0),
        "blur": _num(raw.get("blur"), 0.0, 0.0, 100.0),
        "edge": {
            side: _num(edge.get(side), 0.0, 0.0, 40.0) for side in ("top", "bottom", "left", "right")
        },
        "cropMode": "keep" if raw.get("cropMode") == "keep" else "fill",
    }


def _mixed_channel_mixer(target: tuple, amount: float) -> str:
    names = ("rr", "rg", "rb", "gr", "gg", "gb", "br", "bg", "bb")
    values = []
    for r in range(3):
        for c in range(3):
            identity = 1.0 if r == c else 0.0
            values.append((1.0 - amount) * identity + amount * target[r][c])
    return "colorchannelmixer=" + ":".join(f"{n}={v:.4f}" for n, v in zip(names, values))


def build_filter_chain(f: Dict[str, Any], grain_strength: int = 0) -> list[str]:
    """FFmpeg filters equivalent to the live preview (SVG) in the editor + optional temporal grain."""
    chain: list[str] = []
    if f["brightness"] or f["contrast"] or f["saturation"]:
        chain.append(
            f"eq=contrast={1 + f['contrast'] / 100:.4f}"
            f":brightness={f['brightness'] / 100 * 0.4:.4f}"
            f":saturation={max(0.0, 1 + f['saturation'] / 100):.4f}"
        )
    temp_k = f["temperature"] / 100 * 0.3
    if temp_k:
        chain.append(f"colorchannelmixer=rr={1 + temp_k:.4f}:bb={1 - temp_k:.4f}")
    if f["grayscale"] > 0:
        chain.append(_mixed_channel_mixer(_LUMA, f["grayscale"] / 100))
    if f["sepia"] > 0:
        chain.append(_mixed_channel_mixer(_SEPIA, f["sepia"] / 100))
    if f["sharpness"] > 0:
        chain.append(f"unsharp=5:5:{f['sharpness'] / 100 * 2.0:.3f}:5:5:0")
    if f["blur"] > 0:
        chain.append(f"gblur=sigma={f['blur'] / 100 * 6:.3f}")
    if f["vignette"] > 0:
        angle = 1.5708 - (f["vignette"] / 100) * (1.5708 - 0.3927)
        chain.append(f"vignette=angle={angle:.4f}")
    if grain_strength > 0:
        g = max(1, min(20, int(grain_strength)))
        chain.append(f"noise=alls={g}:allf=t")
    return chain


def _edge_crop_pixels(edge: Dict[str, float], width: int, height: int) -> Dict[str, int]:
    return {
        "top": round(edge["top"] / 100 * height),
        "bottom": round(edge["bottom"] / 100 * height),
        "left": round(edge["left"] / 100 * width),
        "right": round(edge["right"] / 100 * width),
    }


def resolve_audio(audio: Optional[Any]) -> Dict[str, Any]:
    """Normalize audio settings (same ranges as frontend/src/utils/audio.ts)."""
    raw: Dict[str, Any] = {}
    if hasattr(audio, "model_dump"):
        raw = audio.model_dump()
    elif isinstance(audio, dict):
        raw = dict(audio)

    bands_raw = raw.get("bands") if isinstance(raw.get("bands"), (list, tuple)) else []
    bands = [
        _num(bands_raw[i] if i < len(bands_raw) else 0.0, 0.0, -12.0, 12.0)
        for i in range(len(EQ_BANDS_HZ))
    ]
    return {
        "bands": bands,
        "volume": _num(raw.get("volume"), 100.0, 0.0, 200.0),
        "enhance": bool(raw.get("enhance", False)),
        "denoise": bool(raw.get("denoise", False)),
        "normalize": bool(raw.get("normalize", False)),
        "pinkNoise": bool(raw.get("pinkNoise", False)),
        "pitchShift": _num(raw.get("pitchShift"), 0.0, -2.0, 2.0),
        "mute": bool(raw.get("mute", False)),
    }


def _atempo_chain(speed: float) -> list[str]:
    """atempo only accepts 0.5..2.0 per instance, so chain several for larger changes."""
    if abs(speed - 1.0) < 1e-3:
        return []
    parts: list[str] = []
    remaining = speed
    while remaining > 2.0:
        parts.append("atempo=2.0")
        remaining /= 2.0
    while remaining < 0.5:
        parts.append("atempo=0.5")
        remaining /= 0.5
    parts.append(f"atempo={remaining:.4f}")
    return parts


def build_audio_chain(a: Dict[str, Any], speed: float, audio_trim: str) -> list[str]:
    """FFmpeg audio filters: trim, speed, quality enhancement, equalizer, volume, loudness."""
    chain: list[str] = []
    if audio_trim:
        chain.extend(audio_trim.split(","))
    chain.extend(_atempo_chain(speed))

    pitch_semitones = _num(a.get("pitchShift"), 0.0, -2.0, 2.0)
    if abs(pitch_semitones) >= 0.05:
        pitch_ratio = round(2.0 ** (pitch_semitones / 12.0), 5)
        chain.append(f"rubberband=pitch={pitch_ratio}")

    if a["enhance"]:
        chain.append("highpass=f=70")
    if a["denoise"]:
        chain.append("afftdn=nr=12:nf=-35")

    eq_bands = [(hz, gain) for hz, gain in zip(EQ_BANDS_HZ, a["bands"]) if abs(gain) >= 0.1]
    if eq_bands:
        chain.append("aresample=48000")
        chain.extend(f"equalizer=f={hz}:t=o:w=1:g={gain:.1f}" for hz, gain in eq_bands)

    if a["enhance"]:
        chain.append("acompressor=threshold=0.0631:ratio=3:attack=10:release=250:makeup=2")
    if abs(a["volume"] - 100.0) > 0.01:
        chain.append(f"volume={a['volume'] / 100:.3f}")
    if a["normalize"]:
        chain.append("loudnorm=I=-16:TP=-1.5:LRA=11")
        chain.append("aresample=48000")
    if a["enhance"] or a["normalize"] or any(gain > 0 for _, gain in eq_bands) or a["volume"] > 100:
        chain.append("alimiter=limit=0.95:level=0")
    return chain


def _rotate_sides(sides: Dict[str, float], rotation: int) -> Dict[str, float]:
    """Where each original side ends up after transpose-based rotation."""
    if rotation == 90:
        return {"right": sides["top"], "bottom": sides["right"], "left": sides["bottom"], "top": sides["left"]}
    if rotation == 180:
        return {"bottom": sides["top"], "top": sides["bottom"], "right": sides["left"], "left": sides["right"]}
    if rotation == 270:
        return {"left": sides["top"], "bottom": sides["left"], "right": sides["bottom"], "top": sides["right"]}
    return dict(sides)

# >>> fast-anything: app.services.filter_chains._wrap_caption >>>
# Uses the verified Rust port. FAST_ANYTHING_DISABLE=1 runs the Python above instead.
# Undo with:  fast-anything disable app.services.filter_chains._wrap_caption
def _fast_anything_load():
    import os, sys
    if os.environ.get("FAST_ANYTHING_DISABLE"):
        return None
    lib = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.fast/lib"))
    if lib not in sys.path:
        sys.path.append(lib)
    try:
        from fa_app_services_filter_chains__wrap_caption import _wrap_caption
    except ImportError:
        return None
    return _wrap_caption
_wrap_caption = _fast_anything_load() or _wrap_caption
del _fast_anything_load
# <<< fast-anything: app.services.filter_chains._wrap_caption <<<
