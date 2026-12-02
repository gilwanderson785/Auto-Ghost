# language: Python, file: backend/tests/test_export_quality.py
"""Tests for export quality presets (1080p, 720p, 480p, 360p, 240p, 144p, original)."""
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from app.models.project import ProjectConfig
from app.services.ffmpeg_service import (
    build_render_command,
    compute_quality_dimensions,
    get_ffmpeg_path,
)


class QualityDimensionsTests(unittest.TestCase):
    def test_vertical_9_16_dimensions(self):
        self.assertEqual(compute_quality_dimensions(1080, 1920, "original"), (1080, 1920))
        self.assertEqual(compute_quality_dimensions(1080, 1920, "1080p"), (1080, 1920))
        self.assertEqual(compute_quality_dimensions(1080, 1920, "720p"), (720, 1280))
        self.assertEqual(compute_quality_dimensions(1080, 1920, "480p"), (480, 854))
        self.assertEqual(compute_quality_dimensions(1080, 1920, "360p"), (360, 640))
        self.assertEqual(compute_quality_dimensions(1080, 1920, "240p"), (240, 426))
        self.assertEqual(compute_quality_dimensions(1080, 1920, "144p"), (144, 256))

    def test_horizontal_16_9_dimensions(self):
        self.assertEqual(compute_quality_dimensions(1920, 1080, "1080p"), (1920, 1080))
        self.assertEqual(compute_quality_dimensions(1920, 1080, "720p"), (1280, 720))
        self.assertEqual(compute_quality_dimensions(1920, 1080, "480p"), (854, 480))
        self.assertEqual(compute_quality_dimensions(1920, 1080, "360p"), (640, 360))
        self.assertEqual(compute_quality_dimensions(1920, 1080, "240p"), (426, 240))
        self.assertEqual(compute_quality_dimensions(1920, 1080, "144p"), (256, 144))

    def test_square_and_upscale_dimensions(self):
        self.assertEqual(compute_quality_dimensions(1080, 1080, "480p"), (480, 480))
        self.assertEqual(compute_quality_dimensions(720, 1280, "1080p"), (1080, 1920))

    def test_pydantic_accepts_all_quality_tiers(self):
        for tier in ("original", "1080p", "720p", "480p", "360p", "240p", "144p"):
            cfg = ProjectConfig(exportQuality=tier)
            self.assertEqual(cfg.exportQuality, tier)


@unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is required")
class ExportQualityRenderTests(unittest.TestCase):
    def test_renders_exact_resolutions_across_quality_tiers(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "src_720x1280.mp4"
            subprocess.run(
                [
                    ffmpeg, "-v", "error",
                    "-f", "lavfi", "-i", "testsrc2=s=360x640:r=30:d=2",
                    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=2",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(source),
                ],
                check=True,
            )

            expected = [
                ("1080p", (1080, 1920)),
                ("720p", (720, 1280)),
                ("480p", (480, 854)),
                ("360p", (360, 640)),
                ("240p", (240, 426)),
                ("144p", (144, 256)),
            ]
            for quality, dims in expected:
                with self.subTest(quality=quality):
                    out = root / f"out_{quality}.mp4"
                    cmd = build_render_command(
                        video_path=str(source),
                        template_path=None,
                        output_path=str(out),
                        slot={"x": 0, "y": 0, "width": 360, "height": 640},
                        settings={"fit": "cover", "trimEnabled": False},
                        template_resolution={"width": 360, "height": 640},
                        source_duration=2.0,
                        source_resolution={"width": 360, "height": 640},
                        export_quality=quality,
                    )
                    res = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
                    self.assertEqual(res.returncode, 0, res.stderr[-1000:])
                    probe = json.loads(
                        subprocess.check_output(
                            ["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(out)]
                        )
                    )
                    video = next(s for s in probe["streams"] if s["codec_type"] == "video")
                    self.assertEqual((video["width"], video["height"]), dims)
                    self.assertEqual(video["codec_name"], "h264")
                    self.assertEqual(video["pix_fmt"], "yuv420p")
                    self.assertTrue(any(s["codec_type"] == "audio" for s in probe["streams"]))


if __name__ == "__main__":
    unittest.main()
