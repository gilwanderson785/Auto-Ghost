# language: Python, file: backend/scripts/bench_workload.py
"""Representative CPU workload for Mass Video Editor backend profiling & benchmarking."""
import sys
from pathlib import Path
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.services.border_detection import detect_frame_borders
from app.services.whisper_service import parse_srt_text, _group_words_to_cues
from app.services.filter_chains import (
    resolve_filters,
    build_filter_chain,
    resolve_audio,
    build_audio_chain,
    compute_anti_fingerprint_variation,
    _attach_caption_filters,
    _attach_watermark_filter,
)
from app.services.render_worker import build_batch_output_names
from app.models.project import ProjectConfig, ExportNamingConfig
from app.models.video import VideoItem


def make_synthetic_frames():
    """Creates realistic 1080x1920 and 720x1280 frames with various black/white borders."""
    rng = np.random.default_rng(42)
    base_content = rng.integers(70, 190, size=(1920, 1080, 3), dtype=np.uint8)
    frames = []

    # 1. Black letterbox top/bottom (240px each)
    f1 = base_content.copy()
    f1[:240, :, :] = 12
    f1[-240:, :, :] = 15
    frames.append((f1, True, False, 0.85))

    # 2. White meme header/footer (320px top, 180px bottom)
    f2 = base_content.copy()
    f2[:320, :, :] = 242
    f2[-180:, :, :] = 238
    frames.append((f2, True, True, 0.85))

    # 3. Black pillarbox left/right (160px each)
    f3 = base_content.copy()
    f3[:, :160, :] = 18
    f3[:, -160:, :] = 14
    frames.append((f3, True, False, 0.80))

    # 4. Both letterbox + pillarbox
    f4 = base_content.copy()
    f4[:200, :, :] = 10
    f4[-200:, :, :] = 10
    f4[:, :120, :] = 10
    f4[:, -120:, :] = 10
    frames.append((f4, True, False, 0.90))

    # 5. Clean frame (no borders)
    frames.append((base_content.copy(), True, True, 0.85))

    # 6. 720x1280 with black bars (921 KB grayscale < 1 MiB recording cap)
    f6 = rng.integers(80, 180, size=(1280, 720, 3), dtype=np.uint8)
    f6[:180, :, :] = 20
    f6[-160:, :, :] = 22
    frames.append((f6, True, False, 0.85))

    # 7. 720x1280 with white meme header & black pillarbox
    f7 = rng.integers(80, 180, size=(1280, 720, 3), dtype=np.uint8)
    f7[:220, :, :] = 240
    f7[:, :90, :] = 15
    f7[:, -90:, :] = 15
    frames.append((f7, True, True, 0.80))

    # 8. 480x854 clean & mixed bars
    f8 = rng.integers(75, 185, size=(854, 480, 3), dtype=np.uint8)
    f8[:100, :, :] = 25
    f8[-110:, :, :] = 250
    frames.append((f8, True, True, 0.90))

    # 9. 640x360 landscape with pillarbox
    f9 = rng.integers(75, 185, size=(360, 640, 3), dtype=np.uint8)
    f9[:, :100, :] = 10
    f9[:, -100:, :] = 12
    frames.append((f9, True, False, 0.75))

    # 10. 480x640 no borders
    f10 = rng.integers(75, 185, size=(640, 480, 3), dtype=np.uint8)
    frames.append((f10, True, True, 0.85))

    return frames


def make_sample_srt(num_cues: int = 80) -> str:
    blocks = []
    for i in range(num_cues):
        start_s = i * 2
        end_s = start_s + 1
        blocks.append(
            f"{i + 1}\n"
            f"00:{start_s // 60:02d}:{start_s % 60:02d},150 --> 00:{end_s // 60:02d}:{end_s % 60:02d},900\n"
            f"<i>Legenda de exemplo número {i + 1}</i> com texto realista para Reels\n"
        )
    return "\n".join(blocks)


def main():
    frames = make_synthetic_frames()

    # 1. Border detection: simulate 15 videos x 6 frames = 90 frames
    border_results = []
    for _ in range(15):
        for frame, db, dw, sens in frames:
            border_results.append(detect_frame_borders(frame, db, dw, sens))

    # 2. SRT parsing & word grouping: simulate 50 videos
    srt_text = make_sample_srt(120)
    words = [
        {"word": f"palavra{i}" + ("." if i % 7 == 6 else ""), "start": i * 0.25, "end": i * 0.25 + 0.2}
        for i in range(400)
    ]
    srt_count = 0
    for _ in range(50):
        cues = parse_srt_text(srt_text)
        grouped = _group_words_to_cues(words, 5)
        srt_count += len(cues) + len(grouped)

    # 3. Filter chain & caption/watermark & naming for 100-video batch
    videos = [
        VideoItem(id=f"vid-{i}", filename=f"clip_{i}.mp4", originalName=f"{i}_user_#fyp#viral#reels clip.mp4", size=1000)
        for i in range(100)
    ]
    cfg = ProjectConfig(videos=videos, exportNaming=ExportNamingConfig(mode="clean"))
    names = build_batch_output_names(cfg)

    sample_cues = parse_srt_text(make_sample_srt(30))
    filter_total = 0
    for i in range(100):
        afp = compute_anti_fingerprint_variation({"enabled": True, "seed": 42, "grainStrength": 4}, f"vid-{i}", i)
        flt = resolve_filters({
            "brightness": 5 + afp["brightnessDelta"],
            "contrast": 10,
            "saturation": 12,
            "temperature": 15,
            "sepia": 20,
            "vignette": 25,
            "sharpness": 15,
        })
        vchain = build_filter_chain(flt, grain_strength=afp["grainStrength"])
        aud = resolve_audio({"bands": [2, 1, 0, -1, 0, 2, 3, 1, 0, -2], "volume": 110, "enhance": True, "normalize": True})
        achain = build_audio_chain(aud, 1.04, "atrim=start=0.5:end=30.0,asetpts=PTS-STARTPTS")
        fc, lbl = _attach_caption_filters(
            "[0:v]scale=1080:1920[outv]",
            "outv",
            {"captions": sample_cues, "captionFontSize": 48, "captionPosition": "bottom"},
            {"x": 0, "y": 0, "width": 1080, "height": 1920},
            {"width": 1080, "height": 1920},
            None,
            60.0,
            True,
        )
        fc, lbl = _attach_watermark_filter(fc, lbl, {"enabled": True, "text": "@meu_canal", "position": "moving"})
        filter_total += len(vchain) + len(achain) + len(fc)

    print(f"Done: borders={len(border_results)}, srt={srt_count}, names={len(names)}, filter_len={filter_total}")


if __name__ == "__main__":
    main()
