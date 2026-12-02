# language: Python, file: backend/tests/test_video_preview_compat.py
"""Integration checks for browser-compatible H.264 preview conversion (HEVC/H.265 -> H.264)."""
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.api.videos import sanitize_upload_filename
from app.services.ffmpeg_service import get_ffmpeg_path, transcode_browser_preview


@unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is required")
class VideoPreviewCompatTests(unittest.TestCase):
    def test_sanitize_upload_filename_strips_hash_and_emojis(self):
        name = sanitize_upload_filename("84_memes_ray_#mulherdepreso🔓🕊👫💍 #conteúdo .mp4")
        self.assertTrue(name.endswith(".mp4"))
        self.assertNotIn("#", name)
        self.assertNotIn("?", name)
        self.assertNotIn(" ", name)
        self.assertRegex(name, r"^[0-9a-f]{8}_[A-Za-z0-9_-]+\.mp4$")

    def test_transcode_hevc_or_mp4_to_browser_h264_and_thumbnail(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            source = root / "83_user_#dog#sad.mp4"
            preview = root / "preview_83_user.mp4"

            # Prefer libx265 if available so we test real HEVC->H.264, otherwise mpeg4->H.264
            hevc_cmd = [
                ffmpeg, "-v", "error",
                "-f", "lavfi", "-i", "testsrc2=s=160x240:r=30:d=2",
                "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=2",
                "-c:v", "libx265", "-tag:v", "hvc1", "-pix_fmt", "yuv420p",
                "-c:a", "aac", str(source),
            ]
            r = subprocess.run(hevc_cmd, capture_output=True)
            if r.returncode != 0:
                subprocess.run(
                    [
                        ffmpeg, "-v", "error",
                        "-f", "lavfi", "-i", "testsrc2=s=160x240:r=30:d=2",
                        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=2",
                        "-c:v", "mpeg4", "-c:a", "aac", str(source),
                    ],
                    check=True,
                )

            meta = transcode_browser_preview(source, preview)
            self.assertTrue(preview.is_file())
            self.assertEqual((meta["width"], meta["height"]), (160, 240))
            self.assertGreater(meta["duration"], 1.5)
            self.assertTrue(meta["thumbnail"].startswith("data:image/jpeg;base64,"))

            probe = json.loads(
                subprocess.check_output(
                    ["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(preview)]
                )
            )
            video = next(s for s in probe["streams"] if s["codec_type"] == "video")
            audio = next(s for s in probe["streams"] if s["codec_type"] == "audio")
            self.assertEqual(video["codec_name"], "h264")
            self.assertEqual(video["codec_tag_string"], "avc1")
            self.assertEqual(video["pix_fmt"], "yuv420p")
            self.assertEqual(audio["codec_name"], "aac")

    def test_prepare_preview_endpoint_and_cors_range_headers(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            uploads = root / "uploads"
            uploads.mkdir()
            source = root / "84_#test #emoji🔓.mp4"
            subprocess.run(
                [
                    ffmpeg, "-v", "error",
                    "-f", "lavfi", "-i", "testsrc2=s=160x240:r=30:d=2",
                    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=2",
                    "-c:v", "mpeg4", "-c:a", "aac", str(source),
                ],
                check=True,
            )

            with patch("app.api.videos.UPLOAD_DIR", uploads):
                client = TestClient(app)
                with open(source, "rb") as fh:
                    resp = client.post(
                        "/api/videos/prepare-preview",
                        files={"file": ("84_#test #emoji🔓.mp4", fh, "video/mp4")},
                    )
                self.assertEqual(resp.status_code, 200, resp.text)
                body = resp.json()
                self.assertTrue(body["converted"])
                self.assertNotIn("#", body["previewUrl"])
                self.assertEqual((body["width"], body["height"]), (160, 240))
                self.assertTrue(body["thumbnail"].startswith("data:image/jpeg;base64,"))
                self.assertTrue((uploads / body["serverFilename"]).is_file())
                self.assertTrue((uploads / body["previewFilename"]).is_file())

    def test_real_tiktok_hevc_83_if_present(self):
        real_src = Path(r"C:\Users\gilwa\Downloads\RASPTIK\videos_baixados\83_user625263999111_#dog#sad#meme#viral#2018.mp4")
        if not real_src.is_file():
            self.skipTest("Sample file 83 not present")
        with tempfile.TemporaryDirectory() as directory:
            preview = Path(directory) / "preview_83.mp4"
            meta = transcode_browser_preview(real_src, preview)
            self.assertEqual((meta["width"], meta["height"]), (720, 1280))
            self.assertEqual(meta["originalCodec"], "hevc")
            self.assertTrue(meta["thumbnail"].startswith("data:image/jpeg;base64,"))
            probe = json.loads(
                subprocess.check_output(
                    ["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(preview)]
                )
            )
            video = next(s for s in probe["streams"] if s["codec_type"] == "video")
            self.assertEqual(video["codec_name"], "h264")
            self.assertEqual(video["codec_tag_string"], "avc1")
            self.assertEqual(video["pix_fmt"], "yuv420p")


if __name__ == "__main__":
    unittest.main()
