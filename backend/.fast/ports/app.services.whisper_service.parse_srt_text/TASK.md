# Port `app.services.whisper_service.parse_srt_text` to Rust

You're in a Rust crate fast-anything generated for this: `C:\Users\gilwa\Downloads\PROJETO EDITOR EM MASSA\backend\.fast\ports\app.services.whisper_service.parse_srt_text`.
Write `parse_srt_text` in `src/lib.rs` so it behaves **exactly** like the Python below, and runs fast.
Only edit files in this folder. Don't touch the Python project.

## The original (app/services/whisper_service.py:27)

```python
def parse_srt_text(content: str) -> List[Dict[str, Any]]:
    """Parses SRT (or WebVTT-like) subtitle text into CaptionCue dicts."""
    cleaned = (content or "").lstrip("\ufeff").replace("\r\n", "\n").replace("\r", "\n")
    blocks = re.split(r"\n{2,}", cleaned.strip())
    cues: List[Dict[str, Any]] = []

    for block in blocks:
        lines = [ln.strip() for ln in block.split("\n") if ln.strip()]
        if not lines:
            continue
        time_line_idx = -1
        match = None
        for idx, ln in enumerate(lines):
            m = _SRT_TIME_RE.search(ln)
            if m:
                time_line_idx = idx
                match = m
                break
        if not match or time_line_idx < 0:
            continue
        start = _hms_to_seconds(*match.groups()[:4])
        end = _hms_to_seconds(*match.groups()[4:8])
        text_lines = lines[time_line_idx + 1 :]
        raw_text = "\n".join(text_lines)
        plain_text = re.sub(r"<[^>]+>", "", raw_text).strip()
        if plain_text and end > start:
            cues.append({
                "text": plain_text,
                "start": round(start, 3),
                "end": round(end, 3),
            })

    return cues
```

## Helpers it calls

Port these as private Rust functions in the same crate (they stay in Python for everyone else).

```python
def _hms_to_seconds(h: str, m: str, s: str, ms: str) -> float:
    ms_padded = ms.ljust(3, "0")[:3]
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms_padded) / 1000.0
```

## Real calls

fast-anything recorded 41 real calls (out of 51 while the app ran). A few:

```
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
parse_srt_text("1\n00:00:00,150 --> 00:00:01,900\n<i>Legenda de exemplo número 1</i> com texto realista para …  ->  [{"text": "Legenda de exemplo número 1 com texto realista p…
```

10 more recorded calls are held out: verify checks them too and reports a mismatch there without the values.

## Rules

- Same result for every input, edge cases included: empty input, zero, negatives, NaN and infinity, non-ASCII text, very long input. verify tests these too.
- Python `str` indexes by Unicode code point: use `.chars()` (or bytes only after checking `is_ascii()`).
- Python ints don't overflow. `i64` is fine unless the recorded values are bigger.
- Floats must match within 1e-9 of their size (or of the largest value in the same list), and zeros keep their sign: -0.0 is not 0.0. Keep the same order of float operations.
- `.sum()` of an empty float iterator is -0.0 in Rust: start float sums with `fold(0.0, |a, x| a + x)`.
- Where Python raises, raise too (`PyValueError::new_err(...)`, `PyKeyError`, ...).
- Make it fast: no needless allocation or cloning, borrow inputs, `with_capacity`, fast paths for common cases.
- std only, unless a crate clearly pays off. Keep the function and module names as they are.
- Note: calls _hms_to_seconds, they get ported together with it.

## Check

Run `cargo check` here. Then fast-anything builds the crate in release mode and replays all 51 recorded calls against it
(`fast-anything verify app.services.whisper_service.parse_srt_text`).
