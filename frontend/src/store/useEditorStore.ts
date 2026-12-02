// language: TypeScript, file: frontend/src/store/useEditorStore.ts
import { useMemo } from 'react';
import { create } from 'zustand';
import type {
  AntiFingerprintConfig,
  AudioSettings,
  BackgroundMusicConfig,
  BorderDetectionSettings,
  CoverData,
  DirectCanvasConfig,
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
import { DEFAULT_FILTERS, FILTER_PRESETS, mergeFilters, normalizeFilters } from '../utils/filters';
import { DEFAULT_AUDIO, mergeAudio, normalizeAudio, presetById } from '../utils/audio';
import {
  ZERO_CROP,
  MAX_HISTORY_STEPS,
  HISTORY_COALESCE_MS,
  DIRECT_RESOLUTION_PRESETS,
  DEFAULT_DIRECT_CONFIG,
  VIDEO_QUALITY_OPTIONS,
  DEFAULT_SLOT,
  DEFAULT_SETTINGS,
  DEFAULT_BORDER_DETECTION,
  DEFAULT_WATERMARK,
  DEFAULT_ANTI_FINGERPRINT,
  DEFAULT_EXPORT_NAMING,
  DEFAULT_BG_MUSIC,
  DEFAULT_INTRO_OUTRO,
  computeQualityDimensions,
  previewExportFilename,
  resetDoneVideos,
  resolveCanvasResolution,
  stripKeys,
  effectiveFilters,
  effectiveAudio,
  effectiveSettings,
  captureHistorySnapshot,
  mergeLiveVideoMedia,
  normalizeVideoSettings,
  loadAutoSavedState,
  saveAutoSavedState,
  clearAutoSavedState,
} from './storeHelpers';
import type { SidebarTab, VideoQualityOption, EditorHistorySnapshot } from './storeHelpers';

export {
  ZERO_CROP,
  DIRECT_RESOLUTION_PRESETS,
  DEFAULT_DIRECT_CONFIG,
  VIDEO_QUALITY_OPTIONS,
  DEFAULT_WATERMARK,
  DEFAULT_ANTI_FINGERPRINT,
  DEFAULT_EXPORT_NAMING,
  DEFAULT_BG_MUSIC,
  DEFAULT_INTRO_OUTRO,
  computeQualityDimensions,
  previewExportFilename,
  resolveCanvasResolution,
  effectiveFilters,
  effectiveAudio,
  effectiveSettings,
};
export type { SidebarTab, VideoQualityOption, EditorHistorySnapshot };

interface EditorStoreState {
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
  editScope: 'global' | 'individual';
  stripMetadata: boolean;
  filters: VideoFilters;
  audio: AudioSettings;

  globalSettings: VideoSettings;
  globalBorderDetection: BorderDetectionSettings;

  // Item 3 features
  antiFingerprint: AntiFingerprintConfig;
  exportNaming: ExportNamingConfig;
  outputDirectory: string;
  bgMusic: BackgroundMusicConfig;
  introOutro: IntroOutroConfig;

  individualSettings: Record<string, Partial<VideoSettings>>;
  individualBorderDetections: Record<string, Partial<BorderDetectionSettings>>;
  individualFilters: Record<string, Partial<VideoFilters>>;
  individualAudio: Record<string, Partial<AudioSettings>>;

  // Undo / Redo History
  historyPast: EditorHistorySnapshot[];
  historyFuture: EditorHistorySnapshot[];

  // Canvas View Controls
  canvasZoom: number;
  showSafeArea: boolean;
  showGuides: boolean;
  compareOriginal: boolean;
  activeGuides: { horizontal: number | null; vertical: number | null };
  activeSidebarTab: SidebarTab;
  audioPreview: boolean;

  // Player de Vídeo
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isMuted: boolean;
  playerVolume: number;
  seekTarget: number | null;

  // Modals
  isMassPreviewOpen: boolean;
  isRenderModalOpen: boolean;
  isRecipesModalOpen: boolean;

  // Actions
  setProjectName: (name: string) => void;
  setEditorMode: (mode: EditorMode) => void;
  updateDirectConfig: (patch: Partial<DirectCanvasConfig>) => void;
  setExportQuality: (quality: VideoQuality) => void;
  setTemplate: (template: TemplateData | null) => void;
  setCover: (cover: CoverData | null) => void;
  createVideoSlot: (slot?: Partial<VideoSlot>) => void;
  updateVideoSlot: (slot: Partial<VideoSlot>) => void;

  addVideos: (newVideos: VideoItem[]) => void;
  removeVideo: (id: string) => void;
  clearVideos: () => void;
  selectVideo: (id: string | null) => void;
  setEditScope: (scope: 'global' | 'individual') => void;
  toggleVideoForRender: (id: string) => void;
  setAllVideosForRender: (enabled: boolean) => void;

  updateVideoSettings: (settings: Partial<VideoSettings>) => void;
  updateWatermark: (patch: Partial<WatermarkConfig>) => void;
  setVideoCaptionsForId: (videoId: string, captions: VideoSettings['captions']) => void;
  updateBorderSettings: (settings: Partial<BorderDetectionSettings>) => void;
  applyDetectedCrop: (videoId: string, crop: ManualCrop, applyToAll?: boolean) => void;
  setStripMetadata: (strip: boolean) => void;
  setFilters: (patch: Partial<VideoFilters>) => void;
  applyFilterPreset: (presetId: string) => void;
  resetFilters: () => void;
  setAudio: (patch: Partial<AudioSettings>) => void;
  applyAudioPreset: (presetId: string) => void;
  resetAudio: () => void;
  setAudioPreview: (on: boolean) => void;

  // Item 3 actions
  updateAntiFingerprint: (patch: Partial<AntiFingerprintConfig>) => void;
  updateExportNaming: (patch: Partial<ExportNamingConfig>) => void;
  setOutputDirectory: (dir: string) => void;
  updateBgMusic: (patch: Partial<BackgroundMusicConfig>) => void;
  clearBgMusic: () => void;
  updateIntroOutro: (patch: Partial<IntroOutroConfig>) => void;
  buildCurrentRecipeConfig: () => Record<string, unknown>;
  applyRecipeConfig: (config: Record<string, unknown>) => void;

  togglePlay: () => void;
  setIsPlaying: (playing: boolean) => void;
  setCurrentTime: (time: number) => void;
  setDuration: (duration: number) => void;
  seekTo: (time: number) => void;
  clearSeekTarget: () => void;
  toggleMute: () => void;
  setPlayerVolume: (vol: number) => void;
  nextVideo: () => void;
  prevVideo: () => void;

  getActiveSettings: () => VideoSettings;
  getActiveBorderSettings: () => BorderDetectionSettings;
  getActiveEffectiveCrop: () => ManualCrop;

  alignSlot: (alignment: 'center-h' | 'center-v' | 'center-both' | 'fill-w' | 'fill-h') => void;
  setShowSafeArea: (show: boolean) => void;
  setShowGuides: (show: boolean) => void;
  setCompareOriginal: (compare: boolean) => void;
  setActiveGuides: (guides: { horizontal: number | null; vertical: number | null }) => void;
  setCanvasZoom: (zoom: number) => void;
  setActiveSidebarTab: (tab: SidebarTab) => void;

  setMassPreviewOpen: (open: boolean) => void;
  setRenderModalOpen: (open: boolean) => void;
  setRecipesModalOpen: (open: boolean) => void;
  updateVideoStatus: (
    id: string,
    status: VideoStatus,
    progress?: number,
    errorMessage?: string,
    outputBlobUrl?: string,
    outputFilename?: string,
    outputCoverUrl?: string,
    outputCoverFilename?: string,
    outputPath?: string
  ) => void;
  updateVideoServerFilename: (id: string, serverFilename: string) => void;
  updateVideoMedia: (id: string, patch: Partial<VideoItem>) => void;
  resetAllVideosStatus: (status?: VideoStatus) => void;
  resetErrorVideosStatus: () => void;

  exportProjectJson: () => string;
  loadProjectJson: (jsonString: string) => boolean;
  resetProject: () => void;

  undo: () => void;
  redo: () => void;
}

const restored = loadAutoSavedState();

export const useEditorStore = create<EditorStoreState>((set, get) => {
  let lastHistoryKey: string | null = null;
  let lastHistoryAt = 0;

  const historyPatch = (
    state: EditorStoreState,
    actionKey?: string,
    coalesce: boolean = false
  ): Pick<EditorStoreState, 'historyPast' | 'historyFuture'> => {
    const now = Date.now();
    if (
      coalesce &&
      actionKey &&
      actionKey === lastHistoryKey &&
      now - lastHistoryAt < HISTORY_COALESCE_MS
    ) {
      lastHistoryAt = now;
      return {
        historyPast: state.historyPast,
        historyFuture: [],
      };
    }
    lastHistoryKey = coalesce && actionKey ? actionKey : null;
    lastHistoryAt = now;
    const nextPast = [...state.historyPast, captureHistorySnapshot(state)];
    if (nextPast.length > MAX_HISTORY_STEPS) {
      nextPast.splice(0, nextPast.length - MAX_HISTORY_STEPS);
    }
    return {
      historyPast: nextPast,
      historyFuture: [],
    };
  };

  return {
    projectName: restored.projectName ?? 'Projeto 01',
    editorMode: restored.editorMode ?? 'template',
    directConfig: restored.directConfig ?? DEFAULT_DIRECT_CONFIG,
    exportQuality: restored.exportQuality ?? 'original',
    template: restored.template ?? null,
    cover: restored.cover ?? null,
    videoSlot: restored.videoSlot ?? DEFAULT_SLOT,
    isSlotCreated: restored.isSlotCreated ?? false,
    videos: [],
    selectedVideoId: null,
    editScope: 'global',
    stripMetadata: restored.stripMetadata ?? true,
    filters: restored.filters ?? DEFAULT_FILTERS,
    audio: restored.audio ?? DEFAULT_AUDIO,

    globalSettings: restored.globalSettings ?? DEFAULT_SETTINGS,
    globalBorderDetection: restored.globalBorderDetection ?? DEFAULT_BORDER_DETECTION,

    antiFingerprint: restored.antiFingerprint ?? DEFAULT_ANTI_FINGERPRINT,
    exportNaming: restored.exportNaming ?? DEFAULT_EXPORT_NAMING,
    outputDirectory: restored.outputDirectory ?? '',
    bgMusic: restored.bgMusic ?? DEFAULT_BG_MUSIC,
    introOutro: restored.introOutro ?? DEFAULT_INTRO_OUTRO,

    individualSettings: {},
    individualBorderDetections: {},
    individualFilters: {},
    individualAudio: {},

    historyPast: [],
    historyFuture: [],

    canvasZoom: 0.38,
    showSafeArea: false,
    showGuides: true,
    compareOriginal: false,
    activeGuides: { horizontal: null, vertical: null },
    activeSidebarTab: 'videos',
    audioPreview: false,

    isPlaying: true,
    currentTime: 0,
    duration: 0,
    isMuted: false,
    playerVolume: 1.0,
    seekTarget: null,

    isMassPreviewOpen: false,
    isRenderModalOpen: false,
    isRecipesModalOpen: false,

    setProjectName: (name) =>
      set((state) => ({
        ...historyPatch(state, 'setProjectName', true),
        projectName: name,
      })),

    setEditorMode: (mode) => {
      set((state) => {
        if (state.editorMode === mode) return state;
        let nextSlot = state.videoSlot;
        let nextIsSlotCreated = state.isSlotCreated;

        if (mode === 'template' && state.template && !state.isSlotCreated) {
          const slotWidth = Math.round(state.template.width * 0.85);
          const slotHeight = Math.round(state.template.height * 0.65);
          nextSlot = {
            x: Math.round((state.template.width - slotWidth) / 2),
            y: Math.round((state.template.height - slotHeight) / 2),
            width: slotWidth,
            height: slotHeight,
          };
          nextIsSlotCreated = true;
        }

        if (mode === 'direct' && !state.directConfig.fillFrame && !state.isSlotCreated) {
          const { width: cW, height: cH } = resolveCanvasResolution({ ...state, editorMode: 'direct' });
          const w = Math.round(cW * 0.84);
          const h = Math.round(cH * 0.72);
          nextSlot = { x: Math.round((cW - w) / 2), y: Math.round((cH - h) / 2), width: w, height: h };
          nextIsSlotCreated = true;
        }

        return {
          ...historyPatch(state),
          editorMode: mode,
          videoSlot: nextSlot,
          isSlotCreated: nextIsSlotCreated,
          videos: resetDoneVideos(state.videos),
        };
      });
    },

    updateDirectConfig: (patch) => {
      set((state) => {
        const next: DirectCanvasConfig = { ...state.directConfig, ...patch };
        if (patch.resolutionMode && patch.resolutionMode !== 'original' && patch.resolutionMode !== 'custom') {
          const preset = DIRECT_RESOLUTION_PRESETS[patch.resolutionMode];
          next.width = preset.width;
          next.height = preset.height;
        }
        if (patch.width !== undefined) {
          next.width = Math.max(120, Math.min(3840, Math.round(patch.width)));
        }
        if (patch.height !== undefined) {
          next.height = Math.max(120, Math.min(3840, Math.round(patch.height)));
        }

        let nextSlot = state.videoSlot;
        let nextIsSlotCreated = state.isSlotCreated;

        if (patch.fillFrame === false) {
          const { width: cW, height: cH } = resolveCanvasResolution({
            ...state,
            editorMode: 'direct',
            directConfig: next,
          });
          const outOfBounds =
            !state.isSlotCreated ||
            state.videoSlot.x + state.videoSlot.width > cW ||
            state.videoSlot.y + state.videoSlot.height > cH ||
            (state.videoSlot.x === 0 &&
              state.videoSlot.y === 0 &&
              state.videoSlot.width >= cW &&
              state.videoSlot.height >= cH);

          if (outOfBounds) {
            const w = Math.round(cW * 0.84);
            const h = Math.round(cH * 0.72);
            nextSlot = {
              x: Math.round((cW - w) / 2),
              y: Math.round((cH - h) / 2),
              width: w,
              height: h,
            };
          }
          nextIsSlotCreated = true;
        }

        const key = `updateDirectConfig:${Object.keys(patch).sort().join(',')}`;
        return {
          ...historyPatch(state, key, true),
          directConfig: next,
          videoSlot: nextSlot,
          isSlotCreated: nextIsSlotCreated,
          videos: resetDoneVideos(state.videos),
        };
      });
    },

    setCover: (cover) =>
      set((state) => ({
        ...historyPatch(state),
        cover,
        videos: resetDoneVideos(state.videos),
      })),

    setExportQuality: (exportQuality) =>
      set((state) => {
        if (state.exportQuality === exportQuality) return state;
        return {
          ...historyPatch(state),
          exportQuality,
          videos: resetDoneVideos(state.videos),
        };
      }),

    setTemplate: (template) => {
      set((state) => {
        let newSlot = state.videoSlot;
        if (template) {
          const slotWidth = Math.round(template.width * 0.85);
          const slotHeight = Math.round(template.height * 0.65);
          const slotX = Math.round((template.width - slotWidth) / 2);
          const slotY = Math.round((template.height - slotHeight) / 2);
          newSlot = { x: slotX, y: slotY, width: slotWidth, height: slotHeight };
        }
        const hist = historyPatch(state);
        lastHistoryKey = template ? 'templateInit' : null;
        lastHistoryAt = Date.now();
        return {
          ...hist,
          template,
          editorMode: template ? 'template' : state.editorMode,
          videoSlot: state.isSlotCreated ? state.videoSlot : newSlot,
          videos: resetDoneVideos(state.videos),
        };
      });
    },

    createVideoSlot: (slot) => {
      set((state) => {
        const { width: tWidth, height: tHeight } = resolveCanvasResolution(state);
        const defaultX = Math.round(tWidth * 0.08);
        const defaultY = Math.round(tHeight * 0.16);
        const defaultW = Math.round(tWidth * 0.84);
        const defaultH = Math.round(tHeight * 0.68);
        const mergeWithTemplateInit = lastHistoryKey === 'templateInit' && Date.now() - lastHistoryAt < 150;
        return {
          ...(mergeWithTemplateInit ? {} : historyPatch(state)),
          isSlotCreated: true,
          videoSlot: {
            x: defaultX,
            y: defaultY,
            width: defaultW,
            height: defaultH,
            ...slot,
          },
        };
      });
    },

    updateVideoSlot: (slot) => {
      set((state) => ({
        ...historyPatch(state, 'updateVideoSlot', true),
        isSlotCreated: true,
        videoSlot: {
          ...state.videoSlot,
          ...slot,
          width: Math.max(80, slot.width ?? state.videoSlot.width),
          height: Math.max(80, slot.height ?? state.videoSlot.height),
        },
      }));
    },

    addVideos: (newVideos) => {
      if (newVideos.length === 0) return;
      set((state) => {
        const normalized = newVideos.map((v) => ({
          ...v,
          enabledForRender: v.enabledForRender ?? true,
        }));
        const combined = [...state.videos, ...normalized].slice(0, 100);
        const selectedId = state.selectedVideoId || (combined.length > 0 ? combined[0].id : null);
        return {
          ...historyPatch(state),
          videos: combined,
          selectedVideoId: selectedId,
        };
      });
    },

    removeVideo: (id) => {
      set((state) => {
        const filtered = state.videos.filter((v) => v.id !== id);
        const remainingSelected =
          state.selectedVideoId === id
            ? filtered.length > 0
              ? filtered[0].id
              : null
            : state.selectedVideoId;

        const newIndSettings = { ...state.individualSettings };
        delete newIndSettings[id];
        const newIndBorders = { ...state.individualBorderDetections };
        delete newIndBorders[id];
        const newIndFilters = { ...state.individualFilters };
        delete newIndFilters[id];
        const newIndAudio = { ...state.individualAudio };
        delete newIndAudio[id];

        return {
          ...historyPatch(state),
          videos: filtered,
          selectedVideoId: remainingSelected,
          individualSettings: newIndSettings,
          individualBorderDetections: newIndBorders,
          individualFilters: newIndFilters,
          individualAudio: newIndAudio,
        };
      });
    },

    clearVideos: () => {
      set((state) => {
        if (state.videos.length === 0) return state;
        return {
          ...historyPatch(state),
          videos: [],
          selectedVideoId: null,
          individualSettings: {},
          individualBorderDetections: {},
          individualFilters: {},
          individualAudio: {},
        };
      });
    },

    selectVideo: (id) => set({ selectedVideoId: id }),

    setEditScope: (scope) => set({ editScope: scope }),

    toggleVideoForRender: (id) =>
      set((state) => ({
        videos: state.videos.map((v) =>
          v.id === id ? { ...v, enabledForRender: !(v.enabledForRender ?? true) } : v
        ),
      })),

    setAllVideosForRender: (enabled) =>
      set((state) => ({
        videos: state.videos.map((v) => ({ ...v, enabledForRender: enabled })),
      })),

    updateVideoSettings: (newSettings) => {
      set((state) => {
        const { editScope, selectedVideoId, globalSettings, individualSettings } = state;
        const key = `updateVideoSettings:${editScope}:${selectedVideoId || ''}:${Object.keys(newSettings).sort().join(',')}`;
        const hist = historyPatch(state, key, true);
        if (editScope === 'individual' && selectedVideoId) {
          const prevInd = individualSettings[selectedVideoId] || {};
          const mergedInd: Partial<VideoSettings> = {
            ...prevInd,
            ...newSettings,
            ...(newSettings.watermark
              ? { watermark: { ...(prevInd.watermark || globalSettings.watermark), ...newSettings.watermark } }
              : {}),
          };
          return {
            ...hist,
            individualSettings: {
              ...individualSettings,
              [selectedVideoId]: mergedInd,
            },
          };
        }
        return {
          ...hist,
          globalSettings: {
            ...globalSettings,
            ...newSettings,
            ...(newSettings.watermark
              ? { watermark: { ...globalSettings.watermark, ...newSettings.watermark } }
              : {}),
          },
          individualSettings: stripKeys(individualSettings, Object.keys(newSettings)),
        };
      });
    },

    updateWatermark: (patch) => {
      const active = get().getActiveSettings();
      get().updateVideoSettings({
        watermark: { ...DEFAULT_WATERMARK, ...(active.watermark || {}), ...patch },
      });
    },

    setVideoCaptionsForId: (videoId, captions) => {
      set((state) => ({
        ...historyPatch(state),
        individualSettings: {
          ...state.individualSettings,
          [videoId]: {
            ...(state.individualSettings[videoId] || {}),
            captions,
          },
        },
      }));
    },

    updateBorderSettings: (newSettings) => {
      set((state) => {
        const { editScope, selectedVideoId, globalBorderDetection, individualBorderDetections } = state;
        const key = `updateBorderSettings:${editScope}:${selectedVideoId || ''}:${Object.keys(newSettings).sort().join(',')}`;
        const hist = historyPatch(state, key, true);
        if (editScope === 'individual' && selectedVideoId) {
          const current = individualBorderDetections[selectedVideoId] || {};
          const next: Partial<BorderDetectionSettings> = { ...current, ...newSettings };
          if (newSettings.manualCrop) {
            next.manualCrop = {
              ...(current.manualCrop || globalBorderDetection.manualCrop),
              ...newSettings.manualCrop,
            };
          }
          return {
            ...hist,
            individualBorderDetections: { ...individualBorderDetections, [selectedVideoId]: next },
          };
        }
        return {
          ...hist,
          globalBorderDetection: {
            ...globalBorderDetection,
            ...newSettings,
            manualCrop: newSettings.manualCrop
              ? { ...globalBorderDetection.manualCrop, ...newSettings.manualCrop }
              : globalBorderDetection.manualCrop,
          },
          individualBorderDetections: stripKeys(individualBorderDetections, Object.keys(newSettings)),
        };
      });
    },

    setStripMetadata: (strip) =>
      set((state) => {
        if (state.stripMetadata === strip) return state;
        return {
          ...historyPatch(state),
          stripMetadata: strip,
        };
      }),

    setFilters: (patch) => {
      set((state) => {
        const { editScope, selectedVideoId, filters, individualFilters } = state;
        const key = `setFilters:${editScope}:${selectedVideoId || ''}:${Object.keys(patch).sort().join(',')}`;
        const hist = historyPatch(state, key, true);
        if (editScope === 'individual' && selectedVideoId) {
          const current = individualFilters[selectedVideoId] || {};
          const merged = mergeFilters(mergeFilters(filters, current), patch);
          const next: Record<string, unknown> = { ...current };
          for (const k of Object.keys(patch)) {
            next[k] = merged[k as keyof VideoFilters];
          }
          return {
            ...hist,
            individualFilters: { ...individualFilters, [selectedVideoId]: next as Partial<VideoFilters> },
          };
        }
        return {
          ...hist,
          filters: mergeFilters(filters, patch),
          individualFilters: stripKeys(individualFilters, Object.keys(patch)),
        };
      });
    },

    applyFilterPreset: (presetId) => {
      const preset = FILTER_PRESETS.find((p) => p.id === presetId);
      if (!preset) return;
      const visual: Partial<VideoFilters> = { ...DEFAULT_FILTERS, ...preset.values };
      delete visual.edgeCrop;
      delete visual.cropMode;
      lastHistoryKey = null;
      get().setFilters(visual);
    },

    resetFilters: () => {
      set((state) => {
        const { editScope, selectedVideoId, individualFilters } = state;
        const hist = historyPatch(state);
        if (editScope === 'individual' && selectedVideoId) {
          const next = { ...individualFilters };
          delete next[selectedVideoId];
          return { ...hist, individualFilters: next };
        }
        return { ...hist, filters: DEFAULT_FILTERS, individualFilters: {} };
      });
    },

    setAudio: (patch) => {
      set((state) => {
        const { editScope, selectedVideoId, audio, individualAudio } = state;
        const key = `setAudio:${editScope}:${selectedVideoId || ''}:${Object.keys(patch).sort().join(',')}`;
        const hist = historyPatch(state, key, true);
        if (editScope === 'individual' && selectedVideoId) {
          return {
            ...hist,
            individualAudio: {
              ...individualAudio,
              [selectedVideoId]: { ...(individualAudio[selectedVideoId] || {}), ...patch },
            },
          };
        }
        return {
          ...hist,
          audio: mergeAudio(audio, patch),
          individualAudio: stripKeys(individualAudio, Object.keys(patch)),
        };
      });
    },

    applyAudioPreset: (presetId) => {
      const preset = presetById(presetId);
      if (!preset) return;
      lastHistoryKey = null;
      get().setAudio({ preset: preset.id, bands: [...preset.bands] });
    },

    resetAudio: () => {
      set((state) => {
        const { editScope, selectedVideoId, individualAudio } = state;
        const hist = historyPatch(state);
        if (editScope === 'individual' && selectedVideoId) {
          const next = { ...individualAudio };
          delete next[selectedVideoId];
          return { ...hist, individualAudio: next };
        }
        return { ...hist, audio: DEFAULT_AUDIO, individualAudio: {} };
      });
    },

    setAudioPreview: (on) => set({ audioPreview: on }),

    updateAntiFingerprint: (patch) =>
      set((state) => ({
        ...historyPatch(state, `antiFp:${Object.keys(patch).sort().join(',')}`, true),
        antiFingerprint: { ...state.antiFingerprint, ...patch },
        videos: resetDoneVideos(state.videos),
      })),

    updateExportNaming: (patch) =>
      set((state) => ({
        ...historyPatch(state, `exportNaming:${Object.keys(patch).sort().join(',')}`, true),
        exportNaming: { ...state.exportNaming, ...patch },
      })),

    setOutputDirectory: (dir) =>
      set((state) => ({
        ...historyPatch(state, 'outputDirectory', true),
        outputDirectory: dir,
      })),

    updateBgMusic: (patch) =>
      set((state) => ({
        ...historyPatch(state, `bgMusic:${Object.keys(patch).sort().join(',')}`, true),
        bgMusic: { ...state.bgMusic, ...patch },
        videos: resetDoneVideos(state.videos),
      })),

    clearBgMusic: () =>
      set((state) => ({
        ...historyPatch(state),
        bgMusic: { ...DEFAULT_BG_MUSIC },
        videos: resetDoneVideos(state.videos),
      })),

    updateIntroOutro: (patch) =>
      set((state) => ({
        ...historyPatch(state),
        introOutro: { ...state.introOutro, ...patch },
        videos: resetDoneVideos(state.videos),
      })),

    buildCurrentRecipeConfig: () => {
      const s = get();
      return {
        editorMode: s.editorMode,
        directConfig: s.directConfig,
        exportQuality: s.exportQuality,
        stripMetadata: s.stripMetadata,
        videoSlot: s.videoSlot,
        globalSettings: {
          ...s.globalSettings,
          // Keep overlays out of lightweight recipes if huge, keep watermark/captions/speed/trim/flipH
          overlays: s.globalSettings.overlays.length <= 4 ? s.globalSettings.overlays : [],
        },
        globalBorderDetection: s.globalBorderDetection,
        filters: s.filters,
        audio: s.audio,
        antiFingerprint: s.antiFingerprint,
        exportNaming: s.exportNaming,
        outputDirectory: s.outputDirectory,
        bgMusic: s.bgMusic,
        introOutro: s.introOutro,
      };
    },

    applyRecipeConfig: (cfg) => {
      set((state) => {
        const hist = historyPatch(state);
        const validQualities: VideoQuality[] = ['original', '1080p', '720p', '480p', '360p', '240p', '144p'];
        const rawMode = cfg.editorMode;
        const nextMode: EditorMode =
          rawMode === 'direct' || rawMode === 'template' ? rawMode : state.editorMode;
        const nextDirect: DirectCanvasConfig = cfg.directConfig
          ? { ...DEFAULT_DIRECT_CONFIG, ...(cfg.directConfig as Partial<DirectCanvasConfig>) }
          : state.directConfig;
        const nextQuality: VideoQuality = validQualities.includes(cfg.exportQuality as VideoQuality)
          ? (cfg.exportQuality as VideoQuality)
          : state.exportQuality;
        const nextGlobalSettings = cfg.globalSettings
          ? normalizeVideoSettings({
              ...state.globalSettings,
              ...(cfg.globalSettings as Partial<VideoSettings>),
              watermark: {
                ...state.globalSettings.watermark,
                ...((cfg.globalSettings as Partial<VideoSettings>).watermark || {}),
              },
            })
          : state.globalSettings;
        const nextFilters = cfg.filters
          ? mergeFilters(DEFAULT_FILTERS, cfg.filters as Partial<VideoFilters>)
          : state.filters;
        const nextAudio = cfg.audio
          ? mergeAudio(DEFAULT_AUDIO, cfg.audio as Partial<AudioSettings>)
          : state.audio;
        const nextAntiFp = cfg.antiFingerprint
          ? { ...DEFAULT_ANTI_FINGERPRINT, ...(cfg.antiFingerprint as Partial<AntiFingerprintConfig>) }
          : state.antiFingerprint;
        const nextNaming = cfg.exportNaming
          ? { ...DEFAULT_EXPORT_NAMING, ...(cfg.exportNaming as Partial<ExportNamingConfig>) }
          : state.exportNaming;
        const nextBgMusic = cfg.bgMusic
          ? { ...DEFAULT_BG_MUSIC, ...(cfg.bgMusic as Partial<BackgroundMusicConfig>) }
          : state.bgMusic;
        const nextIntroOutro = cfg.introOutro
          ? { ...DEFAULT_INTRO_OUTRO, ...(cfg.introOutro as Partial<IntroOutroConfig>) }
          : state.introOutro;

        return {
          ...hist,
          editorMode: nextMode,
          directConfig: nextDirect,
          exportQuality: nextQuality,
          stripMetadata: cfg.stripMetadata !== undefined ? Boolean(cfg.stripMetadata) : state.stripMetadata,
          videoSlot: cfg.videoSlot ? { ...state.videoSlot, ...(cfg.videoSlot as Partial<VideoSlot>) } : state.videoSlot,
          isSlotCreated: true,
          globalSettings: nextGlobalSettings,
          globalBorderDetection: cfg.globalBorderDetection
            ? {
                ...DEFAULT_BORDER_DETECTION,
                ...(cfg.globalBorderDetection as Partial<BorderDetectionSettings>),
              }
            : state.globalBorderDetection,
          filters: nextFilters,
          audio: nextAudio,
          antiFingerprint: nextAntiFp,
          exportNaming: nextNaming,
          outputDirectory: typeof cfg.outputDirectory === 'string' ? cfg.outputDirectory : state.outputDirectory,
          bgMusic: nextBgMusic,
          introOutro: nextIntroOutro,
          videos: resetDoneVideos(state.videos),
        };
      });
    },

    togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),
    setIsPlaying: (playing) => set({ isPlaying: playing }),
    setCurrentTime: (time) => set({ currentTime: time }),
    setDuration: (duration) => set({ duration: duration }),
    seekTo: (time) => set({ seekTarget: time, currentTime: time }),
    clearSeekTarget: () => set({ seekTarget: null }),
    toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),
    setPlayerVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      set({ playerVolume: clamped, isMuted: clamped === 0 });
    },

    nextVideo: () => {
      const { videos, selectedVideoId } = get();
      if (videos.length === 0) return;
      const currentIndex = videos.findIndex((v) => v.id === selectedVideoId);
      const nextIndex = currentIndex >= 0 ? (currentIndex + 1) % videos.length : 0;
      set({ selectedVideoId: videos[nextIndex].id, currentTime: 0, seekTarget: 0 });
    },

    prevVideo: () => {
      const { videos, selectedVideoId } = get();
      if (videos.length === 0) return;
      const currentIndex = videos.findIndex((v) => v.id === selectedVideoId);
      const prevIndex = currentIndex > 0 ? currentIndex - 1 : videos.length - 1;
      set({ selectedVideoId: videos[prevIndex].id, currentTime: 0, seekTarget: 0 });
    },

    applyDetectedCrop: (videoId, crop, applyToAll = false) => {
      set((state) => {
        const hist = historyPatch(state);
        const updatedVideos = state.videos.map((v) =>
          applyToAll || v.id === videoId ? { ...v, detectedCrop: crop } : v
        );

        if (applyToAll) {
          return {
            ...hist,
            videos: updatedVideos,
            globalBorderDetection: {
              ...state.globalBorderDetection,
              manualCrop: crop,
            },
          };
        }
        const current = state.individualBorderDetections[videoId] || {};
        return {
          ...hist,
          videos: updatedVideos,
          individualBorderDetections: {
            ...state.individualBorderDetections,
            [videoId]: {
              ...state.globalBorderDetection,
              ...current,
              manualCrop: crop,
            },
          },
        };
      });
    },

    getActiveSettings: () => {
      const { editScope, selectedVideoId, globalSettings, individualSettings } = get();
      if (editScope === 'individual' && selectedVideoId && individualSettings[selectedVideoId]) {
        return effectiveSettings(globalSettings, individualSettings, selectedVideoId);
      }
      return globalSettings;
    },

    getActiveBorderSettings: () => {
      const { editScope, selectedVideoId, globalBorderDetection, individualBorderDetections } = get();
      if (editScope === 'individual' && selectedVideoId && individualBorderDetections[selectedVideoId]) {
        return {
          ...globalBorderDetection,
          ...individualBorderDetections[selectedVideoId],
          manualCrop: {
            ...globalBorderDetection.manualCrop,
            ...(individualBorderDetections[selectedVideoId].manualCrop || {}),
          },
        };
      }
      return globalBorderDetection;
    },

    getActiveEffectiveCrop: () => {
      const { getActiveBorderSettings, selectedVideoId, videos } = get();
      const borderSettings = getActiveBorderSettings();
      const manual = borderSettings.manualCrop;
      const hasManual = manual && (manual.top > 0 || manual.bottom > 0 || manual.left > 0 || manual.right > 0);
      if (hasManual && manual) return manual;

      if (borderSettings.enabled && selectedVideoId) {
        const vid = videos.find((v) => v.id === selectedVideoId);
        if (vid?.detectedCrop) {
          return vid.detectedCrop;
        }
      }
      return ZERO_CROP;
    },

    alignSlot: (alignment) => {
      set((state) => {
        const { width: tWidth, height: tHeight } = resolveCanvasResolution(state);
        const { videoSlot } = state;

        let { x, y, width, height } = videoSlot;

        switch (alignment) {
          case 'center-h':
            x = Math.round((tWidth - width) / 2);
            break;
          case 'center-v':
            y = Math.round((tHeight - height) / 2);
            break;
          case 'center-both':
            x = Math.round((tWidth - width) / 2);
            y = Math.round((tHeight - height) / 2);
            break;
          case 'fill-w':
            x = 0;
            width = tWidth;
            break;
          case 'fill-h':
            y = 0;
            height = tHeight;
            break;
        }

        return {
          ...historyPatch(state),
          isSlotCreated: true,
          videoSlot: { x, y, width, height },
        };
      });
    },

    setShowSafeArea: (show) => set({ showSafeArea: show }),
    setShowGuides: (show) => set({ showGuides: show }),
    setCompareOriginal: (compareOriginal) => set({ compareOriginal }),
    setActiveGuides: (guides) => set({ activeGuides: guides }),
    setCanvasZoom: (zoom) => set({ canvasZoom: zoom }),
    setActiveSidebarTab: (tab) => set({ activeSidebarTab: tab }),

    setMassPreviewOpen: (open) => set({ isMassPreviewOpen: open }),
    setRenderModalOpen: (open) => set({ isRenderModalOpen: open }),
    setRecipesModalOpen: (open) => set({ isRecipesModalOpen: open }),

    updateVideoStatus: (
      id,
      status,
      progress,
      errorMessage,
      outputBlobUrl,
      outputFilename,
      outputCoverUrl,
      outputCoverFilename,
      outputPath
    ) => {
      set((state) => ({
        videos: state.videos.map((v) => {
          if (v.id !== id) return v;
          return {
            ...v,
            status,
            progress: progress !== undefined ? progress : v.progress,
            errorMessage: errorMessage !== undefined ? errorMessage : v.errorMessage,
            outputBlobUrl: outputBlobUrl !== undefined ? outputBlobUrl : v.outputBlobUrl,
            outputFilename: outputFilename !== undefined ? outputFilename : v.outputFilename,
            outputPath: outputPath !== undefined ? outputPath : v.outputPath,
            outputCoverUrl: outputCoverUrl !== undefined ? outputCoverUrl : v.outputCoverUrl,
            outputCoverFilename: outputCoverFilename !== undefined ? outputCoverFilename : v.outputCoverFilename,
          };
        }),
      }));
    },

    updateVideoServerFilename: (id, serverFilename) => {
      set((state) => ({
        videos: state.videos.map((v) => (v.id === id ? { ...v, serverFilename } : v)),
      }));
    },

    updateVideoMedia: (id, patch) => {
      set((state) => ({
        videos: state.videos.map((v) => {
          if (v.id !== id) return v;
          if (patch.blobUrl && patch.blobUrl !== v.blobUrl && v.blobUrl.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(v.blobUrl);
            } catch {
              // ignore
            }
          }
          return { ...v, ...patch };
        }),
      }));
    },

    resetAllVideosStatus: (status = 'ready') => {
      set((state) => ({
        videos: state.videos.map((v) => ({
          ...v,
          status,
          progress: 0,
          errorMessage: undefined,
          outputBlobUrl: undefined,
          outputFilename: undefined,
          outputPath: undefined,
          outputCoverUrl: undefined,
          outputCoverFilename: undefined,
        })),
      }));
    },

    resetErrorVideosStatus: () => {
      set((state) => ({
        videos: state.videos.map((v) =>
          v.status === 'error'
            ? {
                ...v,
                status: 'ready' as VideoStatus,
                progress: 0,
                errorMessage: undefined,
              }
            : v
        ),
      }));
    },

    exportProjectJson: () => {
      const state = get();
      const canvasRes = resolveCanvasResolution(state);
      const isDirect = state.editorMode === 'direct';
      const projectData = {
        project: {
          name: state.projectName,
          resolution: canvasRes,
        },
        editorMode: state.editorMode,
        directConfig: state.directConfig,
        exportQuality: state.exportQuality,
        template:
          !isDirect && state.template
            ? {
                filename: state.template.filename,
                width: state.template.width,
                height: state.template.height,
                url: state.template.url,
              }
            : null,
        cover: state.cover ? { filename: state.cover.filename, url: state.cover.url } : null,
        videoSlot:
          isDirect && state.directConfig.fillFrame
            ? { x: 0, y: 0, width: canvasRes.width, height: canvasRes.height }
            : state.videoSlot,
        videoSettings: state.globalSettings,
        borderDetection: state.globalBorderDetection,
        filters: state.filters,
        audio: state.audio,
        stripMetadata: state.stripMetadata,
        antiFingerprint: state.antiFingerprint,
        exportNaming: state.exportNaming,
        outputDirectory: state.outputDirectory,
        bgMusic: state.bgMusic,
        introOutro: state.introOutro,
        individualSettings: state.individualSettings,
        individualBorderDetections: state.individualBorderDetections,
        individualFilters: state.individualFilters,
        individualAudio: state.individualAudio,
        videos: state.videos.map((v) => ({
          id: v.id,
          filename: v.filename,
          localPath: v.localPath,
          originalName: v.originalName,
          size: v.size,
          duration: v.duration,
          width: v.width,
          height: v.height,
          thumbnail: v.thumbnail,
          status: v.status,
          detectedCrop: v.detectedCrop,
        })),
      };
      return JSON.stringify(projectData, null, 2);
    },

    loadProjectJson: (jsonString: string) => {
      try {
        const data = JSON.parse(jsonString);
        const loadedTemplate = data.template
          ? {
              id: 'imported-template',
              filename: data.template.filename || 'template.png',
              url: data.template.url || '',
              width: data.template.width || 1080,
              height: data.template.height || 1920,
            }
          : null;
        const loadedMode: EditorMode =
          data.editorMode === 'direct' || data.editorMode === 'template'
            ? data.editorMode
            : loadedTemplate
            ? 'template'
            : 'direct';
        const loadedDirectConfig: DirectCanvasConfig = {
          ...DEFAULT_DIRECT_CONFIG,
          ...(data.directConfig || {}),
          ...(data.project?.resolution && !data.directConfig
            ? {
                width: data.project.resolution.width || 1080,
                height: data.project.resolution.height || 1920,
              }
            : {}),
        };
        const validQualities: VideoQuality[] = ['original', '1080p', '720p', '480p', '360p', '240p', '144p'];
        const loadedQuality: VideoQuality = validQualities.includes(data.exportQuality)
          ? data.exportQuality
          : 'original';
        lastHistoryKey = null;
        set({
          projectName: data.project?.name || 'Projeto Importado',
          editorMode: loadedMode,
          directConfig: loadedDirectConfig,
          exportQuality: loadedQuality,
          template: loadedTemplate,
          cover: data.cover ? { filename: data.cover.filename || 'capa.jpg', url: data.cover.url || '' } : null,
          videoSlot: data.videoSlot || DEFAULT_SLOT,
          isSlotCreated: true,
          globalSettings: normalizeVideoSettings(data.videoSettings),
          globalBorderDetection: data.borderDetection || DEFAULT_BORDER_DETECTION,
          filters: normalizeFilters(data.filters),
          audio: normalizeAudio(data.audio),
          stripMetadata: data.stripMetadata !== undefined ? data.stripMetadata : true,
          antiFingerprint: { ...DEFAULT_ANTI_FINGERPRINT, ...(data.antiFingerprint || {}) },
          exportNaming: { ...DEFAULT_EXPORT_NAMING, ...(data.exportNaming || {}) },
          outputDirectory: typeof data.outputDirectory === 'string' ? data.outputDirectory : '',
          bgMusic: { ...DEFAULT_BG_MUSIC, ...(data.bgMusic || {}) },
          introOutro: { ...DEFAULT_INTRO_OUTRO, ...(data.introOutro || {}) },
          individualSettings: data.individualSettings || {},
          individualBorderDetections: data.individualBorderDetections || {},
          individualFilters: data.individualFilters || {},
          individualAudio: data.individualAudio || {},
          videos: (data.videos || []).map((v: Record<string, unknown>) => ({
            ...(v as unknown as VideoItem),
            blobUrl: String(v.blobUrl || v.thumbnail || ''),
            progress: 0,
            enabledForRender: true,
          })),
          historyPast: [],
          historyFuture: [],
        });
        return true;
      } catch (err) {
        console.error('Falha ao importar projeto JSON:', err);
        return false;
      }
    },

    resetProject: () => {
      lastHistoryKey = null;
      clearAutoSavedState();
      set({
        projectName: 'Projeto 01',
        editorMode: 'template',
        directConfig: DEFAULT_DIRECT_CONFIG,
        exportQuality: 'original',
        template: null,
        cover: null,
        videoSlot: DEFAULT_SLOT,
        isSlotCreated: false,
        videos: [],
        selectedVideoId: null,
        editScope: 'global',
        stripMetadata: true,
        filters: DEFAULT_FILTERS,
        audio: DEFAULT_AUDIO,
        globalSettings: DEFAULT_SETTINGS,
        globalBorderDetection: DEFAULT_BORDER_DETECTION,
        antiFingerprint: DEFAULT_ANTI_FINGERPRINT,
        exportNaming: DEFAULT_EXPORT_NAMING,
        outputDirectory: '',
        bgMusic: DEFAULT_BG_MUSIC,
        introOutro: DEFAULT_INTRO_OUTRO,
        individualSettings: {},
        individualBorderDetections: {},
        individualFilters: {},
        individualAudio: {},
        historyPast: [],
        historyFuture: [],
        compareOriginal: false,
        audioPreview: false,
        isMassPreviewOpen: false,
        isRenderModalOpen: false,
        isRecipesModalOpen: false,
      });
    },

    undo: () => {
      lastHistoryKey = null;
      set((state) => {
        if (state.historyPast.length === 0) return state;
        const previous = state.historyPast[state.historyPast.length - 1];
        const nextPast = state.historyPast.slice(0, -1);
        const nextFuture = [...state.historyFuture, captureHistorySnapshot(state)];
        if (nextFuture.length > MAX_HISTORY_STEPS) {
          nextFuture.splice(0, nextFuture.length - MAX_HISTORY_STEPS);
        }
        return {
          ...previous,
          videos: mergeLiveVideoMedia(previous.videos, state.videos),
          historyPast: nextPast,
          historyFuture: nextFuture,
        };
      });
    },

    redo: () => {
      lastHistoryKey = null;
      set((state) => {
        if (state.historyFuture.length === 0) return state;
        const next = state.historyFuture[state.historyFuture.length - 1];
        const nextFuture = state.historyFuture.slice(0, -1);
        const nextPast = [...state.historyPast, captureHistorySnapshot(state)];
        if (nextPast.length > MAX_HISTORY_STEPS) {
          nextPast.splice(0, nextPast.length - MAX_HISTORY_STEPS);
        }
        return {
          ...next,
          videos: mergeLiveVideoMedia(next.videos, state.videos),
          historyPast: nextPast,
          historyFuture: nextFuture,
        };
      });
    },
  };
});

