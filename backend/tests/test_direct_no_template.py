# language: Python, file: backend/tests/test_direct_no_template.py
"""Integration checks for template-free (direct) batch editing and background modes."""
import asyncio
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from app.models.project import ProjectConfig, ProjectMeta, Resolution, TemplateMeta
from app.models.video import VideoItem, VideoSettings
from app.services.ffmpeg_service import build_render_command, get_ffmpeg_path
from app.services.render_worker import BatchRenderManager


@unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is required")
class DirectNoTemplateRenderTests(unittest.TestCase):
    def _make_video(self, path: Path, width: int, height: int, color: str = "blue", duration: float = 2.0):
        ffmpeg = get_ffmpeg_path()
        subprocess.run(
            [
                ffmpeg, "-v", "error",
                "-f", "lavfi", "-i", f"color=c={color}:s={width}x{height}:r=30:d={duration}",
                "-f", "lavfi", "-i", f"sine=frequency=440:sample_rate=44100:duration={duration}",
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(path),
            ],
            check=True,
        )

    def _probe(self, path: Path):
        return json.loads(
            subprocess.check_output(
                ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]
            )
        )

    def test_direct_mode_preserves_original_resolution_per_video_in_batch(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            uploads = root / "uploads"
            outputs = root / "outputs"
            jobs = root / "jobs"
            templates = root / "templates"
            for folder in (uploads, outputs, jobs, templates):
                folder.mkdir()

            v_vert = uploads / "vert.mp4"
            v_horiz = uploads / "horiz.mp4"
            self._make_video(v_vert, 160, 240, color="green")
            self._make_video(v_horiz, 240, 160, color="yellow")

            config = ProjectConfig(
                project=ProjectMeta(name="Lote Sem Template", resolution=Resolution(width=160, height=240)),
                editorMode="direct",
                useOriginalResolution=True,
                fillFrame=True,
                backgroundColor="#000000",
                # Even if stale template metadata is present, direct mode must ignore it
                template=TemplateMeta(filename="missing_template.png", width=1080, height=1920),
                videoSettings=VideoSettings(fit="cover", trimEnabled=False),
                videos=[
                    VideoItem(id="v1", filename="vert.mp4", originalName="vert.mp4", size=100, duration=2.0, width=160, height=240),
                    VideoItem(id="v2", filename="horiz.mp4", originalName="horiz.mp4", size=100, duration=2.0, width=240, height=160),
                ],
            )

            with patch("app.services.render_worker.UPLOAD_DIR", uploads), \
                 patch("app.services.render_worker.OUTPUT_DIR", outputs), \
                 patch("app.services.render_worker.TEMPLATE_DIR", templates):
                manager = BatchRenderManager(max_global_workers=2, jobs_dir=jobs)
                manager.create_job("job-direct-orig", len(config.videos), force_new=True)
                asyncio.run(manager.run_batch("job-direct-orig", config, concurrent_workers=2, force_rebuild=True))
                state = manager.get_job("job-direct-orig")

            self.assertEqual(state.errors, 0, state.items)
            self.assertEqual(state.finished, 2)

            out1 = outputs / state.items["v1"]["outputFilename"]
            out2 = outputs / state.items["v2"]["outputFilename"]
            v1_stream = next(s for s in self._probe(out1)["streams"] if s["codec_type"] == "video")
            v2_stream = next(s for s in self._probe(out2)["streams"] if s["codec_type"] == "video")
            self.assertEqual((v1_stream["width"], v1_stream["height"]), (160, 240))
            self.assertEqual((v2_stream["width"], v2_stream["height"]), (240, 160))

    def test_direct_mode_fixed_resolution_uses_custom_background_color(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "wide.mp4"
            output = root / "out.mp4"
            self._make_video(source, 240, 120, color="blue")

            cmd = build_render_command(
                video_path=str(source),
                template_path=None,
                output_path=str(output),
                slot={"x": 0, "y": 0, "width": 160, "height": 280},
                settings={"fit": "contain", "trimEnabled": False, "slotBackground": "transparent"},
                template_resolution={"width": 160, "height": 280},
                source_duration=2.0,
                source_resolution={"width": 240, "height": 120},
                background_color="#ff0000",
            )
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            self.assertEqual(result.returncode, 0, result.stderr[-1000:])

            # Top-left pixel (letterbox area above contained wide video) should be red
            raw = subprocess.check_output([
                ffmpeg, "-v", "error", "-i", str(output),
                "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
            ])
            red, green, blue = raw[0], raw[1], raw[2]
            self.assertGreater(red, 190)
            self.assertLess(green, 60)
            self.assertLess(blue, 60)

    def test_direct_mode_blur_background_renders_cleanly(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "wide_green.mp4"
            output = root / "out_blur.mp4"
            self._make_video(source, 240, 120, color="green")

            cmd = build_render_command(
                video_path=str(source),
                template_path=None,
                output_path=str(output),
                slot={"x": 0, "y": 0, "width": 160, "height": 280},
                settings={"fit": "contain", "trimEnabled": False, "slotBackground": "blur"},
                template_resolution={"width": 160, "height": 280},
                source_duration=2.0,
                source_resolution={"width": 240, "height": 120},
                background_color="#000000",
            )
            result = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
            self.assertEqual(result.returncode, 0, result.stderr[-1000:])

            stream = next(s for s in self._probe(output)["streams"] if s["codec_type"] == "video")
            self.assertEqual((stream["width"], stream["height"]), (160, 280))

            # Top-left pixel should carry blurred green instead of pure black
            raw = subprocess.check_output([
                ffmpeg, "-v", "error", "-i", str(output),
                "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
            ])
            red, green, blue = raw[0], raw[1], raw[2]
            self.assertGreater(green, 50)
            self.assertGreater(green, red + 20)
            self.assertGreater(green, blue + 20)


if __name__ == "__main__":
    unittest.main()
