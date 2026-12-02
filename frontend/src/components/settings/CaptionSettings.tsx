// language: TypeScript, file: frontend/src/components/settings/CaptionSettings.tsx
import React, { useEffect, useRef, useState } from 'react';
import {
  useEditorStore,
  useActiveSettings,
  useSelectedVideoSettings,
  useEffectiveVideoSlot,
} from '../../store/useEditorStore';
import { parseSrtText } from '../../utils/srtParser';
import { API_BASE_URL } from '../../config';
import {
  Captions,
  Plus,
  Trash2,
  Move,
  AlignCenterHorizontal,
  FileText,
  Sparkles,
  Loader2,
  Copy,
  Check,
} from 'lucide-react';
import type { CaptionCue, CaptionPosition, VideoItem } from '../../types/editor';

const FONT_FAMILIES = ['Arial', 'Verdana', 'Georgia', 'Times New Roman'];

interface WhisperStatus {
  available: boolean;
  engine: string | null;
  device: string;
  models: string[];
  installCommand: string;
}

export const CaptionSettings: React.FC = () => {
  const settings = useActiveSettings();
  const selectedSettings = useSelectedVideoSettings();
  const updateVideoSettings = useEditorStore((state) => state.updateVideoSettings);
  const setVideoCaptionsForId = useEditorStore((state) => state.setVideoCaptionsForId);
  const editScope = useEditorStore((state) => state.editScope);
  const individualSettings = useEditorStore((state) => state.individualSettings);
  const videos = useEditorStore((state) => state.videos);
  const selectedVideoId = useEditorStore((state) => state.selectedVideoId);
  const videoSlot = useEffectiveVideoSlot();

  // When a video has AI-generated individual captions, always show and edit them cleanly
  const hasIndividualCaptions = Boolean(
    selectedVideoId && Array.isArray(individualSettings[selectedVideoId]?.captions)
  );
  const captions =
    hasIndividualCaptions && editScope === 'global'
      ? selectedSettings.captions || []
      : settings.captions || [];

  const saveCaptions = (nextCaptions: CaptionCue[]) => {
    if (hasIndividualCaptions && editScope === 'global' && selectedVideoId) {
      setVideoCaptionsForId(selectedVideoId, nextCaptions);
    } else {
      updateVideoSettings({ captions: nextCaptions });
    }
  };

  const srtInputRef = useRef<HTMLInputElement>(null);
  const [whisperStatus, setWhisperStatus] = useState<WhisperStatus | null>(null);
  const [aiModel, setAiModel] = useState('base');
  const [aiLang, setAiLang] = useState('pt');
  const [maxWords, setMaxWords] = useState(5);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessage, setAiMessage] = useState<string | null>(null);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const selectedVideo = videos.find((v) => v.id === selectedVideoId) || null;

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE_URL}/api/captions/status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setWhisperStatus(data);
      })
      .catch(() => {
        // backend offline
      });
    return () => {
      active = false;
    };
  }, []);

  const updateCaption = (index: number, patch: Partial<CaptionCue>) => {
    saveCaptions(captions.map((cue, cueIndex) => (cueIndex === index ? { ...cue, ...patch } : cue)));
  };

  const addCaption = () => {
    saveCaptions([...captions, { text: '', start: 0, end: 60 }]);
  };

  const removeCaption = (index: number) => {
    saveCaptions(captions.filter((_, cueIndex) => cueIndex !== index));
  };

  const handleImportSrt = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || '');
      const parsed = parseSrtText(content);
      if (parsed.length === 0) {
        setAiMessage('Nenhum trecho válido encontrado no arquivo .srt.');
      } else {
        updateVideoSettings({ captions: parsed });
        setAiMessage(`${parsed.length} trecho(s) importado(s) de "${file.name}".`);
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const transcribeOne = async (video: VideoItem): Promise<CaptionCue[]> => {
    let res: Response;
    if (video.localPath || video.serverFilename) {
      res = await fetch(`${API_BASE_URL}/api/captions/transcribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          localPath: video.localPath || null,
          serverFilename: video.serverFilename || null,
          modelSize: aiModel,
          language: aiLang,
          maxWordsPerCue: maxWords,
        }),
      });
    } else {
      let fileObj: File | null = video.file || null;
      if (!fileObj && video.blobUrl) {
        const blob = await (await fetch(video.blobUrl)).blob();
        fileObj = new File([blob], video.originalName || 'video.mp4', { type: blob.type || 'video/mp4' });
      }
      if (!fileObj) throw new Error(`Vídeo "${video.originalName}" indisponível.`);
      const fd = new FormData();
      fd.append('file', fileObj);
      fd.append('modelSize', aiModel);
      fd.append('language', aiLang);
      fd.append('maxWordsPerCue', String(maxWords));
      res = await fetch(`${API_BASE_URL}/api/captions/transcribe-upload`, {
        method: 'POST',
        body: fd,
      });
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Falha na transcrição Whisper.');
    }
    const data = await res.json();
    return Array.isArray(data.cues) ? data.cues : [];
  };

  const handleTranscribeCurrent = async () => {
    if (!selectedVideo) return;
    setAiBusy(true);
    setAiMessage(`Transcrevendo "${selectedVideo.originalName}"...`);
    try {
      const cues = await transcribeOne(selectedVideo);
      setVideoCaptionsForId(selectedVideo.id, cues);
      setAiMessage(`Pronto: ${cues.length} legenda(s) gerada(s) para este vídeo.`);
    } catch (err) {
      setAiMessage(err instanceof Error ? err.message : 'Erro ao transcrever vídeo.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleTranscribeBatch = async () => {
    if (videos.length === 0) return;
    setAiBusy(true);
    let okCount = 0;
    let errCount = 0;
    for (let i = 0; i < videos.length; i++) {
      const vid = videos[i];
      setAiMessage(`Transcrevendo ${i + 1}/${videos.length}: ${vid.originalName}...`);
      try {
        const cues = await transcribeOne(vid);
        setVideoCaptionsForId(vid.id, cues);
        okCount++;
      } catch {
        errCount++;
      }
    }
    setAiMessage(`Lote concluído: ${okCount} legendado(s)${errCount > 0 ? `, ${errCount} erro(s)` : ''}.`);
    setAiBusy(false);
  };

  const isCustomPosition =
    settings.captionPosition === 'custom' ||
    (settings.captionX !== undefined && settings.captionY !== undefined);

  return (
    <section className="space-y-3 rounded-xl border border-border bg-surface-elevated/70 p-3 select-none">
      <input
        ref={srtInputRef}
        type="file"
        accept=".srt,.vtt,text/plain"
        className="hidden"
        onChange={handleImportSrt}
      />

      <div className="flex items-center justify-between gap-1.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-300">
          <Captions className="h-3.5 w-3.5 text-primary" /> Legendas
        </h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => srtInputRef.current?.click()}
            className="flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-surface-hover hover:text-white"
            title="Importar legendas sincronizadas de um arquivo .srt"
          >
            <FileText className="h-3 w-3" /> Importar .SRT
          </button>
          <button
            type="button"
            onClick={addCaption}
            className="flex items-center gap-1 rounded-lg border border-border bg-surface px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-surface-hover hover:text-white"
          >
            <Plus className="h-3 w-3" /> Adicionar
          </button>
        </div>
      </div>

      {/* Whisper Local Auto-Captions Box */}
      <div className="rounded-lg border border-border bg-surface p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-purple-400" />
            Legendas Automáticas (Whisper IA)
          </span>
          {whisperStatus && (
            <span
              className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                whisperStatus.available
                  ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700/50'
                  : 'bg-amber-950/50 text-amber-300 border-amber-700/50'
              }`}
            >
              {whisperStatus.available
                ? `${whisperStatus.engine} (${whisperStatus.device.toUpperCase()})`
                : 'Requer instalação'}
            </span>
          )}
        </div>

        {whisperStatus && !whisperStatus.available ? (
          <div className="space-y-1.5 text-[10px] text-slate-400">
            <p>
              Para transcrever áudio automaticamente sem depender de API paga, instale o Whisper local no Python:
            </p>
            <div className="flex items-center gap-1.5">
              <code className="flex-1 rounded bg-surface-elevated border border-border px-2 py-1 font-mono text-amber-200 select-all">
                {whisperStatus.installCommand}
              </code>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(whisperStatus.installCommand);
                  setCopiedCmd(true);
                  window.setTimeout(() => setCopiedCmd(false), 1500);
                }}
                className="p-1.5 rounded border border-border bg-surface-elevated hover:bg-surface-hover text-slate-300"
                title="Copiar comando"
              >
                {copiedCmd ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5 text-[10px]">
              <label className="text-slate-400">
                Idioma
                <select
                  value={aiLang}
                  onChange={(e) => setAiLang(e.target.value)}
                  className="mt-0.5 w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-[11px] text-white"
                >
                  <option value="pt">Português</option>
                  <option value="en">Inglês</option>
                  <option value="es">Espanhol</option>
                  <option value="auto">Auto</option>
                </select>
              </label>
              <label className="text-slate-400">
                Modelo
                <select
                  value={aiModel}
                  onChange={(e) => setAiModel(e.target.value)}
                  className="mt-0.5 w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-[11px] text-white"
                >
                  <option value="tiny">tiny (rápido)</option>
                  <option value="base">base</option>
                  <option value="small">small</option>
                  <option value="medium">medium</option>
                </select>
              </label>
              <label className="text-slate-400">
                Palavras/bloco
                <input
                  type="number"
                  min={2}
                  max={12}
                  value={maxWords}
                  onChange={(e) => setMaxWords(Math.max(2, Math.min(12, Number(e.target.value) || 5)))}
                  className="mt-0.5 w-full rounded border border-border bg-surface-elevated px-1.5 py-1 text-[11px] font-mono text-white"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={aiBusy || !selectedVideo}
                onClick={() => void handleTranscribeCurrent()}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-purple-600/25 hover:bg-purple-600/35 border border-purple-500/40 text-[10px] font-semibold text-purple-200 disabled:opacity-40"
              >
                {aiBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                <span>Gerar (Este vídeo)</span>
              </button>
              <button
                type="button"
                disabled={aiBusy || videos.length === 0}
                onClick={() => void handleTranscribeBatch()}
                className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md bg-surface-elevated hover:bg-surface-hover border border-border text-[10px] font-semibold text-slate-200 disabled:opacity-40"
              >
                <span>Gerar Todos ({videos.length})</span>
              </button>
            </div>
          </div>
        )}

        {aiMessage && (
          <p className="text-[10px] text-sky-300 bg-sky-950/35 border border-sky-700/40 rounded px-2 py-1">
            {aiMessage}
          </p>
        )}
      </div>

      {captions.length === 0 ? (
        <p className="text-[10px] leading-relaxed text-slate-400">
          Adicione trechos manualmente, importe um arquivo <code className="text-slate-300">.srt</code> ou gere via Whisper IA.
        </p>
      ) : (
        <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
          {hasIndividualCaptions && editScope === 'global' && (
            <div className="text-[10px] text-purple-200 bg-purple-950/40 border border-purple-700/40 rounded-md px-2 py-1">
              Exibindo {captions.length} legenda(s) individuais deste vídeo.
            </div>
          )}
          {captions.map((cue, index) => (
            <div key={`${index}-${cue.start}`} className="space-y-2 rounded-lg border border-border bg-surface p-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-slate-400">Trecho {index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeCaption(index)}
                  aria-label={`Remover trecho ${index + 1}`}
                  className="rounded p-1 text-slate-500 hover:bg-rose-500/10 hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <textarea
                value={cue.text}
                onChange={(event) => updateCaption(index, { text: event.target.value })}
                placeholder="Digite a legenda"
                rows={2}
                className="w-full resize-y rounded-md border border-border bg-surface-elevated px-2 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-primary focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-slate-400">
                  Início (s)
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={cue.start}
                    onChange={(event) => updateCaption(index, { start: Math.max(0, Number(event.target.value)) })}
                    className="mt-1 w-full rounded-md border border-border bg-surface-elevated px-2 py-1.5 text-xs text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-400">
                  Fim (s)
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={cue.end}
                    onChange={(event) => updateCaption(index, { end: Math.max(0.1, Number(event.target.value)) })}
                    className="mt-1 w-full rounded-md border border-border bg-surface-elevated px-2 py-1.5 text-xs text-white"
                  />
                </label>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2 border-t border-border pt-2">
        <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          Fonte
          <select
            value={settings.captionFontFamily || 'Arial'}
            onChange={(event) => updateVideoSettings({ captionFontFamily: event.target.value })}
            className="mt-1 w-full rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-white"
          >
            {FONT_FAMILIES.map((family) => (
              <option key={family} value={family}>
                {family}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-slate-400">
          <label htmlFor="caption-size">Tamanho</label>
          <span className="font-mono text-primary-light">{settings.captionFontSize || 48} px</span>
        </div>
        <input
          id="caption-size"
          type="range"
          min="20"
          max="96"
          step="2"
          value={settings.captionFontSize || 48}
          onChange={(event) => updateVideoSettings({ captionFontSize: Number(event.target.value) })}
          className="w-full accent-primary"
        />

        <div className="grid grid-cols-2 gap-2">
          <label className="flex items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={settings.captionBold ?? true}
              onChange={(event) => updateVideoSettings({ captionBold: event.target.checked })}
              className="accent-primary"
            />
            Negrito
          </label>
          <label className="flex items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-slate-300">
            <input
              type="checkbox"
              checked={settings.captionBackground ?? true}
              onChange={(event) => updateVideoSettings({ captionBackground: event.target.checked })}
              className="accent-primary"
            />
            Fundo
          </label>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Cor da legenda"
            value={settings.captionColor || '#ffffff'}
            onChange={(event) => updateVideoSettings({ captionColor: event.target.value })}
            className="h-8 w-10 cursor-pointer rounded border border-border bg-transparent p-0.5"
          />
          <span className="text-xs text-slate-300">Cor do texto</span>
          <select
            aria-label="Posição da legenda"
            value={settings.captionPosition || 'bottom'}
            onChange={(event) => {
              const pos = event.target.value as CaptionPosition;
              if (pos === 'top' || pos === 'center' || pos === 'bottom') {
                updateVideoSettings({ captionPosition: pos, captionX: undefined, captionY: undefined });
              } else {
                updateVideoSettings({ captionPosition: 'custom' });
              }
            }}
            className="ml-auto rounded-md border border-border bg-surface px-2 py-1.5 text-xs text-white"
          >
            <option value="top">Topo</option>
            <option value="center">Centro</option>
            <option value="bottom">Base</option>
            <option value="custom">Livre (Arrastável)</option>
          </select>
        </div>

        <div className="rounded-lg bg-surface border border-border p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold">
              <Move className="w-3 h-3 text-primary" /> Posição na Tela
            </span>
            <button
              type="button"
              onClick={() => {
                const midX = Math.round((videoSlot.width - 400) / 2);
                updateVideoSettings({
                  captionPosition: 'custom',
                  captionX: Math.max(0, midX),
                });
              }}
              className="flex items-center gap-0.5 text-primary-light hover:text-white text-[10px]"
              title="Centralizar legenda horizontalmente"
            >
              <AlignCenterHorizontal className="w-3 h-3" /> Centralizar X
            </button>
          </div>

          <p className="text-[10px] text-slate-400 leading-snug">
            Arraste a legenda com o mouse direto no vídeo para posicioná-la em qualquer lugar.
          </p>

          {isCustomPosition && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="bg-surface-elevated border border-border rounded-lg p-1.5">
                <div className="text-[9px] uppercase font-bold text-slate-400 mb-0.5">Posição X</div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={settings.captionX ?? Math.round((videoSlot.width - 400) / 2)}
                    onChange={(e) =>
                      updateVideoSettings({ captionPosition: 'custom', captionX: parseInt(e.target.value, 10) || 0 })
                    }
                    className="w-full bg-transparent text-xs font-mono font-semibold text-white focus:outline-none"
                  />
                  <span className="text-[9px] text-slate-500 font-mono">px</span>
                </div>
              </div>

              <div className="bg-surface-elevated border border-border rounded-lg p-1.5">
                <div className="text-[9px] uppercase font-bold text-slate-400 mb-0.5">Posição Y</div>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={settings.captionY ?? Math.round(videoSlot.height * 0.8)}
                    onChange={(e) =>
                      updateVideoSettings({ captionPosition: 'custom', captionY: parseInt(e.target.value, 10) || 0 })
                    }
                    className="w-full bg-transparent text-xs font-mono font-semibold text-white focus:outline-none"
                  />
                  <span className="text-[9px] text-slate-500 font-mono">px</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
      <p className="text-[10px] text-slate-400">Os trechos e estilos seguem o escopo global ou individual selecionado.</p>
    </section>
  );
};
