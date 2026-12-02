# language: Python, file: backend/app/api/captions.py
import asyncio
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from pydantic import BaseModel, Field

from ..config import UPLOAD_DIR
from ..services.whisper_service import (
    get_whisper_status,
    parse_srt_text,
    transcribe_video_to_cues,
)

router = APIRouter(prefix="/api/captions", tags=["Captions"])


class ParseSrtRequest(BaseModel):
    content: str


class TranscribeRequest(BaseModel):
    serverFilename: Optional[str] = None
    localPath: Optional[str] = None
    modelSize: str = "base"
    language: Optional[str] = "pt"
    maxWordsPerCue: int = Field(default=5, ge=1, le=14)


@router.get("/status")
async def caption_ai_status():
    return get_whisper_status()


@router.post("/parse-srt")
async def parse_srt_payload(req: ParseSrtRequest):
    cues = parse_srt_text(req.content)
    return {"cues": cues, "count": len(cues)}


@router.post("/transcribe")
async def transcribe_existing_video(req: TranscribeRequest):
    target: Optional[Path] = None
    if req.localPath:
        candidate = Path(req.localPath).expanduser()
        if candidate.is_file():
            target = candidate
    if target is None and req.serverFilename:
        if req.serverFilename != Path(req.serverFilename).name:
            raise HTTPException(status_code=400, detail="Nome de arquivo inválido.")
        candidate = UPLOAD_DIR / req.serverFilename
        if candidate.is_file():
            target = candidate
    if target is None:
        raise HTTPException(status_code=404, detail="Vídeo não encontrado para transcrição.")

    loop = asyncio.get_running_loop()
    try:
        return await loop.run_in_executor(
            None,
            transcribe_video_to_cues,
            target,
            req.modelSize,
            req.language,
            req.maxWordsPerCue,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Falha ao gerar legendas: {exc}") from exc


@router.post("/transcribe-upload")
async def transcribe_uploaded_video(
    file: UploadFile = File(...),
    modelSize: str = Form("base"),
    language: str = Form("pt"),
    maxWordsPerCue: int = Form(5),
):
    import tempfile

    suffix = Path(file.filename or "video.mp4").suffix.lower() or ".mp4"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp_path = Path(tmp.name)
        while chunk := await file.read(1024 * 1024):
            tmp.write(chunk)
    try:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(
            None,
            transcribe_video_to_cues,
            tmp_path,
            modelSize,
            language,
            maxWordsPerCue,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Falha ao gerar legendas: {exc}") from exc
    finally:
        tmp_path.unlink(missing_ok=True)
