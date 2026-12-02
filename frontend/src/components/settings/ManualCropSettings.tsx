import React from 'react';
import { useEditorStore, useActiveBorderSettings } from '../../store/useEditorStore';
import { Crop, RotateCcw } from 'lucide-react';

export const ManualCropSettings: React.FC = () => {
  const activeBorderSettings = useActiveBorderSettings();
  const updateBorderSettings = useEditorStore((s) => s.updateBorderSettings);

  const crop = activeBorderSettings.manualCrop || { top: 0, bottom: 0, left: 0, right: 0 };

  const handleCropChange = (side: 'top' | 'bottom' | 'left' | 'right', val: string) => {
    const num = Math.max(0, parseInt(val, 10) || 0);
    updateBorderSettings({
      manualCrop: {
        ...crop,
        [side]: num
      }
    });
  };

  const resetCrop = () => {
    updateBorderSettings({
      manualCrop: { top: 0, bottom: 0, left: 0, right: 0 }
    });
  };

  return (
    <div className="space-y-3 bg-surface-elevated/70 border border-border p-3 rounded-xl select-none">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Crop className="w-3.5 h-3.5 text-primary" />
          <span>Crop Manual Fino</span>
        </label>
        <button
          onClick={resetCrop}
          className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
          title="Zerar corte manual"
        >
          <RotateCcw className="w-2.5 h-2.5" /> Zerar
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Topo (Top)</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="0"
              value={crop.top}
              onChange={(e) => handleCropChange('top', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Base (Bottom)</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="0"
              value={crop.bottom}
              onChange={(e) => handleCropChange('bottom', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Esquerda (Left)</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="0"
              value={crop.left}
              onChange={(e) => handleCropChange('left', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>

        <div className="bg-surface border border-border rounded-lg p-2 focus-within:border-primary">
          <div className="text-[10px] uppercase font-bold text-slate-400 mb-1">Direita (Right)</div>
          <div className="flex items-center gap-1">
            <input
              type="number"
              min="0"
              value={crop.right}
              onChange={(e) => handleCropChange('right', e.target.value)}
              className="w-full bg-transparent text-sm font-mono font-semibold text-white focus:outline-none"
            />
            <span className="text-[10px] text-slate-500 font-mono">px</span>
          </div>
        </div>
      </div>
    </div>
  );
};
