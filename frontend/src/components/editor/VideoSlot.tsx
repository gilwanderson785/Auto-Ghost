// language: TypeScript, file: frontend/src/components/editor/VideoSlot.tsx
import React, { useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ResizeHandles } from './ResizeHandles';
import { VideoLayer } from './VideoLayer';
import { Move } from 'lucide-react';

interface VideoSlotProps {
  canvasZoom: number;
  templateWidth: number;
  templateHeight: number;
}

export const VideoSlot: React.FC<VideoSlotProps> = ({
  canvasZoom,
  templateWidth,
  templateHeight,
}) => {
  const slot = useEditorStore((s) => s.videoSlot);
  const updateVideoSlot = useEditorStore((s) => s.updateVideoSlot);
  const setActiveGuides = useEditorStore((s) => s.setActiveGuides);

  const slotRef = useRef<HTMLDivElement>(null);

  // Dragging the entire slot container
  const handleSlotDragStart = useCallback(
    (e: React.MouseEvent) => {
      // Ignore if clicking resize handles or inside video layer controls
      if ((e.target as HTMLElement).closest('.resize-handle')) return;

      e.stopPropagation();
      e.preventDefault();

      const startMouseX = e.clientX;
      const startMouseY = e.clientY;
      const startSlotX = slot.x;
      const startSlotY = slot.y;

      const templateCenterX = templateWidth / 2;
      const templateCenterY = templateHeight / 2;
      const SNAP_THRESHOLD = 15; // px

      const onMouseMove = (moveEvt: MouseEvent) => {
        const deltaX = (moveEvt.clientX - startMouseX) / canvasZoom;
        const deltaY = (moveEvt.clientY - startMouseY) / canvasZoom;

        let targetX = startSlotX + deltaX;
        let targetY = startSlotY + deltaY;

        let activeHGuide: number | null = null;
        let activeVGuide: number | null = null;

        // Smart snap to center X
        const slotCenterX = targetX + slot.width / 2;
        if (Math.abs(slotCenterX - templateCenterX) < SNAP_THRESHOLD) {
          targetX = templateCenterX - slot.width / 2;
          activeVGuide = Math.round(templateCenterX);
        }

        // Smart snap to center Y
        const slotCenterY = targetY + slot.height / 2;
        if (Math.abs(slotCenterY - templateCenterY) < SNAP_THRESHOLD) {
          targetY = templateCenterY - slot.height / 2;
          activeHGuide = Math.round(templateCenterY);
        }

        // Clamp boundaries
        targetX = Math.max(0, Math.min(targetX, templateWidth - slot.width));
        targetY = Math.max(0, Math.min(targetY, templateHeight - slot.height));

        setActiveGuides({ horizontal: activeHGuide, vertical: activeVGuide });

        updateVideoSlot({
          x: Math.round(targetX),
          y: Math.round(targetY),
        });
      };

      const onMouseUp = () => {
        setActiveGuides({ horizontal: null, vertical: null });
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
      };

      window.addEventListener('mousemove', onMouseMove);
      window.addEventListener('mouseup', onMouseUp);
    },
    [slot, canvasZoom, templateWidth, templateHeight, updateVideoSlot, setActiveGuides]
  );

  return (
    <div
      ref={slotRef}
      onMouseDown={handleSlotDragStart}
      style={{
        transform: `translate(${slot.x}px, ${slot.y}px)`,
        width: `${slot.width}px`,
        height: `${slot.height}px`,
      }}
      className="absolute top-0 left-0 border-2 border-primary shadow-[0_0_15px_rgba(59,130,246,0.5)] z-20 transition-shadow select-none group"
    >
      {/* Top Drag bar with coordinates and badge */}
      <div 
        className="absolute -top-7 left-0 right-0 h-6 flex items-center justify-between px-2 bg-primary/95 text-white text-[11px] font-mono rounded-t shadow cursor-move select-none"
        title="Clique e arraste para posicionar a área do vídeo"
      >
        <div className="flex items-center gap-1.5 font-semibold">
          <Move className="w-3 h-3" />
          <span>ÁREA DO VÍDEO</span>
        </div>
        <div className="flex items-center gap-2 text-[10px] text-blue-100">
          <span>X: {slot.x}</span>
          <span>Y: {slot.y}</span>
          <span>•</span>
          <span>{slot.width} × {slot.height}px</span>
        </div>
      </div>

      {/* Embedded Video Layer */}
      <VideoLayer
        slotWidth={slot.width}
        slotHeight={slot.height}
        canvasZoom={canvasZoom}
      />

      {/* 8 Resize Handles */}
      <ResizeHandles
        canvasZoom={canvasZoom}
        templateWidth={templateWidth}
        templateHeight={templateHeight}
      />
    </div>
  );
};
