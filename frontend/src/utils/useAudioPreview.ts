// language: TypeScript, file: frontend/src/utils/useAudioPreview.ts
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { AudioSettings } from '../types/editor';
import { AUDIO_BANDS_HZ } from './audio';

interface ElementAudioGraph {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  filters: BiquadFilterNode[];
  compressor: DynamicsCompressorNode;
  eqGain: GainNode;
  dryGain: GainNode;
  videoGain: GainNode;
  pinkNoiseGain: GainNode;
  masterGain: GainNode;
  element: HTMLVideoElement;
}

// Armazena permanentemente o grafo de áudio de cada elemento HTMLMediaElement para
// NUNCA chamar createMediaElementSource duas vezes no mesmo elemento (evitando o erro fatal da Web Audio API).
const mediaElementGraphs = new WeakMap<HTMLVideoElement, ElementAudioGraph>();

// Mantém um AudioContext compartilhado
let sharedAudioContext: AudioContext | null = null;

function getOrCreateAudioContext(): AudioContext | null {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
    try {
      sharedAudioContext = new AudioCtx();
    } catch (e) {
      console.warn('Não foi possível inicializar AudioContext:', e);
      return null;
    }
  }
  return sharedAudioContext;
}

/**
 * Gera um buffer estéreo de ruído rosa contínuo via algoritmo de Paul Kellet (-3dB/oitava),
 * rigorosamente calibrado e com normalização de pico para 1.0 (evitando estouro de volume).
 */
function createPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const bufferSize = sampleRate * 3; // 3 segundos em loop suave
  const buffer = ctx.createBuffer(2, bufferSize, sampleRate);
  
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    let maxPeak = 0.0001;

    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const val = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = val;
      const abs = Math.abs(val);
      if (abs > maxPeak) maxPeak = abs;
    }

    // Normaliza estritamente para o teto de 1.0
    for (let i = 0; i < bufferSize; i++) {
      data[i] /= maxPeak;
    }
  }
  return buffer;
}

function getOrCreateGraph(video: HTMLVideoElement): ElementAudioGraph | null {
  // Se o elemento já possui um grafo associado, reutiliza diretamente
  const existing = mediaElementGraphs.get(video);
  if (existing && existing.ctx.state !== 'closed') {
    return existing;
  }

  const ctx = getOrCreateAudioContext();
  if (!ctx) return null;

  try {
    const source = ctx.createMediaElementSource(video);

    // Rota EQUALIZADA: 10 bandas de filtro + compressor dinâmico
    const filters = AUDIO_BANDS_HZ.map((hz) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = hz;
      f.Q.value = 1.414; // 1 oitava, igual ao FFmpeg
      return f;
    });

    const compressor = ctx.createDynamicsCompressor();
    const eqGain = ctx.createGain();

    // Encadeia os filtros de equalização
    let node: AudioNode = source;
    for (const f of filters) {
      node.connect(f);
      node = f;
    }
    node.connect(compressor);
    compressor.connect(eqGain);

    // Rota DIRETA (DRY / Som original sem equalizador)
    const dryGain = ctx.createGain();
    source.connect(dryGain);

    // Ganho de volume EXCLUSIVO do vídeo (settings.volume da aba de áudio)
    // Isso garante que aumentar o volume do vídeo NUNCA amplifique o ruído rosa!
    const videoGain = ctx.createGain();
    eqGain.connect(videoGain);
    dryGain.connect(videoGain);

    // Gerador de Ruído Rosa Anti-Detecção (independente, inicia em silêncio 0.0)
    const pinkNoiseGain = ctx.createGain();
    pinkNoiseGain.gain.value = 0.0;
    try {
      const noiseBuffer = createPinkNoiseBuffer(ctx);
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;
      noiseSource.connect(pinkNoiseGain);
      noiseSource.start(0);
    } catch (e) {
      console.warn('Aviso: Falha ao inicializar gerador de ruído rosa no preview:', e);
    }

    // Saída Master: recebe o áudio do vídeo (videoGain) e o ruído rosa (pinkNoiseGain)
    // O ruído rosa NÃO passa pelo videoGain, permanecendo estritamente fixo em 0.2%
    const masterGain = ctx.createGain();
    videoGain.connect(masterGain);
    pinkNoiseGain.connect(masterGain);
    masterGain.connect(ctx.destination);

    const graph: ElementAudioGraph = {
      ctx,
      source,
      filters,
      compressor,
      eqGain,
      dryGain,
      videoGain,
      pinkNoiseGain,
      masterGain,
      element: video,
    };

    mediaElementGraphs.set(video, graph);
    return graph;
  } catch (err) {
    console.warn('Aviso ao inicializar Web Audio para o elemento de vídeo:', err);
    return null;
  }
}

/**
 * Garante que o áudio do vídeo seja ouvido durante a edição:
 * - Se `enabled` (prévia de equalizador ativa), ativa a rota equalizada (10 bandas + compressor).
 * - Se `!enabled`, mantém a rota direta (som nativo original sem filtros).
 * - O controle de volume do vídeo (`settings.volume`) afeta APENAS o vídeo, nunca o ruído rosa.
 * - Ruído Rosa Anti-Detecção: toca APENAS quando o vídeo estiver rodando (Play). Ao pausar, silencia imediatamente.
 * - Volume do ruído rigorosamente travado em 0.2% (-54 dBFS, amplitude 0.002).
 */
