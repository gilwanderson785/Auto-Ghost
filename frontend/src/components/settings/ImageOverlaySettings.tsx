// language: TypeScript, file: frontend/src/components/settings/ImageOverlaySettings.tsx
import React, { useRef } from 'react';
import { useEditorStore, useActiveSettings, useCanvasResolution } from '../../store/useEditorStore';
import type { OverlayImage } from '../../types/editor';
import { ImagePlus, Trash2, AlignCenterHorizontal } from 'lucide-react';

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

const readAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const loadImageSize = (url: string): Promise<{ width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 1, height: img.naturalHeight || 1 });
    img.onerror = () => reject(new Error('Imagem inválida'));
    img.src = url;
  });

export const ImageOverlaySettings: React.FC = () => {
  const activeSettings = useActiveSettings();
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);
  const editScope = useEditorStore((s) => s.editScope);
  const canvasRes = useCanvasResolution();
  const inputRef = useRef<HTMLInputElement>(null);

  const overlays = activeSettings.overlays || [];
  const tW = canvasRes.width || 1080;
  const tH = canvasRes.height || 1920;

  const setOverlays = (next: OverlayImage[]) => updateVideoSettings({ overlays: next });

  const patchOverlay = (id: string, patch: Partial<OverlayImage>) =>
    setOverlays(overlays.map((o) => (o.id === id ? { ...o, ...patch } : o)));

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    const added: OverlayImage[] = [];
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      if (file.size > MAX_IMAGE_BYTES) {
        alert(`"${file.name}" tem mais de 15 MB. Use uma imagem menor.`);
        continue;
      }
      try {
        const url = await readAsDataUrl(file);
        const size = await loadImageSize(url);
        const aspect = size.width / size.height;
        const width = Math.round(Math.min(size.width, tW * 0.3));
        added.push({
          id: `ov-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          url,
          x: Math.round((tW - width) / 2),
          y: Math.round(tH * 0.05),
          width,
          aspect,
          opacity: 1,
        });
      } catch {
        alert(`Não foi possível ler a imagem "${file.name}".`);
      }
    }
    if (added.length > 0) setOverlays([...overlays, ...added]);
  };

  const numberField = (label: string, value: number, onChange: (v: number) => void) => (
    <div className="bg-surface border border-border rounded-lg p-1.5 focus-within:border-primary">
      <div className="text-[9px] uppercase font-bold text-slate-400 mb-0.5">{label}</div>
      <div className="flex items-center gap-1">
        <input
          type="number"
          value={value}
          onChange={(e) => {
            const n = parseInt(e.target.value, 10);
            if (!Number.isNaN(n)) onChange(n);
          }}
          className="w-full bg-transparent text-xs font-mono font-semibold text-white focus:outline-none"
        />
        <span className="text-[9px] text-slate-500 font-mono">px</span>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        onChange={handleFiles}
        className="hidden"
      />

      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <ImagePlus className="w-3.5 h-3.5 text-primary" />
          <span>Imagens</span>
        </label>
        <span className="text-[10px] text-slate-400 font-mono">
          {editScope === 'global' ? 'em todos os vídeos' : 'só neste vídeo'}
        </span>
      </div>

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="w-full flex items-center justify-center gap-2 py-2 rounded-lg border border-dashed border-primary/50 bg-primary/10 hover:bg-primary/20 text-xs font-semibold text-primary-light transition-colors"
      >
        <ImagePlus className="w-4 h-4" />
        Adicionar imagem (logo, selo, adesivo)
      </button>

      {overlays.length === 0 && (
        <p className="text-[10px] text-slate-500 leading-snug">
          A imagem fica por cima do vídeo e pode ser arrastada direto no editor. PNG com fundo transparente funciona melhor.
        </p>
      )}

      <div className="space-y-2.5">
        {overlays.map((o) => {
          const sizePct = Math.round((o.width / tW) * 100);
          return (
            <div key={o.id} className="rounded-lg border border-border bg-surface p-2 space-y-2">
              <div className="flex items-center gap-2">
                <img
                  src={o.url}
                  alt=""
                  className="w-9 h-9 rounded object-contain bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)] bg-[length:10px_10px] shrink-0"
                  draggable={false}
                />
                <span className="flex-1 min-w-0 truncate text-[11px] font-medium text-slate-200" title={o.name}>
                  {o.name}
                </span>
                <button
                  type="button"
                  onClick={() => patchOverlay(o.id, { x: Math.round((tW - o.width) / 2) })}
                  className="p-1 rounded hover:bg-surface-hover text-slate-400 hover:text-white"
                  title="Centralizar horizontalmente"
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setOverlays(overlays.filter((x) => x.id !== o.id))}
                  className="p-1 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-400"
                  title="Remover imagem"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Tamanho</span>
                  <span className="font-mono text-primary-light">{sizePct}% da largura</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={100}
                  value={Math.min(100, Math.max(2, sizePct))}
                  onChange={(e) => patchOverlay(o.id, { width: Math.max(8, Math.round((Number(e.target.value) / 100) * tW)) })}
                  aria-label="Tamanho da imagem"
                  className="w-full h-1.5 bg-surface-elevated rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Opacidade</span>
                  <span className="font-mono text-primary-light">{Math.round(o.opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={Math.round(o.opacity * 100)}
                  onChange={(e) => patchOverlay(o.id, { opacity: Number(e.target.value) / 100 })}
                  aria-label="Opacidade da imagem"
                  className="w-full h-1.5 bg-surface-elevated rounded-lg appearance-none cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {numberField('Posição X', o.x, (v) => patchOverlay(o.id, { x: v }))}
                {numberField('Posição Y', o.y, (v) => patchOverlay(o.id, { y: v }))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
