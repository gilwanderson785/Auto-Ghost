// language: TypeScript, file: frontend/src/utils/filters.ts
// Fonte única da matemática dos filtros: a prévia (SVG/CSS) e o backend (FFmpeg) usam as mesmas fórmulas.
import type { EdgeCrop, ManualCrop, VideoFilters } from '../types/editor';

export const FILTER_SVG_ID = 'vf-live-filter';

/** Id do filtro SVG próprio de um vídeo (cada vídeo pode ter filtros diferentes). */
export const filterIdFor = (videoId: string): string =>
  `${FILTER_SVG_ID}-${videoId.replace(/[^A-Za-z0-9_-]/g, '_')}`;

export const ZERO_EDGE_CROP: EdgeCrop = { top: 0, bottom: 0, left: 0, right: 0 };

export const DEFAULT_FILTERS: VideoFilters = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  grayscale: 0,
  sepia: 0,
  vignette: 0,
  sharpness: 0,
  blur: 0,
  edgeCrop: { ...ZERO_EDGE_CROP },
  cropMode: 'fill',
};

export interface FilterPreset {
  id: string;
  label: string;
  hint: string;
  values: Partial<VideoFilters>;
}

export const FILTER_PRESETS: FilterPreset[] = [
  { id: 'original', label: 'Original', hint: 'Remove todos os filtros de cor.', values: {} },
  { id: 'vivid', label: 'Vívido', hint: 'Mais contraste e cores fortes.', values: { contrast: 15, saturation: 35, sharpness: 20 } },
  { id: 'cinema', label: 'Cinema', hint: 'Contraste alto, cores contidas e cantos escuros.', values: { contrast: 25, saturation: -15, temperature: 10, vignette: 35 } },
  { id: 'warm', label: 'Quente', hint: 'Tom dourado, parecido com pôr do sol.', values: { temperature: 45, saturation: 10, brightness: 5 } },
  { id: 'cool', label: 'Frio', hint: 'Tom azulado, visual mais moderno.', values: { temperature: -45, contrast: 8 } },
  { id: 'bw', label: 'P&B', hint: 'Preto e branco com leve contraste.', values: { grayscale: 100, contrast: 15 } },
  { id: 'vintage', label: 'Vintage', hint: 'Cor envelhecida com cantos escurecidos.', values: { sepia: 55, contrast: -8, saturation: -10, vignette: 40 } },
  { id: 'soft', label: 'Suave', hint: 'Imagem levemente desfocada e iluminada.', values: { brightness: 8, contrast: -10, blur: 12, saturation: 8 } },
];

export function mergeFilters(base: VideoFilters, patch: Partial<VideoFilters>): VideoFilters {
  return {
    ...base,
    ...patch,
    edgeCrop: { ...base.edgeCrop, ...(patch.edgeCrop || {}) },
  };
}

export function normalizeFilters(raw: unknown): VideoFilters {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<VideoFilters>;
  return mergeFilters(DEFAULT_FILTERS, src);
}

export function hasEdgeCrop(f: VideoFilters): boolean {
  const c = f.edgeCrop;
  return c.top > 0 || c.bottom > 0 || c.left > 0 || c.right > 0;
}

/** Há alguma correção de cor/efeito a desenhar (ignora o corte de bordas). */
export function hasVisualFilters(f: VideoFilters): boolean {
  return (
    f.brightness !== 0 || f.contrast !== 0 || f.saturation !== 0 || f.temperature !== 0 ||
    f.grayscale > 0 || f.sepia > 0 || f.sharpness > 0 || f.blur > 0
  );
}

export interface FilterMath {
  slope: number;
  intercept: number;
  saturate: number;
  temperature: number[] | null;
  gray: number[] | null;
  sepia: number[] | null;
  sharpKernel: string | null;
  blurSigma: number;
}

const mixMatrix = (target: number[][], amount: number): number[] => {
  const out: number[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const ident = r === c ? 1 : 0;
      out.push((1 - amount) * ident + amount * target[r][c]);
    }
  }
  return out;
};

export const LUMA_MATRIX = [
  [0.299, 0.587, 0.114],
  [0.299, 0.587, 0.114],
  [0.299, 0.587, 0.114],
];
export const SEPIA_MATRIX = [
  [0.393, 0.769, 0.189],
  [0.349, 0.686, 0.168],
  [0.272, 0.534, 0.131],
];

export function computeFilterMath(f: VideoFilters): FilterMath {
  const contrastK = 1 + f.contrast / 100;
  const bright = (f.brightness / 100) * 0.4;
  const tempK = (f.temperature / 100) * 0.3;
  const sharp = (f.sharpness / 100) * 0.5;
  return {
    slope: contrastK,
    intercept: 0.5 - 0.5 * contrastK + bright,
    saturate: 1 + f.saturation / 100,
    temperature: tempK !== 0 ? [1 + tempK, 0, 0, 0, 1, 0, 0, 0, 1 - tempK] : null,
    gray: f.grayscale > 0 ? mixMatrix(LUMA_MATRIX, f.grayscale / 100) : null,
    sepia: f.sepia > 0 ? mixMatrix(SEPIA_MATRIX, f.sepia / 100) : null,
    sharpKernel: sharp > 0 ? `0 ${-sharp} 0 ${-sharp} ${1 + 4 * sharp} ${-sharp} 0 ${-sharp} 0` : null,
    blurSigma: (f.blur / 100) * 6,
  };
}

/** Converte % de corte nas bordas para pixels do vídeo de origem. */
export function edgeCropToPixels(f: VideoFilters, videoW: number, videoH: number): ManualCrop {
  const pct = (v: number, total: number) => Math.round((Math.max(0, Math.min(40, v)) / 100) * total);
  return {
    top: pct(f.edgeCrop.top, videoH),
    bottom: pct(f.edgeCrop.bottom, videoH),
    left: pct(f.edgeCrop.left, videoW),
    right: pct(f.edgeCrop.right, videoW),
  };
}

export function addCrops(a: ManualCrop, b: ManualCrop): ManualCrop {
  return {
    top: (a.top || 0) + (b.top || 0),
    bottom: (a.bottom || 0) + (b.bottom || 0),
    left: (a.left || 0) + (b.left || 0),
    right: (a.right || 0) + (b.right || 0),
  };
}

export function vignetteBackground(amount: number): string | undefined {
  if (amount <= 0) return undefined;
  const alpha = Math.min(0.9, (amount / 100) * 0.9);
  const inner = Math.max(25, 75 - amount * 0.45);
  return `radial-gradient(ellipse at center, rgba(0,0,0,0) ${inner}%, rgba(0,0,0,${alpha.toFixed(3)}) 100%)`;
}
