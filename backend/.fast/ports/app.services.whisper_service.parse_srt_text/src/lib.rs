//! Rust port of app.services.whisper_service.parse_srt_text (app/services/whisper_service.py:27)

use pyo3::intern;
use pyo3::prelude::*;
use pyo3::types::{PyDict, PyList};
use std::borrow::Cow;

#[inline]
fn is_py_whitespace(c: char) -> bool {
    c.is_whitespace() || matches!(c, '\x1c'..='\x1f')
}

#[inline]
fn hms_to_seconds(h: u64, m: u64, s: u64, ms_digits: &[u8]) -> f64 {
    let mut ms_val: u64 = 0;
    for i in 0..3 {
        let d = if i < ms_digits.len() {
            (ms_digits[i] - b'0') as u64
        } else {
            0
        };
        ms_val = ms_val * 10 + d;
    }
    (h * 3600 + m * 60 + s) as f64 + (ms_val as f64) / 1000.0
}

#[inline]
fn parse_u64_ascii(bytes: &[u8]) -> u64 {
    let mut v: u64 = 0;
    for &b in bytes {
        v = v * 10 + (b - b'0') as u64;
    }
    v
}

#[inline]
fn is_ascii_ws(b: u8) -> bool {
    matches!(b, b' ' | b'\t' | b'\n' | b'\r' | 0x0b | 0x0c | 0x1c..=0x1f)
}

/// Parses the leftmost match of:
/// `(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})`
fn find_srt_timestamps(line: &str) -> Option<(f64, f64)> {
    let bytes = line.as_bytes();
    let len = bytes.len();
    if len < 21 {
        return None;
    }

    let mut search_from = 0usize;
    while search_from + 3 <= len {
        let rel = line[search_from..].find("-->")?;
        let arrow = search_from + rel;
        search_from = arrow + 3;

        // Walk backward over \s* before "-->"
        let mut left_end = arrow;
        while left_end > 0 {
            if bytes[left_end - 1] < 128 {
                if is_ascii_ws(bytes[left_end - 1]) {
                    left_end -= 1;
                } else {
                    break;
                }
            } else if let Some(ch) = line[..left_end].chars().next_back() {
                if is_py_whitespace(ch) {
                    left_end -= ch.len_utf8();
                } else {
                    break;
                }
            } else {
                break;
            }
        }

        // Parse left ms (1..=3 ASCII digits) backwards
        let ms1_end = left_end;
        let mut p = ms1_end;
        while p > 0 && (ms1_end - p) < 3 && bytes[p - 1].is_ascii_digit() {
            p -= 1;
        }
        let ms1_start = p;
        if ms1_start == ms1_end || ms1_start == 0 {
            continue;
        }
        // Expect ',' or '.'
        let sep = bytes[ms1_start - 1];
        if sep != b',' && sep != b'.' {
            continue;
        }
        // Need at least ":MM:SS" + 1 digit hour = 7 bytes before sep
        if ms1_start < 8 {
            continue;
        }
        let s1_start = ms1_start - 3;
        if !bytes[s1_start].is_ascii_digit() || !bytes[s1_start + 1].is_ascii_digit() {
            continue;
        }
        if bytes[s1_start - 1] != b':' {
            continue;
        }
        let m1_start = s1_start - 3;
        if !bytes[m1_start].is_ascii_digit() || !bytes[m1_start + 1].is_ascii_digit() {
            continue;
        }
        if bytes[m1_start - 1] != b':' {
            continue;
        }
        let h1_end = m1_start - 1;
        if h1_end == 0 || !bytes[h1_end - 1].is_ascii_digit() {
            continue;
        }
        let h1_start = if h1_end >= 2 && bytes[h1_end - 2].is_ascii_digit() {
            h1_end - 2
        } else {
            h1_end - 1
        };

        // Walk forward over \s* after "-->"
        let mut right_start = arrow + 3;
        while right_start < len {
            if bytes[right_start] < 128 {
                if is_ascii_ws(bytes[right_start]) {
                    right_start += 1;
                } else {
                    break;
                }
            } else if let Some(ch) = line[right_start..].chars().next() {
                if is_py_whitespace(ch) {
                    right_start += ch.len_utf8();
                } else {
                    break;
                }
            } else {
                break;
            }
        }

        // Parse right hour (1..=2 ASCII digits) followed by ':'
        let mut q = right_start;
        while q < len && (q - right_start) < 2 && bytes[q].is_ascii_digit() {
            q += 1;
        }
        if q == right_start || q >= len || bytes[q] != b':' {
            continue;
        }
        let h2_slice = &bytes[right_start..q];
        q += 1; // skip ':'

        // Need MM:SS[,.]d
        if q + 7 > len {
            continue;
        }
        if !bytes[q].is_ascii_digit() || !bytes[q + 1].is_ascii_digit() || bytes[q + 2] != b':' {
            continue;
        }
        let m2_slice = &bytes[q..q + 2];
        q += 3;

        if !bytes[q].is_ascii_digit() || !bytes[q + 1].is_ascii_digit() {
            continue;
        }
        let s2_slice = &bytes[q..q + 2];
        q += 2;

        if bytes[q] != b',' && bytes[q] != b'.' {
            continue;
        }
        q += 1;

        let ms2_start = q;
        while q < len && (q - ms2_start) < 3 && bytes[q].is_ascii_digit() {
            q += 1;
        }
        if q == ms2_start {
            continue;
        }
        let ms2_slice = &bytes[ms2_start..q];

        let start = hms_to_seconds(
            parse_u64_ascii(&bytes[h1_start..h1_end]),
            parse_u64_ascii(&bytes[m1_start..m1_start + 2]),
            parse_u64_ascii(&bytes[s1_start..s1_start + 2]),
            &bytes[ms1_start..ms1_end],
        );
        let end = hms_to_seconds(
            parse_u64_ascii(h2_slice),
            parse_u64_ascii(m2_slice),
            parse_u64_ascii(s2_slice),
            ms2_slice,
        );
        return Some((start, end));
    }
    None
}

