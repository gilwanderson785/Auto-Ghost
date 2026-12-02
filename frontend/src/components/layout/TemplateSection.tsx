// language: TypeScript, file: frontend/src/components/layout/TemplateSection.tsx
import React, { useRef } from 'react';
import {
  useEditorStore,
  useCanvasResolution,
  DIRECT_RESOLUTION_PRESETS,
} from '../../store/useEditorStore';
import type { DirectResolutionMode } from '../../types/editor';
import { generateSampleTemplate } from '../../utils/sampleTemplates';
import {
  Upload,
  Image as ImageIcon,
  Sparkles,
  Check,
  X,
  MonitorPlay,
  Maximize2,
  Trash2,
  Palette,
  SlidersHorizontal,
} from 'lucide-react';

const BG_SWATCHES = [
  { hex: '#000000', label: 'Preto' },
  { hex: '#ffffff', label: 'Branco' },
  { hex: '#0a0d14', label: 'Escuro' },
  { hex: '#18181b', label: 'Grafite' },
];

const RESOLUTION_OPTIONS: {
  id: DirectResolutionMode;
  label: string;
  sub: string;
}[] = [
  { id: 'original', label: 'Original', sub: 'Tamanho de cada vídeo' },
  { id: '9:16', label: '9:16 Vertical', sub: '1080×1920' },
  { id: '16:9', label: '16:9 Horizontal', sub: '1920×1080' },
  { id: '1:1', label: '1:1 Quadrado', sub: '1080×1080' },
  { id: '4:5', label: '4:5 Retrato', sub: '1080×1350' },
  { id: 'custom', label: 'Personalizada', sub: 'Largura × Altura' },
];