// Auto-save debounced to localStorage so accidental refreshes preserve all settings
let autoSaveTimer: number | undefined;
useEditorStore.subscribe((state, prev) => {
  const changed =
    state.projectName !== prev.projectName ||
    state.editorMode !== prev.editorMode ||
    state.directConfig !== prev.directConfig ||
    state.exportQuality !== prev.exportQuality ||
    state.stripMetadata !== prev.stripMetadata ||
    state.videoSlot !== prev.videoSlot ||
    state.isSlotCreated !== prev.isSlotCreated ||
    state.globalSettings !== prev.globalSettings ||
    state.globalBorderDetection !== prev.globalBorderDetection ||
    state.filters !== prev.filters ||
    state.audio !== prev.audio ||
    state.antiFingerprint !== prev.antiFingerprint ||
    state.exportNaming !== prev.exportNaming ||
    state.outputDirectory !== prev.outputDirectory ||
    state.bgMusic !== prev.bgMusic ||
    state.introOutro !== prev.introOutro ||
    state.template !== prev.template ||
    state.cover !== prev.cover;

  if (!changed || typeof window === 'undefined') return;
  window.clearTimeout(autoSaveTimer);
  autoSaveTimer = window.setTimeout(() => {
    const s = useEditorStore.getState();
    saveAutoSavedState({
      projectName: s.projectName,
      editorMode: s.editorMode,
      directConfig: s.directConfig,
      exportQuality: s.exportQuality,
      stripMetadata: s.stripMetadata,
      videoSlot: s.videoSlot,
      isSlotCreated: s.isSlotCreated,
      globalSettings: s.globalSettings,
      globalBorderDetection: s.globalBorderDetection,
      filters: s.filters,
      audio: s.audio,
      antiFingerprint: s.antiFingerprint,
      exportNaming: s.exportNaming,
      outputDirectory: s.outputDirectory,
      bgMusic: s.bgMusic,
      introOutro: s.introOutro,
      template: s.template,
      cover: s.cover,
    });
  }, 400);
});

