// language: TypeScript, file: frontend/src/components/settings/StorageSettings.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { API_BASE_URL } from '../../config';
import { HardDrive, Trash2, RefreshCw, Loader2, CheckCircle2 } from 'lucide-react';

interface DirStats {
  files: number;
  bytes: number;
  mb: number;
}

interface StorageStats {
  uploads: DirStats;
  previews: DirStats;
  outputs: DirStats;
  templates: DirStats;
  jobs: DirStats;
  projects: DirStats;
  totalBytes: number;
  totalMB: number;
}

function formatMB(mb: number): string {
  if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
  return `${mb.toFixed(1)} MB`;
}

export const StorageSettings: React.FC = () => {
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  const fetchStorage = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/system/storage`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw new Error('status');
      const data: StorageStats = await res.json();
      setStats(data);
      setOffline(false);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchStorage();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchStorage]);

  const handleCleanup = async (fullCache: boolean) => {
    const promptMsg = fullCache
      ? 'Deseja apagar TODOS os arquivos temporários de uploads, prévias, saídas renderizadas e histórico de jobs do servidor? (Seus arquivos originais no PC não serão afetados.)'
      : 'Deseja limpar prévias convertidas, vídeos renderizados antigos e histórico de jobs?';
    if (!confirm(promptMsg)) return;

    setCleaning(true);
    setFeedback(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/system/cleanup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previewsOnly: !fullCache,
          uploads: fullCache,
          outputs: true,
          jobs: true,
        }),
      });
      if (!res.ok) throw new Error('Falha ao limpar cache');
      const data = await res.json();
      if (data.storage) setStats(data.storage);
      setFeedback(
        data.removedFiles > 0
          ? `Liberados ${formatMB(data.freedMB)} (${data.removedFiles} arquivo(s) removidos).`
          : 'Nenhum arquivo temporário para limpar.'
      );
    } catch {
      setFeedback('Não foi possível limpar o cache. Verifique se o backend está ativo.');
    } finally {
      setCleaning(false);
    }
  };

  return (
    <div className="space-y-2.5 text-xs select-none">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <HardDrive className="w-3.5 h-3.5 text-sky-400" />
          <span>Uso do cache local do backend</span>
        </span>
        <button
          type="button"
          onClick={() => void fetchStorage()}
          disabled={loading}
          className="p-1 rounded hover:bg-surface-hover text-slate-400 hover:text-white transition-colors"
          title="Atualizar uso de disco"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {offline ? (
        <p className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-700/40 rounded-lg p-2">
          Backend offline. Inicie o servidor para consultar ou limpar o cache.
        </p>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 gap-1.5 font-mono text-[11px]">
            <div className="rounded-lg border border-border bg-surface p-2">
              <span className="block text-[10px] text-slate-400">Uploads + Prévias</span>
              <span className="font-bold text-white">{formatMB(stats.uploads.mb)}</span>
              <span className="block text-[10px] text-slate-500">{stats.uploads.files} arq.</span>
            </div>
            <div className="rounded-lg border border-border bg-surface p-2">
              <span className="block text-[10px] text-slate-400">Saídas / Total</span>
              <span className="font-bold text-sky-300">{formatMB(stats.totalMB)}</span>
              <span className="block text-[10px] text-slate-500">
                {stats.outputs.files} saída(s) • {stats.jobs.files} job(s)
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-1.5">
            <button
              type="button"
              disabled={cleaning}
              onClick={() => void handleCleanup(false)}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-surface hover:bg-surface-hover border border-border text-xs font-medium text-slate-200 transition-colors disabled:opacity-50"
            >
              {cleaning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5 text-amber-400" />}
              <span>Limpar Prévias e Saídas Antigas</span>
            </button>

            <button
              type="button"
              disabled={cleaning}
              onClick={() => void handleCleanup(true)}
              className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-rose-950/30 hover:bg-rose-900/40 border border-rose-700/50 text-xs font-medium text-rose-200 transition-colors disabled:opacity-50"
            >
              {cleaning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5 text-rose-400" />}
              <span>Limpar Todo Cache do Servidor ({formatMB(stats.uploads.mb + stats.outputs.mb)})</span>
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center gap-2 text-slate-400 text-[11px] py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Calculando uso de disco...
        </div>
      )}

      {feedback && (
        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300 bg-emerald-950/35 border border-emerald-700/40 rounded-lg p-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
    </div>
  );
};
