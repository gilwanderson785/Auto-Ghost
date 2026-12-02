// language: TypeScript, file: frontend/src/components/layout/AudioTab.tsx
import React from 'react';
import { useEditorStore, useActiveAudio } from '../../store/useEditorStore';
import { InfoTip } from '../common/InfoTip';
import { BackgroundMusicSettings } from '../audio/BackgroundMusicSettings';
import {
  AUDIO_BAND_LABELS,
  EQ_MAX_DB,
  EQ_MIN_DB,
  GENRE_PRESETS,
  PROFILE_PRESETS,
  hasAudioProcessing,
} from '../../utils/audio';
import type { AudioPreset } from '../../utils/audio';
import { Music2, SlidersVertical, Sparkles, Volume2, VolumeX, Headphones, RotateCcw, Mic2 } from 'lucide-react';

const Section: React.FC<{
  icon: React.ReactNode;
  title: string;
  tip?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ icon, title, tip, action, children }) => (
  <section className="rounded-xl border border-border bg-surface-elevated/60 p-3 space-y-3">
    <header className="flex items-center gap-2">
      <span className="text-sky-400">{icon}</span>
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">{title}</h3>
      {tip && <InfoTip title={title}>{tip}</InfoTip>}
      <div className="ml-auto">{action}</div>
    </header>
    {children}
  </section>
);

const Switch: React.FC<{
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, hint, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 cursor-pointer rounded-lg border border-border bg-surface px-3 py-2 hover:border-sky-500/50 transition-colors">
    <span className="min-w-0">
      <span className="block text-xs font-semibold text-slate-100">{label}</span>
      <span className="block text-[10px] text-slate-500">{hint}</span>
    </span>
    <input
      type="checkbox"
      role="switch"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-sky-500 relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
    />
  </label>
);

const PresetGrid: React.FC<{
  presets: AudioPreset[];
  activeId: string;
  cols: string;
  onPick: (id: string) => void;
}> = ({ presets, activeId, cols, onPick }) => (
  <div className={`grid ${cols} gap-1.5`}>
    {presets.map((p) => (
      <button
        key={p.id}
        type="button"
        title={p.hint}
        onClick={() => onPick(p.id)}
        className={`rounded-lg border px-1.5 py-2 text-[11px] font-semibold leading-tight transition-all ${
          activeId === p.id
            ? 'border-sky-400 bg-sky-500/20 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
            : 'border-border bg-surface text-slate-300 hover:border-slate-500 hover:text-white'
        }`}
      >
        {p.label}
      </button>
    ))}
  </div>
);

