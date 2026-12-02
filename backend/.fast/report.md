# ⚡ backend: 2.5× faster

Measured 2026-11-28 on 12th Gen Intel(R) Core(TM) i5-12450H (12 logical CPUs), Windows x86_64.

`python -m scripts.bench_workload` went from **2.74s** to **1.11s** (median of 5 rounds, each running the original twice and Rust once in rotated order; middle half of the rounds 2.4–2.6×).

- CPU time 1.9×: **3.64s** → **1.52s** (user + system, the app and the processes it waits for)
- A/A control, the original against itself in the same rounds: -3.1% (middle half -10.6% to +11.0%); the Rust ports' change is clearly beyond that

![fast-anything report](report.svg)

| function | per call | checked against |
|---|---|---|
| `app.services.border_detection.scan_gray_borders` | **161×** (10.2ms → 63.5µs) | 450/450 recorded real calls |
| `app.services.filter_chains._wrap_caption` | **3.9×** (1.8µs → 461ns) | 800/800 recorded real calls |
| `app.services.whisper_service.parse_srt_text` | **13×** (646.8µs → 48.6µs) | 259/259 recorded real calls |

## How the ports were chosen

The last scan profiled `python -m scripts.bench_workload`, which took **1.38s** under the profiler, less than the original's **2.74s** median above: the scan was likely stopped early. Shares are of that profiled run (`total` includes callees; `self` is the function's own body). They are not direct ratios: the profiler slows some code more than the rest, so a share isn't the part of the original's time a port can save.

| # | function | total | self | calls | outcome |
|---|---|---|---|---|---|
| 1 | `app.services.border_detection.detect_frame_borders` | 12.2% | 1.0% | 150 | portable, not ported |
| 2 | `app.services.whisper_service.parse_srt_text` | 7.4% | 2.7% | 51 | ported and enabled |
| 3 | `app.services.filter_chains._wrap_caption` | 2.4% | 1.4% | 3,000 | ported and enabled |
| 4 | `app.services.filter_chains._escape_drawtext` | 0.5% | 0.3% | 3,100 | too small to matter (0.5% of the run, 2% needed) |
| 5 | `app.services.filter_chains._num` | 0.3% | 0.2% | 3,200 | too small to matter (0.3% of the run, 2% needed) |
| 6 | `app.services.filter_chains.build_filter_chain` | 0.2% | 0.1% | 100 | too small to matter (0.2% of the run, 2% needed) |
| 7 | `app.services.filter_chains.resolve_audio` | 0.2% | 0.1% | 100 | too small to matter (0.2% of the run, 2% needed) |
| 8 | `app.services.filter_chains.build_audio_chain` | 0.2% | 0.1% | 100 | too small to matter (0.2% of the run, 2% needed) |

18 more functions from the scan ranked lower.

The original code stays in place: set `FAST_ANYTHING_DISABLE=1` to run it, or `fast-anything disable <id>` to remove the switch.

<sub>Made with [fast-anything](https://github.com/EL4CTEO/fast-anything)</sub>
