// language: TypeScript, file: frontend/src/components/videos/VideoUploader.tsx
import React, { useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { extractVideoMetadata, analyzeBordersClientSide, createSampleVideo } from '../../utils/videoUtils';
import { convertVideosInQueue } from '../../utils/videoCompat';
import { API_BASE_URL } from '../../config';
import type { VideoItem } from '../../types/editor';
import { UploadCloud, Sparkles, Loader2, FolderOpen, HardDrive } from 'lucide-react';

const LAST_FOLDER_KEY = 'auto_ghost_last_input_folder_v1';
const LEGACY_LAST_FOLDER_KEY = 'mass_video_editor_last_input_folder_v1';

interface ScannedLocalVideo {
  id: string;
  localPath: string;
  filename: string;
  originalName: string;
  size: number;
  duration: number;
  width: number;
  height: number;
  thumbnail: string;
  streamUrl: string;
  originalCodec?: string;
  needsTranscode?: boolean;
}

export const VideoUploader: React.FC = () => {
  const videos = useEditorStore((s) => s.videos);
  const addVideos = useEditorStore((s) => s.addVideos);
  const globalBorderDetection = useEditorStore((s) => s.globalBorderDetection);

  const [isDragging, setIsDragging] = useState(false);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [showFolderPanel, setShowFolderPanel] = useState(false);
  const [folderPath, setFolderPath] = useState<string>(() => {
    try {
      return (
        window.localStorage.getItem(LAST_FOLDER_KEY) ||
        window.localStorage.getItem(LEGACY_LAST_FOLDER_KEY) ||
        ''
      );
    } catch {
      return '';
    }
  });
  const [folderBusy, setFolderBusy] = useState(false);
  const [folderStatus, setFolderStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFileList = async (files: FileList | File[]) => {
    const validExtensions = ['.mp4', '.mov', '.webm', '.mkv'];
    const selectedFiles = Array.from(files).filter((file) => {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      return validExtensions.includes(ext) || file.type.startsWith('video/');
    });

    if (selectedFiles.length === 0) return;

    const availableSlots = 100 - videos.length;
    if (availableSlots <= 0) {
      alert('Limite máximo de 100 vídeos atingido!');
      return;
    }

    const filesToLoad = selectedFiles.slice(0, availableSlots);
    setIsProcessingFiles(true);

    const loadedVideos: VideoItem[] = [];
    const incompatibleIds: string[] = [];

    const inspectFile = async (file: File): Promise<VideoItem | null> => {
      try {
        const meta = await extractVideoMetadata(file);
        const id = `vid-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;

        let detectedCrop = { top: 0, bottom: 0, left: 0, right: 0 };
        if (!meta.needsTranscode && meta.thumbnail) {
          detectedCrop = await analyzeBordersClientSide(
            meta.thumbnail,
            globalBorderDetection.detectBlack,
            globalBorderDetection.detectWhite,
            globalBorderDetection.sensitivity,
            meta.width,
            meta.height
          );
        }

        if (meta.needsTranscode) {
          incompatibleIds.push(id);
        }

        return {
          id,
          file,
          filename: file.name,
          originalName: file.name,
          size: file.size,
          duration: meta.duration,
          width: meta.width,
          height: meta.height,
          blobUrl: meta.blobUrl,
          thumbnail: meta.thumbnail,
          status: meta.needsTranscode ? 'analyzing' : 'ready',
          progress: 0,
          detectedCrop,
          needsTranscode: meta.needsTranscode,
        };
      } catch (err) {
        console.error(`Erro ao carregar vídeo ${file.name}:`, err);
        return null;
      }
    };

    for (let i = 0; i < filesToLoad.length; i += 4) {
      const chunk = filesToLoad.slice(i, i + 4);
      const results = await Promise.all(chunk.map(inspectFile));
      for (const item of results) {
        if (item) loadedVideos.push(item);
      }
    }

    addVideos(loadedVideos);
    setIsProcessingFiles(false);

    if (incompatibleIds.length > 0) {
      void convertVideosInQueue(incompatibleIds, 3);
    }
  };

  const scanAndImportFolder = async (targetPath: string) => {
    const clean = targetPath.trim().replace(/^"|"$/g, '');
    if (!clean) return;
    const availableSlots = 100 - useEditorStore.getState().videos.length;
    if (availableSlots <= 0) {
      setFolderStatus('Limite máximo de 100 vídeos atingido.');
      return;
    }

    setFolderBusy(true);
    setFolderStatus('Lendo pasta local...');
    try {
      const res = await fetch(`${API_BASE_URL}/api/local/scan-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folderPath: clean, limit: availableSlots }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Não foi possível ler a pasta local.');
      }
      const data = await res.json();
      const scanned: ScannedLocalVideo[] = Array.isArray(data.videos) ? data.videos : [];
      if (scanned.length === 0) {
        setFolderStatus('Nenhum vídeo (.mp4, .mov, .webm, .mkv) encontrado nesta pasta.');
        return;
      }

      try {
        window.localStorage.setItem(LAST_FOLDER_KEY, data.folderPath || clean);
      } catch {
        // ignore
      }
      setFolderPath(data.folderPath || clean);

      const incompatibleIds: string[] = [];
      const items: VideoItem[] = scanned.map((sv) => {
        const id = `${sv.id}-${Math.random().toString(36).slice(2, 5)}`;
        if (sv.needsTranscode) incompatibleIds.push(id);
        return {
          id,
          filename: sv.filename,
          originalName: sv.originalName,
          localPath: sv.localPath,
          size: sv.size,
          duration: sv.duration,
          width: sv.width,
          height: sv.height,
          blobUrl: `${API_BASE_URL}${sv.streamUrl}`,
          thumbnail: sv.thumbnail || undefined,
          status: sv.needsTranscode ? 'analyzing' : 'ready',
          progress: 0,
          needsTranscode: Boolean(sv.needsTranscode),
          originalCodec: sv.originalCodec,
          enabledForRender: true,
        };
      });

      addVideos(items);
      setFolderStatus(
        `${items.length} vídeo(s) carregado(s) direto do disco (zero upload)${
          data.totalFound > items.length ? ` de ${data.totalFound} encontrados` : ''
        }.`
      );

      if (incompatibleIds.length > 0) {
        void convertVideosInQueue(incompatibleIds, 3);
      }
    } catch (err) {
      setFolderStatus(err instanceof Error ? err.message : 'Erro ao ler pasta local.');
    } finally {
      setFolderBusy(false);
    }
  };

  const handlePickWindowsFolder = async () => {
    setFolderBusy(true);
    setFolderStatus(null);
    try {
      const res = await fetch(`${API_BASE_URL}/api/local/pick-folder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'Escolher pasta de vídeos no PC',
          initialDir: folderPath || undefined,
        }),
      });
      if (!res.ok) throw new Error('Backend offline. Inicie com start_all.bat.');
      const data = await res.json();
      if (data.cancelled || !data.path) return;
      setFolderPath(data.path);
      await scanAndImportFolder(data.path);
    } catch (err) {
      setFolderStatus(err instanceof Error ? err.message : 'Falha ao abrir seletor do Windows.');
    } finally {
      setFolderBusy(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFileList(e.dataTransfer.files);
    }
  };

  const handleAddDemoVideos = async () => {
    setIsProcessingFiles(true);
    try {
      const demo1 = await createSampleVideo('Corte 01 - Viral Hook', '#3b82f6', '9:16');
      const demo2 = await createSampleVideo('Corte 02 - Destaque IA', '#8b5cf6', '9:16');
      const demo3 = await createSampleVideo('Corte 03 - Conclusão', '#ec4899', '16:9');
      await processFileList([demo1, demo2, demo3]);
    } catch (err) {
      console.error('Falha ao gerar vídeos demo:', err);
    } finally {
      setIsProcessingFiles(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="video/mp4, video/quicktime, video/webm, video/x-matroska, .mp4, .mov, .webm, .mkv"
        onChange={(e) => e.target.files && processFileList(e.target.files)}
        className="hidden"
      />

      {/* Drag & Drop Zone */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-primary bg-primary/10 scale-[1.01]'
            : 'border-border hover:border-slate-500 bg-surface-elevated/40 hover:bg-surface-elevated'
        }`}
      >
        <div className="flex flex-col items-center justify-center gap-2">
          <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            {isProcessingFiles ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <UploadCloud className="w-5 h-5" />
            )}
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-200">
              {isProcessingFiles ? 'Processando vídeos...' : '+ Adicionar vídeos'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Arraste até 100 vídeos (.mp4, .mov, .webm, .mkv)
            </p>
          </div>
        </div>
      </div>

      {/* Import directly from Windows folder (zero upload) */}
      <div className="rounded-xl border border-emerald-700/40 bg-emerald-950/20 p-2.5 space-y-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={folderBusy}
            onClick={() => void handlePickWindowsFolder()}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/35 border border-emerald-500/40 text-[11px] font-semibold text-emerald-200 transition-colors disabled:opacity-40"
            title="Importar até 100 vídeos direto de uma pasta do PC sem copiar/fazer upload"
          >
            {folderBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FolderOpen className="w-3.5 h-3.5 text-emerald-400" />}
            <span>Importar Pasta do PC</span>
          </button>
          <button
            type="button"
            onClick={() => setShowFolderPanel((v) => !v)}
            className="p-1.5 rounded-lg border border-border bg-surface hover:bg-surface-hover text-slate-400 hover:text-white"
            title="Digitar ou colar caminho da pasta manualmente"
          >
            <HardDrive className="w-3.5 h-3.5" />
          </button>
        </div>

        {(showFolderPanel || folderPath) && (
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={folderPath}
              onChange={(e) => setFolderPath(e.target.value)}
              placeholder="C:\Users\...\videos_baixados"
              className="flex-1 min-w-0 rounded-md border border-border bg-surface px-2 py-1 text-[10px] font-mono text-slate-200 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={folderBusy || !folderPath.trim()}
              onClick={() => void scanAndImportFolder(folderPath)}
              className="px-2 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold text-white disabled:opacity-40 shrink-0"
            >
              Ler
            </button>
          </div>
        )}

        {folderStatus && (
          <p className="text-[10px] text-emerald-200/90 leading-snug">{folderStatus}</p>
        )}
      </div>

      {/* Quick Demo Button */}
      <button
        onClick={handleAddDemoVideos}
        disabled={isProcessingFiles}
        className="w-full flex items-center justify-center gap-2 bg-surface-elevated hover:bg-surface-hover border border-border text-xs font-medium text-slate-300 hover:text-white py-2 px-3 rounded-lg transition-colors"
      >
        <Sparkles className="w-3.5 h-3.5 text-accent-purple" />
        <span>+ Adicionar vídeos de demonstração rápida</span>
      </button>
    </div>
  );
};
