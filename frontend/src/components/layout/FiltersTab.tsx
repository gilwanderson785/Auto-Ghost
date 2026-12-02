// language: TypeScript, file: frontend/src/components/layout/FiltersTab.tsx
import React from 'react';
import { useEditorStore, useActiveFilters } from '../../store/useEditorStore';
import { InfoTip } from '../common/InfoTip';
import {
  FILTER_PRESETS,
  FILTER_SVG_ID,
  DEFAULT_FILTERS,
  hasEdgeCrop,
  hasVisualFilters,
} from '../../utils/filters';
import type { EdgeCrop, VideoFilters } from '../../types/editor';
import { Palette, SlidersHorizontal, Crop, RotateCcw } from 'lucide-react';

type NumericKey = Exclude<keyof VideoFilters, 'edgeCrop' | 'cropMode'>;

interface SliderDef {
  key: NumericKey;
  label: string;
  min: number;
  max: number;
  tip: string;
  low?: string;
  high?: string;
}

const SLIDERS: SliderDef[] = [
  { key: 'brightness', label: 'Brilho', min: -100, max: 100, low: 'Escuro', high: 'Claro', tip: 'Deixa o vídeo mais claro (direita) ou mais escuro (esquerda).' },
  { key: 'contrast', label: 'Contraste', min: -100, max: 100, low: 'Suave', high: 'Forte', tip: 'Aumenta a diferença entre claros e escuros. Alto = imagem marcante; baixo = imagem lavada.' },
  { key: 'saturation', label: 'Saturação', min: -100, max: 100, low: 'Sem cor', high: 'Intensa', tip: 'Controla a força das cores. Valor mínimo deixa o vídeo cinza; valores altos deixam as cores bem vivas.' },
  { key: 'temperature', label: 'Temperatura', min: -100, max: 100, low: 'Frio', high: 'Quente', tip: 'Muda o "clima" da cor: esquerda = azulado (frio), direita = alaranjado (quente).' },
  { key: 'grayscale', label: 'Preto e branco', min: 0, max: 100, tip: 'Tira a cor do vídeo. Em 100 fica totalmente preto e branco.' },
  { key: 'sepia', label: 'Sépia', min: 0, max: 100, tip: 'Dá um tom marrom envelhecido, como fotografia antiga.' },
  { key: 'vignette', label: 'Vinheta', min: 0, max: 100, tip: 'Escurece os cantos do vídeo para destacar o centro, efeito comum em cinema.' },
  { key: 'sharpness', label: 'Nitidez', min: 0, max: 100, tip: 'Realça os detalhes e contornos. Muito alto pode deixar a imagem "áspera".' },
  { key: 'blur', label: 'Desfoque', min: 0, max: 100, tip: 'Deixa o vídeo levemente embaçado, bom para efeito suave.' },
];

const CROP_SIDES: { key: keyof EdgeCrop; label: string }[] = [
  { key: 'top', label: 'Topo' },
  { key: 'bottom', label: 'Base' },
  { key: 'left', label: 'Esquerda' },
  { key: 'right', label: 'Direita' },
];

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

const Range: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  tip?: string;
  low?: string;
  high?: string;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, unit = '', tip, low, high, onChange }) => {
  const neutral = min < 0 ? 0 : min;
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5 text-xs">
        <span className="text-slate-300 font-medium">{label}</span>
        {tip && <InfoTip title={label}>{tip}</InfoTip>}
        <button
          type="button"
          onClick={() => onChange(neutral)}
          disabled={value === neutral}
          title="Zerar este ajuste"
          className="ml-auto font-mono text-[11px] font-semibold text-sky-300 disabled:text-slate-500 hover:text-white tabular-nums"
        >
          {value > 0 && min < 0 ? '+' : ''}
          {value}
          {unit}
        </button>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => onChange(neutral)}
        className="w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-surface accent-sky-500"
      />
      {(low || high) && (
        <div className="flex justify-between text-[10px] text-slate-500">
          <span>{low}</span>
          <span>{high}</span>
        </div>
      )}
    </div>
  );
};

