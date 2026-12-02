// language: TypeScript, file: frontend/src/store/storeHelpers.ts
import type {
  AntiFingerprintConfig,
  AudioSettings,
  BackgroundMusicConfig,
  BorderDetectionSettings,
  CoverData,
  DirectCanvasConfig,
  DirectResolutionMode,
  EditorMode,
  ExportNamingConfig,
  IntroOutroConfig,
  ManualCrop,
  TemplateData,
  VideoFilters,
  VideoItem,
  VideoQuality,
  VideoSettings,
  VideoSlot,
  VideoStatus,
  WatermarkConfig,
} from '../types/editor';
import { mergeFilters, normalizeFilters } from '../utils/filters';
import { mergeAudio, normalizeAudio } from '../utils/audio';

export const ZERO_CROP: ManualCrop = Object.freeze({ top: 0, bottom: 0, left: 0, right: 0 });
export type SidebarTab = 'videos' | 'template' | 'config' | 'filtros' | 'audio' | 'project';

export const MAX_HISTORY_STEPS = 60;
export const HISTORY_COALESCE_MS = 500;
export const AUTOSAVE_STORAGE_KEY = 'auto_ghost_autosave_v1';
const LEGACY_AUTOSAVE_STORAGE_KEY = 'mass_video_editor_autosave_v1';

export const DIRECT_RESOLUTION_PRESETS: Record<
  Exclude<DirectResolutionMode, 'original' | 'custom'>,
  { width: number; height: number; label: string; sub: string }
> = {
  '9:16': { width: 1080, height: 1920, label: '9:16 Vertical', sub: 'Reels / TikTok / Shorts' },
  '16:9': { width: 1920, height: 1080, label: '16:9 Horizontal', sub: 'YouTube / Widescreen' },
  '1:1': { width: 1080, height: 1080, label: '1:1 Quadrado', sub: 'Feed Quadrado' },
  '4:5': { width: 1080, height: 1350, label: '4:5 Retrato', sub: 'Feed Instagram' },
};

export const DEFAULT_DIRECT_CONFIG: DirectCanvasConfig = {
  resolutionMode: 'original',
  width: 1080,
  height: 1920,
  backgroundColor: '#000000',
  fillFrame: true,
};

export interface VideoQualityOption {
  id: VideoQuality;
  label: string;
  tag: string;
  shortSide: number | null;
}

export const VIDEO_QUALITY_OPTIONS: VideoQualityOption[] = [
  { id: 'original', label: 'Original', tag: 'Nativa', shortSide: null },
  { id: '1080p', label: '1080p', tag: 'Full HD', shortSide: 1080 },
  { id: '720p', label: '720p', tag: 'HD', shortSide: 720 },
  { id: '480p', label: '480p', tag: 'SD', shortSide: 480 },
  { id: '360p', label: '360p', tag: 'Média', shortSide: 360 },
  { id: '240p', label: '240p', tag: 'Baixa', shortSide: 240 },
  { id: '144p', label: '144p', tag: 'Ultra leve', shortSide: 144 },
];

export const DEFAULT_SLOT: VideoSlot = {
  x: 90,
  y: 280,
  width: 900,
  height: 1260,
};

export const DEFAULT_WATERMARK: WatermarkConfig = {
  enabled: false,
  text: '',
  fontFamily: 'Arial',
  fontSize: 34,
  color: '#ffffff',
  opacity: 0.65,
  background: false,
  position: 'bottom-right',
  margin: 28,
};

export const DEFAULT_ANTI_FINGERPRINT: AntiFingerprintConfig = {
  enabled: false,
  speedJitter: 0.03,
  brightnessJitter: 3,
  contrastJitter: 4,
  saturationJitter: 4,
  zoomJitter: 0.03,
  grainStrength: 4,
  seed: 0,
};

export const DEFAULT_EXPORT_NAMING: ExportNamingConfig = {
  mode: 'clean',
  prefix: 'video',
  startNumber: 1,
  padDigits: 3,
};

export const DEFAULT_BG_MUSIC: BackgroundMusicConfig = {
  enabled: false,
  filename: null,
  originalName: null,
  localPath: null,
  previewUrl: null,
  duration: 0,
  volume: 18,
  loop: true,
  fadeOutSeconds: 1.5,
};

export const DEFAULT_INTRO_OUTRO: IntroOutroConfig = {
  introFilename: null,
  introOriginalName: null,
  introLocalPath: null,
  introDuration: 0,
  outroFilename: null,
  outroOriginalName: null,
  outroLocalPath: null,
  outroDuration: 0,
};