/// Strips `<[^>]+>` tags from `input` into `out` (reusing buffer) and returns trimmed slice.
fn strip_html_tags<'a>(input: &str, out: &'a mut String) -> &'a str {
    out.clear();
    let bytes = input.as_bytes();
    let len = bytes.len();
    let mut pos = 0usize;
    let mut last_copy = 0usize;

    while pos < len {
        if bytes[pos] == b'<' && pos + 1 < len && bytes[pos + 1] != b'>' {
            if let Some(rel_gt) = bytes[pos + 1..].iter().position(|&b| b == b'>') {
                out.push_str(&input[last_copy..pos]);
                pos = pos + 1 + rel_gt + 1;
                last_copy = pos;
                continue;
            }
        }
        pos += 1;
    }
    if last_copy < len {
        out.push_str(&input[last_copy..]);
    }
    out.trim_matches(is_py_whitespace)
}

#[pyfunction]
fn parse_srt_text<'py>(py: Python<'py>, content: Option<&str>) -> PyResult<Bound<'py, PyList>> {
    let raw = match content {
        Some(s) if !s.is_empty() => s,
        _ => return Ok(PyList::empty(py)),
    };

    let no_bom = raw.trim_start_matches('\u{FEFF}');
    let normalized: Cow<'_, str> = if no_bom.contains('\r') {
        let mut s = String::with_capacity(no_bom.len());
        let bytes = no_bom.as_bytes();
        let mut i = 0usize;
        let mut start = 0usize;
        while i < bytes.len() {
            if bytes[i] == b'\r' {
                s.push_str(&no_bom[start..i]);
                s.push('\n');
                if i + 1 < bytes.len() && bytes[i + 1] == b'\n' {
                    i += 2;
                } else {
                    i += 1;
                }
                start = i;
            } else {
                i += 1;
            }
        }
        if start < bytes.len() {
            s.push_str(&no_bom[start..]);
        }
        Cow::Owned(s)
    } else {
        Cow::Borrowed(no_bom)
    };

    let trimmed = normalized.trim_matches(is_py_whitespace);
    if trimmed.is_empty() {
        return Ok(PyList::empty(py));
    }

    let key_text = intern!(py, "text");
    let key_start = intern!(py, "start");
    let key_end = intern!(py, "end");

    let cues = PyList::empty(py);
    let mut lines_buf: Vec<&str> = Vec::with_capacity(8);
    let mut raw_text_buf = String::with_capacity(128);
    let mut plain_buf = String::with_capacity(128);

    // Split on runs of 2+ '\n'
    let tbytes = trimmed.as_bytes();
    let tlen = tbytes.len();
    let mut block_start = 0usize;
    let mut i = 0usize;

    while i <= tlen {
        let at_end = i == tlen;
        let is_split = !at_end && tbytes[i] == b'\n' && i + 1 < tlen && tbytes[i + 1] == b'\n';
        if at_end || is_split {
            let block = &trimmed[block_start..i];
            lines_buf.clear();
            for ln in block.split('\n') {
                let st = ln.trim_matches(is_py_whitespace);
                if !st.is_empty() {
                    lines_buf.push(st);
                }
            }

            if !lines_buf.is_empty() {
                let mut found: Option<(usize, f64, f64)> = None;
                for (idx, &ln) in lines_buf.iter().enumerate() {
                    if let Some((start, end)) = find_srt_timestamps(ln) {
                        found = Some((idx, start, end));
                        break;
                    }
                }

                if let Some((time_idx, start, end)) = found {
                    if end > start && time_idx + 1 < lines_buf.len() {
                        raw_text_buf.clear();
                        for (j, &tln) in lines_buf[time_idx + 1..].iter().enumerate() {
                            if j > 0 {
                                raw_text_buf.push('\n');
                            }
                            raw_text_buf.push_str(tln);
                        }
                        let plain = if raw_text_buf.as_bytes().contains(&b'<') {
                            strip_html_tags(&raw_text_buf, &mut plain_buf)
                        } else {
                            raw_text_buf.trim_matches(is_py_whitespace)
                        };
                        if !plain.is_empty() {
                            let dict = PyDict::new(py);
                            dict.set_item(key_text, plain)?;
                            dict.set_item(key_start, (start * 1000.0).round_ties_even() / 1000.0)?;
                            dict.set_item(key_end, (end * 1000.0).round_ties_even() / 1000.0)?;
                            cues.append(dict)?;
                        }
                    }
                }
            }

            if is_split {
                while i < tlen && tbytes[i] == b'\n' {
                    i += 1;
                }
                block_start = i;
                continue;
            }
            break;
        }
        i += 1;
    }

    Ok(cues)
}

#[pymodule]
fn fa_app_services_whisper_service_parse_srt_text(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(parse_srt_text, m)?)?;
    Ok(())
}
