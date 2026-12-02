# Port `app.services.filter_chains._wrap_caption` to Rust

You're in a Rust crate fast-anything generated for this: `C:\Users\gilwa\Downloads\PROJETO EDITOR EM MASSA\backend\.fast\ports\app.services.filter_chains._wrap_caption`.
Write `_wrap_caption` in `src/lib.rs` so it behaves **exactly** like the Python below, and runs fast.
Only edit files in this folder. Don't touch the Python project.

## The original (app/services/filter_chains.py:52)

```python
def _wrap_caption(text: str, max_chars: int) -> str:
    lines = []
    for paragraph in text.splitlines() or [text]:
        words = paragraph.split()
        line = ""
        for word in words:
            candidate = f"{line} {word}".strip()
            if line and len(candidate) > max_chars:
                lines.append(line)
                line = word
            else:
                line = candidate
        if line:
            lines.append(line)
    return "\n".join(lines)
```

## Real calls

fast-anything recorded 400 real calls (out of 3,000 while the app ran). A few:

```
_wrap_caption("Legenda de exemplo número 1 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 1 com texto\nrealista para Reels"
_wrap_caption("Legenda de exemplo número 30 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 30 com texto\nrealista para Reel…
_wrap_caption("Legenda de exemplo número 26 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 26 com texto\nrealista para Reel…
_wrap_caption("Legenda de exemplo número 4 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 4 com texto\nrealista para Reels"
_wrap_caption("Legenda de exemplo número 28 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 28 com texto\nrealista para Reel…
_wrap_caption("Legenda de exemplo número 5 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 5 com texto\nrealista para Reels"
_wrap_caption("Legenda de exemplo número 30 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 30 com texto\nrealista para Reel…
_wrap_caption("Legenda de exemplo número 13 com texto realista para Reels", 40)  ->  "Legenda de exemplo número 13 com texto\nrealista para Reel…
```

100 more recorded calls are held out: verify checks them too and reports a mismatch there without the values.

## Rules

- Same result for every input, edge cases included: empty input, zero, negatives, NaN and infinity, non-ASCII text, very long input. verify tests these too.
- Python `str` indexes by Unicode code point: use `.chars()` (or bytes only after checking `is_ascii()`).
- Python ints don't overflow. `i64` is fine unless the recorded values are bigger.
- Floats must match within 1e-9 of their size (or of the largest value in the same list), and zeros keep their sign: -0.0 is not 0.0. Keep the same order of float operations.
- `.sum()` of an empty float iterator is -0.0 in Rust: start float sums with `fold(0.0, |a, x| a + x)`.
- Where Python raises, raise too (`PyValueError::new_err(...)`, `PyKeyError`, ...).
- Make it fast: no needless allocation or cloning, borrow inputs, `with_capacity`, fast paths for common cases.
- std only, unless a crate clearly pays off. Keep the function and module names as they are.

## Check

Run `cargo check` here. Then fast-anything builds the crate in release mode and replays all 500 recorded calls against it
(`fast-anything verify app.services.filter_chains._wrap_caption`).