export function useAudioPreview(
  videoRef: RefObject<HTMLVideoElement | null>,
  settings: AudioSettings,
  enabled: boolean,
  videoKey: string | undefined,
  isMuted: boolean = false,
  playerVolume: number = 1.0,
  isPlaying: boolean = false,
): void {
  const currentGraphRef = useRef<ElementAudioGraph | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const graph = getOrCreateGraph(video);
    currentGraphRef.current = graph;

    if (!graph) {
      // Fallback nativo caso o navegador não suporte Web Audio ou ocorra restrição
      video.muted = isMuted || settings.mute;
      const computedVol = Math.max(0, Math.min(1, (settings.volume / 100) * playerVolume));
      video.volume = computedVol;
      return;
    }

    // Se o AudioContext estiver suspenso por política de autoplay do navegador, reativa
    if (graph.ctx.state === 'suspended') {
      graph.ctx.resume().catch(() => {});
    }

    // Atualiza ganhos das 10 bandas do equalizador
    graph.filters.forEach((f, i) => {
      const targetGain = settings.bands[i] ?? 0;
      f.gain.setValueAtTime(targetGain, graph.ctx.currentTime);
    });

    // Configura compressor (melhoria de áudio)
    const comp = graph.compressor;
    if (settings.enhance) {
      comp.threshold.setValueAtTime(-24, graph.ctx.currentTime);
      comp.knee.setValueAtTime(12, graph.ctx.currentTime);
      comp.ratio.setValueAtTime(3, graph.ctx.currentTime);
      comp.attack.setValueAtTime(0.01, graph.ctx.currentTime);
      comp.release.setValueAtTime(0.25, graph.ctx.currentTime);
    } else {
      comp.threshold.setValueAtTime(0, graph.ctx.currentTime);
      comp.knee.setValueAtTime(0, graph.ctx.currentTime);
      comp.ratio.setValueAtTime(1, graph.ctx.currentTime);
    }

    // Controle de Roteamento Dry / Wet:
    // Se enabled: Rota equalizada ativa (eqGain = 1, dryGain = 0)
    // Se !enabled: Rota direta sem alterações (eqGain = 0, dryGain = 1)
    if (enabled) {
      graph.eqGain.gain.setValueAtTime(1.0, graph.ctx.currentTime);
      graph.dryGain.gain.setValueAtTime(0.0, graph.ctx.currentTime);
    } else {
      graph.eqGain.gain.setValueAtTime(0.0, graph.ctx.currentTime);
      graph.dryGain.gain.setValueAtTime(1.0, graph.ctx.currentTime);
    }

    // Volume exclusivo do vídeo (settings.volume da aba Áudio)
    // Afeta apenas o áudio do vídeo, isolando 100% o ruído rosa
    const videoFactor = Math.max(0, Math.min(2, settings.volume / 100));
    graph.videoGain.gain.setValueAtTime(videoFactor, graph.ctx.currentTime);

    // Volume master geral do player da barra inferior e controle de mudo
    const isMuteActive = isMuted || settings.mute;
    const computedMaster = isMuteActive ? 0 : Math.max(0, Math.min(1, playerVolume));
    graph.masterGain.gain.setValueAtTime(computedMaster, graph.ctx.currentTime);

    // O elemento <video> deve ficar unmuted no DOM para enviar os dados de áudio ao Web Audio
    video.muted = false;

    // Sincronização rigorosa do Ruído Rosa:
    // Toca APENAS quando o vídeo estiver ativamente rodando (não pausado, não finalizado)
    // Volume estritamente travado em 0.2% (-54 dBFS, amplitude 0.002).
    // NÃO aumenta com o volume do vídeo!
    const updateNoiseGate = () => {
      const isVideoPlaying = isPlaying && !video.paused && !video.ended && video.readyState >= 2;
      const shouldPlayNoise = settings.pinkNoise && isVideoPlaying && !isMuteActive;
      if (shouldPlayNoise) {
        // Exatamente 0.2% (-54 dBFS) calibrado apenas com o volume do app, independente do slider de áudio
        const calibratedNoiseGain = 0.002 * (isMuteActive ? 0 : 1);
        graph.pinkNoiseGain.gain.setValueAtTime(calibratedNoiseGain, graph.ctx.currentTime);
      } else {
        graph.pinkNoiseGain.gain.setValueAtTime(0.0, graph.ctx.currentTime);
      }
    };

    video.addEventListener('play', updateNoiseGate);
    video.addEventListener('pause', updateNoiseGate);
    video.addEventListener('ended', updateNoiseGate);
    video.addEventListener('waiting', updateNoiseGate);
    video.addEventListener('playing', updateNoiseGate);
    video.addEventListener('seeked', updateNoiseGate);

    updateNoiseGate();

    return () => {
      video.removeEventListener('play', updateNoiseGate);
      video.removeEventListener('pause', updateNoiseGate);
      video.removeEventListener('ended', updateNoiseGate);
      video.removeEventListener('waiting', updateNoiseGate);
      video.removeEventListener('playing', updateNoiseGate);
      video.removeEventListener('seeked', updateNoiseGate);
      if (graph) {
        graph.pinkNoiseGain.gain.setValueAtTime(0.0, graph.ctx.currentTime);
      }
    };
  }, [videoRef, settings, enabled, videoKey, isMuted, playerVolume, isPlaying]);
}
