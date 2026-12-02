# language: Python, file: backend/tests/test_item3_features.py
import asyncio
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.main import app
from app.models.project import ExportNamingConfig, ProjectConfig, AntiFingerprintConfig
from app.models.video import VideoItem
from app.services.ffmpeg_service import (
    build_render_command,
    compute_anti_fingerprint_variation,
    execute_ffmpeg_render,
    get_ffmpeg_path,
    probe_video_details,
)
from app.services.render_worker import BatchRenderManager, build_batch_output_names
from app.services.whisper_service import parse_srt_text, get_whisper_status


def _make_sample_video(ffmpeg_exe: str, path: Path, duration: float = 1.5, color: str = "blue", with_audio: bool = True) -> None:
    cmd = [
        ffmpeg_exe, "-y", "-v", "error",
        "-f", "lavfi", "-i", f"color=c={color}:s=320x480:r=30:d={duration}",
    ]
    if with_audio:
        cmd.extend(["-f", "lavfi", "-i", f"sine=frequency=440:sample_rate=48000:duration={duration}"])
    cmd.extend(["-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "ultrafast"])
    if with_audio:
        cmd.extend(["-c:a", "aac", "-shortest"])
    else:
        cmd.append("-an")
    cmd.append(str(path))
    subprocess.run(cmd, check=True, capture_output=True)


def _make_sample_audio(ffmpeg_exe: str, path: Path, duration: float = 2.0) -> None:
    cmd = [
        ffmpeg_exe, "-y", "-v", "error",
        "-f", "lavfi", "-i", f"sine=frequency=220:sample_rate=48000:duration={duration}",
        "-c:a", "aac",
        str(path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)


class TestItem3Backend(unittest.TestCase):
    def setUp(self):
        self.ffmpeg = get_ffmpeg_path()
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_anti_fingerprint_deterministic_and_unique(self):
        cfg = AntiFingerprintConfig(enabled=True, seed=42, speedJitter=0.05, zoomJitter=0.04, grainStrength=6)
        v1 = compute_anti_fingerprint_variation(cfg, "vid-1", 0)
        v1_repeat = compute_anti_fingerprint_variation(cfg, "vid-1", 0)
        v2 = compute_anti_fingerprint_variation(cfg, "vid-2", 1)
        self.assertEqual(v1, v1_repeat)
        self.assertNotEqual(v1["speedMult"], v2["speedMult"])
        self.assertGreaterEqual(v1["zoomDelta"], 0.0)
        self.assertEqual(v1["grainStrength"], 6)

        disabled = compute_anti_fingerprint_variation(AntiFingerprintConfig(enabled=False), "vid-1", 0)
        self.assertFalse(disabled["enabled"])
        self.assertEqual(disabled["speedMult"], 1.0)
        self.assertEqual(disabled["grainStrength"], 0)

    def test_batch_output_naming_modes(self):
        vids = [
            VideoItem(id="a", filename="a.mp4", originalName="84_user123_#dog#meme#viral🔥.mp4", size=100),
            VideoItem(id="b", filename="b.mp4", originalName="84_user123_#dog#meme#viral🔥.mp4", size=100),
            VideoItem(id="c", filename="c.mp4", originalName="clipe normal.mp4", size=100),
        ]
        cfg_clean = ProjectConfig(videos=vids, exportNaming=ExportNamingConfig(mode="clean"))
        names_clean = build_batch_output_names(cfg_clean)
        self.assertEqual(names_clean["a"], "84_user123.mp4")
        self.assertEqual(names_clean["b"], "84_user123_2.mp4")
        self.assertEqual(names_clean["c"], "clipe_normal.mp4")

        cfg_seq = ProjectConfig(videos=vids, exportNaming=ExportNamingConfig(mode="sequential", startNumber=1, padDigits=3))
        names_seq = build_batch_output_names(cfg_seq)
        self.assertEqual(names_seq["a"], "video_001.mp4")
        self.assertEqual(names_seq["b"], "video_002.mp4")
        self.assertEqual(names_seq["c"], "video_003.mp4")

        cfg_pref = ProjectConfig(
            videos=vids,
            exportNaming=ExportNamingConfig(mode="prefix", prefix="corte_reels", startNumber=10, padDigits=3),
        )
        names_pref = build_batch_output_names(cfg_pref)
        self.assertEqual(names_pref["a"], "corte_reels_010.mp4")
        self.assertEqual(names_pref["b"], "corte_reels_011.mp4")

    def test_ffmpeg_hflip_watermark_grain_and_bg_music(self):
        src = self.root / "input.mp4"
        bgm = self.root / "music.m4a"
        out = self.root / "out_wm_bgm.mp4"
        _make_sample_video(self.ffmpeg, src, duration=1.5, color="red", with_audio=True)
        _make_sample_audio(self.ffmpeg, bgm, duration=1.0)

        cmd = build_render_command(
            video_path=str(src),
            template_path=None,
            output_path=str(out),
            slot={"x": 0, "y": 0, "width": 320, "height": 480},
            settings={
                "fit": "cover",
                "flipH": True,
                "trimEnabled": False,
                "watermark": {
                    "enabled": True,
                    "text": "@canal_teste",
                    "fontSize": 26,
                    "color": "#ffffff",
                    "opacity": 0.7,
                    "background": True,
                    "position": "moving",
                    "margin": 16,
                },
            },
            template_resolution={"width": 320, "height": 480},
            source_duration=1.5,
            source_resolution={"width": 320, "height": 480},
            force_cpu=True,
            grain_strength=5,
            bg_music={"enabled": True, "path": str(bgm), "volume": 25.0, "loop": True, "fadeOutSeconds": 0.4},
        )
        fc = cmd[cmd.index("-filter_complex") + 1]
        self.assertIn("hflip", fc)
        self.assertIn("noise=alls=5:allf=t", fc)
        self.assertIn("drawtext=", fc)
        self.assertIn("amix=inputs=2", fc)

        ok, err = execute_ffmpeg_render(cmd, expected_duration=1.5)
        self.assertTrue(ok, err)
        self.assertTrue(out.is_file())
        details = probe_video_details(str(out), self.ffmpeg)
        self.assertEqual(details["width"], 320)
        self.assertEqual(details["height"], 480)
        self.assertGreater(details["duration"], 1.1)

    def test_ffmpeg_intro_and_outro_concat(self):
        intro = self.root / "intro.mp4"
        main = self.root / "main.mp4"
        outro = self.root / "outro.mp4"
        out = self.root / "concat_out.mp4"
        _make_sample_video(self.ffmpeg, intro, duration=0.8, color="green", with_audio=False)
        _make_sample_video(self.ffmpeg, main, duration=1.2, color="blue", with_audio=True)
        _make_sample_video(self.ffmpeg, outro, duration=0.8, color="yellow", with_audio=True)

        cmd = build_render_command(
            video_path=str(main),
            template_path=None,
            output_path=str(out),
            slot={"x": 0, "y": 0, "width": 320, "height": 480},
            settings={"fit": "cover", "trimEnabled": False},
            template_resolution={"width": 320, "height": 480},
            source_duration=1.2,
            source_resolution={"width": 320, "height": 480},
            force_cpu=True,
            intro_path=str(intro),
            outro_path=str(outro),
        )
        self.assertNotIn("-shortest", cmd)
        ok, err = execute_ffmpeg_render(cmd, expected_duration=2.8)
        self.assertTrue(ok, err)
        details = probe_video_details(str(out), self.ffmpeg)
        self.assertGreaterEqual(details["duration"], 2.4)
        self.assertEqual(details["width"], 320)
        self.assertEqual(details["height"], 480)

    def test_srt_parser_and_whisper_status(self):
        srt = """1
00:00:00,500 --> 00:00:02,250
Primeira linha
Segunda linha

2
00:00:02.500 --> 00:00:04.000
<i>Com tag HTML</i>
"""
        cues = parse_srt_text(srt)
        self.assertEqual(len(cues), 2)
        self.assertEqual(cues[0]["start"], 0.5)
        self.assertEqual(cues[0]["end"], 2.25)
        self.assertEqual(cues[0]["text"], "Primeira linha\nSegunda linha")
        self.assertEqual(cues[1]["text"], "Com tag HTML")

        status = get_whisper_status()
        self.assertIn("available", status)
        self.assertIn("models", status)

    def test_api_presets_local_scan_and_local_output_render(self):
        src_folder = self.root / "source_videos"
        out_folder = self.root / "exported_videos"
        presets_dir = self.root / "presets"
        jobs_dir = self.root / "jobs"
        src_folder.mkdir()
        presets_dir.mkdir()
        jobs_dir.mkdir()

        clip = src_folder / "83_clip_#viral.mp4"
        _make_sample_video(self.ffmpeg, clip, duration=1.0, color="purple", with_audio=True)

        client = TestClient(app)

        # Scan local folder + stream directly
        scan = client.post("/api/local/scan-folder", json={"folderPath": str(src_folder), "limit": 10})
        self.assertEqual(scan.status_code, 200)
        scan_data = scan.json()
        self.assertEqual(scan_data["count"], 1)
        v_meta = scan_data["videos"][0]
        self.assertEqual(v_meta["originalName"], "83_clip_#viral.mp4")
        stream_res = client.get(v_meta["streamUrl"])
        self.assertEqual(stream_res.status_code, 200)
        self.assertGreater(len(stream_res.content), 1000)

        # Presets CRUD
        with patch("app.api.presets.PRESETS_DIR", presets_dir):
            res_list = client.get("/api/presets")
            self.assertEqual(res_list.status_code, 200)
            self.assertGreaterEqual(len(res_list.json()["presets"]), 3)

            res_save = client.post("/api/presets", json={
                "name": "Receita Teste DJ",
                "description": "Teste automatizado",
                "config": {"exportQuality": "720p"},
            })
            self.assertEqual(res_save.status_code, 200)
            saved_id = res_save.json()["preset"]["id"]

            res_del = client.delete(f"/api/presets/{saved_id}")
            self.assertEqual(res_del.status_code, 200)

        # Direct local-to-local batch render (zero upload, direct output folder)
        mgr = BatchRenderManager(max_global_workers=2, jobs_dir=jobs_dir)
        cfg = ProjectConfig(
            editorMode="direct",
            fillFrame=True,
            useOriginalResolution=True,
            outputDirectory=str(out_folder),
            exportNaming=ExportNamingConfig(mode="prefix", prefix="corte", startNumber=1, padDigits=3),
            videoSettings={"trimEnabled": False, "flipH": True},
            videos=[
                VideoItem(
                    id="v1",
                    filename=v_meta["filename"],
                    originalName=v_meta["originalName"],
                    localPath=v_meta["localPath"],
                    size=v_meta["size"],
                    duration=v_meta["duration"],
                    width=v_meta["width"],
                    height=v_meta["height"],
                )
            ],
        )
        mgr.create_job("job-local-test", 1, force_new=True, output_directory=str(out_folder))
        asyncio.run(mgr.run_batch("job-local-test", cfg, concurrent_workers=1, force_rebuild=True))
        state = mgr.get_job("job-local-test")
        self.assertEqual(state.finished, 1)
        self.assertEqual(state.errors, 0)
        expected_out = out_folder / "corte_001.mp4"
        self.assertTrue(expected_out.is_file(), f"Expected {expected_out} to exist")


if __name__ == "__main__":
    unittest.main()
