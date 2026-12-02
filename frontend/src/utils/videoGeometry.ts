// language: TypeScript, file: frontend/src/utils/videoGeometry.ts
import type { ManualCrop, VideoFilters, VideoSettings } from '../types/editor';
import { addCrops, edgeCropToPixels, hasEdgeCrop } from './filters';

export interface VideoFrameGeometry {
  videoW: number;
  videoH: number;
  cTop: number;
  cBottom: number;
  cLeft: number;
  cRight: number;
  hasCrop: boolean;
  effW: number;
  effH: number;
  fitW: number;
  fitH: number;
  frameLeft: number;
  frameTop: number;
  frameLeftPct: number;
  frameTopPct: number;
  fitWPct: number;
  fitHPct: number;
  isAutoFit: boolean;
  isContainFit: boolean;
  totalScale: number;
  totalRotation: number;
  flipH: boolean;
  transformCss: string;
  keepScale: boolean;
  keepClip: string | undefined;
}

/**
 * Single source of truth for video crop, aspect fit, scale, hflip, and offset geometry.
 * Shared by VideoLayer (live canvas) and MassPreviewModal (mosaic) to match FFmpeg 1:1.
 */
export function computeVideoFrameGeometry(params: {
  sourceWidth: number;
  sourceHeight: number;
  slotWidth: number;
  slotHeight: number;
  settings: VideoSettings;
  filters: VideoFilters;
  baseCrop: ManualCrop;
  offsetScaleX?: number;
  offsetScaleY?: number;
}): VideoFrameGeometry {
  const {
    sourceWidth,
    sourceHeight,
    slotWidth,
    slotHeight,
    settings,
    filters,
    baseCrop,
    offsetScaleX = 1,
    offsetScaleY = 1,
  } = params;

  const safeSlotW = Math.max(20, slotWidth);
  const safeSlotH = Math.max(20, slotHeight);
  const videoW = sourceWidth || safeSlotW;
  const videoH = sourceHeight || safeSlotH;

  const keepScale = filters.cropMode === 'keep';
  const crop = keepScale
    ? baseCrop
    : addCrops(baseCrop, edgeCropToPixels(filters, videoW, videoH));

  const cTop = Math.max(0, crop.top || 0);
  const cBottom = Math.max(0, crop.bottom || 0);
  const cLeft = Math.max(0, crop.left || 0);
  const cRight = Math.max(0, crop.right || 0);
  const hasCrop = cTop > 0 || cBottom > 0 || cLeft > 0 || cRight > 0;

  const effW = Math.max(20, videoW - cLeft - cRight);
  const effH = Math.max(20, videoH - cTop - cBottom);
  const effAspect = effW / effH;
  const slotAspect = safeSlotW / safeSlotH;

  let fitW = safeSlotW;
  let fitH = safeSlotH;

  if (settings.fit === 'stretch') {
    fitW = safeSlotW;
    fitH = safeSlotH;
  } else if (settings.fit === 'contain') {
    if (effAspect > slotAspect) {
      fitW = safeSlotW;
      fitH = safeSlotW / effAspect;
    } else {
      fitH = safeSlotH;
      fitW = safeSlotH * effAspect;
    }
  } else {
    // 'cover', 'smart', 'auto'
    if (effAspect > slotAspect) {
      fitH = safeSlotH;
      fitW = safeSlotH * effAspect;
    } else {
      fitW = safeSlotW;
      fitH = safeSlotW / effAspect;
    }
  }

  const isAutoFit = settings.fit === 'auto';
  const isContainFit = settings.fit === 'contain';
  const effectiveOffsetX = isAutoFit ? 0 : settings.offsetX * offsetScaleX;
  const effectiveOffsetY = isAutoFit ? 0 : settings.offsetY * offsetScaleY;

  const frameLeft = (safeSlotW - fitW) / 2 + effectiveOffsetX;
  const frameTop = (safeSlotH - fitH) / 2 + effectiveOffsetY;

  const keepClip =
    keepScale && hasEdgeCrop(filters)
      ? `inset(${filters.edgeCrop.top}% ${filters.edgeCrop.right}% ${filters.edgeCrop.bottom}% ${filters.edgeCrop.left}%)`
      : undefined;

  const totalScale = isAutoFit ? 1 : settings.zoom;
  const totalRotation = isAutoFit ? 0 : settings.rotation;
  const flipH = Boolean(settings.flipH);
  // Matches FFmpeg order: transpose (rotation) -> hflip -> scale
  const transformCss = flipH
    ? `scale(${totalScale}) scaleX(-1) rotate(${totalRotation}deg)`
    : `scale(${totalScale}) rotate(${totalRotation}deg)`;

  return {
    videoW,
    videoH,
    cTop,
    cBottom,
    cLeft,
    cRight,
    hasCrop,
    effW,
    effH,
    fitW,
    fitH,
    frameLeft,
    frameTop,
    frameLeftPct: (frameLeft / safeSlotW) * 100,
    frameTopPct: (frameTop / safeSlotH) * 100,
    fitWPct: (fitW / safeSlotW) * 100,
    fitHPct: (fitH / safeSlotH) * 100,
    isAutoFit,
    isContainFit,
    totalScale,
    totalRotation,
    flipH,
    transformCss,
    keepScale,
    keepClip,
  };
}
