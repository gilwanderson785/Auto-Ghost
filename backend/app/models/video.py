# language: Python, file: backend/app/models/video.py
from pydantic import BaseModel, Field
from typing import Optional, Literal, List


class ManualCrop(BaseModel):
    top: int = 0
    bottom: int = 0
    left: int = 0
    right: int = 0


class CaptionCue(BaseModel):
    text: str
    start: float = 0.0
    end: float = 60.0


class OverlayImage(BaseModel):
    """Imagem por cima do vídeo. x/y/width em pixels do template; `filename` está em TEMPLATE_DIR."""
    id: str = ""
    filename: str
    x: float = 0.0
    y: float = 0.0
    width: float = Field(default=200.0, gt=0.0)
    opacity: float = Field(default=1.0, ge=0.0, le=1.0)


class WatermarkConfig(BaseModel):
    """Marca d'água de texto (@perfil) fixa ou em movimento suave."""
    enabled: bool = False
    text: str = ""
    fontFamily: str = "Arial"
    fontSize: int = Field(default=34, ge=12, le=160)
    color: str = "#ffffff"
    opacity: float = Field(default=0.65, ge=0.05, le=1.0)
    background: bool = False
    position: Literal[
        "top-left",
        "top-right",
        "bottom-left",
        "bottom-right",
        "center",
        "moving",
    ] = "bottom-right"
    margin: int = Field(default=28, ge=0, le=240)


class VideoSettings(BaseModel):
    fit: Literal["auto", "cover", "contain", "stretch", "smart"] = "cover"
    zoom: float = 1.0
    offsetX: float = 0.0
    offsetY: float = 0.0
    rotation: float = 0.0
    flipH: bool = False
    cornerRadius: int = 0
    borderWidth: int = 0
    borderColor: str = "#000000"
    captions: List[CaptionCue] = Field(default_factory=list)
    captionFontFamily: str = "Arial"
    captionFontSize: int = 48
    captionBold: bool = True
    captionColor: str = "#ffffff"
    captionPosition: Literal["top", "center", "bottom", "custom"] = "bottom"
    captionX: Optional[float] = None
    captionY: Optional[float] = None
    captionBackground: bool = True
    watermark: WatermarkConfig = Field(default_factory=WatermarkConfig)
    slotBackground: Literal["transparent", "blur", "cover"] = "transparent"
    speed: float = Field(default=1.0, ge=0.25, le=4.0)
    overlays: List[OverlayImage] = Field(default_factory=list)
    trimEnabled: bool = True
    trimStart: float = Field(default=0.5, ge=0.0)
    trimEnd: float = Field(default=0.5, ge=0.0)


class BorderDetectionSettings(BaseModel):
    enabled: bool = True
    detectBlack: bool = True
    detectWhite: bool = True
    sensitivity: float = 0.85
    manualCrop: ManualCrop = Field(default_factory=ManualCrop)


class VideoItem(BaseModel):
    id: str
    filename: str
    originalName: str
    size: int
    duration: float = 0.0
    width: int = 0
    height: int = 0
    thumbnail: Optional[str] = None
    localPath: Optional[str] = None
    status: Literal["waiting", "analyzing", "ready", "processing", "done", "error"] = "waiting"
    progress: float = 0.0
    errorMessage: Optional[str] = None
    detectedCrop: Optional[ManualCrop] = None
    outputFilename: Optional[str] = None
    outputPath: Optional[str] = None
    downloadUrl: Optional[str] = None
