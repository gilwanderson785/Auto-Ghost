import React, { useState, useEffect, useCallback } from 'react';
import { useEditorStore, useActiveBorderSettings } from '../../store/useEditorStore';
import { analyzeBordersClientSide } from '../../utils/videoUtils';
import { API_BASE_URL } from '../../config';
import { Sparkles, Scan, Check, CheckCheck, Loader2, CheckCircle2, Cpu } from 'lucide-react';

export const BorderRemovalSettings: React.FC = () => {
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);
  const videos = useEditorStore((s) => s.videos);
  const editScope = useEditorStore((s) => s.editScope);
  const activeBorderSettings = useActiveBorderSettings();
  const updateBorderSettings = useEditorStore((s) => s.updateBorderSettings);
  const applyDetectedCrop = useEditorStore((s) => s.applyDetectedCrop);
  const updateVideoServerFilename = useEditorStore((s) => s.updateVideoServerFilename);

  const [isScanning, setIsScanning] = useState(false);
  const [isDeepScanning, setIsDeepScanning] = useState(false);

  const selectedVideo = videos.find((v) => v.id === selectedVideoId);

  const handleSensitivityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    updateBorderSettings({ sensitivity: parseFloat(e.target.value) });
  };

  const runDetection = useCallback(async () => {
    const state = useEditorStore.getState();
    const currentVideos = state.videos;
    if (currentVideos.length === 0) return;
    setIsScanning(true);
    try {
      if (editScope === 'global') {
        const cropResults = new Map<string, { top: number; bottom: number; left: number; right: number }>();
        const CHUNK_SIZE = 8;
        for (let i = 0; i < currentVideos.length; i += CHUNK_SIZE) {
          const batch = currentVideos.slice(i, i + CHUNK_SIZE);
          const batchCrops = await Promise.all(
            batch.map(async (vid) => {
              if (!vid.thumbnail) return null;
              const crop = await analyzeBordersClientSide(
                vid.thumbnail,
                activeBorderSettings.detectBlack,
                activeBorderSettings.detectWhite,
                activeBorderSettings.sensitivity,
                vid.width,
                vid.height
              );
              return [vid.id, crop] as const;
            })
          );
          for (const entry of batchCrops) {
            if (entry) cropResults.set(entry[0], entry[1]);
          }
        }
        useEditorStore.setState((prev) => ({
          videos: prev.videos.map((v) =>
            cropResults.has(v.id) ? { ...v, detectedCrop: cropResults.get(v.id)! } : v
          ),
        }));
      } else {
        const currentSelected = currentVideos.find((v) => v.id === selectedVideoId);
        if (currentSelected && currentSelected.thumbnail) {
          const crop = await analyzeBordersClientSide(
            currentSelected.thumbnail,
            activeBorderSettings.detectBlack,
            activeBorderSettings.detectWhite,
            activeBorderSettings.sensitivity,
            currentSelected.width,
            currentSelected.height
          );
          applyDetectedCrop(currentSelected.id, crop, false);
        }
      }
    } catch (err) {
      console.error('Erro na detecção de bordas:', err);
    } finally {
      setIsScanning(false);
    }
  }, [
    editScope,
    selectedVideoId,
    activeBorderSettings.detectBlack,
    activeBorderSettings.detectWhite,
    activeBorderSettings.sensitivity,
    applyDetectedCrop,
  ]);

  // Multi-frame OpenCV border analysis on the backend (6 timestamps: 5%..95%)
  const runOpenCvMultiFrame = useCallback(async () => {
    if (!selectedVideo) return;
    setIsDeepScanning(true);
    try {
      let res: Response;
      if (selectedVideo.localPath) {
        res = await fetch(`${API_BASE_URL}/api/local/detect-borders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            localPath: selectedVideo.localPath,
            detectBlack: activeBorderSettings.detectBlack,
            detectWhite: activeBorderSettings.detectWhite,
            sensitivity: activeBorderSettings.sensitivity,
          }),
        });
      } else {
        let serverName = selectedVideo.serverFilename;
        if (!serverName) {
          let fileObj = selectedVideo.file || null;
          if (!fileObj && selectedVideo.blobUrl) {
            const blob = await (await fetch(selectedVideo.blobUrl)).blob();
            fileObj = new File([blob], selectedVideo.originalName || 'video.mp4', {
              type: blob.type || 'video/mp4',
            });
          }
          if (!fileObj) return;
          const fd = new FormData();
          fd.append('files', fileObj);
          const upRes = await fetch(`${API_BASE_URL}/api/videos/upload`, { method: 'POST', body: fd });
          if (!upRes.ok) throw new Error('Falha ao enviar vídeo para análise OpenCV.');
          const upJson = await upRes.json();
          serverName = upJson.uploaded?.[0]?.filename;
          if (serverName) updateVideoServerFilename(selectedVideo.id, serverName);
        }
        if (!serverName) return;

        const qs = new URLSearchParams({
          detect_black: String(activeBorderSettings.detectBlack),
          detect_white: String(activeBorderSettings.detectWhite),
          sensitivity: String(activeBorderSettings.sensitivity),
        });
        res = await fetch(
          `${API_BASE_URL}/api/videos/${encodeURIComponent(serverName)}/detect-borders?${qs.toString()}`
        );
      }
      if (!res.ok) throw new Error('Erro na análise multi-frame OpenCV.');
      const data = await res.json();
      applyDetectedCrop(
        selectedVideo.id,
        {
          top: Number(data.top) || 0,
          bottom: Number(data.bottom) || 0,
          left: Number(data.left) || 0,
          right: Number(data.right) || 0,
        },
        editScope === 'global'
      );
    } catch (err) {
      console.error('Falha na detecção OpenCV multi-frame:', err);
      await runDetection();
    } finally {
      setIsDeepScanning(false);
    }
  }, [
    selectedVideo,
    activeBorderSettings.detectBlack,
    activeBorderSettings.detectWhite,
    activeBorderSettings.sensitivity,
    editScope,
    applyDetectedCrop,
    updateVideoServerFilename,
    runDetection,
  ]);

  // Auto run detection when settings change and videos are loaded
  useEffect(() => {
    if (videos.length > 0 && activeBorderSettings.enabled) {
      const timer = window.setTimeout(() => {
        void runDetection();
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [videos.length, activeBorderSettings.enabled, runDetection]);

  const currentCrop = selectedVideo?.detectedCrop || activeBorderSettings.manualCrop || { top: 0, bottom: 0, left: 0, right: 0 };
  const hasDetectedBorder = currentCrop.top > 0 || currentCrop.bottom > 0 || currentCrop.left > 0 || currentCrop.right > 0;

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-accent-purple" />
          <span>Limpeza Automática de Bordas</span>
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void runOpenCvMultiFrame()}
            disabled={!selectedVideo || isDeepScanning || isScanning}
            title="Análise precisa OpenCV em 6 quadros distribuídos (5% a 95% do vídeo)"
            className="flex items-center gap-1 text-[10px] text-emerald-300 hover:text-white bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-700/50 px-2 py-0.5 rounded transition-colors disabled:opacity-40"
          >
            {isDeepScanning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Cpu className="w-3 h-3" />}
            <span>OpenCV 6x</span>
          </button>
          <button
            type="button"
            onClick={() => void runDetection()}
            disabled={!selectedVideo || isScanning}
            className="flex items-center gap-1 text-[11px] text-primary-light hover:text-white bg-primary/20 hover:bg-primary/30 px-2 py-0.5 rounded transition-colors disabled:opacity-40"
          >
            {isScanning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Scan className="w-3 h-3" />}
            <span>{isScanning ? 'Analisando...' : 'Re-analisar'}</span>
          </button>
        </div>
      </div>

      {/* Checkboxes */}
      <div className="space-y-2 text-xs">
        <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={activeBorderSettings.enabled}
            onChange={(e) => updateBorderSettings({ enabled: e.target.checked })}
            className="rounded border-border bg-surface text-primary focus:ring-0 cursor-pointer"
          />
          <span className="font-medium">Ativar remoção automática inteligente</span>
        </label>

        <div className="grid grid-cols-2 gap-2 pl-4">
          <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={activeBorderSettings.detectBlack}
              onChange={(e) => updateBorderSettings({ detectBlack: e.target.checked })}
              className="rounded border-border bg-surface text-primary focus:ring-0 cursor-pointer"
            />
            <span>Remover bordas pretas</span>
          </label>

          <label className="flex items-center gap-2 text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={activeBorderSettings.detectWhite}
              onChange={(e) => updateBorderSettings({ detectWhite: e.target.checked })}
              className="rounded border-border bg-surface text-primary focus:ring-0 cursor-pointer"
            />
            <span>Remover bordas brancas</span>
          </label>
        </div>
      </div>

      {/* Sensitivity Slider */}
      <div className="space-y-1 pt-1">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400">Sensibilidade do Corte</span>
          <span className="text-primary-light font-mono font-semibold">
            {Math.round(activeBorderSettings.sensitivity * 100)}%
          </span>
        </div>
        <input
          type="range"
          min="0.5"
          max="0.99"
          step="0.01"
          value={activeBorderSettings.sensitivity}
          onChange={handleSensitivityChange}
          className="w-full h-1.5 bg-surface rounded-lg appearance-none cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-500 font-mono">
          <span>Baixa (Corte Suave)</span>
          <span>Padrão (85%)</span>
          <span>Alta (Corte Profundo)</span>
        </div>
      </div>

      {/* Detected values feedback */}
      {hasDetectedBorder && activeBorderSettings.enabled && (
        <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-lg p-2 text-[11px] space-y-1">
          <div className="text-emerald-300 font-semibold flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Fundo e bordas cortadas automaticamente!</span>
          </div>
          <div className="text-emerald-200/80 font-mono text-[10px] flex justify-between">
            <span>Topo: {currentCrop.top}px</span>
            <span>Base: {currentCrop.bottom}px</span>
            <span>Esq: {currentCrop.left}px</span>
            <span>Dir: {currentCrop.right}px</span>
          </div>
        </div>
      )}

      {/* Visual Antes / Depois Preview Box (Section 16) */}
      <div className="pt-2 border-t border-border space-y-2">
        <div className="text-[10px] uppercase font-bold text-slate-400">
          Visualização do Recorte (Antes / Depois)
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* ANTES */}
          <div className="bg-surface rounded-lg p-2 border border-border text-center">
            <span className="text-[10px] font-bold text-slate-400 block mb-1">ANTES</span>
            <div className="relative aspect-[9/16] max-h-24 mx-auto rounded overflow-hidden bg-slate-900 border border-slate-700 flex items-center justify-center">
              {selectedVideo?.thumbnail ? (
                <img
                  src={selectedVideo.thumbnail}
                  alt="Antes"
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-[9px] text-slate-600">Sem vídeo</div>
              )}
              {/* Highlight fake or detected borders */}
              {hasDetectedBorder && (
                <div 
                  className="absolute inset-0 border-2 border-rose-500/60 bg-rose-500/20 pointer-events-none" 
                  title="Região de bordas identificadas"
                />
              )}
            </div>
            <span className="text-[9px] text-slate-500 font-mono mt-1 block">Com Bordas</span>
          </div>

          {/* DEPOIS */}
          <div className="bg-surface rounded-lg p-2 border border-border text-center">
            <span className="text-[10px] font-bold text-emerald-400 block mb-1">DEPOIS</span>
            <div className="relative aspect-[9/16] max-h-24 mx-auto rounded overflow-hidden bg-transparent border border-emerald-500/40 flex items-center justify-center">
              {selectedVideo?.thumbnail ? (
                <div className="relative w-full h-full overflow-hidden flex items-center justify-center">
                  <img
                    src={selectedVideo.thumbnail}
                    alt="Depois"
                    className="w-full h-full object-cover transition-transform"
                    style={
                      hasDetectedBorder && selectedVideo.height && selectedVideo.width
                        ? {
                            clipPath: `inset(${(currentCrop.top / selectedVideo.height) * 100}% ${(currentCrop.right / selectedVideo.width) * 100}% ${(currentCrop.bottom / selectedVideo.height) * 100}% ${(currentCrop.left / selectedVideo.width) * 100}%)`,
                            transform: `scale(${1 + ((currentCrop.top + currentCrop.bottom) / selectedVideo.height)})`
                          }
                        : undefined
                    }
                  />
                </div>
              ) : (
                <div className="text-[9px] text-slate-600">Sem vídeo</div>
              )}
            </div>
            <span className="text-[9px] text-emerald-400/90 font-mono mt-1 block">Bordas Removidas</span>
          </div>
        </div>

        {/* Action buttons */}
        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            onClick={() => {
              if (selectedVideo) {
                applyDetectedCrop(selectedVideo.id, currentCrop, false);
              }
            }}
            disabled={!selectedVideo}
            className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-surface hover:bg-surface-hover border border-border text-[11px] text-slate-200 transition-colors disabled:opacity-40"
          >
            <Check className="w-3 h-3 text-primary" />
            <span>Fixar neste</span>
          </button>

          <button
            onClick={() => {
              applyDetectedCrop('', currentCrop, true);
            }}
            className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-primary/20 hover:bg-primary/30 border border-primary/40 text-[11px] text-primary-light font-medium transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5 text-primary" />
            <span>Aplicar em todos</span>
          </button>
        </div>
      </div>
    </div>
  );
};
