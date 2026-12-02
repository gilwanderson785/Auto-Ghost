// language: TypeScript, file: frontend/src/utils/videoUtils.ts
import type { ManualCrop } from '../types/editor';

function isCanvasFrameBlank(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  try {
    const img = ctx.getImageData(0, 0, width, height).data;
    const stepX = Math.max(1, Math.floor(width / 16));
    const stepY = Math.max(1, Math.floor(height / 16));
    let maxChannel = 0;
    let maxAlpha = 0;
    for (let y = 0; y < height; y += stepY) {
      for (let x = 0; x < width; x += stepX) {
        const idx = (y * width + x) * 4;
        const r = img[idx];
        const g = img[idx + 1];
        const b = img[idx + 2];
        const a = img[idx + 3];
        if (a > maxAlpha) maxAlpha = a;
        if (r > maxChannel) maxChannel = r;
        if (g > maxChannel) maxChannel = g;
        if (b > maxChannel) maxChannel = b;
        if (maxAlpha > 0 && maxChannel > 4) {
          return false;
        }
      }
    }
    return maxAlpha === 0 || maxChannel <= 4;
  } catch {
    return false;
  }
}

/**
 * Extracts metadata (resolution, duration) and a crisp thumbnail frame from a video File.
 * Detects browser-incompatible codecs (e.g. HEVC/H.265 where audio loads but videoWidth === 0
 * or rendered frames stay completely black) so the backend can transcode a browser preview.
 */
export async function extractVideoMetadata(file: File): Promise<{
  duration: number;
  width: number;
  height: number;
  thumbnail: string;
  blobUrl: string;
  needsTranscode: boolean;
}> {
  const blobUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.src = blobUrl;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  return new Promise((resolve) => {
    let settled = false;
    let seekAttempt = 0;

    const finish = (result: {
      duration: number;
      width: number;
      height: number;
      thumbnail: string;
      blobUrl: string;
      needsTranscode: boolean;
    }) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
      resolve(result);
    };

    const timeoutId = window.setTimeout(() => {
      finish({
        duration: Number.isFinite(video.duration) ? video.duration : 0,
        width: video.videoWidth || 0,
        height: video.videoHeight || 0,
        thumbnail: '',
        blobUrl,
        needsTranscode: true,
      });
    }, 6000);

    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      // Audio-only decode (classic HEVC/H.265 in Chrome/Firefox): videoWidth === 0
      if (!video.videoWidth || !video.videoHeight) {
        finish({
          duration: dur,
          width: 0,
          height: 0,
          thumbnail: '',
          blobUrl,
          needsTranscode: true,
        });
        return;
      }

      const firstSeek = dur > 0.2 ? Math.min(1.0, dur * 0.25) : 0;
      seekAttempt = 1;
      try {
        video.currentTime = firstSeek;
      } catch {
        finish({
          duration: dur,
          width: video.videoWidth,
          height: video.videoHeight,
          thumbnail: '',
          blobUrl,
          needsTranscode: true,
        });
      }
    };

    video.onseeked = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const vw = video.videoWidth;
      const vh = video.videoHeight;

      if (!vw || !vh) {
        finish({
          duration: dur,
          width: 0,
          height: 0,
          thumbnail: '',
          blobUrl,
          needsTranscode: true,
        });
        return;
      }

      try {
        const scale = vw > 480 ? 480 / vw : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(2, Math.round(vw * scale));
        canvas.height = Math.max(2, Math.round(vh * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish({ duration: dur, width: vw, height: vh, thumbnail: '', blobUrl, needsTranscode: false });
          return;
        }

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const blank = isCanvasFrameBlank(ctx, canvas.width, canvas.height);

        if (blank && seekAttempt === 1 && dur > 0.6) {
          // Retry further into the clip to distinguish black fade-in intros from undecodable codecs
          seekAttempt = 2;
          const secondSeek = Math.min(Math.max(dur * 0.55, 1.5), Math.max(0, dur - 0.1));
          if (Math.abs(secondSeek - video.currentTime) > 0.1) {
            video.currentTime = secondSeek;
            return;
          }
        }

        if (blank) {
          finish({
            duration: dur,
            width: vw,
            height: vh,
            thumbnail: '',
            blobUrl,
            needsTranscode: true,
          });
          return;
        }

        const thumbnail = canvas.toDataURL('image/jpeg', 0.82);
        finish({
          duration: dur,
          width: vw,
          height: vh,
          thumbnail,
          blobUrl,
          needsTranscode: false,
        });
      } catch {
        finish({
          duration: dur,
          width: vw,
          height: vh,
          thumbnail: '',
          blobUrl,
          needsTranscode: true,
        });
      }
    };

    video.onerror = () => {
      finish({
        duration: 0,
        width: 0,
        height: 0,
        thumbnail: '',
        blobUrl,
        needsTranscode: true,
      });
    };
  });
}