export const DEFAULT_SETTINGS: VideoSettings = {
  fit: 'cover',
  zoom: 1.0,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
  flipH: false,
  cornerRadius: 0,
  borderWidth: 0,
  borderColor: '#000000',
  captions: [],
  captionFontFamily: 'Arial',
  captionFontSize: 48,
  captionBold: true,
  captionColor: '#ffffff',
  captionPosition: 'bottom',
  captionBackground: true,
  watermark: { ...DEFAULT_WATERMARK },
  slotBackground: 'transparent',
  speed: 1,
  overlays: [],
  trimEnabled: true,
  trimStart: 0.5,
  trimEnd: 0.5,
};

export const DEFAULT_BORDER_DETECTION: BorderDetectionSettings = {
  enabled: true,
  detectBlack: true,
  detectWhite: true,
  sensitivity: 0.85,
  manualCrop: { top: 0, bottom: 0, left: 0, right: 0 },
};

export interface EditorHistorySnapshot {
  projectName: string;
  editorMode: EditorMode;
  directConfig: DirectCanvasConfig;
  exportQuality: VideoQuality;
  template: TemplateData | null;
  cover: CoverData | null;
  videoSlot: VideoSlot;
  isSlotCreated: boolean;
  videos: VideoItem[];
  selectedVideoId: string | null;
  stripMetadata: boolean;
  filters: VideoFilters;
  audio: AudioSettings;
  globalSettings: VideoSettings;
  globalBorderDetection: BorderDetectionSettings;
  antiFingerprint: AntiFingerprintConfig;
  exportNaming: ExportNamingConfig;
  outputDirectory: string;
  bgMusic: BackgroundMusicConfig;
  introOutro: IntroOutroConfig;
  individualSettings: Record<string, Partial<VideoSettings>>;
  individualBorderDetections: Record<string, Partial<BorderDetectionSettings>>;
  individualFilters: Record<string, Partial<VideoFilters>>;
  individualAudio: Record<string, Partial<AudioSettings>>;
}

export function sanitizeCleanStem(rawName: string, fallback = 'video'): string {
  const withoutExt = (rawName || fallback).replace(/\.[^.]+$/, '');
  const noTags = withoutExt.replace(/#[A-Za-z0-9_\u00C0-\u024F]+/g, ' ');
  const safe = noTags
    .replace(/[^A-Za-z0-9_\-\u00C0-\u024F]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 72)
    .replace(/^[_-]+|[_-]+$/g, '');
  return safe || fallback;
}

export function previewExportFilename(
  originalName: string,
  index: number,
  naming: ExportNamingConfig
): string {
  const seq = String(Math.max(0, Math.round(naming.startNumber || 0)) + index).padStart(
    Math.max(1, Math.min(6, Math.round(naming.padDigits || 3))),
    '0'
  );
  if (naming.mode === 'sequential') return `video_${seq}.mp4`;
  if (naming.mode === 'prefix') {
    const prefix = sanitizeCleanStem(naming.prefix || 'video', 'video');
    return `${prefix}_${seq}.mp4`;
  }
  return `${sanitizeCleanStem(originalName, `video_${seq}`)}.mp4`;
}

export function computeQualityDimensions(
  width: number,
  height: number,
  quality: VideoQuality
): { width: number; height: number } {
  const safeW = Math.max(2, Math.floor((width + 1) / 2) * 2);
  const safeH = Math.max(2, Math.floor((height + 1) / 2) * 2);
  const opt = VIDEO_QUALITY_OPTIONS.find((q) => q.id === quality);
  if (!opt || !opt.shortSide) return { width: safeW, height: safeH };

  const currentShort = Math.min(safeW, safeH);
  if (currentShort === opt.shortSide) return { width: safeW, height: safeH };

  const scale = opt.shortSide / currentShort;
  return {
    width: Math.max(2, Math.round((safeW * scale) / 2) * 2),
    height: Math.max(2, Math.round((safeH * scale) / 2) * 2),
  };
}

export function resetDoneVideos(videos: VideoItem[]): VideoItem[] {
  return videos.map((video) =>
    video.status === 'done'
      ? {
          ...video,
          status: 'ready' as VideoStatus,
          progress: 0,
          outputBlobUrl: undefined,
          outputFilename: undefined,
          outputPath: undefined,
          outputCoverUrl: undefined,
          outputCoverFilename: undefined,
        }
      : video
  );
}

export function resolveCanvasResolution(state: {
  editorMode: EditorMode;
  template: TemplateData | null;
  directConfig: DirectCanvasConfig;
  videos: VideoItem[];
  selectedVideoId: string | null;
}): { width: number; height: number } {
  if (state.editorMode === 'direct') {
    if (state.directConfig.resolutionMode === 'original') {
      const refVideo =
        state.videos.find((v) => v.id === state.selectedVideoId) || state.videos[0];
      if (refVideo && refVideo.width > 0 && refVideo.height > 0) {
        return { width: refVideo.width, height: refVideo.height };
      }
    }
    return {
      width: Math.max(120, Math.min(3840, Math.round(state.directConfig.width || 1080))),
      height: Math.max(120, Math.min(3840, Math.round(state.directConfig.height || 1920))),
    };
  }
  return {
    width: state.template?.width || 1080,
    height: state.template?.height || 1920,
  };
}

export function stripKeys<T extends object>(map: Record<string, T>, keys: string[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, value] of Object.entries(map)) {
    const copy = { ...value } as Record<string, unknown>;
    for (const key of keys) delete copy[key];
    if (Object.keys(copy).length > 0) out[id] = copy as T;
  }
  return out;
}