export const TemplateSection: React.FC = () => {
  const editorMode = useEditorStore((s) => s.editorMode);
  const setEditorMode = useEditorStore((s) => s.setEditorMode);
  const directConfig = useEditorStore((s) => s.directConfig);
  const updateDirectConfig = useEditorStore((s) => s.updateDirectConfig);
  const template = useEditorStore((s) => s.template);
  const setTemplate = useEditorStore((s) => s.setTemplate);
  const cover = useEditorStore((s) => s.cover);
  const setCover = useEditorStore((s) => s.setCover);
  const createVideoSlot = useEditorStore((s) => s.createVideoSlot);
  const canvasRes = useCanvasResolution();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);

  const handleCoverUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      const img = new Image();
      img.onload = () => setCover({ file, filename: file.name, url });
      img.src = url;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleTemplateUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setTemplate({
        id: `tpl-${Date.now()}`,
        file,
        filename: file.name,
        url,
        width: img.naturalWidth || 1080,
        height: img.naturalHeight || 1920,
      });
      createVideoSlot();
    };
    img.src = url;
    e.target.value = '';
  };

  const handlePresetSelect = (preset: 'reels-clean' | 'podcast-dark' | 'gradient-glow') => {
    const tpl = generateSampleTemplate(preset);
    setTemplate(tpl);
    createVideoSlot();
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png, image/jpeg, image/jpg, image/webp"
        onChange={handleTemplateUpload}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/png, image/jpeg, image/webp"
        onChange={handleCoverUpload}
        className="hidden"
      />

      {/* Seletor de Modo: Com Template vs Sem Template */}
      <div className="space-y-2 rounded-xl border border-border bg-surface-elevated/70 p-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
          Modo de Edição em Massa
        </h3>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setEditorMode('template')}
            className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-all ${
              editorMode === 'template'
                ? 'border-primary bg-primary/15 text-white shadow-sm'
                : 'border-border bg-surface text-slate-400 hover:border-slate-600 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <ImageIcon className="h-3.5 w-3.5 text-primary-light" />
              <span>Com Template</span>
            </div>
            <span className="text-[10px] leading-tight text-slate-400">
              Usa imagem de fundo / moldura
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEditorMode('direct')}
            className={`flex flex-col items-start gap-1 rounded-lg border p-2.5 text-left transition-all ${
              editorMode === 'direct'
                ? 'border-emerald-500 bg-emerald-500/15 text-white shadow-sm'
                : 'border-border bg-surface text-slate-400 hover:border-slate-600 hover:text-white'
            }`}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold">
              <MonitorPlay className="h-3.5 w-3.5 text-emerald-400" />
              <span>Sem Template</span>
            </div>
            <span className="text-[10px] leading-tight text-slate-400">
              Edição direta sem moldura
            </span>
          </button>
        </div>
      </div>

      {/* Painel Específico do Modo Sem Template */}
      {editorMode === 'direct' ? (
        <div className="space-y-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Modo Direto Ativo
              </span>
              <span className="font-mono text-[10px] text-emerald-200/80">
                {directConfig.resolutionMode === 'original'
                  ? `Original (${canvasRes.width}×${canvasRes.height})`
                  : `${canvasRes.width}×${canvasRes.height}`}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-snug">
              Os vídeos são editados diretamente em lote (filtros, cortes, velocidade, áudio, legendas e imagens) sem exigir template.
            </p>
          </div>

          {/* Formato / Resolução de saída */}
          <div className="space-y-2 rounded-xl border border-border bg-surface-elevated/70 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-400" />
                <span>Formato de Saída</span>
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {RESOLUTION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updateDirectConfig({ resolutionMode: opt.id })}
                  className={`flex flex-col items-start rounded-lg border p-2 text-left transition-all ${
                    directConfig.resolutionMode === opt.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-white'
                      : 'border-border bg-surface text-slate-300 hover:border-slate-600 hover:bg-surface-hover'
                  }`}
                >
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span className="text-[10px] text-slate-400 font-mono">{opt.sub}</span>
                </button>
              ))}
            </div>

            {directConfig.resolutionMode === 'original' && (
              <p className="text-[10px] text-slate-400 leading-snug">
                Cada vídeo é exportado mantendo a própria resolução nativa. Ideal para lotes com tamanhos variados.
              </p>
            )}

            {directConfig.resolutionMode === 'custom' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-emerald-500">
                  <div className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Largura</div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={120}
                      max={3840}
                      step={2}
                      value={directConfig.width}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) updateDirectConfig({ width: n });
                      }}
                      className="w-full bg-transparent text-xs font-mono font-semibold text-white focus:outline-none"
                    />
                    <span className="text-[10px] text-slate-500 font-mono">px</span>
                  </div>
                </div>
                <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-emerald-500">
                  <div className="text-[10px] uppercase font-bold text-slate-400 mb-0.5">Altura</div>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={120}
                      max={3840}
                      step={2}
                      value={directConfig.height}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        if (!Number.isNaN(n)) updateDirectConfig({ height: n });
                      }}
                      className="w-full bg-transparent text-xs font-mono font-semibold text-white focus:outline-none"
                    />
                    <span className="text-[10px] text-slate-500 font-mono">px</span>
                  </div>
                </div>
              </div>
            )}

            {directConfig.resolutionMode !== 'original' &&
              directConfig.resolutionMode !== 'custom' && (
                <p className="text-[10px] text-slate-400 leading-snug">
                  Todos os vídeos serão exportados em{' '}
                  <strong className="text-slate-200 font-mono">
                    {DIRECT_RESOLUTION_PRESETS[directConfig.resolutionMode].width}×
                    {DIRECT_RESOLUTION_PRESETS[directConfig.resolutionMode].height}
                  </strong>
                  .
                </p>
              )}
          </div>

          {/* Tela Cheia vs Área Livre */}
          <div className="space-y-2 rounded-xl border border-border bg-surface-elevated/70 p-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
                  Vídeo em Tela Cheia
                </span>
                <span className="block text-[10px] text-slate-400 mt-0.5">
                  {directConfig.fillFrame
                    ? 'O vídeo ocupa 100% do quadro de saída.'
                    : 'Área livre: redimensione e posicione o vídeo sobre a tela.'}
                </span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={directConfig.fillFrame}
                onChange={(e) => updateDirectConfig({ fillFrame: e.target.checked })}
                className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-emerald-500 relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
              />
            </label>
          </div>

          {/* Cor de Fundo */}
          <div className="space-y-2 rounded-xl border border-border bg-surface-elevated/70 p-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-emerald-400" />
                <span>Cor de Fundo</span>
              </h3>
              <span className="font-mono text-[10px] text-slate-400 uppercase">
                {directConfig.backgroundColor}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label="Cor de fundo do vídeo"
                value={directConfig.backgroundColor}
                onChange={(e) => updateDirectConfig({ backgroundColor: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5"
              />
              <div className="flex items-center gap-1.5 flex-1">
                {BG_SWATCHES.map((swatch) => (
                  <button
                    key={swatch.hex}
                    type="button"
                    onClick={() => updateDirectConfig({ backgroundColor: swatch.hex })}
                    title={swatch.label}
                    className={`h-7 flex-1 rounded-md border text-[10px] font-medium transition-all ${
                      directConfig.backgroundColor.toLowerCase() === swatch.hex
                        ? 'border-emerald-400 ring-1 ring-emerald-400'
                        : 'border-border hover:border-slate-500'
                    }`}
                    style={{
                      backgroundColor: swatch.hex,
                      color: swatch.hex === '#ffffff' ? '#0f172a' : '#e2e8f0',
                    }}
                  >
                    {swatch.label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[10px] text-slate-400 leading-snug">
              Visível quando houver sobras (modo Contain, cantos arredondados ou área menor que a tela). Você também pode usar <strong>Desfoque (Blur)</strong> na aba Config.
            </p>
          </div>
        </div>
      ) : (
        /* Painel do Modo Com Template */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Template Visual
            </h3>
            {template && (
              <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
                <Check className="w-3 h-3" /> Carregado
              </span>
            )}
          </div>

          {/* Current Template Card */}
          {template ? (
            <div className="bg-surface-elevated/70 border border-border rounded-xl p-3 space-y-3">
              <div className="relative aspect-[9/16] max-h-48 w-full rounded-lg overflow-hidden bg-black border border-white/10 mx-auto">
                <img
                  src={template.url}
                  alt="Template"
                  className="w-full h-full object-contain"
                />
                <div className="absolute bottom-2 left-2 right-2 bg-black/80 backdrop-blur-sm px-2 py-1 rounded text-[11px] font-mono text-slate-300 flex items-center justify-between">
                  <span className="truncate max-w-[140px]">{template.filename}</span>
                  <span>{template.width}×{template.height}</span>
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 flex items-center justify-center gap-1.5 bg-surface hover:bg-surface-hover border border-border text-xs font-medium text-slate-200 py-2 rounded-lg transition-colors"
                >
                  <Upload className="w-3.5 h-3.5 text-primary" />
                  <span>Trocar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTemplate(null);
                    setEditorMode('direct');
                  }}
                  title="Remover template e continuar editando sem template"
                  className="flex items-center justify-center gap-1.5 bg-surface hover:bg-rose-500/15 border border-border hover:border-rose-500/40 text-xs font-medium text-slate-300 hover:text-rose-300 px-3 py-2 rounded-lg transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remover</span>
                </button>
              </div>
            </div>
          ) : (
            /* Upload box */
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-border hover:border-primary bg-surface-elevated/40 hover:bg-surface-elevated rounded-xl p-5 text-center cursor-pointer transition-all"
            >
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2">
                <ImageIcon className="w-5 h-5" />
              </div>
              <p className="text-xs font-semibold text-slate-200">+ Enviar Template</p>
              <p className="text-[11px] text-slate-400 mt-0.5">PNG, JPG, JPEG, WEBP (Recomendado 1080x1920)</p>
            </div>
          )}

          {/* Presets */}
          <div className="space-y-2 pt-2 border-t border-border">
            <p className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-accent-purple" />
              <span>Modelos Prontos 1080x1920</span>
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => handlePresetSelect('reels-clean')}
                className="flex items-center justify-between p-2 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs text-left text-slate-300 hover:text-white transition-colors"
              >
                <span className="font-medium">Cortes Reais 9:16</span>
                <span className="text-[10px] text-primary-light font-mono">1080×1920</span>
              </button>
              <button
                type="button"
                onClick={() => handlePresetSelect('podcast-dark')}
                className="flex items-center justify-between p-2 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs text-left text-slate-300 hover:text-white transition-colors"
              >
                <span className="font-medium">Dark Podcast Frame</span>
                <span className="text-[10px] text-accent-purple font-mono">1080×1920</span>
              </button>
              <button
                type="button"
                onClick={() => handlePresetSelect('gradient-glow')}
                className="flex items-center justify-between p-2 rounded-lg bg-surface-elevated hover:bg-surface-hover border border-border text-xs text-left text-slate-300 hover:text-white transition-colors"
              >
                <span className="font-medium">Cyberpunk Glow</span>
                <span className="text-[10px] text-cyan-400 font-mono">1080×1920</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Capa para Instagram (funciona tanto com quanto sem template) */}
      <div className="space-y-2 rounded-xl border border-border bg-surface-elevated/70 p-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">Capa para Instagram</h3>
          {cover && (
            <button
              type="button"
              onClick={() => setCover(null)}
              aria-label="Remover capa"
              className="text-slate-400 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          Uma imagem para todos os vídeos do lote. Exportada em JPG 1080×1920 junto dos MP4.
        </p>
        <p className="text-[11px] text-slate-400">
          Ao publicar o Reel, escolha o JPG em Editar capa → Adicionar da galeria.
        </p>
        {cover && (
          <div className="mx-auto w-24 overflow-hidden rounded-md border border-white/10">
            <img src={cover.url} alt="Prévia da capa" className="aspect-[9/16] w-full object-cover" />
          </div>
        )}
        <button
          type="button"
          onClick={() => coverInputRef.current?.click()}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-border bg-surface py-2 text-xs text-slate-200 hover:bg-surface-hover"
        >
          <Upload className="h-3.5 w-3.5" /> {cover ? 'Trocar capa' : 'Escolher capa'}
        </button>
      </div>
    </div>
  );
};
