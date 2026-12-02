# language: Python, file: backend/app/services/ffmpeg_service.py
import logging
import re
import subprocess
import threading
import time
from pathlib import Path
from typing import Optional, Dict, Any, Callable

from .media_probe import (
    MediaInfo,
    get_ffmpeg_path,
    probe_media,
    probe_video_details,
    check_has_audio,
    get_video_frame_rate,
    extract_thumbnail_data_url,
    transcode_browser_preview,
)
from .video_encoder import (
    QUALITY_PROFILES,
    resolve_quality_profile,
    compute_quality_dimensions,
    get_best_video_encoder,
    _convert_cmd_to_cpu,
)
from .filter_chains import (
    EQ_BANDS_HZ,
    _num,
    _rounded_rect_mask,
    _caption_font_file,
    _wrap_caption,
    _escape_drawtext,
    _attach_caption_filters,
    _attach_watermark_filter,
    compute_anti_fingerprint_variation,
    resolve_filters,
    build_filter_chain,
    _edge_crop_pixels,
    resolve_audio,
    _atempo_chain,
    build_audio_chain,
    _rotate_sides,
)

logger = logging.getLogger(__name__)

__all__ = [
    "MediaInfo",
    "QUALITY_PROFILES",
    "EQ_BANDS_HZ",
    "get_ffmpeg_path",
    "probe_media",
    "probe_video_details",
    "check_has_audio",
    "get_video_frame_rate",
    "extract_thumbnail_data_url",
    "transcode_browser_preview",
    "resolve_quality_profile",
    "compute_quality_dimensions",
    "get_best_video_encoder",
    "_convert_cmd_to_cpu",
    "compute_anti_fingerprint_variation",
    "resolve_filters",
    "build_filter_chain",
    "resolve_audio",
    "build_audio_chain",
    "_attach_caption_filters",
    "_attach_watermark_filter",
    "build_render_command",
    "execute_ffmpeg_render",
]


