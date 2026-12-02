// language: TypeScript, file: frontend/src/components/audio/BackgroundMusicSettings.tsx
import React, { useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { API_BASE_URL } from '../../config';
import { Disc3, FolderOpen, Upload, Trash2, Loader2, Volume2 } from 'lucide-react';

export const BackgroundMusicSettings: React.FC = () => {
  const bgMusic = useEditorStore((s) => s.bgMusic);
  const updateBgMusic = useEditorStore((s) => s.updateBgMusic);
  const clearBgMusic = useEditorStore((s) => s.clearBgMusic);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasTrack = Boolean(bgMusic.filename || bgMusic.localPath);

  const handleUpload = async (file: File) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE_URL}/api/assets/upload-audio`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Falha ao enviar música.');
      }
      const data = await res.json();
      updateBgMusic({
        enabled: true,
        filename: data.filename,
        originalName: data.originalName,
        localPath: null,
        previewUrl: `${API_BASE_URL}${data.url}`,
        duration: Number(data.duration) || 0,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar áudio.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickLocal = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/local/pick-file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'audio',
          title: 'Escolher Música de Fundo (MP3/WAV)',
        }),
      });
      if (!res.ok) throw new Error('Servidor indisponível para abrir seletor de arquivos.');
      const data = await res.json();
      if (data.cancelled || !data.path) return;
      updateBgMusic({
        enabled: true,
        filename: null,
        originalName: data.filename,
        localPath: data.path,
        previewUrl: data.streamUrl ? `${API_BASE_URL}${data.streamUrl}` : null,
        duration: Number(data.duration) || 0,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao selecionar áudio local.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-xl border border-border bg-surface-elevated/60 p-3 space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUpload(f);
          e.target.value = '';
        }}
      />

      <header className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Disc3 className="w-4 h-4 text-emerald-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Música de Fundo (Em Lote)
          </h3>
        </div>
        {hasTrack && (
          <input
            type="checkbox"
            role="switch"
            aria-label="Ativar música de fundo"
            checked={bgMusic.enabled}
            onChange={(e) => updateBgMusic({ enabled: e.target.checked })}
            className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-emerald-500 relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
          />
        )}
      </header>

      <p className="text-[10px] text-slate-400 leading-snug">
        Mistura uma trilha MP3/WAV em todos os vídeos do lote com volume separado, loop automático e fade-out no final.
      </p>

      {errorMsg && (
        <p className="text-[10px] text-rose-300 bg-rose-950/40 border border-rose-700/40 rounded px-2 py-1">
          {errorMsg}
        </p>
      )}

      {!hasTrack ? (
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePickLocal()}
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[11px] font-semibold text-slate-200 disabled:opacity-40"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5 text-amber-400" />}
            <span>Escolher do PC</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-[11px] font-semibold text-slate-200 disabled:opacity-40"
          >
            <Upload className="w-3.5 h-3.5 text-sky-400" />
            <span>Enviar MP3/WAV</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-700/40 bg-emerald-950/30 px-2.5 py-2">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-200 truncate" title={bgMusic.originalName || ''}>
                {bgMusic.originalName || 'trilha.mp3'}
              </p>
              <p className="text-[10px] font-mono text-emerald-300/80">
                {bgMusic.duration > 0 ? `${Math.round(bgMusic.duration)}s` : 'Áudio pronto'}
                {bgMusic.localPath ? ' • Disco local' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={clearBgMusic}
              className="p-1.5 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
              title="Remover música de fundo"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          {bgMusic.previewUrl && (
            <audio controls src={bgMusic.previewUrl} className="w-full h-8 opacity-90" />
          )}

          <div className="space-y-2">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300 flex items-center gap-1">
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  Volume da música
                </span>
                <span className="font-mono text-[11px] font-bold text-emerald-300">{bgMusic.volume}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={bgMusic.volume}
                onChange={(e) => updateBgMusic({ volume: Number(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="text-slate-300">Fade-out no final</span>
                <span className="font-mono text-[11px] text-slate-300">
                  {bgMusic.fadeOutSeconds === 0 ? 'Desligado' : `${bgMusic.fadeOutSeconds.toFixed(1)}s`}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={5}
                step={0.5}
                value={bgMusic.fadeOutSeconds}
                onChange={(e) => updateBgMusic({ fadeOutSeconds: parseFloat(e.target.value) })}
                className="w-full h-1.5 bg-surface rounded-lg cursor-pointer accent-emerald-500"
              />
            </div>

            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer pt-0.5">
              <span>Repetir em loop se o vídeo for maior</span>
              <input
                type="checkbox"
                checked={bgMusic.loop}
                onChange={(e) => updateBgMusic({ loop: e.target.checked })}
                className="accent-emerald-500"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
};
