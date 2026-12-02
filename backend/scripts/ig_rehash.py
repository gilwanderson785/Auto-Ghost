# language: Python 3.11+, file: ig_rehash.py, target: Windows/Linux (requires ffmpeg in PATH)
import argparse
import datetime
import pathlib
import random
import subprocess
import sys
import uuid


def build_ffmpeg_cmd(input_path: pathlib.Path, output_path: pathlib.Path) -> list[str]:
    # Parâmetros randômicos dentro da faixa invisível a olho nu, mas destrutivos para DCT/TMK
    speed = round(random.uniform(1.02, 1.045), 4)          # +2% a +4.5% velocidade temporal
    pitch_shift = round(random.uniform(0.982, 1.018), 4)   # Deslocamento de frequência FFT
    crop_factor = round(random.uniform(0.955, 0.975), 4)   # Corta 2.5% a 4.5% das bordas
    angle_deg = random.choice([-1, 1]) * round(random.uniform(0.4, 0.9), 2)

    contrast = round(random.uniform(1.01, 1.03), 3)
    brightness = round(random.uniform(-0.012, 0.012), 4)
    saturation = round(random.uniform(1.01, 1.04), 3)
    gamma = round(random.uniform(0.97, 1.03), 3)
    noise_level = random.randint(2, 4)
    gop_size = random.randint(48, 72)
    crf = random.randint(19, 21)

    # Offset de corte levemente fora do centro para deslocar a grade 8x8/16x16 da DCT
    offset_x = round(random.uniform(0.35, 0.65), 2)
    offset_y = round(random.uniform(0.35, 0.65), 2)

    vf_chain = (
        f"setpts=PTS/{speed},"
        f"crop=iw*{crop_factor}:ih*{crop_factor}:(iw-ow)*{offset_x}:(ih-oh)*{offset_y},"
        f"rotate={angle_deg}*PI/180:bilinear=1:fillcolor=black,"
        f"scale=1080:1920:flags=lanczos,"
        f"eq=contrast={contrast}:brightness={brightness}:saturation={saturation}:gamma={gamma},"
        f"noise=alls={noise_level}:allf=t+u,"
        f"unsharp=3:3:0.3:3:3:0.0,"
        f"fps=30"
    )

    # Ajuste de áudio: compensa o pitch shift + acompanha o speed do vídeo + limpa extremos do espectro
    atempo_val = round(speed / pitch_shift, 4)
    af_chain = (
        f"asetrate=44100*{pitch_shift},"
        f"aresample=44100,"
        f"atempo={atempo_val},"
        f"highpass=f=30,"
        f"lowpass=f=15800,"
        f"equalizer=f=1000:width_type=h:width=200:g=0.8"
    )

    # Timestamp e metadados simulando exportação nativa de iOS
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    creation_id = str(uuid.uuid4()).upper()

    return [
        "ffmpeg", "-y", "-hide_banner", "-loglevel", "error",
        "-ss", "0.2",
        "-i", str(input_path),
        "-map_metadata", "-1",
        "-map_chapters", "-1",
        "-vf", vf_chain,
        "-af", af_chain,
        "-c:v", "libx264",
        "-preset", "medium",
        "-profile:v", "high",
        "-level", "4.1",
        "-pix_fmt", "yuv420p",
        "-crf", str(crf),
        "-g", str(gop_size),
        "-c:a", "aac",
        "-b:a", "160k",
        "-movflags", "+faststart",
        "-metadata", f"creation_time={now_iso}",
        "-metadata", "com.apple.quicktime.make=Apple",
        "-metadata", "com.apple.quicktime.model=iPhone 15 Pro",
        "-metadata", "com.apple.quicktime.software=17.5.1",
        "-metadata", f"comment={creation_id}",
        str(output_path),
    ]


def process_directory(in_dir: pathlib.Path, out_dir: pathlib.Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    videos = [p for p in in_dir.iterdir() if p.suffix.lower() in {".mp4", ".mov", ".mkv"}]
    if not videos:
        print(f"[!] Nenhum vídeo encontrado em {in_dir}")
        return

    for idx, vid in enumerate(videos, 1):
        out_name = f"IMG_{random.randint(1000, 9999)}.MP4"
        out_path = out_dir / out_name
        print(f"[{idx}/{len(videos)}] Processando {vid.name} -> {out_name}")
        cmd = build_ffmpeg_cmd(vid, out_path)
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            print(f"    [ERRO] {res.stderr.strip()}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Pipeline de Evasão TMK/PDQ/FFT Meta/Instagram")
    parser.add_argument("input_dir", type=pathlib.Path, help="Diretório com os vídeos originais")
    parser.add_argument("output_dir", type=pathlib.Path, help="Diretório de saída para os vídeos camuflados")
    args = parser.parse_args()
    process_directory(args.input_dir, args.output_dir)
