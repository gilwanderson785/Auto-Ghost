"""Audio equalizer, speed and image overlay checks against real FFmpeg: python -m unittest tests.test_audio_speed_overlay."""
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from app.services.ffmpeg_service import (
    build_audio_chain,
    build_render_command,
    get_ffmpeg_path,
    get_best_video_encoder,
    _convert_cmd_to_cpu,
    resolve_audio,
)


class AudioChainTests(unittest.TestCase):
    def test_flat_settings_produce_no_filters(self):
        self.assertEqual(build_audio_chain(resolve_audio({}), 1.0, ""), [])

    def test_equalizer_only_emits_changed_bands(self):
        bands = [0.0] * 10
        bands[0], bands[9] = 6.0, -4.0
        chain = build_audio_chain(resolve_audio({"bands": bands}), 1.0, "")
        eq = [f for f in chain if f.startswith("equalizer=")]
        self.assertEqual(eq, ["equalizer=f=31:t=o:w=1:g=6.0", "equalizer=f=16000:t=o:w=1:g=-4.0"])

    def test_atempo_is_chained_beyond_two_times(self):
        chain = build_audio_chain(resolve_audio({}), 4.0, "")
        self.assertEqual(chain, ["atempo=2.0", "atempo=2.0000"])
        slow = build_audio_chain(resolve_audio({}), 0.25, "")
        self.assertEqual(slow, ["atempo=0.5", "atempo=0.5000"])

    def test_out_of_range_values_are_clamped(self):
        cfg = resolve_audio({"bands": [99] * 10, "volume": 900})
        self.assertTrue(all(b == 12.0 for b in cfg["bands"]))
        self.assertEqual(cfg["volume"], 200.0)

    def test_pitch_shift_calculation(self):
        # Micro-pitch shift: ±0.3 semitons
        up = build_audio_chain(resolve_audio({"pitchShift": 0.3}), 1.0, "")
        self.assertEqual(up, ["rubberband=pitch=1.01748"])
        down = build_audio_chain(resolve_audio({"pitchShift": -0.3}), 1.0, "")
        self.assertEqual(down, ["rubberband=pitch=0.98282"])
        zero = build_audio_chain(resolve_audio({"pitchShift": 0.0}), 1.0, "")
        self.assertEqual(zero, [])


