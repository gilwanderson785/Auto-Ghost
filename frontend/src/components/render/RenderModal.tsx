// language: TypeScript, file: frontend/src/components/render/RenderModal.tsx
import React, { useState, useRef } from 'react';
import {
  useEditorStore,
  effectiveFilters,
  effectiveAudio,
  useCanvasResolution,
  computeQualityDimensions,
  previewExportFilename,
} from '../../store/useEditorStore';
import { QualitySettings } from '../settings/QualitySettings';
import type { ExportNamingMode, OverlayImage } from '../../types/editor';
import confetti from 'canvas-confetti';
import JSZip from 'jszip';
import { API_BASE_URL } from '../../config';
import {
  X,
  Play,
  Pause,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  Download,
  Cpu,
  FileArchive,
  ShieldCheck,
  MonitorPlay,
  Image as ImageIcon,
  RotateCcw,
  UploadCloud,
  FolderOpen,
  FolderOutput,
  FileSignature,
  Fingerprint,
  Disc3,
  Clapperboard,
  ExternalLink,
} from 'lucide-react';

const UPLOAD_CHUNK_SIZE = 5;
const nowStamp = () => Date.now();

const dataUrlToFile = async (url: string, name: string): Promise<File> => {
  const blob = await (await fetch(url)).blob();
  const ext = blob.type === 'image/jpeg' ? '.jpg' : blob.type === 'image/webp' ? '.webp' : '.png';
  const base = name.replace(/\.[^.]+$/, '') || 'imagem';
  return new File([blob], `${base}${ext}`, { type: blob.type || 'image/png' });
};

function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `~${hrs}h ${mins % 60}m`;
  }
  return mins > 0 ? `~${mins}m ${secs}s` : `~${secs}s`;
}

