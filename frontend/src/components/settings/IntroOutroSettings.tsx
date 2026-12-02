// language: TypeScript, file: frontend/src/components/settings/IntroOutroSettings.tsx
import React, { useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { API_BASE_URL } from '../../config';
import { Clapperboard, FolderOpen, Upload, Trash2, Loader2 } from 'lucide-react';

export const IntroOutroSettings: React.FC = () => {
  const introOutro = useEditorStore((s) => s.introOutro);
  const updateIntroOutro = useEditorStore((s) => s.updateIntroOutro);

  const [busySlot, setBusySlot] = useState<'intro' | 'outro' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const introInputRef = useRef<HTMLInputElement>(null);
  const outroInputRef = useRef<HTMLInputElement>(null);

  const uploadClip = async (slot: 'intro' | 'outro', file: File) => {
    setBusySlot(slot);
    setErrorMsg(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch(`${API_BASE_URL}/api/assets/upload-clip`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Falha ao enviar vinheta.');
      }
      const data = await res.json();
      if (slot === 'intro') {
        updateIntroOutro({
          introFilename: data.filename,
          introOriginalName: data.originalName,
          introLocalPath: null,
          introDuration: Number(data.duration) || 0,
        });
      } else {
        updateIntroOutro({
          outroFilename: data.filename,
          outroOriginalName: data.originalName,
          outroLocalPath: null,
          outroDuration: Number(data.duration) || 0,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao enviar clipe.');
    } finally {
      setBusySlot(null);
    }
  };

  const pickLocalClip = async (slot: 'intro' | 'outro') => {
    setBusySlot(slot);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/local/pick-file`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'video',
          title: slot === 'intro' ? 'Escolher Vinheta de Abertura (Intro)' : 'Escolher Vinheta Final (Outro)',
        }),
      });
      if (!res.ok) throw new Error('Servidor indisponível para abrir seletor local.');
      const data = await res.json();
      if (data.cancelled || !data.path) return;
      if (slot === 'intro') {
        updateIntroOutro({
          introFilename: null,
          introOriginalName: data.filename,
          introLocalPath: data.path,
          introDuration: Number(data.duration) || 0,
        });
      } else {
        updateIntroOutro({
          outroFilename: null,
          outroOriginalName: data.filename,
          outroLocalPath: data.path,
          outroDuration: Number(data.duration) || 0,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao escolher arquivo local.');
    } finally {
      setBusySlot(null);
    }
  };

  const renderSlot = (slot: 'intro' | 'outro', label: string, hint: string) => {
    const isIntro = slot === 'intro';
    const name = isIntro ? introOutro.introOriginalName : introOutro.outroOriginalName;
    const dur = isIntro ? introOutro.introDuration : introOutro.outroDuration;
    const isLocal = Boolean(isIntro ? introOutro.introLocalPath : introOutro.outroLocalPath);
    const hasClip = Boolean(
      isIntro
        ? introOutro.introFilename || introOutro.introLocalPath
        : introOutro.outroFilename || introOutro.outroLocalPath
    );
    const isBusy = busySlot === slot;

    return (
      <div className="rounded-lg border border-border bg-surface p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-200">{label}</p>
            <p className="text-[10px] text-slate-500">{hint}</p>
          </div>
          {hasClip && (
            <button
              type="button"
              onClick={() =>
                updateIntroOutro(
                  isIntro
                    ? { introFilename: null, introOriginalName: null, introLocalPath: null, introDuration: 0 }
                    : { outroFilename: null, outroOriginalName: null, outroLocalPath: null, outroDuration: 0 }
                )
              }
              className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
              title="Remover vinheta"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {hasClip ? (
          <div className="flex items-center justify-between gap-2 rounded-md bg-emerald-950/35 border border-emerald-700/40 px-2.5 py-1.5 text-[11px]">
            <span className="text-emerald-200 font-medium truncate" title={name || ''}>
              {name || 'clipe.mp4'}
            </span>
            <span className="font-mono text-[10px] text-emerald-300 shrink-0">
              {dur > 0 ? `${dur.toFixed(1)}s` : ''} {isLocal ? '• Disco' : ''}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void pickLocalClip(slot)}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border border-border bg-surface-elevated hover:bg-surface-hover text-[10px] font-semibold text-slate-200 disabled:opacity-40"
            >
              {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <FolderOpen className="w-3 h-3 text-amber-400" />}
              <span>Do PC (Local)</span>
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => (isIntro ? introInputRef : outroInputRef).current?.click()}
              className="flex items-center justify-center gap-1 py-1.5 px-2 rounded-md border border-border bg-surface-elevated hover:bg-surface-hover text-[10px] font-semibold text-slate-200 disabled:opacity-40"
            >
              <Upload className="w-3 h-3 text-primary" />
              <span>Enviar Clipe</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-2.5 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <input
        ref={introInputRef}
        type="file"
        accept=".mp4,.mov,.webm,.mkv,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadClip('intro', f);
          e.target.value = '';
        }}
      />
      <input
        ref={outroInputRef}
        type="file"
        accept=".mp4,.mov,.webm,.mkv,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void uploadClip('outro', f);
          e.target.value = '';
        }}
      />

      <p className="text-[10px] text-slate-400 leading-snug flex items-start gap-1.5">
        <Clapperboard className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
        <span>
          Anexe uma abertura (Intro) ou chamada final (Outro) para concatenar automaticamente em todos os vídeos do lote.
        </span>
      </p>

      {errorMsg && (
        <p className="text-[10px] text-rose-300 bg-rose-950/40 border border-rose-700/40 rounded px-2 py-1">
          {errorMsg}
        </p>
      )}

      {renderSlot('intro', 'Vinheta de Abertura (Intro)', 'Exibida antes de cada vídeo')}
      {renderSlot('outro', 'Vinheta Final / CTA (Outro)', 'Exibida ao final de cada vídeo')}
    </div>
  );
};
