# language: Python, file: backend/app/config.py
from pathlib import Path
import os

BASE_DIR = Path(__file__).resolve().parent.parent
UPLOAD_DIR = BASE_DIR / "uploads"
OUTPUT_DIR = BASE_DIR / "outputs"
TEMPLATE_DIR = BASE_DIR / "templates"
PROJECTS_DIR = BASE_DIR / "projects_data"
JOBS_DIR = BASE_DIR / "jobs_data"
ASSETS_DIR = BASE_DIR / "assets"
PRESETS_DIR = BASE_DIR / "presets_data"

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
TEMPLATE_DIR.mkdir(parents=True, exist_ok=True)
PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
JOBS_DIR.mkdir(parents=True, exist_ok=True)
ASSETS_DIR.mkdir(parents=True, exist_ok=True)
PRESETS_DIR.mkdir(parents=True, exist_ok=True)

MAX_VIDEOS = 100
DEFAULT_CONCURRENT_WORKERS = 3
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(2 * 1024 * 1024 * 1024)))
MAX_GLOBAL_WORKERS = max(1, min(8, int(os.getenv("MAX_GLOBAL_WORKERS", "4"))))
