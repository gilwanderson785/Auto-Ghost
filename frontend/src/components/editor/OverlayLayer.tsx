// language: TypeScript, file: frontend/src/components/editor/OverlayLayer.tsx
import React, { useCallback, useMemo } from 'react';
import { useEditorStore, useSelectedVideoSettings } from '../../store/useEditorStore';

interface OverlayLayerProps {
  canvasZoom: number;
  templateWidth: number;
  templateHeight: number;
}

/** Imagens adicionadas pelo usuário, por cima do vídeo (arraste para reposicionar). */
export const OverlayLayer: React.FC<OverlayLayerProps> = ({ canvasZoom, templateWidth, templateHeight }) => {
  const settings = useSelectedVideoSettings();
  const updateVideoSettings = useEditorStore((s) => s.updateVideoSettings);
  const overlays = useMemo(() => settings.overlays || [], [settings.overlays]);

  const startDrag = useCallback(
    (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      e.preventDefault();
      const target = overlays.find((o) => o.id === id);
      if (!target) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const originX = target.x;
      const originY = target.y;
      const height = target.width / (target.aspect || 1);

      const onMove = (ev: MouseEvent) => {
        const nx = Math.round(originX + (ev.clientX - startX) / canvasZoom);
        const ny = Math.round(originY + (ev.clientY - startY) / canvasZoom);
        const latest = useEditorStore.getState();
        const current = (latest.editScope === 'individual' && latest.selectedVideoId
          ? { ...latest.globalSettings, ...(latest.individualSettings[latest.selectedVideoId] || {}) }
          : latest.globalSettings
        ).overlays;
        // evita perder a imagem se o conjunto tiver mudado durante o arraste
        const base = current.some((o) => o.id === id) ? current : overlays;
        updateVideoSettings({
          overlays: base.map((o) =>
            o.id === id
              ? {
                  ...o,
                  x: Math.max(-o.width / 2, Math.min(nx, templateWidth - o.width / 2)),
                  y: Math.max(-height / 2, Math.min(ny, templateHeight - height / 2)),
                }
              : o
          ),
        });
      };
      const onUp = () => {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
      };
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    },
    [overlays, canvasZoom, templateWidth, templateHeight, updateVideoSettings]
  );

  if (overlays.length === 0) return null;

  return (
    <>
      {overlays.map((o) => (
        <img
          key={o.id}
          src={o.url}
          alt={o.name}
          draggable={false}
          onMouseDown={(e) => startDrag(e, o.id)}
          title="Arraste para mover a imagem"
          className="absolute select-none cursor-move z-[25] hover:outline hover:outline-2 hover:outline-dashed hover:outline-sky-400"
          style={{
            left: `${o.x}px`,
            top: `${o.y}px`,
            width: `${o.width}px`,
            height: `${o.width / (o.aspect || 1)}px`,
            opacity: o.opacity,
          }}
        />
      ))}
    </>
  );
};
