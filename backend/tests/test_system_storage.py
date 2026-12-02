# language: Python, file: backend/tests/test_system_storage.py
"""Tests for storage reporting and cache cleanup API."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app


class SystemStorageTests(unittest.TestCase):
    def test_storage_report_and_selective_cleanup(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            uploads = root / "uploads"
            outputs = root / "outputs"
            templates = root / "templates"
            jobs = root / "jobs"
            projects = root / "projects"
            for folder in (uploads, outputs, templates, jobs, projects):
                folder.mkdir()

            (uploads / "raw_clip.mp4").write_bytes(b"a" * 4096)
            (uploads / "preview_clip.mp4").write_bytes(b"b" * 2048)
            (outputs / "rendered_1.mp4").write_bytes(b"c" * 3072)
            (jobs / "job-1.json").write_text("{}", encoding="utf-8")
            (templates / "tpl.png").write_bytes(b"d" * 1024)

            with patch("app.api.system.UPLOAD_DIR", uploads), \
                 patch("app.api.system.OUTPUT_DIR", outputs), \
                 patch("app.api.system.TEMPLATE_DIR", templates), \
                 patch("app.api.system.JOBS_DIR", jobs), \
                 patch("app.api.system.PROJECTS_DIR", projects):
                client = TestClient(app)

                stats_res = client.get("/api/system/storage")
                self.assertEqual(stats_res.status_code, 200)
                stats = stats_res.json()
                self.assertEqual(stats["uploads"]["files"], 2)
                self.assertEqual(stats["previews"]["files"], 1)
                self.assertEqual(stats["outputs"]["files"], 1)
                self.assertEqual(stats["jobs"]["files"], 1)

                # Clean previews + outputs + jobs while keeping raw uploads & templates intact
                clean_res = client.post(
                    "/api/system/cleanup",
                    json={"previewsOnly": True, "uploads": False, "outputs": True, "jobs": True},
                )
                self.assertEqual(clean_res.status_code, 200)
                body = clean_res.json()
                self.assertEqual(body["removedFiles"], 3)
                self.assertTrue((uploads / "raw_clip.mp4").is_file())
                self.assertFalse((uploads / "preview_clip.mp4").exists())
                self.assertFalse((outputs / "rendered_1.mp4").exists())
                self.assertFalse((jobs / "job-1.json").exists())
                self.assertTrue((templates / "tpl.png").is_file())


if __name__ == "__main__":
    unittest.main()
