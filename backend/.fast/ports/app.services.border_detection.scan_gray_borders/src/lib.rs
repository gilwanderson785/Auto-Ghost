//! Rust port of app.services.border_detection.scan_gray_borders (app/services/border_detection.py:7)

use pyo3::exceptions::{PyOverflowError, PyValueError};
use pyo3::prelude::*;
use std::collections::HashMap;

#[inline]
fn make_result(top: usize, bottom: usize, left: usize, right: usize) -> HashMap<String, i64> {
    let mut map = HashMap::with_capacity(4);
    map.insert(String::from("top"), top as i64);
    map.insert(String::from("bottom"), bottom as i64);
    map.insert(String::from("left"), left as i64);
    map.insert(String::from("right"), right as i64);
    map
}

#[pyfunction]
#[pyo3(signature = (gray_bytes, width, height, detect_black = true, detect_white = false, sensitivity = 0.85))]
fn scan_gray_borders(
    gray_bytes: &[u8],
    width: i64,
    height: i64,
    detect_black: bool,
    detect_white: bool,
    sensitivity: f64,
) -> PyResult<HashMap<String, i64>> {
    if width <= 0 || height <= 0 {
        return Ok(make_result(0, 0, 0, 0));
    }

    let w = width as usize;
    let h = height as usize;
    let needed = match w.checked_mul(h) {
        Some(n) => n,
        None => return Ok(make_result(0, 0, 0, 0)),
    };
    if gray_bytes.len() < needed {
        return Ok(make_result(0, 0, 0, 0));
    }

    let delta = (1.0 - sensitivity) * 45.0;
    let raw_black = 38.0 + delta;
    let raw_white = 212.0 - delta;
    if raw_black.is_nan() || raw_white.is_nan() {
        return Err(PyValueError::new_err("cannot convert float NaN to integer"));
    }
    if raw_black.is_infinite() || raw_white.is_infinite() {
        return Err(PyOverflowError::new_err(
            "cannot convert float infinity to integer",
        ));
    }

    if !detect_black && !detect_white {
        return Ok(make_result(0, 0, 0, 0));
    }

    let black_thresh = raw_black.trunc() as i64;
    let white_thresh = raw_white.trunc() as i64;

    let mut lut = [0u8; 256];
    for (v, slot) in lut.iter_mut().enumerate() {
        let vi = v as i64;
        if (detect_black && vi <= black_thresh) || (detect_white && vi >= white_thresh) {
            *slot = 1;
        }
    }

    let row_denom = (w as f64) / 4.0;

    // Top scan (max 45% height) with consecutive miss tolerance
    let mut top = 0usize;
    let mut misses = 0u32;
    let max_top = ((h as f64) * 0.45) as usize;
    for y in 0..max_top {
        let row = &gray_bytes[y * w..y * w + w];
        let mut border_count = 0usize;
        let mut x = 0usize;
        while x < w {
            border_count += lut[row[x] as usize] as usize;
            x += 4;
        }
        if (border_count as f64) / row_denom >= 0.76 {
            top = y;
            misses = 0;
        } else {
            misses += 1;
            if misses > 2 {
                break;
            }
        }
    }

    // Bottom scan (max 45% height) with consecutive miss tolerance
    let mut bottom = 0usize;
    misses = 0;
    let min_bottom = ((h as f64) * 0.55) as usize;
    let mut y = h - 1;
    while y > min_bottom {
        let row = &gray_bytes[y * w..y * w + w];
        let mut border_count = 0usize;
        let mut x = 0usize;
        while x < w {
            border_count += lut[row[x] as usize] as usize;
            x += 4;
        }
        if (border_count as f64) / row_denom >= 0.76 {
            bottom = h - 1 - y;
            misses = 0;
        } else {
            misses += 1;
            if misses > 2 {
                break;
            }
        }
        y -= 1;
    }

    // Left scan (max 45% width) with consecutive miss tolerance
    let mut left = 0usize;
    misses = 0;
    let max_left = ((w as f64) * 0.45) as usize;
    let valid_h_end = (top + 1).max(h.saturating_sub(bottom));
    let slice_len = if valid_h_end > top {
        (valid_h_end - top - 1) / 4 + 1
    } else {
        1
    };
    let slice_len_f = slice_len as f64;
    let stride = w * 4;

    for x in 0..max_left {
        let mut border_count = 0usize;
        let mut idx = top * w + x;
        let end_idx = valid_h_end * w;
        while idx < end_idx {
            border_count += lut[gray_bytes[idx] as usize] as usize;
            idx += stride;
        }
        if (border_count as f64) / slice_len_f >= 0.76 {
            left = x;
            misses = 0;
        } else {
            misses += 1;
            if misses > 2 {
                break;
            }
        }
    }

    // Right scan (max 45% width) with consecutive miss tolerance
    let mut right = 0usize;
    misses = 0;
    let min_right = ((w as f64) * 0.55) as usize;
    let mut x = w - 1;
    while x > min_right {
        let mut border_count = 0usize;
        let mut idx = top * w + x;
        let end_idx = valid_h_end * w;
        while idx < end_idx {
            border_count += lut[gray_bytes[idx] as usize] as usize;
            idx += stride;
        }
        if (border_count as f64) / slice_len_f >= 0.76 {
            right = w - 1 - x;
            misses = 0;
        } else {
            misses += 1;
            if misses > 2 {
                break;
            }
        }
        x -= 1;
    }

    Ok(make_result(top, bottom, left, right))
}

#[pymodule]
fn fa_app_services_border_detection_scan_gray_borders(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(scan_gray_borders, m)?)?;
    Ok(())
}