export function useActiveSettings(): VideoSettings {
  const editScope = useEditorStore((s) => s.editScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const globalSettings = useEditorStore((s) => s.globalSettings);
  const individualSettings = useEditorStore((s) => s.individualSettings);

  return useMemo(() => {
    if (editScope === 'individual' && selectedVideoId && individualSettings[selectedVideoId]) {
      return effectiveSettings(globalSettings, individualSettings, selectedVideoId);
    }
    return globalSettings;
  }, [editScope, selectedVideoId, globalSettings, individualSettings]);
}

export function useSelectedVideoSettings(): VideoSettings {
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const globalSettings = useEditorStore((s) => s.globalSettings);
  const individualSettings = useEditorStore((s) => s.individualSettings);
  return useMemo(
    () => effectiveSettings(globalSettings, individualSettings, selectedVideoId),
    [selectedVideoId, globalSettings, individualSettings]
  );
}

export function useActiveFilters(): VideoFilters {
  const editScope = useEditorStore((s) => s.editScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const filters = useEditorStore((s) => s.filters);
  const individualFilters = useEditorStore((s) => s.individualFilters);
  return useMemo(
    () => effectiveFilters(filters, individualFilters, editScope === 'individual' ? selectedVideoId : null),
    [editScope, selectedVideoId, filters, individualFilters]
  );
}

export function useSelectedVideoFilters(): VideoFilters {
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const filters = useEditorStore((s) => s.filters);
  const individualFilters = useEditorStore((s) => s.individualFilters);
  return useMemo(
    () => effectiveFilters(filters, individualFilters, selectedVideoId),
    [selectedVideoId, filters, individualFilters]
  );
}

export function useActiveAudio(): AudioSettings {
  const editScope = useEditorStore((s) => s.editScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const audio = useEditorStore((s) => s.audio);
  const individualAudio = useEditorStore((s) => s.individualAudio);
  return useMemo(
    () => effectiveAudio(audio, individualAudio, editScope === 'individual' ? selectedVideoId : null),
    [editScope, selectedVideoId, audio, individualAudio]
  );
}

export function useSelectedVideoAudio(): AudioSettings {
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const audio = useEditorStore((s) => s.audio);
  const individualAudio = useEditorStore((s) => s.individualAudio);
  return useMemo(
    () => effectiveAudio(audio, individualAudio, selectedVideoId),
    [selectedVideoId, audio, individualAudio]
  );
}

export function useActiveBorderSettings(): BorderDetectionSettings {
  const editScope = useEditorStore((s) => s.editScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const globalBorderDetection = useEditorStore((s) => s.globalBorderDetection);
  const individualBorderDetections = useEditorStore((s) => s.individualBorderDetections);

  return useMemo(() => {
    if (editScope === 'individual' && selectedVideoId && individualBorderDetections[selectedVideoId]) {
      return {
        ...globalBorderDetection,
        ...individualBorderDetections[selectedVideoId],
        manualCrop: {
          ...globalBorderDetection.manualCrop,
          ...(individualBorderDetections[selectedVideoId]?.manualCrop || {}),
        },
      };
    }
    return globalBorderDetection;
  }, [editScope, selectedVideoId, globalBorderDetection, individualBorderDetections]);
}

export function useActiveEffectiveCrop(): ManualCrop {
  const activeBorder = useActiveBorderSettings();
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const videos = useEditorStore((s) => s.videos);

  return useMemo(() => {
    const manual = activeBorder.manualCrop;
    if (manual && (manual.top > 0 || manual.bottom > 0 || manual.left > 0 || manual.right > 0)) {
      return manual;
    }
    if (activeBorder.enabled && selectedVideoId) {
      const vid = videos.find((v) => v.id === selectedVideoId);
      if (vid?.detectedCrop) {
        return vid.detectedCrop;
      }
    }
    return ZERO_CROP;
  }, [activeBorder, selectedVideoId, videos]);
}

export function useCanvasResolution(): { width: number; height: number } {
  const editorMode = useEditorStore((s) => s.editorMode);
  const template = useEditorStore((s) => s.template);
  const directConfig = useEditorStore((s) => s.directConfig);
  const videos = useEditorStore((s) => s.videos);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);

  return useMemo(
    () => resolveCanvasResolution({ editorMode, template, directConfig, videos, selectedVideoId }),
    [editorMode, template, directConfig, videos, selectedVideoId]
  );
}

export function useEffectiveVideoSlot(): VideoSlot {
  const editorMode = useEditorStore((s) => s.editorMode);
  const fillFrame = useEditorStore((s) => s.directConfig.fillFrame);
  const videoSlot = useEditorStore((s) => s.videoSlot);
  const canvasRes = useCanvasResolution();

  return useMemo(() => {
    if (editorMode === 'direct' && fillFrame) {
      return { x: 0, y: 0, width: canvasRes.width, height: canvasRes.height };
    }
    return videoSlot;
  }, [editorMode, fillFrame, videoSlot, canvasRes.width, canvasRes.height]);
}
