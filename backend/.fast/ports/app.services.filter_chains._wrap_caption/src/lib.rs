//! Rust port of app.services.filter_chains._wrap_caption (app/services/filter_chains.py:52)

use pyo3::prelude::*;

#[inline]
fn is_py_whitespace(c: char) -> bool {
    c.is_whitespace() || matches!(c, '\x1c'..='\x1f')
}

#[inline]
fn is_py_linebreak(c: char) -> bool {
    matches!(
        c,
        '\n' | '\r' | '\x0b' | '\x0c' | '\x1c' | '\x1d' | '\x1e' | '\u{85}' | '\u{2028}' | '\u{2029}'
    )
}

#[inline]
fn char_len(s: &str) -> usize {
    if s.is_ascii() {
        s.len()
    } else {
        s.chars().count()
    }
}

fn wrap_paragraph(paragraph: &str, max_chars: i64, out: &mut String) {
    let max_i128 = max_chars as i128;
    let mut line_chars: usize = 0;

    let mut iter = paragraph.char_indices();
    while let Some((start, ch)) = iter.next() {
        if is_py_whitespace(ch) {
            continue;
        }
        let mut end = paragraph.len();
        for (idx, c2) in iter.by_ref() {
            if is_py_whitespace(c2) {
                end = idx;
                break;
            }
        }
        let word = &paragraph[start..end];
        let wlen = char_len(word);

        if line_chars == 0 {
            if !out.is_empty() {
                out.push('\n');
            }
            out.push_str(word);
            line_chars = wlen;
        } else if ((line_chars + 1 + wlen) as i128) > max_i128 {
            out.push('\n');
            out.push_str(word);
            line_chars = wlen;
        } else {
            out.push(' ');
            out.push_str(word);
            line_chars += 1 + wlen;
        }
    }
}

#[pyfunction]
fn _wrap_caption(text: &str, max_chars: i64) -> PyResult<String> {
    if text.is_empty() {
        return Ok(String::new());
    }

    let mut out = String::with_capacity(text.len());

    // Fast path: pure ASCII with no exotic control linebreaks
    if text.is_ascii() {
        let bytes = text.as_bytes();
        let len = bytes.len();
        let mut start = 0usize;
        let mut i = 0usize;
        while i < len {
            let b = bytes[i];
            if matches!(b, b'\n' | b'\r' | 0x0b | 0x0c | 0x1c..=0x1e) {
                wrap_paragraph(&text[start..i], max_chars, &mut out);
                if b == b'\r' && i + 1 < len && bytes[i + 1] == b'\n' {
                    i += 2;
                } else {
                    i += 1;
                }
                start = i;
            } else {
                i += 1;
            }
        }
        if start < len {
            wrap_paragraph(&text[start..], max_chars, &mut out);
        }
        return Ok(out);
    }

    // General Unicode path matching Python str.splitlines()
    let mut start = 0usize;
    let mut iter = text.char_indices().peekable();
    while let Some((idx, ch)) = iter.next() {
        if is_py_linebreak(ch) {
            wrap_paragraph(&text[start..idx], max_chars, &mut out);
            if ch == '\r' {
                if let Some(&(_, '\n')) = iter.peek() {
                    let (nidx, _) = iter.next().unwrap();
                    start = nidx + 1;
                    continue;
                }
            }
            start = idx + ch.len_utf8();
        }
    }
    if start < text.len() {
        wrap_paragraph(&text[start..], max_chars, &mut out);
    }

    Ok(out)
}

#[pymodule]
fn fa_app_services_filter_chains__wrap_caption(m: &Bound<'_, PyModule>) -> PyResult<()> {
    m.add_function(wrap_pyfunction!(_wrap_caption, m)?)?;
    Ok(())
}
