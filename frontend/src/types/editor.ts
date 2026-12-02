// language: TypeScript, file: frontend/src/types/editor.ts

export type VideoFitMode = 'auto' | 'cover' | 'contain' | 'stretch' | 'smart';
export type EditorMode = 'template' | 'direct';
export type DirectResolutionMode = 'original' | '9:16' | '16:9' | '1:1' | '4:5' | 'custom';
export type VideoQuality = 'original' | '1080p' | '720p' | '480p' | '360p' | '240p' | '144p';
export type WatermarkPosition =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'center'
  | 'moving';
export type ExportNamingMode = 'clean' | 'sequential' | 'prefix';

export interface DirectCanvasConfig {
  resolutionMode: DirectResolutionMode;
  width: number;
  height: number;
  backgroundColor: string;
  fillFrame: boolean;
}

export interface Resolution {
  width: number;
  height: number;
}

export interface VideoSlot {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ManualCrop {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export type SlotBackgroundMode = 'transparent' | 'blur' | 'cover';
export type CaptionPosition = 'top' | 'center' | 'bottom' | 'custom';

export interface CaptionCue {
  text: string;
  start: number;
  end: number;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  fontFamily: string;
  fontSize: number;
  color: string;
  opacity: number;
  background: boolean;
  position: WatermarkPosition;
  margin: number;
}

export interface AntiFingerprintConfig {
  enabled: boolean;
  speedJitter: number;
  brightnessJitter: number;
  contrastJitter: number;
  saturationJitter: number;
  zoomJitter: number;
  grainStrength: number;
  seed: number;
}

export interface ExportNamingConfig {
  mode: ExportNamingMode;
  prefix: string;
  startNumber: number;
  padDigits: number;
}

export interface BackgroundMusicConfig {
  enabled: boolean;
  filename: string | null;
  originalName: string | null;
  localPath: string | null;
  previewUrl: string | null;
  duration: number;
  volume: number;
  loop: boolean;
  fadeOutSeconds: number;
}

export interface IntroOutroConfig {
  introFilename: string | null;
  introOriginalName: string | null;
  introLocalPath: string | null;
  introDuration: number;
  outroFilename: string | null;
  outroOriginalName: string | null;
  outroLocalPath: string | null;
  outroDuration: number;
}

export interface ProjectRecipe {
  id: string;
  name: string;
  description: string;
  builtin?: boolean;
  createdAt?: number;
  config: Record<string, unknown>;
}

/** Imagem (logo, selo, adesivo) colocada por cima do vídeo. Coordenadas em pixels do template. */
export interface OverlayImage {
  id: string;
  name: string;
  /** data URL da imagem (persiste no projeto salvo e é reenviada ao renderizador). */
  url: string;
  x: number;
  y: number;
  width: number;
  /** largura / altura da imagem original */
  aspect: number;
  /** 0..1 */
  opacity: number;
}

export interface AudioSettings {
  /** Id do perfil/gênero em AUDIO_PRESETS, ou 'custom' quando as bandas foram ajustadas à mão. */
  preset: string;
  /** Ganho em dB das 10 bandas do equalizador (AUDIO_BANDS_HZ), -12..12. */
  bands: number[];
  /** Volume final em %, 0..200. */
  volume: number;
  /** Melhora a qualidade: corta ruído grave, comprime a dinâmica e limita picos. */
  enhance: boolean;
  /** Reduz chiado de fundo. */
  denoise: boolean;
  /** Normaliza o volume (-16 LUFS), bom para todos os vídeos ficarem no mesmo nível. */
  normalize: boolean;
  /** Camuflagem Anti-Detecção: injeta 0.2% de ruído rosa (-54 dB) para quebrar o fingerprint da Meta. */
  pinkNoise: boolean;
  /** Micro-Pitch Shift em semitões (-0.3 a +0.3) para quebrar o Content ID de músicas. */
  pitchShift: number;
  mute: boolean;
}

export interface VideoSettings {
  fit: VideoFitMode;
  zoom: number;
  offsetX: number;
  offsetY: number;
  rotation: number;
  /** Espelha o vídeo horizontalmente (H-Flip). */
  flipH: boolean;
  cornerRadius: number;
  borderWidth: number;
  borderColor: string;
  captions: CaptionCue[];
  captionFontFamily: string;
  captionFontSize: number;
  captionBold: boolean;
  captionColor: string;
  captionPosition: CaptionPosition;
  captionX?: number;
  captionY?: number;
  captionBackground: boolean;
  watermark: WatermarkConfig;
  slotBackground: SlotBackgroundMode;
  /** Velocidade de reprodução: 0.25..4 (1 = normal). Afeta imagem, áudio e legendas. */
  speed: number;
  overlays: OverlayImage[];
  /** Corte no início e fim (Trim). */
  trimEnabled: boolean;
  /** Segundos cortados da frente (início). Recomendação padrão: 0.5s. */
  trimStart: number;
  /** Segundos cortados de trás (fim). Recomendação padrão: 0.5s. */
  trimEnd: number;
}

export interface BorderDetectionSettings {
  enabled: boolean;
  detectBlack: boolean;
  detectWhite: boolean;
  sensitivity: number;
  manualCrop: ManualCrop;
}

export type CropMode = 'fill' | 'keep';

export interface EdgeCrop {
  top: number;    // % (0-40) removido do topo
  bottom: number; // % (0-40)
  left: number;   // % (0-40)
  right: number;  // % (0-40)
}

export interface VideoFilters {
  brightness: number;  // -100..100
  contrast: number;    // -100..100
  saturation: number;  // -100..100
  temperature: number; // -100 (frio) .. 100 (quente)
  grayscale: number;   // 0..100 (preto e branco)
  sepia: number;       // 0..100
  vignette: number;    // 0..100
  sharpness: number;   // 0..100
  blur: number;        // 0..100
  edgeCrop: EdgeCrop;
  cropMode: CropMode;  // 'fill' = corta e ajusta ao quadro | 'keep' = só corta, mantém escala
}

export type VideoStatus = 'waiting' | 'analyzing' | 'ready' | 'processing' | 'done' | 'error';

export interface VideoItem {
  id: string;
  file?: File;
  filename: string;
  serverFilename?: string;
  /** Caminho absoluto local no Windows quando importado direto de pasta (zero upload). */
  localPath?: string;
  originalName: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  blobUrl: string;
  thumbnail?: string;
  status: VideoStatus;
  progress: number;
  errorMessage?: string;
  detectedCrop?: ManualCrop;
  needsTranscode?: boolean;
  transcodedPreview?: boolean;
  originalCodec?: string;
  enabledForRender?: boolean;
  outputBlobUrl?: string;
  outputFilename?: string;
  outputPath?: string;
  outputCoverUrl?: string;
  outputCoverFilename?: string;
}

export interface TemplateData {
  id: string;
  file?: File;
  filename: string;
  url: string;
  width: number;
  height: number;
}

export interface CoverData {
  file?: File;
  filename: string;
  url: string;
}

export interface AlignmentGuide {
  type: 'horizontal' | 'vertical';
  position: number; // in template coordinate system
  label: string;
}
