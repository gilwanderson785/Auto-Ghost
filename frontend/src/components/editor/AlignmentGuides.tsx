// language: TypeScript, file: frontend/src/components/editor/AlignmentGuides.tsx
import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';

interface AlignmentGuidesProps {
  templateWidth?: number;
  templateHeight?: number;
}

export const AlignmentGuides: React.FC<AlignmentGuidesProps> = () => {
  const showGuides = useEditorStore((s) => s.showGuides);
  const activeGuides = useEditorStore((s) => s.activeGuides);

  if (!showGuides) return null;

  return (
    <div className="absolute inset-0 pointer-events-none z-30">
      {/* Horizontal center guide */}
      {activeGuides.horizontal !== null && (
        <div 
          className="absolute left-0 right-0 border-t-2 border-dashed border-accent-cyan shadow-[0_0_8px_rgba(6,182,212,0.8)] flex items-center justify-end pr-4"
          style={{ top: `${activeGuides.horizontal}px` }}
        >
          <span className="bg-cyan-950/90 text-cyan-300 text-[11px] font-mono px-2 py-0.5 rounded shadow border border-cyan-500/40">
            Centro Y: {activeGuides.horizontal}px
          </span>
        </div>
      )}

      {/* Vertical center guide */}
      {activeGuides.vertical !== null && (
        <div 
          className="absolute top-0 bottom-0 border-l-2 border-dashed border-accent-cyan shadow-[0_0_8px_rgba(6,182,212,0.8)] flex flex-col justify-end pb-4 pl-2"
          style={{ left: `${activeGuides.vertical}px` }}
        >
          <span className="bg-cyan-950/90 text-cyan-300 text-[11px] font-mono px-2 py-0.5 rounded shadow border border-cyan-500/40">
            Centro X: {activeGuides.vertical}px
          </span>
        </div>
      )}
    </div>
  );
};