def build_render_command(
    video_path: str,
    template_path: Optional[str],
    output_path: str,
    slot: Dict[str, int],
    settings: Dict[str, Any],
    crop: Optional[Dict[str, int]] = None,
    template_resolution: Dict[str, int] = None,
    strip_metadata: bool = True,
    filters: Optional[Any] = None,
    source_duration: float = 0.0,
    source_resolution: Optional[Dict[str, int]] = None,
    audio: Optional[Any] = None,
    overlays: Optional[list[Dict[str, Any]]] = None,
    force_cpu: bool = False,
    background_color: str = "#000000",
    export_quality: str = "original",
    grain_strength: int = 0,
    bg_music: Optional[Dict[str, Any]] = None,
    intro_path: Optional[str] = None,
    outro_path: Optional[str] = None,
) -> list[str]:
    """
    Builds the FFmpeg filter graph: trim, border crop, edge crop, rotation, hflip,
    fit into the canvas/template slot, visual filters + temporal grain, borders/corners,
    speed, overlay images, captions, text watermark, export quality scaling,
    background music mix with fade-out, and optional intro/outro concatenation.
    """
    ffmpeg_exe = get_ffmpeg_path()
    media_info = probe_media(video_path, ffmpeg_exe)
    has_audio = media_info.has_audio
    output_fps_text = f"{media_info.frame_rate:.12g}"
    speed = _num(settings.get("speed"), 1.0, 0.25, 4.0)
    audio_cfg = resolve_audio(audio)
    overlay_items = [o for o in (overlays or []) if o.get("path") and Path(str(o["path"])).is_file()]

    bg_music_path = None
    if bg_music and bg_music.get("enabled") and bg_music.get("path"):
        candidate_bg = Path(str(bg_music["path"]))
        if candidate_bg.is_file():
            bg_music_path = str(candidate_bg)

    resolved_intro = str(intro_path) if (intro_path and Path(str(intro_path)).is_file()) else None
    resolved_outro = str(outro_path) if (outro_path and Path(str(outro_path)).is_file()) else None
    has_concat = bool(resolved_intro or resolved_outro)

    effective_source_duration = float(source_duration or 0.0)
    if effective_source_duration <= 0.0 and (bg_music_path or has_concat):
        details = probe_video_details(video_path, ffmpeg_exe)
        effective_source_duration = float(details.get("duration") or 0.0)

    t_width = max(2, (((template_resolution or {}).get("width", 1080) + 1) // 2) * 2)
    t_height = max(2, (((template_resolution or {}).get("height", 1920) + 1) // 2) * 2)

    slot_x = int(slot.get("x", 100))
    slot_y = int(slot.get("y", 320))
    slot_w = max(2, ((int(slot.get("width", 880)) + 1) // 2) * 2)
    slot_h = max(2, ((int(slot.get("height", 1200)) + 1) // 2) * 2)

    fit = settings.get("fit", "cover")
    zoom = max(0.1, float(settings.get("zoom", 1.0)))
    offset_x = int(settings.get("offsetX", 0))
    offset_y = int(settings.get("offsetY", 0))
    rotation = int(settings.get("rotation", 0))
    flip_h = bool(settings.get("flipH", False))
    if fit == "auto":
        zoom = 1.0
        offset_x = 0
        offset_y = 0
        rotation = 0

    flt = resolve_filters(filters)
    src_w = int((source_resolution or {}).get("width", 0) or 0)
    src_h = int((source_resolution or {}).get("height", 0) or 0)
    edge_px = _edge_crop_pixels(flt["edge"], src_w, src_h) if src_w and src_h else {"top": 0, "bottom": 0, "left": 0, "right": 0}
    keep_scale = flt["cropMode"] == "keep"

    base_crop = {k: max(0, int((crop or {}).get(k, 0) or 0)) for k in ("top", "bottom", "left", "right")}
    effective_crop = dict(base_crop)
    if not keep_scale:
        for side in effective_crop:
            effective_crop[side] += edge_px[side]

    trim_enabled_cfg = bool(settings.get("trimEnabled", True))
    user_trim_start = max(0.0, float(settings.get("trimStart", 0.5)))
    user_trim_end = max(0.0, float(settings.get("trimEnd", 0.5)))

    can_trim = trim_enabled_cfg and (user_trim_start > 0 or user_trim_end > 0)
    trim_enabled = can_trim and (effective_source_duration > (user_trim_start + user_trim_end + 0.1))

    if trim_enabled:
        trim_start_sec = user_trim_start
        trim_end_pts = max(trim_start_sec + 0.05, effective_source_duration - user_trim_end)
        video_trim = f"trim=start={trim_start_sec:.3f}:end={trim_end_pts:.6f},setpts=PTS-STARTPTS"
        audio_trim = f"atrim=start={trim_start_sec:.3f}:end={trim_end_pts:.6f},asetpts=PTS-STARTPTS"
        main_expected_dur = max(0.05, (trim_end_pts - trim_start_sec) / speed)
    else:
        trim_enabled = False
        trim_start_sec = 0.0
        trim_end_pts = effective_source_duration
        video_trim = ""
        audio_trim = ""
        main_expected_dur = max(0.0, effective_source_duration / speed) if effective_source_duration > 0 else 0.0

    corner_radius = max(0, min(int(settings.get("cornerRadius", 0)), min(slot_w, slot_h) // 2))
    border_width = max(0, min(int(settings.get("borderWidth", 0)), min(slot_w, slot_h) // 2))
    has_template = bool(template_path and Path(template_path).is_file())

    def _append_container_metadata(cmd_list: list[str]) -> None:
        if strip_metadata:
            cmd_list.extend([
                "-map_metadata", "-1", "-map_chapters", "-1",
                "-fflags", "+bitexact", "-flags:v", "+bitexact", "-flags:a", "+bitexact",
                "-metadata:s:v:0", "encoder=", "-metadata:s:v:0", "handler_name=", "-metadata:s:v:0", "language=",
                "-metadata:s:a:0", "encoder=", "-metadata:s:a:0", "handler_name=", "-metadata:s:a:0", "language=",
            ])

    pre_scale_chain = []
    if video_trim:
        pre_scale_chain.extend(video_trim.split(","))
    pre_scale_chain.append("setpts=PTS-STARTPTS")
    if abs(speed - 1.0) > 1e-3:
        pre_scale_chain.append(f"setpts=PTS/{speed:.4f}")
    pre_scale_chain.append(f"fps={output_fps_text}")

    c_top = (effective_crop["top"] // 2) * 2
    c_bottom = (effective_crop["bottom"] // 2) * 2
    c_left = (effective_crop["left"] // 2) * 2
    c_right = (effective_crop["right"] // 2) * 2
    if c_top > 0 or c_bottom > 0 or c_left > 0 or c_right > 0:
        pre_scale_chain.append(
            f"crop=w=trunc((in_w-{c_left + c_right})/2)*2:h=trunc((in_h-{c_top + c_bottom})/2)*2:x={c_left}:y={c_top}"
        )

    if rotation == 90:
        pre_scale_chain.append("transpose=1")
    elif rotation == 180:
        pre_scale_chain.append("transpose=2,transpose=2")
    elif rotation == 270:
        pre_scale_chain.append("transpose=2")

    if flip_h:
        pre_scale_chain.append("hflip")

    post_scale_chain = []
    if fit == "stretch":
        target_w = max(2, int((slot_w * zoom) // 2) * 2)
        target_h = max(2, int((slot_h * zoom) // 2) * 2)
        post_scale_chain.append(f"scale={target_w}:{target_h}")
    elif fit == "contain":
        post_scale_chain.append(
            f"scale=w='trunc(min({slot_w}\\,iw*min({slot_w}/iw\\,{slot_h}/ih))*{zoom}/2)*2':h='trunc(min({slot_h}\\,ih*min({slot_w}/iw\\,{slot_h}/ih))*{zoom}/2)*2'"
        )
    else:
        post_scale_chain.append(
            f"scale=w='trunc(max({slot_w}\\,iw*max({slot_w}/iw\\,{slot_h}/ih))*{zoom}/2)*2':h='trunc(max({slot_h}\\,ih*max({slot_w}/iw\\,{slot_h}/ih))*{zoom}/2)*2'"
        )

    post_scale_chain.extend(build_filter_chain(flt, grain_strength=grain_strength))

    if keep_scale and any(edge_px.values()) and src_w and src_h:
        eff_w = max(20, src_w - base_crop["left"] - base_crop["right"])
        eff_h = max(20, src_h - base_crop["top"] - base_crop["bottom"])
        frac = {
            "top": max(0.0, edge_px["top"] - base_crop["top"]) / eff_h,
            "bottom": max(0.0, edge_px["bottom"] - base_crop["bottom"]) / eff_h,
            "left": max(0.0, edge_px["left"] - base_crop["left"]) / eff_w,
            "right": max(0.0, edge_px["right"] - base_crop["right"]) / eff_w,
        }
        frac = _rotate_sides(frac, rotation)
        if flip_h:
            frac["left"], frac["right"] = frac["right"], frac["left"]
        boxes = []
        if frac["top"] > 0:
            boxes.append(f"drawbox=x=0:y=0:w=iw:h=ih*{frac['top']:.5f}:color=black@0:t=fill:replace=1")
        if frac["bottom"] > 0:
            boxes.append(f"drawbox=x=0:y=ih-ih*{frac['bottom']:.5f}:w=iw:h=ih*{frac['bottom']:.5f}:color=black@0:t=fill:replace=1")
        if frac["left"] > 0:
            boxes.append(f"drawbox=x=0:y=0:w=iw*{frac['left']:.5f}:h=ih:color=black@0:t=fill:replace=1")
        if frac["right"] > 0:
            boxes.append(f"drawbox=x=iw-iw*{frac['right']:.5f}:y=0:w=iw*{frac['right']:.5f}:h=ih:color=black@0:t=fill:replace=1")
        if boxes:
            post_scale_chain.append("format=yuva420p")
            post_scale_chain.extend(boxes)

    border_color = str(settings.get("borderColor", "#000000"))
    border_digits = border_color.lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", border_digits):
        border_digits = "000000"
    frame_border = fit == "contain"
    if frame_border and border_width > 0:
        post_scale_chain.append(f"drawbox=x=0:y=0:w=iw:h=ih:color=0x{border_digits}:t={border_width}")

    has_keep_alpha = bool(keep_scale and any(edge_px.values()) and src_w and src_h)
    use_blur_bg = str(settings.get("slotBackground", "transparent")) == "blur"
    bg_digits = str(background_color or "#000000").lstrip("#")
    if not re.fullmatch(r"[0-9a-fA-F]{6}", bg_digits):
        bg_digits = "000000"

    # Track FFmpeg input indices cleanly
    next_input_idx = 1
    template_input_idx = None
    if has_template:
        template_input_idx = next_input_idx
        next_input_idx += 1

    overlay_first_input = next_input_idx
    next_input_idx += len(overlay_items)

    bg_music_input_idx = None
    if bg_music_path:
        bg_music_input_idx = next_input_idx
        next_input_idx += 1

    intro_input_idx = None
    if resolved_intro:
        intro_input_idx = next_input_idx
        next_input_idx += 1

    outro_input_idx = None
    if resolved_outro:
        outro_input_idx = next_input_idx
        next_input_idx += 1

    slot_direct_crop = (
        not use_blur_bg
        and not frame_border
        and not has_keep_alpha
        and offset_x == 0
        and offset_y == 0
        and zoom >= 1.0
    )

    # Fast path: full-frame opaque direct video (no template, no blur bg, no alpha/corners/border, fills full canvas)
    # Skips synthetic color generators, yuva420p conversion, and two full-frame software overlay passes.
    direct_fullframe_fast_path = (
        slot_direct_crop
        and not has_template
        and corner_radius == 0
        and border_width == 0
        and slot_x == 0
        and slot_y == 0
        and slot_w == t_width
        and slot_h == t_height
    )

    if direct_fullframe_fast_path:
        full_chain = pre_scale_chain + post_scale_chain + [f"crop={slot_w}:{slot_h}", "format=yuv420p"]
        filter_complex = f"[0:v]{','.join(full_chain)}"
    else:
        if slot_direct_crop:
            direct_slot_chain = ",".join(pre_scale_chain + post_scale_chain + [f"crop={slot_w}:{slot_h}"])
            if corner_radius > 0:
                rmask_setup = (
                    f"color=c=white:s={slot_w}x{slot_h}:r=1:d=1,trim=end_frame=1,format=gray,"
                    f"geq=lum='255*({_rounded_rect_mask(0, corner_radius)})'[v_rmask];"
                )
                filter_complex = (
                    f"[0:v]{direct_slot_chain},format=yuva420p[v_raw_a];{rmask_setup}"
                    f"[v_raw_a][v_rmask]alphamerge=eof_action=repeat[v_slot];"
                )
            else:
                filter_complex = f"[0:v]{direct_slot_chain},format=yuv420p[v_slot];"
        else:
            post_scale_chain.append("format=yuva420p")

            if use_blur_bg:
                blur_sigma = min(24.0, max(2.0, min(slot_w, slot_h) / 10.0))
                slot_canvas_setup = (
                    f"[0:v]{','.join(pre_scale_chain)},split=2[v_fg_in][v_bg_in];"
                    f"[v_bg_in]scale=w='trunc(max({slot_w}\\,iw*max({slot_w}/iw\\,{slot_h}/ih))/2)*2':"
                    f"h='trunc(max({slot_h}\\,ih*max({slot_w}/iw\\,{slot_h}/ih))/2)*2',"
                    f"crop={slot_w}:{slot_h},gblur=sigma={blur_sigma:.1f},eq=brightness=-0.12,format=yuva420p[slot_canvas];"
                )
                fg_input_label = "v_fg_in"
                video_filter_chain = ",".join(post_scale_chain)
            else:
                slot_canvas_setup = f"color=c=black@0.0:s={slot_w}x{slot_h}:r={output_fps_text}[slot_canvas];"
                fg_input_label = "0:v"
                video_filter_chain = ",".join(pre_scale_chain + post_scale_chain)

            if frame_border:
                filter_complex = f"{slot_canvas_setup}[{fg_input_label}]{video_filter_chain}[v_pre];"
                if corner_radius > 0:
                    alpha = f"alpha(X,Y)*({_rounded_rect_mask(0, corner_radius)})"
                    filter_complex += f"[v_pre]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='{alpha}'[v_processed];"
                else:
                    filter_complex += "[v_pre]format=rgba[v_processed];"
                filter_complex += (
                    f"[slot_canvas][v_processed]overlay=x='(W-w)/2+({offset_x})':y='(H-h)/2+({offset_y})':shortest=1:format=auto[v_slot];"
                )
            else:
                slot_overlay = (
                    f"{slot_canvas_setup}[{fg_input_label}]{video_filter_chain}[v_processed];"
                    f"[slot_canvas][v_processed]overlay=x='(W-w)/2+({offset_x})':y='(H-h)/2+({offset_y})':shortest=1:format=auto"
                )
                if corner_radius > 0:
                    rmask_setup = (
                        f"color=c=white:s={slot_w}x{slot_h}:r=1:d=1,trim=end_frame=1,format=gray,"
                        f"geq=lum='255*({_rounded_rect_mask(0, corner_radius)})'[v_rmask];"
                    )
                    slot_is_opaque = not has_keep_alpha and use_blur_bg
                    if slot_is_opaque:
                        filter_complex = (
                            f"{slot_overlay}[v_raw];{rmask_setup}"
                            f"[v_raw]format=yuva420p[v_raw_a];"
                            f"[v_raw_a][v_rmask]alphamerge=eof_action=repeat[v_slot];"
                        )
                    else:
                        filter_complex = (
                            f"{slot_overlay}[v_raw];{rmask_setup}"
                            f"[v_raw]format=yuva420p,split=2[v_raw_c][v_raw_a];"
                            f"[v_raw_a]alphaextract[v_orig_a];"
                            f"[v_orig_a][v_rmask]lut2=c0='x*y/255':eof_action=repeat[v_comb_a];"
                            f"[v_raw_c][v_comb_a]alphamerge=eof_action=repeat[v_slot];"
                        )
                else:
                    filter_complex = f"{slot_overlay}[v_slot];"

        slot_label = "v_slot"
        if border_width > 0 and not frame_border:
            red, green, blue = (int(border_digits[i:i + 2], 16) for i in (0, 2, 4))
            inner_radius = max(0, corner_radius - border_width)
            border_alpha = (
                f"if(gt(({_rounded_rect_mask(0, corner_radius)})-"
                f"({_rounded_rect_mask(border_width, inner_radius)})\\,0)\\,255\\,0)"
            )
            # Precompute the static border overlay ONCE (1 frame) and repeat across all video frames
            filter_complex += (
                f"color=c=black:s={slot_w}x{slot_h}:r=1:d=1,trim=end_frame=1,format=rgba,"
                f"geq=r={red}:g={green}:b={blue}:a='{border_alpha}',format=yuva420p[v_border];"
                f"[v_slot][v_border]overlay=0:0:eof_action=repeat:format=auto[v_slot_border];"
            )
            slot_label = "v_slot_border"

        if has_template:
            # Scale & convert the static template image ONCE to yuv420p, then loop the buffer
            filter_complex += (
                f"[{template_input_idx}:v]scale={t_width}:{t_height},format=yuv420p,loop=-1:size=1:start=0,fps={output_fps_text},setpts=PTS-STARTPTS[v_bg];"
                f"[v_bg][{slot_label}]overlay={slot_x}:{slot_y}:shortest=1:format=yuv420"
            )
        else:
            filter_complex += (
                f"color=c=0x{bg_digits}:s={t_width}x{t_height}:r={output_fps_text},format=yuv420p[v_bg];"
                f"[v_bg][{slot_label}]overlay={slot_x}:{slot_y}:shortest=1:format=yuv420"
            )

    if overlay_items:
        previous_label = "v_comp"
        filter_complex += f"[{previous_label}]"
        for index, item in enumerate(overlay_items):
            width = max(2, int(round(float(item.get("width", 200)))))
            opacity = _num(item.get("opacity"), 1.0, 0.0, 1.0)
            next_label = "outv" if index == len(overlay_items) - 1 else f"v_ovl_{index}"
            # Scale & apply opacity to static overlay image ONCE and repeat via eof_action=repeat
            filter_complex += (
                f";[{overlay_first_input + index}:v]format=rgba,scale={width}:-1,"
                f"colorchannelmixer=aa={opacity:.3f},format=yuva420p[ovl_{index}]"
                f";[{previous_label}][ovl_{index}]overlay=x={int(round(float(item.get('x', 0))))}"
                f":y={int(round(float(item.get('y', 0))))}:eof_action=repeat:format=yuv420[{next_label}]"
            )
            previous_label = next_label
    else:
        filter_complex += "[outv]"

    # Attach captions and text watermark in canvas coordinates before quality downscaling
    filter_complex, video_output_label = _attach_caption_filters(
        filter_complex,
        "outv",
        settings,
        slot,
        source_resolution,
        effective_crop if any(effective_crop.values()) else None,
        effective_source_duration,
        trim_enabled,
        trim_start_sec,
        speed,
        trim_end_pts,
    )

    filter_complex, video_output_label = _attach_watermark_filter(
        filter_complex,
        video_output_label,
        settings.get("watermark"),
    )

    final_w, final_h = compute_quality_dimensions(t_width, t_height, export_quality)
    if (final_w, final_h) != (t_width, t_height):
        filter_complex += f";[{video_output_label}]scale={final_w}:{final_h}:flags=lanczos[outv_quality]"
        video_output_label = "outv_quality"

    # Build main audio graph (including pink noise + optional background music)
    audio_chain: list[str] = []
    has_pink_noise = bool(audio_cfg.get("pinkNoise", False))
    main_aud_label: Optional[str] = None
    force_filtered_audio = bool(bg_music_path or has_concat)

    if has_audio and not audio_cfg["mute"]:
        audio_chain = build_audio_chain(audio_cfg, speed, audio_trim)
        if has_pink_noise:
            main_filters = f"{','.join(audio_chain)}," if audio_chain else ""
            filter_complex += (
                f";[0:a:0]{main_filters}aformat=channel_layouts=stereo:sample_rates=48000[main_aud_pre]"
                f";anoisesrc=c=pink:r=48000:a=0.002,aformat=channel_layouts=stereo:sample_rates=48000[pink_noise]"
                f";[main_aud_pre][pink_noise]amix=inputs=2:duration=first:normalize=0[main_aud_raw]"
            )
            main_aud_label = "main_aud_raw"
        elif audio_chain or force_filtered_audio:
            prefix_chain = f"{','.join(audio_chain)}," if audio_chain else ""
            filter_complex += f";[0:a:0]{prefix_chain}aformat=channel_layouts=stereo:sample_rates=48000[main_aud_raw]"
            main_aud_label = "main_aud_raw"

    if bg_music_path and bg_music_input_idx is not None:
        bg_vol = _num((bg_music or {}).get("volume"), 18.0, 0.0, 100.0) / 100.0
        fade_out = _num((bg_music or {}).get("fadeOutSeconds"), 1.5, 0.0, 10.0)
        bg_filters = [
            "aformat=channel_layouts=stereo:sample_rates=48000",
            f"volume={bg_vol:.3f}",
        ]
        if main_expected_dur > 0.15:
            bg_filters.append(f"atrim=0:{main_expected_dur:.3f}")
            bg_filters.append("asetpts=PTS-STARTPTS")
            if fade_out > 0.05 and main_expected_dur > fade_out + 0.15:
                fade_start = max(0.0, main_expected_dur - fade_out)
                bg_filters.append(f"afade=t=out:st={fade_start:.3f}:d={fade_out:.3f}")
        filter_complex += f";[{bg_music_input_idx}:a:0]{','.join(bg_filters)}[bg_aud]"

        if main_aud_label:
            filter_complex += (
                f";[{main_aud_label}][bg_aud]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[main_aud_mixed]"
            )
            main_aud_label = "main_aud_mixed"
        else:
            main_aud_label = "bg_aud"

    audio_output_label: Optional[str] = None
    if not has_concat:
        if main_aud_label:
            filter_complex += f";[{main_aud_label}]apad[outa]"
            audio_output_label = "outa"
    else:
        # Normalize main video + audio streams and concatenate optional intro / outro clips
        filter_complex += (
            f";[{video_output_label}]setsar=1,fps={output_fps_text},format=yuv420p,setpts=PTS-STARTPTS[main_v_seg]"
        )
        if main_aud_label:
            if main_expected_dur > 0.1:
                filter_complex += (
                    f";[{main_aud_label}]aformat=sample_rates=48000:channel_layouts=stereo,"
                    f"apad,atrim=0:{main_expected_dur:.3f},asetpts=PTS-STARTPTS[main_a_seg]"
                )
            else:
                filter_complex += (
                    f";[{main_aud_label}]aformat=sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[main_a_seg]"
                )
        else:
            silent_dur = max(0.1, main_expected_dur or 1.0)
            filter_complex += (
                f";anullsrc=r=48000:cl=stereo,atrim=0:{silent_dur:.3f},asetpts=PTS-STARTPTS[main_a_seg]"
            )

        concat_segments: list[tuple[str, str]] = []

        def _append_bumper(tag: str, clip_path: str, input_idx: int) -> None:
            nonlocal filter_complex
            b_info = probe_media(clip_path, ffmpeg_exe)
            b_details = probe_video_details(clip_path, ffmpeg_exe)
            b_dur = max(0.1, float(b_details.get("duration") or 1.0))
            filter_complex += (
                f";[{input_idx}:v:0]scale={final_w}:{final_h}:force_original_aspect_ratio=decrease:flags=lanczos,"
                f"pad={final_w}:{final_h}:(ow-iw)/2:(oh-ih)/2:color=0x{bg_digits},"
                f"setsar=1,fps={output_fps_text},format=yuv420p,setpts=PTS-STARTPTS[{tag}_v]"
            )
            if b_info.has_audio:
                filter_complex += (
                    f";[{input_idx}:a:0]aformat=sample_rates=48000:channel_layouts=stereo,"
                    f"apad,atrim=0:{b_dur:.3f},asetpts=PTS-STARTPTS[{tag}_a]"
                )
            else:
                filter_complex += (
                    f";anullsrc=r=48000:cl=stereo,atrim=0:{b_dur:.3f},asetpts=PTS-STARTPTS[{tag}_a]"
                )
            concat_segments.append((f"{tag}_v", f"{tag}_a"))

        if resolved_intro and intro_input_idx is not None:
            _append_bumper("intro", resolved_intro, intro_input_idx)
        concat_segments.append(("main_v_seg", "main_a_seg"))
        if resolved_outro and outro_input_idx is not None:
            _append_bumper("outro", resolved_outro, outro_input_idx)

        concat_inputs = "".join(f"[{v}][{a}]" for v, a in concat_segments)
        filter_complex += f";{concat_inputs}concat=n={len(concat_segments)}:v=1:a=1[outv_concat][outa_concat]"
        video_output_label = "outv_concat"
        audio_output_label = "outa_concat"

    cmd = [ffmpeg_exe, "-y", "-i", video_path]

    if has_template:
        cmd.extend(["-i", template_path])

    for item in overlay_items:
        cmd.extend(["-i", str(item["path"])])

    if bg_music_path:
        if (bg_music or {}).get("loop", True):
            cmd.extend(["-stream_loop", "-1", "-i", bg_music_path])
        else:
            cmd.extend(["-i", bg_music_path])

    if resolved_intro:
        cmd.extend(["-i", resolved_intro])

    if resolved_outro:
        cmd.extend(["-i", resolved_outro])

    cmd.extend([
        "-filter_complex", filter_complex,
        "-map", f"[{video_output_label}]",
    ])

    if audio_output_label:
        cmd.extend(["-map", f"[{audio_output_label}]"])
    elif audio_cfg["mute"]:
        cmd.append("-an")
    else:
        cmd.extend(["-map", "0:a:0?"])

    _append_container_metadata(cmd)

    quality_profile = resolve_quality_profile(export_quality)
    use_cpu_encoder = force_cpu or min(final_w, final_h) < 160
    _, encoder_flags = get_best_video_encoder(force_cpu=use_cpu_encoder, quality=export_quality)
    cmd.extend(encoder_flags)
    cmd.extend([
        "-g", "60",
        "-r", output_fps_text,
        "-fps_mode", "cfr",
        "-c:a", "aac",
        "-b:a", quality_profile["audio_bitrate"],
        "-movflags", "+faststart",
    ])
    if not has_concat:
        cmd.append("-shortest")
    cmd.append(output_path)

    return cmd


def _inject_progress_flags(cmd: list[str]) -> list[str]:
    if not cmd or "-progress" in cmd:
        return list(cmd)
    return [cmd[0], "-progress", "pipe:1", "-nostats", *cmd[1:]]


def _run_ffmpeg_streaming(
    cmd: list[str],
    expected_duration: float = 0.0,
    progress_callback: Optional[Callable[[int], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> tuple[bool, Optional[str], bool]:
    """
    Runs FFmpeg with live `-progress pipe:1` parsing and optional cancellation.
    Returns: (success, error_message, was_cancelled)
    """
    run_cmd = _inject_progress_flags(cmd)
    stderr_lines: list[str] = []

    proc = subprocess.Popen(
        run_cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="replace",
        bufsize=1,
    )

    def _drain_stderr():
        assert proc.stderr is not None
        for line in proc.stderr:
            stderr_lines.append(line.rstrip())

    stderr_thread = threading.Thread(target=_drain_stderr, daemon=True)
    stderr_thread.start()

    last_pct = 0
    last_emit = 0.0
    was_cancelled = False

    try:
        assert proc.stdout is not None
        for raw_line in proc.stdout:
            if cancel_check and cancel_check():
                was_cancelled = True
                proc.terminate()
                break

            line = raw_line.strip()
            if not line or "=" not in line:
                continue
            key, val = line.split("=", 1)

            if expected_duration > 0 and progress_callback and key in ("out_time_us", "out_time_ms"):
                try:
                    micro = int(val)
                    if micro >= 0:
                        out_sec = micro / 1_000_000.0
                        pct = max(1, min(99, int(round((out_sec / expected_duration) * 100))))
                        now = time.monotonic()
                        if pct >= last_pct + 3 or (pct > last_pct and now - last_emit >= 0.4):
                            last_pct = pct
                            last_emit = now
                            progress_callback(pct)
                except ValueError:
                    pass
            elif key == "progress" and val == "end" and progress_callback and last_pct < 99:
                last_pct = 99
                progress_callback(99)

        if was_cancelled:
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait(timeout=5)
            return False, "Cancelado pelo usuário.", True

        returncode = proc.wait()
    finally:
        stderr_thread.join(timeout=3)
        if proc.stdout:
            proc.stdout.close()
        if proc.stderr:
            proc.stderr.close()

    if returncode == 0:
        return True, None, False

    details = [line for line in stderr_lines if line.strip()][-3:]
    return False, " | ".join(details) or f"FFmpeg saiu com código {returncode}", False


def execute_ffmpeg_render(
    cmd: list[str],
    expected_duration: float = 0.0,
    progress_callback: Optional[Callable[[int], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
    export_quality: str = "original",
) -> tuple[bool, Optional[str]]:
    """
    Executes FFmpeg with real progress reporting and optional cancellation.
    If GPU encoding fails, automatically falls back to CPU (libx264).
    """
    try:
        ok, err, cancelled = _run_ffmpeg_streaming(cmd, expected_duration, progress_callback, cancel_check)
        if ok or cancelled:
            return ok, err

        if "h264_nvenc" in cmd or "h264_qsv" in cmd:
            logger.warning("Codificação via GPU falhou. Executando fallback automático para CPU (libx264)...")
            cpu_cmd = _convert_cmd_to_cpu(cmd, quality=export_quality)
            if progress_callback:
                progress_callback(1)
            ok_cpu, err_cpu, _ = _run_ffmpeg_streaming(cpu_cmd, expected_duration, progress_callback, cancel_check)
            if ok_cpu:
                logger.info("Renderização concluída com sucesso via fallback CPU (libx264).")
            return ok_cpu, err_cpu

        return False, err
    except Exception as e:
        return False, str(e)
