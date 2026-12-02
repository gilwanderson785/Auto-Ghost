# language: Python, file: backend/tests/test_render_media.py
"""Integration checks against real FFmpeg output: python -m unittest discover -s tests."""
import array
import json
import shutil
import subprocess
import tempfile
import unittest
from fractions import Fraction
from pathlib import Path
from unittest.mock import patch

from app.api.render import resolve_output_path
from app.models.project import RenderJobRequest
from app.services.ffmpeg_service import (
    MediaInfo,
    build_render_command,
    execute_ffmpeg_render,
    get_ffmpeg_path,
    probe_media,
)


@unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is required")
class RenderMediaTests(unittest.TestCase):
    def test_probe_reads_audio_and_frame_rate_in_one_process(self):
        completed = subprocess.CompletedProcess(
            args=["ffprobe"],
            returncode=0,
            stdout=json.dumps({
                "streams": [
                    {"codec_type": "video", "avg_frame_rate": "30000/1001", "r_frame_rate": "30/1", "width": 720, "height": 1280},
                    {"codec_type": "audio"},
                ]
            }),
            stderr="",
        )
        with patch("app.services.media_probe.shutil.which", return_value="ffprobe"), \
             patch("app.services.media_probe.subprocess.run", return_value=completed) as run:
            info = probe_media("input.mp4", "ffmpeg")
        self.assertTrue(info.has_audio)
        self.assertAlmostEqual(info.frame_rate, 30000 / 1001)
        self.assertEqual((info.width, info.height), (720, 1280))
        self.assertEqual(run.call_count, 1)

    def test_worker_count_is_bounded(self):
        payload = {"projectConfig": {}, "concurrentWorkers": 0}
        with self.assertRaises(ValueError):
            RenderJobRequest.model_validate(payload)
        payload["concurrentWorkers"] = 5
        with self.assertRaises(ValueError):
            RenderJobRequest.model_validate(payload)

    def test_output_download_rejects_paths(self):
        for filename in ("../secret.mp4", "folder/video.mp4", "C:\\secret.mp4"):
            with self.subTest(filename=filename), self.assertRaises(ValueError):
                resolve_output_path(filename)

    def test_frame_cadence_audio_and_progress_streaming(self):
        ffmpeg = get_ffmpeg_path()
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            template = root / "template.bmp"
            subprocess.run(
                [ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=blue:s=160x240", "-frames:v", "1", str(template)],
                check=True,
            )
            cases = [
                ("60", True, None),
                ("30000/1001", True, template),
                ("24", False, template),
            ]
            for index, (rate, audio, background) in enumerate(cases):
                with self.subTest(rate=rate, audio=audio, has_template=bool(background)):
                    source = root / f"source_{index}.mp4"
                    cmd = [ffmpeg, "-v", "error", "-f", "lavfi", "-i", f"testsrc2=s=160x240:r={rate}:d=2"]
                    if audio:
                        cmd += ["-f", "lavfi", "-i", "sine=frequency=1000:sample_rate=48000:duration=2"]
                    subprocess.run(cmd + ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(source)], check=True)

                    output = root / f"output_{index}.mp4"
                    slot = {"x": 30, "y": 20, "width": 100, "height": 160} if background else {"x": 0, "y": 0, "width": 160, "height": 240}
                    render_cmd = build_render_command(
                        str(source),
                        str(background) if background else None,
                        str(output),
                        slot,
                        {"fit": "cover", "trimEnabled": False},
                        template_resolution={"width": 160, "height": 240},
                        source_duration=2.0,
                    )
                    reported_progress: list[int] = []
                    ok, err = execute_ffmpeg_render(
                        render_cmd,
                        expected_duration=2.0,
                        progress_callback=reported_progress.append,
                    )
                    self.assertTrue(ok, err)
                    self.assertTrue(len(reported_progress) > 0)
                    self.assertTrue(all(1 <= p <= 99 for p in reported_progress))

                    streams = json.loads(
                        subprocess.check_output(["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(output)])
                    )["streams"]
                    video = next(s for s in streams if s["codec_type"] == "video")
                    self.assertAlmostEqual(float(Fraction(video["avg_frame_rate"])), float(Fraction(rate)), places=3)
                    audio_streams = [s for s in streams if s["codec_type"] == "audio"]
                    self.assertEqual(bool(audio_streams), audio)

                    if background:
                        frame = subprocess.check_output([
                            ffmpeg, "-v", "error", "-i", str(output), "-frames:v", "1",
                            "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
                        ])
                        red, green, blue = frame[:3]
                        self.assertGreater(blue, 180)
                        self.assertLess(red, 80)
                        self.assertLess(green, 80)

                    if audio:
                        self.assertLess(abs(float(audio_streams[0]["duration"]) - float(video["duration"])), 0.15)
                        pcm = subprocess.check_output([
                            ffmpeg, "-v", "error", "-i", str(output), "-map", "0:a:0", "-f", "s16le", "-",
                        ])
                        samples = array.array("h", pcm)
                        self.assertGreater(max(abs(sample) for sample in samples), 100)

    def test_strip_metadata_flags_applied(self):
        with patch("app.services.ffmpeg_service.probe_media") as mock_probe:
            mock_probe.return_value = MediaInfo(has_audio=True, frame_rate=30.0)
            cmd = build_render_command(
                "in.mp4",
                None,
                "out.mp4",
                {"x": 0, "y": 0, "width": 1080, "height": 1920},
                {"fit": "cover"},
                strip_metadata=True,
                source_duration=5.0,
            )
            joined = " ".join(cmd)
            self.assertIn("-map_metadata -1", joined)
            self.assertIn("-map_chapters -1", joined)
            self.assertIn("+bitexact", joined)
            self.assertIn("-tag:v avc1", joined)


if __name__ == "__main__":
    unittest.main()
