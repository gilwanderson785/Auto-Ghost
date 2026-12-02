import asyncio
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from app.services.render_worker import export_instagram_cover
from app.services import render_worker
from app.models.project import ProjectConfig
from app.services.ffmpeg_service import get_ffmpeg_path


class CoverExportTests(unittest.TestCase):
    def test_cover_is_exported_as_vertical_jpeg(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "wide.png"
            destination = root / "cover.jpg"
            Image.new("RGB", (2000, 1000), (20, 80, 210)).save(source)

            export_instagram_cover(source, destination)

            with Image.open(destination) as cover:
                self.assertEqual(cover.format, "JPEG")
                self.assertEqual(cover.size, (1080, 1920))
                red, green, blue = cover.getpixel((540, 960))
                self.assertGreater(blue, 180)
                self.assertLess(red, 50)
                self.assertLess(green, 110)

    @unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is required")
    def test_batch_exports_video_and_cover_together(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            uploads = root / "uploads"
            templates = root / "templates"
            outputs = root / "outputs"
            for path in (uploads, templates, outputs):
                path.mkdir()
            Image.new("RGB", (300, 300), (25, 90, 220)).save(templates / "cover.png")
            source = uploads / "source.mp4"
            subprocess.run([
                get_ffmpeg_path(), "-v", "error", "-f", "lavfi", "-i",
                "testsrc2=s=160x240:r=30:d=1", "-c:v", "libx264", str(source)
            ], check=True)
            config = ProjectConfig.model_validate({
                "project": {"resolution": {"width": 160, "height": 240}},
                "cover": {"filename": "cover.png"},
                "videoSlot": {"x": 0, "y": 0, "width": 160, "height": 240},
                "borderDetection": {"enabled": False},
                "videos": [{"id": "one", "filename": "source.mp4", "originalName": "source.mp4",
                            "size": source.stat().st_size, "duration": 1, "width": 160, "height": 240}],
            })
            manager = render_worker.BatchRenderManager()
            state = manager.create_job("test", 1)
            with patch.object(render_worker, "UPLOAD_DIR", uploads), \
                 patch.object(render_worker, "TEMPLATE_DIR", templates), \
                 patch.object(render_worker, "OUTPUT_DIR", outputs):
                asyncio.run(manager.run_batch("test", config, concurrent_workers=1))
            self.assertEqual(state.finished, 1, state.items)
            item = state.items["one"]
            self.assertTrue((outputs / item["outputFilename"]).is_file())
            self.assertTrue((outputs / item["coverFilename"]).is_file())
            self.assertEqual(item["coverUrl"], f"/api/render/download-cover/{item['coverFilename']}")

    def test_batch_keeps_processing_after_one_video_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            uploads = root / "uploads"
            outputs = root / "outputs"
            templates = root / "templates"
            for path in (uploads, outputs, templates):
                path.mkdir()
            for name in ("bad.mp4", "good.mp4"):
                (uploads / name).write_bytes(b"video")

            config = ProjectConfig.model_validate({
                "borderDetection": {"enabled": False},
                "videos": [
                    {"id": "bad", "filename": "bad.mp4", "originalName": "bad.mp4", "size": 5},
                    {"id": "good", "filename": "good.mp4", "originalName": "good.mp4", "size": 5},
                ],
            })
            manager = render_worker.BatchRenderManager(max_global_workers=1)
            state = manager.create_job("test-errors", 2)

            def build_command(**kwargs):
                if kwargs["video_path"].endswith("bad.mp4"):
                    raise ValueError("invalid crop")
                return ["ffmpeg"]

            with patch.object(render_worker, "UPLOAD_DIR", uploads), \
                 patch.object(render_worker, "TEMPLATE_DIR", templates), \
                 patch.object(render_worker, "OUTPUT_DIR", outputs), \
                 patch.object(render_worker, "build_render_command", side_effect=build_command), \
                 patch.object(render_worker, "execute_ffmpeg_render", return_value=(True, None)):
                asyncio.run(manager.run_batch("test-errors", config, concurrent_workers=1))

            self.assertEqual(state.finished, 1)
            self.assertEqual(state.errors, 1)
            self.assertEqual(state.processing, 0)
            self.assertEqual(state.waiting, 0)
            self.assertEqual(state.items["good"]["status"], "done")
            self.assertIn("invalid crop", state.items["bad"]["error"])

    def test_job_state_survives_manager_restart(self):
        with tempfile.TemporaryDirectory() as directory:
            jobs = Path(directory)
            manager = render_worker.BatchRenderManager(max_global_workers=1, jobs_dir=jobs)
            state = manager.create_job("resume-me", 1)
            state.finished = 1
            state.waiting = 0
            state.items["one"] = {"status": "done", "outputFilename": "one.mp4"}
            manager.persist_job(state)

            restored = render_worker.BatchRenderManager(max_global_workers=1, jobs_dir=jobs).get_job("resume-me")
            self.assertIsNotNone(restored)
            self.assertEqual(restored.finished, 1)
            self.assertEqual(restored.items["one"]["status"], "done")