@unittest.skipUnless(shutil.which("ffprobe"), "ffprobe is required")
class RenderFeatureTests(unittest.TestCase):
    def _make_assets(self, root: Path):
        ffmpeg = get_ffmpeg_path()
        source = root / "source.mp4"
        subprocess.run(
            [ffmpeg, "-v", "error", "-f", "lavfi", "-i", "testsrc2=s=160x240:r=30:d=4",
             "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100:duration=4",
             "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(source)],
            check=True,
        )
        logo = root / "logo.png"
        subprocess.run(
            [ffmpeg, "-v", "error", "-f", "lavfi", "-i", "color=red:s=40x40", "-frames:v", "1", str(logo)],
            check=True,
        )
        return ffmpeg, source, logo

    def _probe(self, path: Path):
        info = json.loads(subprocess.check_output(
            ["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)]))
        return info

    def _render(self, root, source, settings, audio=None, overlays=None):
        output = root / "out.mp4"
        cmd = build_render_command(
            str(source), None, str(output),
            {"x": 0, "y": 0, "width": 160, "height": 240}, settings,
            template_resolution={"width": 160, "height": 240},
            source_duration=4.0, audio=audio, overlays=overlays,
        )
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        self.assertEqual(result.returncode, 0, result.stderr[-1500:])
        return self._probe(output)

    def test_speed_halves_duration_and_keeps_audio(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, source, _ = self._make_assets(root)
            normal = float(self._render(root, source, {"fit": "cover"})["format"]["duration"])
            fast = self._render(root, source, {"fit": "cover", "speed": 2.0})
            self.assertAlmostEqual(float(fast["format"]["duration"]), normal / 2, delta=0.35)
            self.assertTrue(any(s["codec_type"] == "audio" for s in fast["streams"]))

    def test_equalizer_enhancement_and_mute(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, source, _ = self._make_assets(root)
            audio = {"bands": [8, 7, 5, 3, 1, 0, 0, 0, 0, -6], "enhance": True, "denoise": True,
                     "normalize": True, "volume": 120}
            info = self._render(root, source, {"fit": "cover"}, audio=audio)
            self.assertTrue(any(s["codec_type"] == "audio" for s in info["streams"]))
            muted = self._render(root, source, {"fit": "cover"}, audio={"mute": True})
            self.assertFalse(any(s["codec_type"] == "audio" for s in muted["streams"]))

    def test_overlay_image_renders(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, source, logo = self._make_assets(root)
            overlays = [
                {"path": str(logo), "x": 10, "y": 10, "width": 40, "opacity": 0.8},
                {"path": str(logo), "x": 100, "y": 200, "width": 30, "opacity": 1.0},
            ]
            info = self._render(root, source, {"fit": "cover"}, overlays=overlays)
            video = next(s for s in info["streams"] if s["codec_type"] == "video")
            self.assertEqual((video["width"], video["height"]), (160, 240))

    def test_custom_trim_cuts_front_and_back(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, source, _ = self._make_assets(root)
            # 4.0s de fonte com trim de 0.5s na frente e 0.5s atrás = 3.0s
            info = self._render(root, source, {
                "fit": "cover",
                "trimEnabled": True,
                "trimStart": 0.5,
                "trimEnd": 0.5
            })
            duration = float(info["format"]["duration"])
            self.assertAlmostEqual(duration, 3.0, delta=0.3)

    def test_custom_caption_position_in_command(self):
        cmd = build_render_command(
            "input.mp4", None, "out.mp4",
            {"x": 100, "y": 200, "width": 800, "height": 1200},
            {
                "fit": "cover",
                "captionPosition": "custom",
                "captionX": 45,
                "captionY": 350,
                "captions": [{"text": "Teste Legenda Livre", "start": 0, "end": 5}],
            },
            template_resolution={"width": 1080, "height": 1920},
            source_duration=10.0,
        )
        cmd_str = " ".join(cmd)
        self.assertIn("x='145'", cmd_str)
        self.assertIn("y='550'", cmd_str)
        self.assertIn("Teste Legenda Livre", cmd_str)

    def test_pink_noise_injection(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, source, _ = self._make_assets(root)
            cmd = build_render_command(
                str(source), None, str(root / "out_pink.mp4"),
                {"x": 0, "y": 0, "width": 160, "height": 240},
                {"speed": 1.0},
                audio={"pinkNoise": True},
                template_resolution={"width": 160, "height": 240},
                source_duration=4.0,
            )
            cmd_str = " ".join(cmd)
            self.assertIn("anoisesrc=c=pink:r=48000:a=0.002", cmd_str)
            self.assertIn("amix=inputs=2:duration=first:normalize=0", cmd_str)
            self.assertIn("-map [outa]", cmd_str)

    def test_micro_pitch_shift_render(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            _, source, _ = self._make_assets(root)
            info = self._render(root, source, {"fit": "cover"}, audio={"pitchShift": 0.3})
            self.assertTrue(any(s["codec_type"] == "audio" for s in info["streams"]))

    def test_gpu_encoder_detection_and_fallback(self):
        encoder_name, encoder_flags = get_best_video_encoder()
        self.assertIn(encoder_name, ("h264_nvenc", "h264_qsv", "libx264"))
        self.assertIn("-c:v", encoder_flags)

        # Force CPU encoder check
        cpu_name, cpu_flags = get_best_video_encoder(force_cpu=True)
        self.assertEqual(cpu_name, "libx264")
        self.assertIn("libx264", cpu_flags)

        # Conversion to CPU fallback check
        gpu_mock_cmd = [
            "ffmpeg", "-y", "-i", "in.mp4",
            "-c:v", "h264_nvenc", "-preset", "p4", "-profile:v", "high", "-rc", "vbr", "-cq", "23",
            "-b:v", "8M", "-maxrate", "12M", "-bufsize", "16M", "-pix_fmt", "yuv420p",
            "-g", "60", "-c:a", "aac", "out.mp4"
        ]
        fallback_cmd = _convert_cmd_to_cpu(gpu_mock_cmd)
        self.assertNotIn("h264_nvenc", fallback_cmd)
        self.assertIn("libx264", fallback_cmd)
        self.assertIn("-g", fallback_cmd)
        self.assertIn("out.mp4", fallback_cmd)


if __name__ == "__main__":
    unittest.main()