export function effectiveFilters(
  global: VideoFilters,
  individual: Record<string, Partial<VideoFilters>>,
  videoId: string | null | undefined
): VideoFilters {
  const override = videoId ? individual[videoId] : undefined;
  return override ? mergeFilters(global, override) : global;
}

export function effectiveAudio(
  global: AudioSettings,
  individual: Record<string, Partial<AudioSettings>>,
  videoId: string | null | undefined
): AudioSettings {
  const override = videoId ? individual[videoId] : undefined;
  return override ? mergeAudio(global, override) : global;
}

export function effectiveSettings(
  global: VideoSettings,
  individual: Record<string, Partial<VideoSettings>>,
  videoId: string | null | undefined
): VideoSettings {
  const override = videoId ? individual[videoId] : undefined;
  if (!override) return global;
  return {
    ...global,
    ...override,
    watermark: override.watermark ? { ...global.watermark, ...override.watermark } : global.watermark,
  };
}

export function clonePlain<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (typeof File !== 'undefined' && value instanceof File) return value;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return value;
  if (Array.isArray(value)) return value.map((item) => clonePlain(item)) as unknown as T;
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    copy[k] = clonePlain(v);
  }
  return copy as T;
}

export function captureHistorySnapshot(state: EditorHistorySnapshot): EditorHistorySnapshot {
  return clonePlain({
    projectName: state.projectName,
    editorMode: state.editorMode,
    directConfig: state.directConfig,
    exportQuality: state.exportQuality,
    template: state.template,
    cover: state.cover,
    videoSlot: state.videoSlot,
    isSlotCreated: state.isSlotCreated,
    videos: state.videos,
    selectedVideoId: state.selectedVideoId,
    stripMetadata: state.stripMetadata,
    filters: state.filters,
    audio: state.audio,
    globalSettings: state.globalSettings,
    globalBorderDetection: state.globalBorderDetection,
    antiFingerprint: state.antiFingerprint,
    exportNaming: state.exportNaming,
    outputDirectory: state.outputDirectory,
    bgMusic: state.bgMusic,
    introOutro: state.introOutro,
    individualSettings: state.individualSettings,
    individualBorderDetections: state.individualBorderDetections,
    individualFilters: state.individualFilters,
    individualAudio: state.individualAudio,
  });
}

export function mergeLiveVideoMedia(restoredVideos: VideoItem[], liveVideos: VideoItem[]): VideoItem[] {
  const liveById = new Map(liveVideos.map((v) => [v.id, v]));
  return restoredVideos.map((v) => {
    const live = liveById.get(v.id);
    if (!live) return v;
    if (live.transcodedPreview && !v.transcodedPreview) {
      return {
        ...v,
        blobUrl: live.blobUrl,
        thumbnail: live.thumbnail || v.thumbnail,
        width: live.width || v.width,
        height: live.height || v.height,
        duration: live.duration || v.duration,
        serverFilename: live.serverFilename || v.serverFilename,
        transcodedPreview: true,
        needsTranscode: false,
        originalCodec: live.originalCodec,
        status: live.status === 'analyzing' ? 'ready' : live.status,
        errorMessage: undefined,
      };
    }
    if (live.serverFilename && !v.serverFilename) {
      return { ...v, serverFilename: live.serverFilename };
    }
    return v;
  });
}

export interface AutoSavedProjectState {
  projectName: string;
  editorMode: EditorMode;
  directConfig: DirectCanvasConfig;
  exportQuality: VideoQuality;
  stripMetadata: boolean;
  videoSlot: VideoSlot;
  isSlotCreated: boolean;
  globalSettings: VideoSettings;
  globalBorderDetection: BorderDetectionSettings;
  filters: VideoFilters;
  audio: AudioSettings;
  antiFingerprint: AntiFingerprintConfig;
  exportNaming: ExportNamingConfig;
  outputDirectory: string;
  bgMusic: BackgroundMusicConfig;
  introOutro: IntroOutroConfig;
  template: TemplateData | null;
  cover: CoverData | null;
}

const VALID_QUALITIES: VideoQuality[] = ['original', '1080p', '720p', '480p', '360p', '240p', '144p'];