export const RenderModal: React.FC = () => {
  const isRenderModalOpen = useEditorStore((s) => s.isRenderModalOpen);
  const setRenderModalOpen = useEditorStore((s) => s.setRenderModalOpen);
  const editorMode = useEditorStore((s) => s.editorMode);
  const setEditorMode = useEditorStore((s) => s.setEditorMode);
  const directConfig = useEditorStore((s) => s.directConfig);
  const exportQuality = useEditorStore((s) => s.exportQuality);
  const videos = useEditorStore((s) => s.videos);
  const template = useEditorStore((s) => s.template);
  const cover = useEditorStore((s) => s.cover);
  const videoSlot = useEditorStore((s) => s.videoSlot);
  const canvasRes = useCanvasResolution();
  const outputDims = computeQualityDimensions(canvasRes.width, canvasRes.height, exportQuality);
  const isDirect = editorMode === 'direct';
  const globalSettings = useEditorStore((s) => s.globalSettings);
  const individualSettings = useEditorStore((s) => s.individualSettings);
  const updateVideoStatus = useEditorStore((s) => s.updateVideoStatus);
  const stripMetadata = useEditorStore((s) => s.stripMetadata);
  const filters = useEditorStore((s) => s.filters);
  const individualFilters = useEditorStore((s) => s.individualFilters);
  const audio = useEditorStore((s) => s.audio);
  const individualAudio = useEditorStore((s) => s.individualAudio);
  const projectName = useEditorStore((s) => s.projectName);
  const globalBorderDetection = useEditorStore((s) => s.globalBorderDetection);
  const updateVideoServerFilename = useEditorStore((s) => s.updateVideoServerFilename);

  const antiFingerprint = useEditorStore((s) => s.antiFingerprint);
  const exportNaming = useEditorStore((s) => s.exportNaming);
  const updateExportNaming = useEditorStore((s) => s.updateExportNaming);
  const outputDirectory = useEditorStore((s) => s.outputDirectory);
  const setOutputDirectory = useEditorStore((s) => s.setOutputDirectory);
  const bgMusic = useEditorStore((s) => s.bgMusic);
  const introOutro = useEditorStore((s) => s.introOutro);

  const [concurrentWorkers, setConcurrentWorkers] = useState<number>(3);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [isPickingFolder, setIsPickingFolder] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [etaSeconds, setEtaSeconds] = useState<number | null>(null);
  const [lastOutputDir, setLastOutputDir] = useState<string | null>(null);
  const isCancelledRef = useRef<boolean>(false);
  const lastJobIdRef = useRef<string | null>(null);

  if (!isRenderModalOpen) return null;

  const selectedVideos = videos.filter((v) => v.enabledForRender !== false);
  const total = selectedVideos.length;
  const finished = selectedVideos.filter((v) => v.status === 'done').length;
  const processing = selectedVideos.filter((v) => v.status === 'processing').length;
  const waiting = selectedVideos.filter((v) => v.status === 'waiting' || v.status === 'ready').length;
  const errors = selectedVideos.filter((v) => v.status === 'error').length;

  const processingFraction = selectedVideos
    .filter((v) => v.status === 'processing')
    .reduce((acc, v) => acc + Math.max(0, Math.min(99, v.progress || 0)) / 100, 0);
  const percentage =
    total > 0 ? Math.min(100, Math.round(((finished + errors + processingFraction) / total) * 100)) : 0;

  const hasBgMusic = Boolean(bgMusic.enabled && (bgMusic.filename || bgMusic.localPath));
  const hasIntroOutro = Boolean(
    introOutro.introFilename || introOutro.introLocalPath || introOutro.outroFilename || introOutro.outroLocalPath
  );

  const handlePickOutputFolder = async () => {
    setIsPickingFolder(true);
    try {
      const res = await fetch(`${API_BASE_URL}/api/local/pick-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Escolher pasta de saída dos vídeos editados',
          initialDir: outputDirectory || undefined,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data.cancelled && data.path) {
        setOutputDirectory(data.path);
      }
    } finally {
      setIsPickingFolder(false);
    }
  };

  const handleOpenOutputFolder = async () => {
    const dir = lastOutputDir || outputDirectory.trim();
    if (!dir) return;
    try {
      await fetch(`${API_BASE_URL}/api/local/open-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: dir }),
      });
    } catch {
      // ignore
    }
  };

  const startBatchProcess = async (onlyErrors: boolean = false) => {
    const queueCandidates = onlyErrors
      ? selectedVideos.filter((v) => v.status === 'error')
      : selectedVideos.filter((v) => v.status !== 'done');

    if (queueCandidates.length === 0) return;

    setIsRunning(true);
    setEtaSeconds(null);
    setUploadProgress(null);
    setLastOutputDir(null);
    isCancelledRef.current = false;
    lastJobIdRef.current = null;

    queueCandidates.forEach((v) => {
      updateVideoStatus(v.id, 'waiting', 0, undefined);
    });

    const pendingQueue = queueCandidates.map((v) => ({ ...v }));

    let backendActive = false;
    try {
      const health = await fetch(`${API_BASE_URL}/api/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(1500),
      });
      if (health.ok) backendActive = true;
    } catch {
      backendActive = false;
    }

    if (backendActive) {
      try {
        let serverTemplateFilename = !isDirect ? template?.filename || null : null;
        if (!isDirect && template) {
          if (template.file) {
            const tplData = new FormData();
            tplData.append('file', template.file);
            const tplRes = await fetch(`${API_BASE_URL}/api/templates/upload`, {
              method: 'POST',
              body: tplData,
            });
            if (!tplRes.ok) throw new Error('Não foi possível enviar o template ao renderizador.');
            serverTemplateFilename = (await tplRes.json()).filename;
          } else if (template.url?.startsWith('data:image/')) {
            const tplRes = await fetch(`${API_BASE_URL}/api/templates/upload-base64`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url: template.url, filename: template.filename }),
            });
            if (!tplRes.ok) throw new Error('Não foi possível enviar o template ao renderizador.');
            serverTemplateFilename = (await tplRes.json()).filename;
          } else if (!serverTemplateFilename) {
            throw new Error('O template selecionado não está disponível para renderização.');
          }
        }

        let serverCoverFilename = cover?.filename || null;
        if (cover?.file) {
          const coverData = new FormData();
          coverData.append('file', cover.file);
          const coverRes = await fetch(`${API_BASE_URL}/api/templates/upload`, {
            method: 'POST',
            body: coverData,
          });
          if (!coverRes.ok) throw new Error('Não foi possível enviar a capa ao renderizador.');
          serverCoverFilename = (await coverRes.json()).filename;
        } else if (cover?.url?.startsWith('data:image/')) {
          const coverRes = await fetch(`${API_BASE_URL}/api/templates/upload-base64`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url: cover.url, filename: cover.filename }),
          });
          if (!coverRes.ok) throw new Error('Não foi possível enviar a capa ao renderizador.');
          serverCoverFilename = (await coverRes.json()).filename;
        }

        const overlayFiles: Record<string, string> = {};
        const allOverlays = [
          ...(globalSettings.overlays || []),
          ...pendingQueue.flatMap((v) => individualSettings[v.id]?.overlays || []),
        ];
        for (const overlay of allOverlays) {
          if (overlayFiles[overlay.id]) continue;
          const imageData = new FormData();
          imageData.append('file', await dataUrlToFile(overlay.url, overlay.name));
          const imageRes = await fetch(`${API_BASE_URL}/api/templates/upload`, {
            method: 'POST',
            body: imageData,
          });
          if (!imageRes.ok) throw new Error(`Não foi possível enviar a imagem "${overlay.name}" ao renderizador.`);
          overlayFiles[overlay.id] = (await imageRes.json()).filename;
        }
        const toPayloadOverlays = (list: OverlayImage[] | undefined) =>
          (list || [])
            .filter((o) => overlayFiles[o.id])
            .map((o) => ({
              id: o.id,
              filename: overlayFiles[o.id],
              x: o.x,
              y: o.y,
              width: o.width,
              opacity: o.opacity,
            }));

        // Only upload videos that are NOT local-disk files and do NOT have a serverFilename yet
        const videosNeedingUpload = pendingQueue.filter((item) => !item.localPath && !item.serverFilename);
        if (videosNeedingUpload.length > 0) {
          setUploadProgress({ done: 0, total: videosNeedingUpload.length });
          let uploadedCount = 0;

          for (let i = 0; i < videosNeedingUpload.length; i += UPLOAD_CHUNK_SIZE) {
            if (isCancelledRef.current) break;
            const chunk = videosNeedingUpload.slice(i, i + UPLOAD_CHUNK_SIZE);
            const chunkFormData = new FormData();
            const chunkItems: typeof pendingQueue = [];

            for (const item of chunk) {
              let blobToUpload: Blob | null = item.file || null;
              if (!blobToUpload && item.blobUrl) {
                try {
                  const resp = await fetch(item.blobUrl);
                  blobToUpload = await resp.blob();
                } catch {
                  // ignore
                }
              }
              if (blobToUpload) {
                const fileObj = new File([blobToUpload], item.originalName, {
                  type: blobToUpload.type || 'video/mp4',
                });
                chunkFormData.append('files', fileObj);
                chunkItems.push(item);
              }
            }

            if (chunkItems.length > 0) {
              const upRes = await fetch(`${API_BASE_URL}/api/videos/upload`, {
                method: 'POST',
                body: chunkFormData,
              });
              if (!upRes.ok) throw new Error('Não foi possível enviar os vídeos ao renderizador.');
              const upData = await upRes.json();
              if (!Array.isArray(upData.uploaded) || upData.uploaded.length !== chunkItems.length) {
                throw new Error('O renderizador recebeu apenas parte dos vídeos.');
              }
              upData.uploaded.forEach((upItem: { filename?: string }, idx: number) => {
                const matched = chunkItems[idx];
                if (matched && upItem.filename) {
                  updateVideoServerFilename(matched.id, upItem.filename);
                  matched.serverFilename = upItem.filename;
                }
              });
            }

            uploadedCount += chunk.length;
            setUploadProgress({ done: uploadedCount, total: videosNeedingUpload.length });
          }
          setUploadProgress(null);
        }

        if (isCancelledRef.current) {
          setIsRunning(false);
          return;
        }

        if (pendingQueue.some((item) => !item.localPath && !item.serverFilename && !item.filename)) {
          throw new Error('Um ou mais vídeos não estão disponíveis para o renderizador.');
        }

        const effectiveSlotPayload =
          isDirect && directConfig.fillFrame
            ? { x: 0, y: 0, width: canvasRes.width, height: canvasRes.height }
            : videoSlot;

        const batchPayload = {
          projectId: `proj-${nowStamp()}`,
          projectConfig: {
            project: {
              name: projectName,
              resolution: {
                width: canvasRes.width || 1080,
                height: canvasRes.height || 1920,
              },
            },
            editorMode,
            useOriginalResolution: isDirect && directConfig.resolutionMode === 'original',
            backgroundColor: directConfig.backgroundColor,
            fillFrame: isDirect && directConfig.fillFrame,
            exportQuality,
            template:
              !isDirect && template
                ? {
                    filename: serverTemplateFilename || template.filename,
                    url: template.url,
                    width: template.width,
                    height: template.height,
                  }
                : null,
            cover: cover && serverCoverFilename ? { filename: serverCoverFilename } : null,
            videoSlot: effectiveSlotPayload,
            videoSettings: { ...globalSettings, overlays: toPayloadOverlays(globalSettings.overlays) },
            borderDetection: globalBorderDetection,
            antiFingerprint,
            exportNaming,
            outputDirectory: outputDirectory.trim() || null,
            bgMusic: {
              enabled: bgMusic.enabled,
              filename: bgMusic.filename,
              originalName: bgMusic.originalName,
              localPath: bgMusic.localPath,
              volume: bgMusic.volume,
              loop: bgMusic.loop,
              fadeOutSeconds: bgMusic.fadeOutSeconds,
            },
            introOutro: {
              introFilename: introOutro.introFilename,
              introOriginalName: introOutro.introOriginalName,
              introLocalPath: introOutro.introLocalPath,
              outroFilename: introOutro.outroFilename,
              outroOriginalName: introOutro.outroOriginalName,
              outroLocalPath: introOutro.outroLocalPath,
            },
            individualSettings: Object.fromEntries(
              pendingQueue.map((v) => {
                const rawInd = individualSettings[v.id] || {};
                const indSet = rawInd.overlays
                  ? { ...rawInd, overlays: toPayloadOverlays(rawInd.overlays) }
                  : rawInd;
                const indBorder = useEditorStore.getState().individualBorderDetections[v.id];
                return [
                  v.id,
                  indBorder?.manualCrop ? { ...indSet, manualCrop: indBorder.manualCrop } : indSet,
                ];
              })
            ),
            videos: pendingQueue.map((v) => ({
              id: v.id,
              filename: v.serverFilename || v.filename,
              localPath: v.localPath || null,
              originalName: v.originalName,
              size: v.size,
              duration: v.duration,
              width: v.width,
              height: v.height,
              detectedCrop: v.detectedCrop,
            })),
            stripMetadata,
            filters,
            individualFilters: Object.fromEntries(
              pendingQueue
                .filter((v) => individualFilters[v.id])
                .map((v) => [v.id, effectiveFilters(filters, individualFilters, v.id)])
            ),
            audio,
            individualAudio: Object.fromEntries(
              pendingQueue
                .filter((v) => individualAudio[v.id])
                .map((v) => [v.id, effectiveAudio(audio, individualAudio, v.id)])
            ),
          },
          concurrentWorkers,
        };

        const batchRes = await fetch(`${API_BASE_URL}/api/render/batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(batchPayload),
        });

        if (!batchRes.ok) {
          throw new Error('Falha ao iniciar job de renderização no backend');
        }

        const batchData = await batchRes.json();
        const jobId = batchData.jobId;
        lastJobIdRef.current = jobId;

        let backendRenderFailed = false;
        let backendRenderComplete = false;
        while (!isCancelledRef.current) {
          await new Promise((r) => setTimeout(r, 500));
          if (isCancelledRef.current) break;

          const statusRes = await fetch(`${API_BASE_URL}/api/render/status/${jobId}`);
          if (!statusRes.ok) throw new Error('Falha ao consultar o processamento. Tente novamente com o servidor ativo.');

          const statusData = await statusRes.json();
          setEtaSeconds(typeof statusData.etaSeconds === 'number' ? statusData.etaSeconds : null);
          if (statusData.outputDirectory) {
            setLastOutputDir(String(statusData.outputDirectory));
          }

          if (statusData.cancelled) {
            throw new Error('Processamento cancelado. Vídeos ainda aguardando não foram iniciados.');
          }
          let allFinished = true;

          for (const item of pendingQueue) {
            const itemStatus = statusData.items?.[item.id];
            if (itemStatus) {
              if (itemStatus.status === 'processing') {
                allFinished = false;
                updateVideoStatus(item.id, 'processing', Number(itemStatus.progress) || 1);
              } else if (itemStatus.status === 'done') {
                const dlUrl = `${API_BASE_URL}${itemStatus.downloadUrl}`;
                updateVideoStatus(
                  item.id,
                  'done',
                  100,
                  undefined,
                  dlUrl,
                  itemStatus.outputFilename,
                  itemStatus.coverUrl ? `${API_BASE_URL}${itemStatus.coverUrl}` : undefined,
                  itemStatus.coverFilename,
                  itemStatus.outputPath
                );
              } else if (itemStatus.status === 'error') {
                backendRenderFailed = true;
                updateVideoStatus(item.id, 'error', 0, itemStatus.error || 'Erro na codificação');
              } else {
                allFinished = false;
              }
            } else {
              allFinished = false;
            }
          }

          if (allFinished || statusData.finished + statusData.errors >= statusData.total) {
            backendRenderComplete = statusData.finished + statusData.errors >= statusData.total;
            break;
          }
        }

        if (!isCancelledRef.current && (!backendRenderComplete || backendRenderFailed)) {
          throw new Error('O servidor não concluiu todos os vídeos. Consulte os erros da fila e tente novamente.');
        }

        setEtaSeconds(null);
        setIsRunning(false);
        if (!isCancelledRef.current && backendRenderComplete && !backendRenderFailed) {
          try {
            confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
          } catch {
            // silent
          }
        }
        return;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Falha na renderização pelo servidor.';
        for (const item of pendingQueue) {
          const current = useEditorStore.getState().videos.find((video) => video.id === item.id);
          if (current?.status !== 'done' && current?.status !== 'error') {
            updateVideoStatus(item.id, 'error', 0, message);
          }
        }
      }
    } else {
      for (const item of pendingQueue) {
        updateVideoStatus(
          item.id,
          'error',
          0,
          'Renderizador indisponível. Inicie o backend com start_all.bat e tente novamente.'
        );
      }
    }
    setUploadProgress(null);
    setEtaSeconds(null);
    setIsRunning(false);
  };

  const stopBatchProcess = async () => {
    isCancelledRef.current = true;
    if (lastJobIdRef.current) {
      try {
        await fetch(`${API_BASE_URL}/api/render/cancel/${lastJobIdRef.current}`, { method: 'POST' });
      } catch {
        // local cancel still halts polling
      }
    }
    setUploadProgress(null);
    setEtaSeconds(null);
    setIsRunning(false);
  };

  const handleDownloadAllZip = async () => {
    const finishedVideos = selectedVideos.filter((v) => v.status === 'done' && v.outputBlobUrl);
    if (finishedVideos.length === 0) return;

    setIsZipping(true);
    try {
      if (lastJobIdRef.current) {
        try {
          const zipRes = await fetch(`${API_BASE_URL}/api/render/download-zip/${lastJobIdRef.current}`);
          if (zipRes.ok) {
            const blob = await zipRes.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `videos_processados_${nowStamp()}.zip`;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
            return;
          }
        } catch {
          // fallback to JSZip
        }
      }

      const zip = new JSZip();
      for (const vid of finishedVideos) {
        if (!vid.outputBlobUrl) continue;
        const res = await fetch(vid.outputBlobUrl);
        const blob = await res.blob();
        zip.file(vid.outputFilename || `${vid.originalName}.mp4`, blob);
        if (vid.outputCoverUrl) {
          const coverRes = await fetch(vid.outputCoverUrl);
          if (coverRes.ok) zip.file(vid.outputCoverFilename || `${vid.originalName}_capa.jpg`, await coverRes.blob());
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `videos_processados_${nowStamp()}.zip`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      console.error('Erro ao gerar ZIP:', err);
    } finally {
      setIsZipping(false);
    }
  };

  const etaLabel = formatEta(etaSeconds);
  const samplePreviewNames = selectedVideos
    .slice(0, 2)
    .map((v, idx) => previewExportFilename(v.originalName, idx, exportNaming));
  const resolvedOutDir = lastOutputDir || outputDirectory.trim();

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/80 backdrop-blur-md select-none">
      <div className="bg-surface border border-border w-full max-w-4xl max-h-[92vh] rounded-2xl flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border bg-surface-elevated">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white uppercase tracking-wider">
                Processamento em Massa
              </h2>
              <p className="text-xs text-slate-400">
                {total < videos.length
                  ? `Renderizando ${total} de ${videos.length} vídeos selecionados • `
                  : `Renderização em lote de ${total} vídeo(s) • `}
                {isDirect
                  ? `Sem Template (${
                      exportQuality === 'original'
                        ? directConfig.resolutionMode === 'original'
                          ? 'Resolução Original'
                          : `${canvasRes.width}×${canvasRes.height}`
                        : `${exportQuality} • ${outputDims.width}×${outputDims.height}`
                    })`
                  : `Com Template (${
                      exportQuality === 'original'
                        ? `${canvasRes.width}×${canvasRes.height}`
                        : `${exportQuality} • ${outputDims.width}×${outputDims.height}`
                    })`}
              </p>
            </div>
          </div>

          <button
            onClick={() => setRenderModalOpen(false)}
            className="p-2 hover:bg-surface-hover rounded-xl text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 flex-1 overflow-y-auto">
          {/* Summary Metric Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-surface-elevated p-3 rounded-xl border border-border">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Selecionados</span>
              <p className="text-xl font-bold font-mono text-white mt-0.5">{total}</p>
            </div>

            <div className="bg-surface-elevated p-3 rounded-xl border border-border">
              <span className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Finalizados
              </span>
              <p className="text-xl font-bold font-mono text-emerald-400 mt-0.5">{finished}</p>
            </div>

            <div className="bg-surface-elevated p-3 rounded-xl border border-border">
              <span className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold flex items-center gap-1">
                <Loader2 className={`w-3 h-3 ${processing > 0 ? 'animate-spin' : ''}`} /> Processando
              </span>
              <p className="text-xl font-bold font-mono text-amber-400 mt-0.5">{processing}</p>
            </div>

            <div className="bg-surface-elevated p-3 rounded-xl border border-border">
              <span className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Clock className="w-3 h-3" /> Aguardando
              </span>
              <p className="text-xl font-bold font-mono text-slate-300 mt-0.5">{waiting}</p>
            </div>

            <div className="bg-surface-elevated p-3 rounded-xl border border-border">
              <span className="text-[11px] uppercase tracking-wider text-rose-400 font-semibold flex items-center gap-1">
                <AlertCircle className="w-3 h-3" /> Erros
              </span>
              <p className="text-xl font-bold font-mono text-rose-400 mt-0.5">{errors}</p>
            </div>
          </div>

          {uploadProgress && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-sky-950/40 border border-sky-700/50 text-xs text-sky-200">
              <span className="flex items-center gap-2 font-semibold">
                <UploadCloud className="w-4 h-4 text-sky-400 animate-pulse" />
                Enviando vídeos em lotes seguros ao servidor...
              </span>
              <span className="font-mono font-bold text-sky-300">
                {uploadProgress.done} / {uploadProgress.total}
              </span>
            </div>
          )}

          {/* Progress Bar with ETA */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-slate-300">Progresso Geral do Lote</span>
              <div className="flex items-center gap-3">
                {isRunning && etaLabel && (
                  <span className="text-[11px] font-mono text-slate-400">
                    Restante: <strong className="text-slate-200">{etaLabel}</strong>
                  </span>
                )}
                <span className="text-primary-light font-mono text-sm">{percentage}%</span>
              </div>
            </div>
            <div className="w-full h-3 bg-surface-elevated rounded-full overflow-hidden border border-border p-0.5">
              <div
                style={{ width: `${percentage}%` }}
                className="h-full bg-gradient-to-r from-primary to-accent-purple rounded-full transition-all duration-300 shadow-glow-primary"
              />
            </div>
          </div>

          {/* Export Quality Selector */}
          <QualitySettings disabled={isRunning} compact />

          {/* Local Output Directory + Bulk Naming Panel */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Local Windows Output Folder */}
            <div className="rounded-xl border border-border bg-surface-elevated/60 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <FolderOutput className="w-3.5 h-3.5 text-emerald-400" />
                  Pasta de Saída no PC (Zero ZIP)
                </span>
                {outputDirectory && (
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => setOutputDirectory('')}
                    className="text-[10px] text-slate-400 hover:text-rose-300 disabled:opacity-40"
                  >
                    Limpar
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  disabled={isRunning}
                  value={outputDirectory}
                  onChange={(e) => setOutputDirectory(e.target.value)}
                  placeholder="Opcional — ex.: C:\Users\...\videos_editados"
                  className="flex-1 min-w-0 rounded-lg border border-border bg-surface px-2.5 py-1.5 text-[11px] font-mono text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={isRunning || isPickingFolder}
                  onClick={() => void handlePickOutputFolder()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-[11px] font-semibold text-emerald-200 shrink-0 disabled:opacity-40"
                >
                  {isPickingFolder ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5" />}
                  <span>Escolher</span>
                </button>
              </div>
              <p className="text-[10px] text-slate-400">
                {outputDirectory.trim()
                  ? 'Os MP4 serão gravados direto nesta pasta do Windows.'
                  : 'Vazio: salva no servidor e libera download individual ou em .ZIP.'}
              </p>
            </div>

            {/* Bulk Renaming Pattern */}
            <div className="rounded-xl border border-border bg-surface-elevated/60 p-3 space-y-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <FileSignature className="w-3.5 h-3.5 text-sky-400" />
                Renomeação em Massa
              </span>

              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'clean', label: 'Nome Limpo' },
                    { id: 'sequential', label: 'Sequencial' },
                    { id: 'prefix', label: 'Prefixo' },
                  ] as { id: ExportNamingMode; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isRunning}
                    onClick={() => updateExportNaming({ mode: opt.id })}
                    className={`py-1 px-2 rounded-md border text-[11px] font-semibold transition-all disabled:opacity-50 ${
                      exportNaming.mode === opt.id
                        ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                        : 'border-border bg-surface text-slate-400 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {exportNaming.mode !== 'clean' && (
                <div className="grid grid-cols-2 gap-2">
                  {exportNaming.mode === 'prefix' && (
                    <input
                      type="text"
                      disabled={isRunning}
                      value={exportNaming.prefix}
                      onChange={(e) => updateExportNaming({ prefix: e.target.value })}
                      placeholder="Prefixo (ex.: corte)"
                      className="rounded-md border border-border bg-surface px-2 py-1 text-[11px] text-white"
                    />
                  )}
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    <span>Início:</span>
                    <input
                      type="number"
                      min={0}
                      max={99999}
                      disabled={isRunning}
                      value={exportNaming.startNumber}
                      onChange={(e) =>
                        updateExportNaming({ startNumber: Math.max(0, parseInt(e.target.value, 10) || 0) })
                      }
                      className="w-20 rounded-md border border-border bg-surface px-2 py-1 text-[11px] font-mono text-white"
                    />
                  </label>
                </div>
              )}

              {samplePreviewNames.length > 0 && (
                <p className="text-[10px] text-slate-400 font-mono truncate" title={samplePreviewNames.join(', ')}>
                  Saída: <span className="text-sky-300">{samplePreviewNames.join(', ')}</span>
                </p>
              )}
            </div>
          </div>

          {/* Controls: Concurrency, Badges & Start/Stop */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-xl bg-surface-elevated/60 border border-border">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-300 font-medium">Workers:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setConcurrentWorkers(n)}
                      disabled={isRunning}
                      className={`w-7 h-7 rounded-lg text-xs font-mono font-bold transition-all ${
                        concurrentWorkers === n
                          ? 'bg-primary text-white shadow'
                          : 'bg-surface hover:bg-surface-hover text-slate-400 disabled:opacity-50'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-4 w-[1px] bg-border hidden sm:block mx-0.5" />

              {!isDirect && !template ? (
                <button
                  type="button"
                  onClick={() => setEditorMode('direct')}
                  disabled={isRunning}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] bg-amber-950/40 border-amber-600/50 text-amber-300 hover:bg-amber-900/50 disabled:opacity-50"
                >
                  <MonitorPlay className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ativar Modo Direto</span>
                </button>
              ) : (
                <div
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] ${
                    isDirect
                      ? 'bg-emerald-950/40 border-emerald-700/60 text-emerald-300'
                      : 'bg-primary/15 border-primary/40 text-primary-light'
                  }`}
                >
                  {isDirect ? <MonitorPlay className="w-3 h-3" /> : <ImageIcon className="w-3 h-3" />}
                  <span>{isDirect ? 'Sem Template' : 'Com Template'}</span>
                </div>
              )}

              {stripMetadata && (
                <span className="flex items-center gap-1 px-2 py-1 rounded-lg border bg-emerald-950/40 border-emerald-700/50 text-emerald-300 text-[11px]">
                  <ShieldCheck className="w-3 h-3" /> Metadados limpos
                </span>
              )}
              {antiFingerprint.enabled && (
                <span className="flex items-center gap-1 px-2 py-1 rounded-lg border bg-purple-950/40 border-purple-700/50 text-purple-300 text-[11px]">
                  <Fingerprint className="w-3 h-3" /> Anti-FP
                </span>
              )}
              {hasBgMusic && (
                <span className="flex items-center gap-1 px-2 py-1 rounded-lg border bg-sky-950/40 border-sky-700/50 text-sky-300 text-[11px]">
                  <Disc3 className="w-3 h-3" /> Trilha {bgMusic.volume}%
                </span>
              )}
              {hasIntroOutro && (
                <span className="flex items-center gap-1 px-2 py-1 rounded-lg border bg-amber-950/40 border-amber-700/50 text-amber-300 text-[11px]">
                  <Clapperboard className="w-3 h-3" /> Vinheta
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap justify-end">
              {!isRunning ? (
                <>
                  {errors > 0 && (
                    <button
                      type="button"
                      onClick={() => void startBatchProcess(true)}
                      className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/35 border border-amber-500/50 text-amber-200 text-xs font-bold transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reprocessar Erros ({errors})</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void startBatchProcess(false)}
                    disabled={total === 0}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-lg shadow-primary/20 transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50"
                  >
                    <Play className="w-4 h-4" />
                    <span>Iniciar Processamento</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void stopBatchProcess()}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-lg transition-all"
                >
                  <Pause className="w-4 h-4" />
                  <span>Cancelar Processamento</span>
                </button>
              )}

              {finished > 0 && resolvedOutDir && (
                <button
                  type="button"
                  onClick={() => void handleOpenOutputFolder()}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition-all"
                  title={`Abrir pasta no Windows Explorer: ${resolvedOutDir}`}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Abrir Pasta no Explorer</span>
                </button>
              )}

              {finished > 0 && (
                <button
                  type="button"
                  onClick={() => void handleDownloadAllZip()}
                  disabled={isZipping}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface hover:bg-surface-hover border border-emerald-600/50 text-emerald-300 text-xs font-bold shadow transition-all disabled:opacity-50"
                  title="Baixar todos os vídeos prontos em um único arquivo .zip"
                >
                  {isZipping ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileArchive className="w-4 h-4" />}
                  <span>Baixar ZIP ({finished})</span>
                </button>
              )}
            </div>
          </div>

          {/* Videos Queue List */}
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Fila de Renderização ({total} selecionado{total === 1 ? '' : 's'})
            </h4>
            <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
              {selectedVideos.map((vid, idx) => (
                <div
                  key={vid.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-surface-elevated/80 border border-border"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div>
                      {vid.status === 'done' && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
                      {vid.status === 'processing' && <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />}
                      {vid.status === 'waiting' && <Clock className="w-4 h-4 text-slate-500" />}
                      {vid.status === 'ready' && <Clock className="w-4 h-4 text-blue-400" />}
                      {vid.status === 'error' && <AlertCircle className="w-4 h-4 text-rose-400" />}
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-200 truncate max-w-[300px]">
                        {vid.outputFilename || previewExportFilename(vid.originalName, idx, exportNaming)}
                      </p>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {vid.width}×{vid.height} • {(vid.size / (1024 * 1024)).toFixed(1)} MB
                        {vid.localPath ? ' • Disco local' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {vid.status === 'processing' && (
                      <div className="flex items-center gap-2">
                        <div className="w-20 h-1.5 bg-surface rounded-full overflow-hidden border border-border">
                          <div
                            style={{ width: `${Math.max(2, Math.min(100, vid.progress || 0))}%` }}
                            className="h-full bg-amber-400 transition-all duration-300"
                          />
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-400 w-9 text-right tabular-nums">
                          {Math.round(vid.progress || 0)}%
                        </span>
                      </div>
                    )}

                    {vid.status === 'done' && vid.outputBlobUrl && (
                      <div className="flex items-center gap-1.5">
                        <a
                          href={vid.outputBlobUrl}
                          download={vid.outputFilename || `${vid.originalName}.mp4`}
                          className="flex items-center gap-1 text-[11px] font-semibold bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-2.5 py-1 rounded-lg transition-colors"
                        >
                          <Download className="w-3 h-3" />
                          <span>Baixar</span>
                        </a>
                        {vid.outputCoverUrl && (
                          <a
                            href={vid.outputCoverUrl}
                            download={vid.outputCoverFilename || `${vid.originalName}_capa.jpg`}
                            className="flex items-center gap-1 text-[11px] font-semibold bg-primary/20 hover:bg-primary/30 text-primary-light border border-primary/30 px-2.5 py-1 rounded-lg transition-colors"
                          >
                            <Download className="w-3 h-3" />
                            <span>Capa</span>
                          </a>
                        )}
                      </div>
                    )}

                    {vid.status === 'error' && (
                      <span
                        className="text-[11px] text-rose-400 max-w-[220px] truncate"
                        title={vid.errorMessage}
                      >
                        {vid.errorMessage || 'Erro na codificação'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-border bg-surface-elevated flex items-center justify-between text-xs text-slate-400">
          <span>
            Motor: FFmpeg local com progresso em tempo real e saída direta em disco ou ZIP.
          </span>
          <button
            type="button"
            onClick={() => setRenderModalOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-surface hover:bg-surface-hover border border-border text-slate-200 font-semibold transition-colors"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
};