export const AudioTab: React.FC = () => {
  const audio = useActiveAudio();
  const setAudio = useEditorStore((s) => s.setAudio);
  const applyAudioPreset = useEditorStore((s) => s.applyAudioPreset);
  const resetAudio = useEditorStore((s) => s.resetAudio);
  const audioPreview = useEditorStore((s) => s.audioPreview);
  const setAudioPreview = useEditorStore((s) => s.setAudioPreview);
  const editScope = useEditorStore((s) => s.editScope);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);

  const active = hasAudioProcessing(audio);

  const setBand = (index: number, value: number) => {
    const bands = audio.bands.map((b, i) => (i === index ? value : b));
    setAudio({ bands, preset: 'custom' });
  };

  return (
    <div className="space-y-3 pb-4">
      <p className="text-[11px] text-slate-400 leading-snug">
        Melhore e equalize o som. Vale para{' '}
        <strong className="text-slate-200">{editScope === 'global' ? 'todos os vídeos' : 'o vídeo selecionado'}</strong>{' '}
        ao processar.
      </p>

      {/* Prévia ao vivo */}
      <button
        type="button"
        disabled={!selectedVideoId}
        onClick={() => setAudioPreview(!audioPreview)}
        className={`w-full flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all disabled:opacity-40 ${
          audioPreview
            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-100'
            : 'border-border bg-surface-elevated text-slate-200 hover:border-sky-500/60'
        }`}
        title="Toca o vídeo selecionado com o equalizador aplicado"
      >
        <Headphones className="w-4 h-4" />
        {audioPreview ? 'Prévia de áudio ligada — clique para desligar' : 'Ouvir prévia com o equalizador'}
      </button>

      {/* Trilha Sonora / Música de Fundo em Lote */}
      <BackgroundMusicSettings />

      {/* 1. Qualidade */}
      <Section
        icon={<Sparkles className="w-4 h-4" />}
        title="Qualidade do áudio"
        tip="Melhorar qualidade: remove ruído grave, equilibra o volume entre partes baixas e altas e evita estouros. Normalizar deixa todos os vídeos no mesmo nível de volume."
      >
        <div className="space-y-2">
          <Switch
            label="Melhorar qualidade"
            hint="Filtro de graves, compressão suave e limitador de picos"
            checked={audio.enhance}
            onChange={(v) => setAudio({ enhance: v })}
          />
          <Switch
            label="Reduzir ruído de fundo"
            hint="Atenua chiado constante (ar-condicionado, estática)"
            checked={audio.denoise}
            onChange={(v) => setAudio({ denoise: v })}
          />
          <Switch
            label="Normalizar volume"
            hint="Mesmo nível de volume em todos os vídeos (-16 LUFS)"
            checked={audio.normalize}
            onChange={(v) => setAudio({ normalize: v })}
          />
          <Switch
            label="Camuflagem Anti-Detecção (Ruído Rosa 0.2%)"
            hint="Injeta ruído acústico fixo em 0.2% (-54 dB) que cega a detecção da Meta sem subir com o volume"
            checked={audio.pinkNoise}
            onChange={(v) => setAudio({ pinkNoise: v })}
          />

          {/* Micro-Pitch Shift Anti-Copyright */}
          <div className="rounded-lg border border-border bg-surface p-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="block text-xs font-semibold text-slate-100">
                Micro-Pitch Shift (Anti-Copyright)
              </span>
              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-primary/20 text-primary-light">
                {audio.pitchShift === 0
                  ? 'Desativado'
                  : audio.pitchShift > 0
                  ? `+${audio.pitchShift} st`
                  : `${audio.pitchShift} st`}
              </span>
            </div>
            <p className="text-[10px] text-slate-500">
              Desloca harmônicos em ~1.7% para quebrar o Content ID de músicas sem alterar velocidade nem distorcer vozes.
            </p>
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {[
                { val: 0, label: 'Desativado' },
                { val: 0.3, label: '+0.3 (Recomendado)' },
                { val: -0.3, label: '-0.3 Semitom' }
              ].map((opt) => (
                <button
                  key={opt.val}
                  type="button"
                  onClick={() => setAudio({ pitchShift: opt.val })}
                  className={`px-2 py-1.5 rounded text-[11px] font-semibold border transition-all ${
                    (audio.pitchShift ?? 0) === opt.val
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100 shadow-sm'
                      : 'border-border bg-surface-elevated text-slate-400 hover:text-white hover:border-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <div className="flex items-center gap-1.5 text-xs">
            {audio.mute ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-sky-400" />}
            <span className="text-slate-300 font-medium">Volume</span>
            <button
              type="button"
              onClick={() => setAudio({ volume: 100 })}
              disabled={audio.volume === 100}
              title="Voltar para 100%"
              className="ml-auto font-mono text-[11px] font-semibold text-sky-300 disabled:text-slate-500 hover:text-white tabular-nums"
            >
              {audio.volume}%
            </button>
          </div>
          <input
            type="range"
            min={0}
            max={200}
            step={5}
            value={audio.volume}
            aria-label="Volume"
            onChange={(e) => setAudio({ volume: Number(e.target.value) })}
            onDoubleClick={() => setAudio({ volume: 100 })}
            disabled={audio.mute}
            className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-surface accent-sky-500 disabled:opacity-40"
          />
          <Switch
            label="Silenciar vídeo"
            hint="Remove o áudio do resultado"
            checked={audio.mute}
            onChange={(v) => setAudio({ mute: v })}
          />
        </div>
      </Section>

      {/* 2. Gêneros */}
      <Section
        icon={<Music2 className="w-4 h-4" />}
        title="Gêneros musicais"
        tip="Escolha o estilo da música e o equalizador se ajusta sozinho. Você pode refinar nas bandas logo abaixo."
      >
        <PresetGrid presets={GENRE_PRESETS} activeId={audio.preset} cols="grid-cols-4" onPick={applyAudioPreset} />
      </Section>

      {/* 3. Perfis */}
      <Section
        icon={<Mic2 className="w-4 h-4" />}
        title="Perfis de áudio"
        tip="Ajustes prontos para uma necessidade: mais grave, mais agudo, voz clara, caixas pequenas, ou Flat para manter a mixagem original."
      >
        <PresetGrid presets={PROFILE_PRESETS} activeId={audio.preset} cols="grid-cols-2" onPick={applyAudioPreset} />
      </Section>

      {/* 4. Equalizador */}
      <Section
        icon={<SlidersVertical className="w-4 h-4" />}
        title="Equalizador"
        tip="10 bandas, de graves (esquerda) a agudos (direita). Arraste para cima para aumentar e para baixo para diminuir. Dê dois cliques numa banda para zerar."
        action={
          audio.bands.some((b) => b !== 0) && (
            <button
              type="button"
              onClick={() => applyAudioPreset('flat')}
              className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"
            >
              <RotateCcw className="w-3 h-3" /> Zerar
            </button>
          )
        }
      >
        <div className="flex items-end justify-between gap-0.5 rounded-lg bg-surface border border-border px-2 py-3">
          {audio.bands.map((gain, i) => (
            <div key={AUDIO_BAND_LABELS[i]} className="flex flex-col items-center gap-1.5 w-7">
              <span className="font-mono text-[9px] tabular-nums text-sky-300 h-3">
                {gain > 0 ? '+' : ''}
                {gain}
              </span>
              <input
                type="range"
                min={EQ_MIN_DB}
                max={EQ_MAX_DB}
                step={1}
                value={gain}
                aria-label={`Banda ${AUDIO_BAND_LABELS[i]} Hz`}
                onChange={(e) => setBand(i, Number(e.target.value))}
                onDoubleClick={() => setBand(i, 0)}
                className="h-28 w-4 cursor-pointer accent-sky-500"
                style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
              />
              <span className="font-mono text-[9px] text-slate-500">{AUDIO_BAND_LABELS[i]}</span>
            </div>
          ))}
        </div>
        <div className="flex justify-between text-[10px] text-slate-500">
          <span>Graves</span>
          <span>{audio.preset === 'custom' ? 'Personalizado' : '±12 dB'}</span>
          <span>Agudos</span>
        </div>
      </Section>

      {active && (
        <button
          type="button"
          onClick={resetAudio}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface py-2 text-[11px] font-semibold text-slate-400 hover:text-white hover:border-slate-500"
        >
          <RotateCcw className="w-3 h-3" />
          {editScope === 'global' ? 'Restaurar áudio original de todos' : 'Restaurar áudio original deste vídeo'}
        </button>
      )}
    </div>
  );
};
