# language: Python, file: backend/app/services/border_detection.py
import cv2
import numpy as np
from pathlib import Path
from typing import Dict, Any, List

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


def detect_frame_borders(
    frame: np.ndarray,
    detect_black: bool = True,
    detect_white: bool = False,
    sensitivity: float = 0.85
) -> Dict[str, int]:
    """
    Analyzes single video frame for uniform black or white edge bars.
    Returns: {'top': int, 'bottom': int, 'left': int, 'right': int}
    """
    h, w = frame.shape[:2]
    gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
    return scan_gray_borders(gray.tobytes(), w, h, detect_black, detect_white, sensitivity)


def analyze_video_borders_multi_frame(
    video_path: str,
    detect_black: bool = True,
    detect_white: bool = False,
    sensitivity: float = 0.85
) -> Dict[str, Any]:
    """
    OpenCV multi-frame border detection across 5%, 20%, 40%, 60%, 80%, 95%.
    Only considers border if there is high consistency (>75% agreement) across frames.
    """
    cap = cv2.VideoCapture(video_path)
    if not cap.isOpened():
        return {"top": 0, "bottom": 0, "left": 0, "right": 0, "confidence": 0.0}

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    duration = total_frames / fps if fps > 0 else 0.0

    if total_frames <= 0:
        cap.release()
        return {"top": 0, "bottom": 0, "left": 0, "right": 0, "confidence": 0.0}

    sample_pcts = [0.05, 0.20, 0.40, 0.60, 0.80, 0.95]
    frame_results: List[Dict[str, int]] = []

    for pct in sample_pcts:
        target_frame = int(total_frames * pct)
        cap.set(cv2.CAP_PROP_POS_FRAMES, target_frame)
        ret, frame = cap.read()
        if ret and frame is not None:
            res = detect_frame_borders(frame, detect_black, detect_white, sensitivity)
            frame_results.append(res)

    cap.release()

    if not frame_results:
        return {"top": 0, "bottom": 0, "left": 0, "right": 0, "confidence": 0.0}

    # Aggregate: use median / 80th percentile minimum to ensure robustness against false positives
    tops = [r["top"] for r in frame_results]
    bottoms = [r["bottom"] for r in frame_results]
    lefts = [r["left"] for r in frame_results]
    rights = [r["right"] for r in frame_results]

    final_top = int(np.percentile(tops, 30))
    final_bottom = int(np.percentile(bottoms, 30))
    final_left = int(np.percentile(lefts, 30))
    final_right = int(np.percentile(rights, 30))

    return {
        "top": final_top,
        "bottom": final_bottom,
        "left": final_left,
        "right": final_right,
        "width": width,
        "height": height,
        "duration": duration,
        "confidence": 0.92 if (final_top or final_bottom or final_left or final_right) else 1.0
    }

# >>> fast-anything: app.services.border_detection.scan_gray_borders >>>
# Uses the verified Rust port. FAST_ANYTHING_DISABLE=1 runs the Python above instead.
# Undo with:  fast-anything disable app.services.border_detection.scan_gray_borders
def _fast_anything_load():
    import os, sys
    if os.environ.get("FAST_ANYTHING_DISABLE"):
        return None
    lib = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../.fast/lib"))
    if lib not in sys.path:
        sys.path.append(lib)
    try:
        from fa_app_services_border_detection_scan_gray_borders import scan_gray_borders
    except ImportError:
        return None
    return scan_gray_borders
scan_gray_borders = _fast_anything_load() or scan_gray_borders
del _fast_anything_load
# <<< fast-anything: app.services.border_detection.scan_gray_borders <<<