export function normalizeVideoSettings(raw: unknown): VideoSettings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<VideoSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...src,
    watermark: {
      ...DEFAULT_WATERMARK,
      ...(src.watermark && typeof src.watermark === 'object' ? src.watermark : {}),
    },
  };
}

/** Loads persisted settings from localStorage so an accidental F5 does not lose work. */
export function loadAutoSavedState(): Partial<AutoSavedProjectState> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw =
      window.localStorage.getItem(AUTOSAVE_STORAGE_KEY) ||
      window.localStorage.getItem(LEGACY_AUTOSAVE_STORAGE_KEY);
    if (!raw) return {};
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return {};

    const template: TemplateData | null =
      data.template && typeof data.template.url === 'string' && data.template.url.startsWith('data:image/')
        ? {
            id: String(data.template.id || 'autosaved-tpl'),
            filename: String(data.template.filename || 'template.png'),
            url: data.template.url,
            width: Number(data.template.width) || 1080,
            height: Number(data.template.height) || 1920,
          }
        : null;

    const cover: CoverData | null =
      data.cover && typeof data.cover.url === 'string' && data.cover.url.startsWith('data:image/')
        ? {
            filename: String(data.cover.filename || 'capa.jpg'),
            url: data.cover.url,
          }
        : null;

    return {
      projectName: typeof data.projectName === 'string' ? data.projectName : 'Projeto 01',
      editorMode: data.editorMode === 'direct' ? 'direct' : 'template',
      directConfig: { ...DEFAULT_DIRECT_CONFIG, ...(data.directConfig || {}) },
      exportQuality: VALID_QUALITIES.includes(data.exportQuality) ? data.exportQuality : 'original',
      stripMetadata: data.stripMetadata !== undefined ? Boolean(data.stripMetadata) : true,
      videoSlot: data.videoSlot ? { ...DEFAULT_SLOT, ...data.videoSlot } : DEFAULT_SLOT,
      isSlotCreated: Boolean(data.isSlotCreated),
      globalSettings: normalizeVideoSettings(data.globalSettings),
      globalBorderDetection: {
        ...DEFAULT_BORDER_DETECTION,
        ...(data.globalBorderDetection || {}),
        manualCrop: {
          ...DEFAULT_BORDER_DETECTION.manualCrop,
          ...(data.globalBorderDetection?.manualCrop || {}),
        },
      },
      filters: normalizeFilters(data.filters),
      audio: normalizeAudio(data.audio),
      antiFingerprint: { ...DEFAULT_ANTI_FINGERPRINT, ...(data.antiFingerprint || {}) },
      exportNaming: { ...DEFAULT_EXPORT_NAMING, ...(data.exportNaming || {}) },
      outputDirectory: typeof data.outputDirectory === 'string' ? data.outputDirectory : '',
      bgMusic: { ...DEFAULT_BG_MUSIC, ...(data.bgMusic || {}) },
      introOutro: { ...DEFAULT_INTRO_OUTRO, ...(data.introOutro || {}) },
      template,
      cover,
    };
  } catch {
    return {};
  }
}

export function saveAutoSavedState(state: AutoSavedProjectState): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const serializableTemplate =
    state.template && state.template.url.startsWith('data:image/') && state.template.url.length < 1_500_000
      ? {
          id: state.template.id,
          filename: state.template.filename,
          url: state.template.url,
          width: state.template.width,
          height: state.template.height,
        }
      : null;

  const serializableCover =
    state.cover && state.cover.url.startsWith('data:image/') && state.cover.url.length < 1_000_000
      ? { filename: state.cover.filename, url: state.cover.url }
      : null;

  const payload = {
    projectName: state.projectName,
    editorMode: state.editorMode,
    directConfig: state.directConfig,
    exportQuality: state.exportQuality,
    stripMetadata: state.stripMetadata,
    videoSlot: state.videoSlot,
    isSlotCreated: state.isSlotCreated,
    globalSettings: state.globalSettings,
    globalBorderDetection: state.globalBorderDetection,
    filters: state.filters,
    audio: state.audio,
    antiFingerprint: state.antiFingerprint,
    exportNaming: state.exportNaming,
    outputDirectory: state.outputDirectory,
    bgMusic: state.bgMusic,
    introOutro: state.introOutro,
    template: serializableTemplate,
    cover: serializableCover,
  };

  try {
    window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    try {
      const compact = {
        ...payload,
        template: null,
        cover: null,
        globalSettings: { ...payload.globalSettings, overlays: [] },
      };
      window.localStorage.setItem(AUTOSAVE_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore storage unavailable
    }
  }
}

export function clearAutoSavedState(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_AUTOSAVE_STORAGE_KEY);
  } catch {
    // ignore
  }
}