/**
 * Client-side edge/border analysis on video thumbnail for instant visual feedback.
 * Detects uniform black/white letterbox and pillarbox bars.
 */
export function analyzeBordersClientSide(
  thumbnailDataUrl: string,
  detectBlack: boolean = true,
  detectWhite: boolean = true,
  sensitivity: number = 0.85,
  originalWidth?: number,
  originalHeight?: number
): Promise<ManualCrop> {
  return new Promise((resolve) => {
    if (!thumbnailDataUrl) {
      return resolve({ top: 0, bottom: 0, left: 0, right: 0 });
    }

    const img = new Image();
    img.src = thumbnailDataUrl;
    img.onload = () => {
      const w = img.width;
      const h = img.height;
      if (w < 10 || h < 10) {
        return resolve({ top: 0, bottom: 0, left: 0, right: 0 });
      }

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return resolve({ top: 0, bottom: 0, left: 0, right: 0 });
      }

      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;

      // Adaptive thresholds:
      // Real compressed videos frequently have black bars with luma between 20 and 55.
      // White bars with compression artifacts typically have luma between 190 and 255.
      const blackThreshold = Math.round(38 + (1 - sensitivity) * 45); // 38 to 83
      const whiteThreshold = Math.round(212 - (1 - sensitivity) * 45); // 212 to 167

      const isBorderPixel = (r: number, g: number, b: number) => {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const isNeutral = Math.abs(r - g) < 26 && Math.abs(g - b) < 26 && Math.abs(r - b) < 26;
        if (detectBlack && lum <= blackThreshold && isNeutral) {
          return true;
        }
        if (detectWhite && lum >= whiteThreshold && isNeutral) {
          return true;
        }
        return false;
      };

      // Top scan (max 45% of height) supporting both solid bars and header bars with text/avatars
      const rowRatio = (y: number): number => {
        let borderCount = 0;
        let samples = 0;
        for (let x = 0; x < w; x += 2) {
          const idx = (y * w + x) * 4;
          if (isBorderPixel(data[idx], data[idx + 1], data[idx + 2])) {
            borderCount++;
          }
          samples++;
        }
        return samples > 0 ? borderCount / samples : 0;
      };

      let top = 0;
      let missesTop = 0;
      let gapRowsTop = 0;
      const maxTop = Math.floor(h * 0.45);
      const maxHeaderGap = Math.max(8, Math.floor(h * 0.22));
      for (let y = 0; y < maxTop; y++) {
        const ratio = rowRatio(y);
        if (ratio >= 0.74) {
          top = y + 1;
          missesTop = 0;
          gapRowsTop = 0;
        } else if (top > 0 && ratio >= 0.34 && gapRowsTop < maxHeaderGap) {
          // Inside a white/black meme header where text or avatar lowers the border ratio;
          // keep scanning if a solid border padding band follows below the text.
          gapRowsTop++;
        } else {
          missesTop++;
          if (missesTop > 3) break;
        }
      }

      // Bottom scan (max 45% of height) supporting both solid bars and footer bars with text
      let bottom = 0;
      let missesBottom = 0;
      let gapRowsBottom = 0;
      const minBottom = Math.floor(h * 0.55);
      for (let y = h - 1; y >= minBottom; y--) {
        const ratio = rowRatio(y);
        if (ratio >= 0.74) {
          bottom = h - y;
          missesBottom = 0;
          gapRowsBottom = 0;
        } else if (bottom > 0 && ratio >= 0.34 && gapRowsBottom < maxHeaderGap) {
          gapRowsBottom++;
        } else {
          missesBottom++;
          if (missesBottom > 3) break;
        }
      }

      // Left scan (max 45% of width) with consecutive miss tolerance
      let left = 0;
      let missesLeft = 0;
      const maxLeft = Math.floor(w * 0.45);
      const validYStart = Math.min(top, Math.floor(h * 0.3));
      const validYEnd = Math.max(h - bottom, Math.floor(h * 0.7));

      for (let x = 0; x < maxLeft; x++) {
        let borderCount = 0;
        let samples = 0;
        for (let y = validYStart; y < validYEnd; y += 2) {
          const idx = (y * w + x) * 4;
          if (isBorderPixel(data[idx], data[idx + 1], data[idx + 2])) {
            borderCount++;
          }
          samples++;
        }
        if (samples > 0 && borderCount / samples >= 0.76) {
          left = x + 1;
          missesLeft = 0;
        } else {
          missesLeft++;
          if (missesLeft > 2) break;
        }
      }

      // Right scan (max 45% of width) with consecutive miss tolerance
      let right = 0;
      let missesRight = 0;
      const minRight = Math.floor(w * 0.55);
      for (let x = w - 1; x >= minRight; x--) {
        let borderCount = 0;
        let samples = 0;
        for (let y = validYStart; y < validYEnd; y += 2) {
          const idx = (y * w + x) * 4;
          if (isBorderPixel(data[idx], data[idx + 1], data[idx + 2])) {
            borderCount++;
          }
          samples++;
        }
        if (samples > 0 && borderCount / samples >= 0.76) {
          right = w - x;
          missesRight = 0;
        } else {
          missesRight++;
          if (missesRight > 2) break;
        }
      }

      // Scale detected pixels from thumbnail canvas to actual video dimensions
      const scaleX = (originalWidth && originalWidth > 0) ? originalWidth / w : 1;
      const scaleY = (originalHeight && originalHeight > 0) ? originalHeight / h : 1;

      resolve({
        top: Math.round(top * scaleY),
        bottom: Math.round(bottom * scaleY),
        left: Math.round(left * scaleX),
        right: Math.round(right * scaleX),
      });
    };

    img.onerror = () => resolve({ top: 0, bottom: 0, left: 0, right: 0 });
  });
}

