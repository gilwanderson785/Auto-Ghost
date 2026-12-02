# language: Python, file: backend/app/models/project.py
from pydantic import BaseModel, Field
from typing import Optional, Dict, List, Literal
from .video import VideoSettings, BorderDetectionSettings, VideoItem


class Resolution(BaseModel):
    width: int = 1080
    height: int = 1920


class VideoSlot(BaseModel):
    x: int = 100
    y: int = 320
    width: int = 880
    height: int = 1200


class TemplateMeta(BaseModel):
    id: Optional[str] = None
    filename: Optional[str] = None
    url: Optional[str] = None
    width: int = 1080
    height: int = 1920


class CoverMeta(BaseModel):
    filename: str


class ProjectMeta(BaseModel):
    name: str = "Projeto 01"
    resolution: Resolution = Field(default_factory=Resolution)


class EdgeCrop(BaseModel):
    top: float = Field(default=0.0, ge=0.0, le=40.0)
    bottom: float = Field(default=0.0, ge=0.0, le=40.0)
    left: float = Field(default=0.0, ge=0.0, le=40.0)
    right: float = Field(default=0.0, ge=0.0, le=40.0)


class FilterSettings(BaseModel):
    """Visual filters applied to every video (same math as frontend/src/utils/filters.ts)."""
    brightness: float = Field(default=0.0, ge=-100.0, le=100.0)
    contrast: float = Field(default=0.0, ge=-100.0, le=100.0)
    saturation: float = Field(default=0.0, ge=-100.0, le=100.0)
    temperature: float = Field(default=0.0, ge=-100.0, le=100.0)
    grayscale: float = Field(default=0.0, ge=0.0, le=100.0)
    sepia: float = Field(default=0.0, ge=0.0, le=100.0)
    vignette: float = Field(default=0.0, ge=0.0, le=100.0)
    sharpness: float = Field(default=0.0, ge=0.0, le=100.0)
    blur: float = Field(default=0.0, ge=0.0, le=100.0)
    edgeCrop: EdgeCrop = Field(default_factory=EdgeCrop)
    cropMode: str = "fill"


class AudioSettings(BaseModel):
    """Audio processing applied to a video (same bands as frontend/src/utils/audio.ts)."""
    preset: str = "flat"
    bands: List[float] = Field(default_factory=lambda: [0.0] * 10)
    volume: float = Field(default=100.0, ge=0.0, le=200.0)
    enhance: bool = False
    denoise: bool = False
    normalize: bool = False
    pinkNoise: bool = False
    pitchShift: float = Field(default=0.0, ge=-2.0, le=2.0)
    mute: bool = False


class AntiFingerprintConfig(BaseModel):
    """Controlled per-video micro-variations so each exported clip has a unique visual/temporal signature."""
    enabled: bool = False
    speedJitter: float = Field(default=0.03, ge=0.0, le=0.15)
    brightnessJitter: float = Field(default=3.0, ge=0.0, le=20.0)
    contrastJitter: float = Field(default=4.0, ge=0.0, le=20.0)
    saturationJitter: float = Field(default=4.0, ge=0.0, le=20.0)
    zoomJitter: float = Field(default=0.03, ge=0.0, le=0.10)
    grainStrength: int = Field(default=4, ge=0, le=20)
    seed: int = 0


class ExportNamingConfig(BaseModel):
    """Batch output file naming pattern."""
    mode: Literal["clean", "sequential", "prefix"] = "clean"
    prefix: str = "video"
    startNumber: int = Field(default=1, ge=0, le=999999)
    padDigits: int = Field(default=3, ge=1, le=6)


class BackgroundMusicConfig(BaseModel):
    """Optional background music mixed into every rendered video."""
    enabled: bool = False
    filename: Optional[str] = None
    originalName: Optional[str] = None
    localPath: Optional[str] = None
    volume: float = Field(default=18.0, ge=0.0, le=100.0)
    loop: bool = True
    fadeOutSeconds: float = Field(default=1.5, ge=0.0, le=10.0)


class IntroOutroConfig(BaseModel):
    """Optional intro and/or outro clips concatenated before/after each rendered video."""
    introFilename: Optional[str] = None
    introOriginalName: Optional[str] = None
    introLocalPath: Optional[str] = None
    outroFilename: Optional[str] = None
    outroOriginalName: Optional[str] = None
    outroLocalPath: Optional[str] = None


class ProjectConfig(BaseModel):
    id: Optional[str] = None
    project: ProjectMeta = Field(default_factory=ProjectMeta)
    editorMode: Literal["template", "direct"] = "template"
    useOriginalResolution: bool = False
    backgroundColor: str = "#000000"
    fillFrame: bool = False
    exportQuality: Literal["original", "1080p", "720p", "480p", "360p", "240p", "144p"] = "original"
    template: Optional[TemplateMeta] = None
    cover: Optional[CoverMeta] = None
    videoSlot: VideoSlot = Field(default_factory=VideoSlot)
    videoSettings: VideoSettings = Field(default_factory=VideoSettings)
    borderDetection: BorderDetectionSettings = Field(default_factory=BorderDetectionSettings)
    individualSettings: Dict[str, Dict] = Field(default_factory=dict)
    videos: List[VideoItem] = Field(default_factory=list)
    stripMetadata: bool = True
    filters: FilterSettings = Field(default_factory=FilterSettings)
    individualFilters: Dict[str, FilterSettings] = Field(default_factory=dict)
    audio: AudioSettings = Field(default_factory=AudioSettings)
    individualAudio: Dict[str, AudioSettings] = Field(default_factory=dict)
    antiFingerprint: AntiFingerprintConfig = Field(default_factory=AntiFingerprintConfig)
    exportNaming: ExportNamingConfig = Field(default_factory=ExportNamingConfig)
    outputDirectory: Optional[str] = None
    bgMusic: BackgroundMusicConfig = Field(default_factory=BackgroundMusicConfig)
    introOutro: IntroOutroConfig = Field(default_factory=IntroOutroConfig)


class RenderJobRequest(BaseModel):
    projectId: Optional[str] = None
    projectConfig: ProjectConfig
    concurrentWorkers: int = Field(default=3, ge=1, le=4)
    forceRebuild: bool = True
