// language: TypeScript, file: frontend/src/utils/videoCompat.ts
import { API_BASE_URL } from '../config';
import { useEditorStore } from '../store/useEditorStore';
import { analyzeBordersClientSide } from './videoUtils';

const inFlightConversions = new Set<string>();

/**
 * Sends a single browser-incompatible video (e.g. HEVC/H.265, AV1, 10-bit, MKV) to the
 * backend FFmpeg transcoder and replaces its preview URL + thumbnail + dimensions in the store.
 */
export async function convertSingleVideoForBrowser(videoId: string): Promise<boolean> {
  if (inFlightConversions.has(videoId)) return false;

  const store = useEditorStore.getState();
  const item = store.videos.find((v) => v.id === videoId);
  if (!item) return false;

  inFlightConversions.add(videoId);
  store.updateVideoMedia(videoId, {
    status: 'analyzing',
    needsTranscode: true,
    errorMessage: undefined,
  });

  try {
    let response: Response;

    if (item.localPath) {
      response = await fetch(`${API_BASE_URL}/api/local/prepare-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ localPath: item.localPath }),
      });
    } else if (item.serverFilename) {
      response = await fetch(
        `${API_BASE_URL}/api/videos/prepare-preview-existing/${encodeURIComponent(item.serverFilename)}`,
        { method: 'POST' }
      );
    } else {
      let fileToSend: File | null = item.file || null;
      if (!fileToSend && item.blobUrl) {
        const blob = await (await fetch(item.blobUrl)).blob();
        fileToSend = new File([blob], item.originalName || 'video.mp4', {
          type: blob.type || 'video/mp4',
        });
      }
      if (!fileToSend) {
        throw new Error('Arquivo original indisponível para conversão.');
      }

      const formData = new FormData();
      formData.append('file', fileToSend);
      response = await fetch(`${API_BASE_URL}/api/videos/prepare-preview`, {
        method: 'POST',
        body: formData,
      });
    }

    if (!response.ok) {
      let detail = 'Falha ao converter vídeo no servidor.';
      try {
        const errJson = await response.json();
        if (errJson?.detail) detail = String(errJson.detail);
      } catch {
        // ignore JSON parse error
      }
      throw new Error(detail);
    }

    const data = await response.json();

    // Ensure video was not deleted while transcoding
    const latestState = useEditorStore.getState();
    const stillExists = latestState.videos.some((v) => v.id === videoId);
    if (!stillExists) return false;

    const width = Number(data.width) || item.width || 1080;
    const height = Number(data.height) || item.height || 1920;
    const duration = Number(data.duration) || item.duration || 0;
    const thumbnail = String(data.thumbnail || '');
    const previewUrl = `${API_BASE_URL}${data.previewUrl}`;

    let detectedCrop = item.detectedCrop || { top: 0, bottom: 0, left: 0, right: 0 };
    if (thumbnail) {
      const borderCfg = latestState.globalBorderDetection;
      detectedCrop = await analyzeBordersClientSide(
        thumbnail,
        borderCfg.detectBlack,
        borderCfg.detectWhite,
        borderCfg.sensitivity,
        width,
        height
      );
    }

    useEditorStore.getState().updateVideoMedia(videoId, {
      blobUrl: previewUrl,
      thumbnail,
      width,
      height,
      duration,
      serverFilename: data.serverFilename || item.serverFilename,
      detectedCrop,
      needsTranscode: false,
      transcodedPreview: true,
      originalCodec: data.originalCodec ? String(data.originalCodec) : undefined,
      status: 'ready',
      errorMessage: undefined,
    });
    return true;
  } catch (err: unknown) {
    const stillExists = useEditorStore.getState().videos.some((v) => v.id === videoId);
    if (stillExists) {
      const rawMsg = err instanceof Error ? err.message : '';
      const isNetworkErr =
        rawMsg.includes('Failed to fetch') ||
        rawMsg.includes('NetworkError') ||
        rawMsg.includes('fetch');
      const friendlyError = isNetworkErr
        ? 'Vídeo em formato incompatível (HEVC/H.265). Inicie o backend (start_all.bat) e clique em Corrigir.'
        : rawMsg || 'Formato incompatível com o navegador. Clique em Corrigir.';

      useEditorStore.getState().updateVideoMedia(videoId, {
        status: 'error',
        needsTranscode: true,
        errorMessage: friendlyError,
      });
    }
    return false;
  } finally {
    inFlightConversions.delete(videoId);
  }
}

/**
 * Converts a batch of incompatible videos in parallel with bounded concurrency (default 3)
 * so large batches (e.g. 60 HEVC TikTok clips) become playable quickly without freezing the UI.
 */
export async function convertVideosInQueue(videoIds: string[], concurrency: number = 3): Promise<void> {
  const queue = videoIds.filter((id) => !inFlightConversions.has(id));
  if (queue.length === 0) return;

  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));

  const runWorker = async () => {
    while (cursor < queue.length) {
      const idx = cursor++;
      const id = queue[idx];
      await convertSingleVideoForBrowser(id);
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
}
