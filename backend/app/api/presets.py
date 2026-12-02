# language: Python, file: backend/app/api/presets.py
import json
import re
import time
import uuid
from typing import Dict, Any, List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..config import PRESETS_DIR

router = APIRouter(prefix="/api/presets", tags=["Presets"])


BUILTIN_PRESETS: List[Dict[str, Any]] = [
    {
        "id": "builtin-reels-anticopy",
        "name": "Reels 1080p • Anti-Copy Completo",
        "description": "Sem template 9:16 Full HD, metadados limpos, corte -0.5s/-0.5s, velocidade 1.04x, ruído rosa, pitch +0.3st e variação anti-fingerprint sutil.",
        "builtin": True,
        "createdAt": 0,
        "config": {
            "editorMode": "direct",
            "directConfig": {
                "resolutionMode": "9:16",
                "width": 1080,
                "height": 1920,
                "backgroundColor": "#000000",
                "fillFrame": True,
            },
            "exportQuality": "1080p",
            "stripMetadata": True,
            "globalSettings": {
                "fit": "cover",
                "speed": 1.04,
                "flipH": False,
                "trimEnabled": True,
                "trimStart": 0.5,
                "trimEnd": 0.5,
            },
            "audio": {
                "pinkNoise": True,
                "pitchShift": 0.3,
                "normalize": True,
            },
            "antiFingerprint": {
                "enabled": True,
                "speedJitter": 0.03,
                "brightnessJitter": 3.0,
                "contrastJitter": 4.0,
                "saturationJitter": 4.0,
                "zoomJitter": 0.03,
                "grainStrength": 4,
                "seed": 0,
            },
            "exportNaming": {
                "mode": "prefix",
                "prefix": "reels",
                "startNumber": 1,
                "padDigits": 3,
            },
        },
    },
    {
        "id": "builtin-tiktok-fast-720",
        "name": "TikTok 720p • Rápido + Espelhado",
        "description": "Sem template original 720p ultrarrápido, espelhamento horizontal (H-Flip), metadados apagados e renomeação sequencial.",
        "builtin": True,
        "createdAt": 0,
        "config": {
            "editorMode": "direct",
            "directConfig": {
                "resolutionMode": "original",
                "width": 1080,
                "height": 1920,
                "backgroundColor": "#000000",
                "fillFrame": True,
            },
            "exportQuality": "720p",
            "stripMetadata": True,
            "globalSettings": {
                "fit": "cover",
                "speed": 1.05,
                "flipH": True,
                "trimEnabled": True,
                "trimStart": 0.4,
                "trimEnd": 0.4,
            },
            "audio": {
                "pinkNoise": True,
                "pitchShift": 0.0,
                "normalize": False,
            },
            "antiFingerprint": {
                "enabled": True,
                "speedJitter": 0.02,
                "brightnessJitter": 2.0,
                "contrastJitter": 3.0,
                "saturationJitter": 3.0,
                "zoomJitter": 0.02,
                "grainStrength": 3,
                "seed": 0,
            },
            "exportNaming": {
                "mode": "sequential",
                "prefix": "video",
                "startNumber": 1,
                "padDigits": 3,
            },
        },
    },
    {
        "id": "builtin-clean-original",
        "name": "Original Limpo • Sem Alteração",
        "description": "Modo sem template mantendo resolução original, sem filtros nem variação, apenas limpando metadados e nomes com #hashtags.",
        "builtin": True,
        "createdAt": 0,
        "config": {
            "editorMode": "direct",
            "directConfig": {
                "resolutionMode": "original",
                "width": 1080,
                "height": 1920,
                "backgroundColor": "#000000",
                "fillFrame": True,
            },
            "exportQuality": "original",
            "stripMetadata": True,
            "globalSettings": {
                "fit": "cover",
                "speed": 1.0,
                "flipH": False,
                "trimEnabled": False,
                "trimStart": 0.0,
                "trimEnd": 0.0,
            },
            "audio": {
                "pinkNoise": False,
                "pitchShift": 0.0,
                "normalize": False,
            },
            "antiFingerprint": {
                "enabled": False,
            },
            "exportNaming": {
                "mode": "clean",
                "prefix": "video",
                "startNumber": 1,
                "padDigits": 3,
            },
        },
    },
]


class PresetSaveRequest(BaseModel):
    id: Optional[str] = None
    name: str = Field(..., min_length=1, max_length=100)
    description: str = Field(default="", max_length=300)
    config: Dict[str, Any] = Field(default_factory=dict)


def _safe_preset_id(preset_id: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", preset_id):
        raise HTTPException(status_code=400, detail="Identificador de receita inválido.")
    return preset_id


@router.get("")
async def list_presets():
    """Lists built-in recipes plus user-saved recipes from PRESETS_DIR."""
    custom: List[Dict[str, Any]] = []
    for path in sorted(PRESETS_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("id") and data.get("name"):
                data["builtin"] = False
                custom.append(data)
        except (OSError, json.JSONDecodeError):
            continue
    return {"presets": custom + BUILTIN_PRESETS}


@router.post("")
async def save_preset(req: PresetSaveRequest):
    """Saves or updates a user recipe on disk."""
    preset_id = _safe_preset_id(req.id) if req.id and not req.id.startswith("builtin-") else f"recipe-{uuid.uuid4().hex[:8]}"
    payload = {
        "id": preset_id,
        "name": req.name.strip(),
        "description": req.description.strip(),
        "builtin": False,
        "createdAt": int(time.time() * 1000),
        "config": req.config,
    }
    target = PRESETS_DIR / f"{preset_id}.json"
    target.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return {"status": "saved", "preset": payload}


@router.delete("/{preset_id}")
async def delete_preset(preset_id: str):
    if preset_id.startswith("builtin-"):
        raise HTTPException(status_code=400, detail="Receitas prontas de fábrica não podem ser apagadas.")
    target = PRESETS_DIR / f"{_safe_preset_id(preset_id)}.json"
    if not target.is_file():
        raise HTTPException(status_code=404, detail="Receita não encontrada.")
    target.unlink(missing_ok=True)
    return {"deleted": True, "id": preset_id}
