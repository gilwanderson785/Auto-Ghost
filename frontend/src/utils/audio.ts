// language: TypeScript, file: frontend/src/utils/audio.ts
// Fonte única dos perfis de áudio: a prévia (Web Audio) e o backend (FFmpeg) usam as mesmas bandas.
import type { AudioSettings } from '../types/editor';

/** Frequências centrais das 10 bandas do equalizador (1 oitava de largura cada). */
export const AUDIO_BANDS_HZ = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;
export const AUDIO_BAND_LABELS = ['31', '62', '125', '250', '500', '1k', '2k', '4k', '8k', '16k'] as const;
export const EQ_MIN_DB = -12;
export const EQ_MAX_DB = 12;

const FLAT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

export const DEFAULT_AUDIO: AudioSettings = {
  preset: 'flat',
  bands: [...FLAT],
  volume: 100,
  enhance: false,
  denoise: false,
  normalize: false,
  pinkNoise: false,
  pitchShift: 0,
  mute: false,
};

export interface AudioPreset {
  id: string;
  label: string;
  hint: string;
  bands: number[];
}

export const GENRE_PRESETS: AudioPreset[] = [
  { id: 'classical', label: 'Clássica', hint: 'Suaviza os agudos e deixa os instrumentos naturais.', bands: [0, 0, 0, 0, 0, 0, -4, -4, -4, -6] },
  { id: 'dance', label: 'Dance', hint: 'Graves marcantes e médios recuados para batida forte.', bands: [7, 6, 3, 0, 0, -3, -4, -4, 0, 0] },
  { id: 'hiphop', label: 'Hip-Hop', hint: 'Graves cheios e vocais presentes.', bands: [5, 4, 1, 3, -1, -1, 1, -1, 2, 3] },
  { id: 'jazz', label: 'Jazz', hint: 'Calor nos graves e brilho suave nos agudos.', bands: [3, 2, 1, 2, -2, -2, 0, 1, 2, 3] },
  { id: 'pop', label: 'Pop', hint: 'Médios graves em destaque e voz clara.', bands: [-1, 2, 4, 5, 3, 0, -1, -1, -1, -1] },
  { id: 'rock', label: 'Rock', hint: 'Graves e agudos fortes, guitarras no meio.', bands: [5, 4, 3, 1, -1, -2, 0, 2, 3, 4] },
  { id: 'latin', label: 'Latina', hint: 'Percussão em evidência e brilho nos agudos.', bands: [4, 3, 0, 0, -2, -2, -2, 0, 2, 3] },
  { id: 'rnb', label: 'R&B', hint: 'Subgraves profundos e vocais suaves.', bands: [5, 7, 5, 1, -2, -1, 2, 2, 2, 3] },
];

export const PROFILE_PRESETS: AudioPreset[] = [
  { id: 'bass_boost', label: 'Reforço de Graves', hint: 'Aumenta as batidas e os sons de baixa frequência.', bands: [8, 7, 5, 3, 1, 0, 0, 0, 0, 0] },
  { id: 'bass_reduce', label: 'Redução de Graves', hint: 'Diminui as batidas e os sons de baixa frequência.', bands: [-8, -7, -5, -3, -1, 0, 0, 0, 0, 0] },
  { id: 'treble_boost', label: 'Reforço de Agudos', hint: 'Mais nitidez nos pratos da bateria e vozes agudas.', bands: [0, 0, 0, 0, 0, 1, 3, 5, 7, 8] },
  { id: 'treble_reduce', label: 'Redução de Agudos', hint: 'Suaviza chiados e sons agudos demais.', bands: [0, 0, 0, 0, 0, -1, -3, -5, -7, -8] },
  { id: 'intense', label: 'Intenso', hint: 'Realça graves e agudos, ótimo para fones de ouvido.', bands: [5, 4, 2, 0, -1, -1, 0, 2, 4, 5] },
  { id: 'clear', label: 'Som Claro', hint: 'Realça a região de brilho e clareza.', bands: [-2, -2, -1, 0, 0, 1, 3, 4, 4, 3] },
  { id: 'voice', label: 'Voz', hint: 'Reduz instrumentos e foca na clareza da fala.', bands: [-5, -4, -2, 0, 2, 3, 3, 1, -1, -3] },
  { id: 'voice_boost', label: 'Amplificador de Voz', hint: 'Voz bem à frente da mixagem (excelente para podcasts).', bands: [-8, -6, -3, 1, 4, 6, 6, 3, 0, -3] },
  { id: 'small_speakers', label: 'Alto-falantes pequenos', hint: 'Compensa dispositivos com pouca resposta física de som.', bands: [-6, -3, 3, 4, 2, 0, 1, 2, 2, 0] },
  { id: 'flat', label: 'Flat (Padrão)', hint: 'Linha reta: respeita a mixagem original.', bands: [...FLAT] },
];

export const ALL_AUDIO_PRESETS: AudioPreset[] = [...GENRE_PRESETS, ...PROFILE_PRESETS];

export function presetById(id: string): AudioPreset | undefined {
  return ALL_AUDIO_PRESETS.find((p) => p.id === id);
}

const clampBand = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(EQ_MIN_DB, Math.min(EQ_MAX_DB, n)) : 0;
};

export function normalizeAudio(raw: unknown): AudioSettings {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<AudioSettings>;
  const bands = Array.isArray(src.bands) && src.bands.length === AUDIO_BANDS_HZ.length
    ? src.bands.map(clampBand)
    : [...FLAT];
  return {
    ...DEFAULT_AUDIO,
    ...src,
    bands,
    volume: Math.max(0, Math.min(200, Number(src.volume ?? 100) || 0)),
  };
}

export function hasAudioProcessing(a: AudioSettings): boolean {
  return (
    a.mute || a.enhance || a.denoise || a.normalize || a.pinkNoise || a.pitchShift !== 0 || a.volume !== 100 || a.bands.some((b) => b !== 0)
  );
}

export function mergeAudio(base: AudioSettings, patch: Partial<AudioSettings>): AudioSettings {
  return { ...base, ...patch, bands: patch.bands ? [...patch.bands] : base.bands };
}