export const FiltersTab: React.FC = () => {
  const filters = useActiveFilters();
  const setFilters = useEditorStore((s) => s.setFilters);
  const applyFilterPreset = useEditorStore((s) => s.applyFilterPreset);
  const editScope = useEditorStore((s) => s.editScope);
  const videos = useEditorStore((s) => s.videos);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);

  const selected = videos.find((v) => v.id === selectedVideoId) || videos[0];
  const visualActive = hasVisualFilters(filters) || filters.vignette > 0;
  const cropActive = hasEdgeCrop(filters);
  const cropPct = filters.edgeCrop;
  const aspect = selected && selected.width && selected.height ? selected.width / selected.height : 9 / 16;

  const activePresetId = FILTER_PRESETS.find((p) => {
    const merged = { ...DEFAULT_FILTERS, ...p.values };
    return (Object.keys(merged) as (keyof VideoFilters)[])
      .filter((k) => k !== 'edgeCrop' && k !== 'cropMode')
      .every((k) => merged[k] === filters[k]);
  })?.id;

  return (
    <div className="space-y-3 pb-4">
      <p className="text-[11px] text-slate-400 leading-snug">
        Tudo o que você ajustar aqui aparece na hora no vídeo e vale para{' '}
        <strong className="text-slate-200">{editScope === 'global' ? 'todos os vídeos' : 'o vídeo selecionado'}</strong> ao processar.
        Passe o mouse no ícone <span className="text-sky-300">ⓘ</span> para entender cada opção.
      </p>

      {/* 1. Filtros prontos */}
      <Section
        icon={<Palette className="w-4 h-4" />}
        title="Filtros prontos"
        tip="Escolha um visual com 1 clique. Você pode ajustar os controles detalhados logo abaixo depois de escolher."
      >
        <div className="grid grid-cols-4 gap-1.5">
          {FILTER_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.hint}
              onClick={() => applyFilterPreset(p.id)}
              className={`rounded-lg border px-1 py-2 text-[11px] font-semibold transition-all ${
                activePresetId === p.id
                  ? 'border-sky-400 bg-sky-500/20 text-sky-100 shadow-[0_0_10px_rgba(56,189,248,0.25)]'
                  : 'border-border bg-surface text-slate-300 hover:border-slate-500 hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </Section>

      {/* 3. Ajustes */}
      <Section
        icon={<SlidersHorizontal className="w-4 h-4" />}
        title="Ajustes de imagem"
        tip="Controles individuais de cor e efeito. Dê dois cliques em um controle (ou clique no valor) para zerar."
        action={
          visualActive && (
            <button
              type="button"
              onClick={() => applyFilterPreset('original')}
              className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"
            >
              <RotateCcw className="w-3 h-3" /> Limpar
            </button>
          )
        }
      >
        <div className="space-y-3">
          {SLIDERS.map((s) => (
            <Range
              key={s.key}
              label={s.label}
              value={filters[s.key]}
              min={s.min}
              max={s.max}
              tip={s.tip}
              low={s.low}
              high={s.high}
              onChange={(v) => setFilters({ [s.key]: v })}
            />
          ))}
        </div>
      </Section>

      {/* 4. Cortar bordas */}
      <Section
        icon={<Crop className="w-4 h-4" />}
        title="Cortar bordas"
        tip="Remove uma faixa das beiradas do vídeo. A área escurecida na miniatura é a parte que será cortada."
        action={
          cropActive && (
            <button
              type="button"
              onClick={() => setFilters({ edgeCrop: { top: 0, bottom: 0, left: 0, right: 0 } })}
              className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"
            >
              <RotateCcw className="w-3 h-3" /> Zerar
            </button>
          )
        }
      >
        <div
          className="relative mx-auto overflow-hidden rounded-md border border-border bg-black"
          style={{ height: 176, width: Math.round(176 * aspect), maxWidth: '100%' }}
        >
          {selected?.thumbnail ? (
            <img
              src={selected.thumbnail}
              alt="Miniatura"
              className="absolute inset-0 h-full w-full object-fill select-none"
              style={{ filter: `url(#${FILTER_SVG_ID})` }}
              draggable={false}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center px-2 text-center text-[10px] text-slate-600">
              Envie um vídeo para ver o corte
            </div>
          )}
          {cropActive && (
            <>
              <div className="absolute inset-x-0 top-0 bg-black/75 border-b border-dashed border-rose-400" style={{ height: `${cropPct.top}%` }} />
              <div className="absolute inset-x-0 bottom-0 bg-black/75 border-t border-dashed border-rose-400" style={{ height: `${cropPct.bottom}%` }} />
              <div className="absolute inset-y-0 left-0 bg-black/75 border-r border-dashed border-rose-400" style={{ width: `${cropPct.left}%` }} />
              <div className="absolute inset-y-0 right-0 bg-black/75 border-l border-dashed border-rose-400" style={{ width: `${cropPct.right}%` }} />
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {CROP_SIDES.map((side) => (
            <Range
              key={side.key}
              label={side.label}
              value={cropPct[side.key]}
              min={0}
              max={40}
              unit="%"
              onChange={(v) => setFilters({ edgeCrop: { ...cropPct, [side.key]: v } })}
            />
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            Depois de cortar
            <InfoTip title="Depois de cortar">
              <strong>Ampliar para preencher:</strong> a parte que sobrou é esticada até ocupar todo o quadro (parece um zoom).
              <br />
              <strong>Manter tamanho:</strong> o vídeo não muda de escala; a faixa cortada fica vazia e deixa o fundo/template aparecer por trás.
            </InfoTip>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: 'fill', label: 'Ampliar para preencher' },
                { id: 'keep', label: 'Manter tamanho' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilters({ cropMode: opt.id })}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-all ${
                  filters.cropMode === opt.id
                    ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                    : 'border-border bg-surface text-slate-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Section>
    </div>
  );
};
