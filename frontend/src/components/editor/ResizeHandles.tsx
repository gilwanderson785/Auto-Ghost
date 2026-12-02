// language: TypeScript, file: frontend/src/components/editor/ResizeHandles.tsx
import React, { useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';

interface ResizeHandlesProps {
  canvasZoom: number;
  templateWidth: number;
  templateHeight: number;
}

type HandleDirection = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const HANDLE_CONFIGS: { dir: HandleDirection; cursor: string; style: React.CSSProperties }[] = [
  { dir: 'nw', cursor: 'nwse-resize', style: { top: -6, left: -6 } },
  { dir: 'n', cursor: 'ns-resize', style: { top: -6, left: '50%', transform: 'translateX(-50%)' } },
  { dir: 'ne', cursor: 'nesw-resize', style: { top: -6, right: -6 } },
  { dir: 'e', cursor: 'ew-resize', style: { top: '50%', right: -6, transform: 'translateY(-50%)' } },
  { dir: 'se', cursor: 'nwse-resize', style: { bottom: -6, right: -6 } },
  { dir: 's', cursor: 'ns-resize', style: { bottom: -6, left: '50%', transform: 'translateX(-50%)' } },
  { dir: 'sw', cursor: 'nesw-resize', style: { bottom: -6, left: -6 } },
  { dir: 'w', cursor: 'ew-resize', style: { top: '50%', left: -6, transform: 'translateY(-50%)' } },
];

export const ResizeHandles: React.FC<ResizeHandlesProps> = ({
  canvasZoom,
  templateWidth,
  templateHeight
}) => {
  const videoSlot = useEditorStore((s) => s.videoSlot);
  const updateVideoSlot = useEditorStore((s) => s.updateVideoSlot);

  const startResize = useCallback(
    (dir: HandleDirection, e: React.MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();

      const startMouseX = e.clientX;
      const startMouseY = e.clientY;
      const startSlot = { ...videoSlot };

      const handleMouseMove = (moveEvent: MouseEvent) => {
        // Delta in screen pixels converted to template canvas pixels
        const deltaX = (moveEvent.clientX - startMouseX) / canvasZoom;
        const deltaY = (moveEvent.clientY - startMouseY) / canvasZoom;

        let newX = startSlot.x;
        let newY = startSlot.y;
        let newW = startSlot.width;
        let newH = startSlot.height;

        const MIN_DIM = 60;

        if (dir.includes('e')) {
          newW = Math.max(MIN_DIM, startSlot.width + deltaX);
        }
        if (dir.includes('s')) {
          newH = Math.max(MIN_DIM, startSlot.height + deltaY);
        }
        if (dir.includes('w')) {
          const possibleW = startSlot.width - deltaX;
          if (possibleW >= MIN_DIM) {
            newW = possibleW;
            newX = startSlot.x + deltaX;
          }
        }
        if (dir.includes('n')) {
          const possibleH = startSlot.height - deltaY;
          if (possibleH >= MIN_DIM) {
            newH = possibleH;
            newY = startSlot.y + deltaY;
          }
        }

        // Clamp inside template boundaries
        newX = Math.max(0, Math.min(newX, templateWidth - 20));
        newY = Math.max(0, Math.min(newY, templateHeight - 20));
        newW = Math.min(newW, templateWidth - newX);
        newH = Math.min(newH, templateHeight - newY);

        updateVideoSlot({
          x: Math.round(newX),
          y: Math.round(newY),
          width: Math.round(newW),
          height: Math.round(newH)
        });
      };

      const handleMouseUp = () => {
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    },
    [videoSlot, canvasZoom, templateWidth, templateHeight, updateVideoSlot]
  );

  return (
    <>
      {HANDLE_CONFIGS.map(({ dir, cursor, style }) => (
        <div
          key={dir}
          onMouseDown={(e) => startResize(dir, e)}
          style={{ ...style, cursor }}
          className="resize-handle absolute w-3.5 h-3.5 bg-white border-2 border-primary rounded-sm shadow-md hover:scale-125 transition-transform z-40 active:bg-primary active:ring-2 active:ring-white"
        />
      ))}
    </>
  );
};