/**
 * Creates sample video clips for instant demonstration via Canvas & MediaRecorder.
 */
export async function createSampleVideo(
  title: string,
  color: string,
  aspect: '9:16' | '16:9' | '1:1' = '9:16'
): Promise<File> {
  const width = aspect === '9:16' ? 720 : aspect === '16:9' ? 1280 : 720;
  const height = aspect === '9:16' ? 1280 : aspect === '16:9' ? 720 : 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const stream = canvas.captureStream(30);
  const mediaRecorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
  const chunks: Blob[] = [];

  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise((resolve) => {
    mediaRecorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const file = new File([blob], `${title.toLowerCase().replace(/\s+/g, '_')}.webm`, { type: 'video/webm' });
      resolve(file);
    };

    mediaRecorder.start();

    let frame = 0;
    const totalFrames = 60; // 2 seconds at 30 fps

    const interval = setInterval(() => {
      // Draw dynamic visual scene
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, width, height);

      // Moving gradient circle
      const posX = width / 2 + Math.sin(frame * 0.1) * 120;
      const posY = height / 2 + Math.cos(frame * 0.1) * 80;

      const grad = ctx.createRadialGradient(posX, posY, 20, posX, posY, 250);
      grad.addColorStop(0, color);
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(posX, posY, 250, 0, Math.PI * 2);
      ctx.fill();

      // Card frame
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.lineWidth = 4;
      ctx.strokeRect(40, 40, width - 80, height - 80);

      // Title & timer
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 38px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(title, width / 2, height / 2 - 20);

      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 24px monospace';
      ctx.fillText(`FRAME: ${frame} / ${totalFrames} • 00:0${Math.floor(frame / 30)}`, width / 2, height / 2 + 40);

      frame++;
      if (frame >= totalFrames) {
        clearInterval(interval);
        mediaRecorder.stop();
      }
    }, 1000 / 30);
  });
}
