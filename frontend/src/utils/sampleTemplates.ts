// language: TypeScript, file: frontend/src/utils/sampleTemplates.ts
import type { TemplateData } from '../types/editor';

/**
 * Generates high-res 1080x1920 sample templates via HTML Canvas.
 * Allows instant testing without needing external images!
 */
function safeRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (typeof (ctx as any).roundRect === 'function') {
    (ctx as any).roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

export function generateSampleTemplate(type: 'reels-clean' | 'podcast-dark' | 'gradient-glow'): TemplateData {
  const width = 1080;
  const height = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  if (type === 'reels-clean') {
    // Elegant deep obsidian & blue modern framing
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#0a0d14');
    bgGrad.addColorStop(0.5, '#10141f');
    bgGrad.addColorStop(1, '#07090e');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle accent lines
    ctx.strokeStyle = '#2563eb';
    ctx.lineWidth = 3;
    ctx.strokeRect(40, 40, width - 80, height - 80);

    // Header bar
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('CORTES EXCLUSIVOS', width / 2, 140);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 24px sans-serif';
    ctx.fillText('EPISÓDIO COMPLETO NO CANAL', width / 2, 190);

    // Decorative slot outline placeholder guide
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.fillRect(90, 280, 900, 1260);
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 12]);
    ctx.strokeRect(90, 280, 900, 1260);
    ctx.setLineDash([]);

    // Bottom CTA
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    safeRoundRect(ctx, 140, 1620, 800, 90, 45);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('👉 SIGA PARA MAIS CONTEÚDOS', width / 2, 1675);

    ctx.fillStyle = '#64748b';
    ctx.font = '22px sans-serif';
    ctx.fillText('@seucanaloficial • Comente "VÍDEO" para receber o link', width / 2, 1770);

    return {
      id: 'sample-reels-clean',
      filename: 'template-reels-clean.png',
      url: canvas.toDataURL('image/png'),
      width,
      height
    };
  } else if (type === 'podcast-dark') {
    // Dark bold podcast frame
    const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
    bgGrad.addColorStop(0, '#18181b');
    bgGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Neon accent bar
    const barGrad = ctx.createLinearGradient(0, 0, width, 0);
    barGrad.addColorStop(0, '#ec4899');
    barGrad.addColorStop(1, '#8b5cf6');
    ctx.fillStyle = barGrad;
    ctx.fillRect(0, 0, width, 16);

    // Title
    ctx.fillStyle = '#f43f5e';
    ctx.font = '900 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PODCAST INSIGHTS', width / 2, 150);

    ctx.fillStyle = '#e4e4e7';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('O SEGREDO QUE NINGUÉM TE CONTA', width / 2, 210);

    // Bottom banner
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    safeRoundRect(ctx, 80, 1600, 920, 180, 24);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText('INSCREVA-SE NO CANAL', width / 2, 1670);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '24px sans-serif';
    ctx.fillText('Vídeos novos todas as terças e quintas às 19h', width / 2, 1730);

    return {
      id: 'sample-podcast-dark',
      filename: 'template-podcast-dark.png',
      url: canvas.toDataURL('image/png'),
      width,
      height
    };
  } else {
    // Cyberpunk Gradient Glow
    const bgGrad = ctx.createRadialGradient(width / 2, height / 2, 100, width / 2, height / 2, 1000);
    bgGrad.addColorStop(0, '#1e1b4b');
    bgGrad.addColorStop(0.7, '#0f172a');
    bgGrad.addColorStop(1, '#020617');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MELHORES MOMENTOS', width / 2, 160);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 32px sans-serif';
    ctx.fillText('DEIXE O SEU LIKE E COMPARTILHE', width / 2, 1720);

    return {
      id: 'sample-gradient-glow',
      filename: 'template-gradient-glow.png',
      url: canvas.toDataURL('image/png'),
      width,
      height
    };
  }
}
