// language: TypeScript, file: frontend/src/components/editor/SafeAreaOverlay.tsx
import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ShieldAlert } from 'lucide-react';

interface SafeAreaOverlayProps {
  width: number;
  height: number;
}

export const SafeAreaOverlay: React.FC<SafeAreaOverlayProps> = ({ width, height }) => {
  const showSafeArea = useEditorStore((s) => s.showSafeArea);

  if (!showSafeArea) return null;

  // Typical Instagram Reels / TikTok vertical proportions
  const topCut = Math.round(height * 0.11); // ~210px on 1920
  const bottomCut = Math.round(height * 0.18); // ~345px on 1920
  const rightCut = Math.round(width * 0.14); // ~150px on 1080

  return (
    <div className="absolute inset-0 pointer-events-none z-25 overflow-hidden font-sans">
      {/* Top UI zone */}
      <div 
        className="absolute top-0 left-0 right-0 bg-rose-500/15 border-b border-rose-500/40 backdrop-blur-[1px] flex items-center justify-between px-6"
        style={{ height: `${topCut}px` }}
      >
        <span className="text-rose-300 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 bg-rose-950/80 px-2.5 py-1 rounded border border-rose-500/40">
          <ShieldAlert className="w-3.5 h-3.5" /> Área de Topo (Header / Som / Notificações)
        </span>
        <span className="text-rose-400/80 text-[11px] font-mono">{topCut}px</span>
      </div>

      {/* Bottom UI zone (Caption / Music / Profile / CTA) */}
      <div 
        className="absolute bottom-0 left-0 right-0 bg-rose-500/15 border-t border-rose-500/40 backdrop-blur-[1px] flex flex-col justify-end p-6"
        style={{ height: `${bottomCut}px` }}
      >
        <div className="flex items-center justify-between">
          <span className="text-rose-300 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 bg-rose-950/80 px-2.5 py-1 rounded border border-rose-500/40">
            <ShieldAlert className="w-3.5 h-3.5" /> Área Inferior (Legenda / Áudio / CTA / Perfil)
          </span>
          <span className="text-rose-400/80 text-[11px] font-mono">{bottomCut}px</span>
        </div>
        <p className="text-rose-200/70 text-[11px] mt-1">
          Não posicione textos ou elementos visuais importantes nesta região.
        </p>
      </div>

      {/* Right side icons zone (Like, Comment, Share, Save) */}
      <div 
        className="absolute right-0 bg-amber-500/10 border-l border-amber-500/30 flex flex-col items-center justify-center p-2"
        style={{ 
          top: `${topCut}px`, 
          bottom: `${bottomCut}px`,
          width: `${rightCut}px` 
        }}
      >
        <div className="bg-amber-950/80 text-amber-300 text-[10px] font-medium p-1.5 rounded border border-amber-500/40 writing-vertical text-center uppercase tracking-wider">
          Ícones (Like / Compartilhar)
        </div>
      </div>

      {/* Central recommended safe rectangle */}
      <div 
        className="absolute border border-emerald-500/60 shadow-[inset_0_0_12px_rgba(16,185,129,0.15)] pointer-events-none"
        style={{
          top: `${topCut}px`,
          bottom: `${bottomCut}px`,
          left: '20px',
          right: `${rightCut + 10}px`,
        }}
      >
        <span className="absolute top-2 left-2 bg-emerald-950/80 text-emerald-300 text-[10px] font-bold px-2 py-0.5 rounded border border-emerald-500/40">
          ZONA 100% SEGURA
        </span>
      </div>
    </div>
  );
};
