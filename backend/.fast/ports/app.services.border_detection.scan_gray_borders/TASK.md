# Port `app.services.border_detection.scan_gray_borders` to Rust

You're in a Rust crate fast-anything generated for this: `C:\Users\gilwa\Downloads\PROJETO EDITOR EM MASSA\backend\.fast\ports\app.services.border_detection.scan_gray_borders`.
Write `scan_gray_borders` in `src/lib.rs` so it behaves **exactly** like the Python below, and runs fast.
Only edit files in this folder. Don't touch the Python project.

## The original (app/services/border_detection.py:7)

```python
def scan_gray_borders(
    gray_bytes: bytes,
    width: int,
    height: int,
    detect_black: bool = True,
    detect_white: bool = False,
    sensitivity: float = 0.85,
) -> Dict[str, int]:
    """
    Pure pixel-buffer scan for uniform black or white edge bars on a row-major
    8-bit grayscale frame (`len(gray_bytes) == width * height`).
    """
    h = height
    w = width
    if w <= 0 or h <= 0 or len(gray_bytes) < w * h:
        return {"top": 0, "bottom": 0, "left": 0, "right": 0}

    # Realistic thresholds for compressed video
    black_thresh = int(38 + (1.0 - sensitivity) * 45)  # 38 to 83
    white_thresh = int(212 - (1.0 - sensitivity) * 45)  # 212 to 167

    def is_border_pixel(val: int) -> bool:
        if detect_black and val <= black_thresh:
            return True
        if detect_white and val >= white_thresh:
            return True
        return False

    # Top scan (max 45% height) with consecutive miss tolerance
    top = 0
    misses = 0
    max_top = int(h * 0.45)
    row_denom = w / 4
    for y in range(max_top):
        row_start = y * w
        border_count = sum(1 for px in gray_bytes[row_start : row_start + w : 4] if is_border_pixel(px))
        if border_count / row_denom >= 0.76:
            top = y
            misses = 0
        else:
            misses += 1
            if misses > 2:
                break

    # Bottom scan (max 45% height) with consecutive miss tolerance
    bottom = 0
    misses = 0
    min_bottom = int(h * 0.55)
    for y in range(h - 1, min_bottom, -1):
        row_start = y * w
        border_count = sum(1 for px in gray_bytes[row_start : row_start + w : 4] if is_border_pixel(px))
        if border_count / row_denom >= 0.76:
            bottom = h - 1 - y
            misses = 0
        else:
            misses += 1
            if misses > 2:
                break

    # Left scan (max 45% width) with consecutive miss tolerance
    left = 0
    misses = 0
    max_left = int(w * 0.45)
    valid_h_slice = range(top, max(top + 1, h - bottom), 4)
    slice_len = max(1, len(valid_h_slice))
    for x in range(max_left):
        border_count = sum(1 for y in valid_h_slice if is_border_pixel(gray_bytes[y * w + x]))
        if border_count / slice_len >= 0.76:
            left = x
            misses = 0
        else:
            misses += 1
            if misses > 2:
                break

    # Right scan (max 45% width) with consecutive miss tolerance
    right = 0
    misses = 0
    min_right = int(w * 0.55)
    for x in range(w - 1, min_right, -1):
        border_count = sum(1 for y in valid_h_slice if is_border_pixel(gray_bytes[y * w + x]))
        if border_count / slice_len >= 0.76:
            right = w - 1 - x
            misses = 0
        else:
            misses += 1
            if misses > 2:
                break

    return {"top": top, "bottom": bottom, "left": left, "right": right}
```

## Real calls

fast-anything recorded 120 real calls (out of 150 while the app ran). A few:

```
scan_gray_borders(__import__('base64').b64decode("DAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAw…  ->  {"top": 239, "bottom": 239, "left": 0, "right": 0}
scan_gray_borders(__import__('base64').b64decode("8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vLy8vL…  ->  {"top": 319, "bottom": 179, "left": 0, "right": 0}
scan_gray_borders(__import__('base64').b64decode("EhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhISEhI…  ->  {"top": 0, "bottom": 0, "left": 159, "right": 159}
scan_gray_borders(__import__('base64').b64decode("CgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgo…  ->  {"top": 199, "bottom": 199, "left": 119, "right": 119}
scan_gray_borders(__import__('base64').b64decode("FBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQ…  ->  {"top": 179, "bottom": 159, "left": 0, "right": 0}
scan_gray_borders(__import__('base64').b64decode("Dw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8…  ->  {"top": 219, "bottom": 0, "left": 89, "right": 89}
scan_gray_borders(__import__('base64').b64decode("GRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRkZGRk…  ->  {"top": 99, "bottom": 109, "left": 0, "right": 0}
scan_gray_borders(__import__('base64').b64decode("CgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgo…  ->  {"top": 0, "bottom": 0, "left": 99, "right": 99}
```

30 more recorded calls are held out: verify checks them too and reports a mismatch there without the values.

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

Run `cargo check` here. Then fast-anything builds the crate in release mode and replays all 150 recorded calls against it
(`fast-anything verify app.services.border_detection.scan_gray_borders`).
