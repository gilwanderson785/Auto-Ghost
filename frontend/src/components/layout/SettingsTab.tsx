// language: TypeScript, file: frontend/src/components/layout/SettingsTab.tsx
import React, { useState } from 'react';
import {
  useEditorStore,
  useActiveSettings,
  useActiveBorderSettings,
} from '../../store/useEditorStore';
import { PositionSettings } from '../settings/PositionSettings';
import { QualitySettings } from '../settings/QualitySettings';
import { MetadataSettings } from '../settings/MetadataSettings';
import { FitSettings } from '../settings/FitSettings';
import { SpeedSettings } from '../settings/SpeedSettings';
import { TrimSettings } from '../settings/TrimSettings';
import { TransformSettings } from '../settings/TransformSettings';
import { AntiFingerprintSettings } from '../settings/AntiFingerprintSettings';
import { WatermarkSettings } from '../settings/WatermarkSettings';
import { IntroOutroSettings } from '../settings/IntroOutroSettings';
import { ImageOverlaySettings } from '../settings/ImageOverlaySettings';
import { BorderRemovalSettings } from '../settings/BorderRemovalSettings';
import { ManualCropSettings } from '../settings/ManualCropSettings';
import { CaptionSettings } from '../settings/CaptionSettings';
import { StorageSettings } from '../settings/StorageSettings';
import {
  SlidersHorizontal,
  ChevronDown,
  Tv,
  ShieldCheck,
  Crosshair,
  Maximize2,
  Gauge,
  Scissors,
  ImagePlus,
  Captions,
  Move,
  Sparkles,
  Crop,
  HardDrive,
  Fingerprint,
  AtSign,
  Clapperboard,
} from 'lucide-react';

type SectionId =
  | 'quality'
  | 'metadata'
  | 'antiFingerprint'
  | 'watermark'
  | 'fit'
  | 'speed'
  | 'trim'
  | 'introOutro'
  | 'position'
  | 'overlays'
  | 'captions'
  | 'transform'
  | 'borders'
  | 'manualCrop'
  | 'storage';

const ALL_SECTIONS: SectionId[] = [
  'quality',
  'metadata',
  'antiFingerprint',
  'watermark',
  'fit',
  'speed',
  'trim',
  'introOutro',
  'position',
  'overlays',
  'captions',
  'transform',
  'borders',
  'manualCrop',
  'storage',
];

const DEFAULT_OPEN: Record<SectionId, boolean> = {
  quality: true,
  metadata: true,
  antiFingerprint: false,
  watermark: false,
  fit: true,
  speed: false,
  trim: false,
  introOutro: false,
  position: false,
  overlays: false,
  captions: false,
  transform: false,
  borders: false,
  manualCrop: false,
  storage: false,
};

interface AccordionItemProps {
  title: string;
  icon: React.ReactNode;
  badge?: string;
  badgeTone?: 'neutral' | 'active' | 'emerald';
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const AccordionItem: React.FC<AccordionItemProps> = ({
  title,
  icon,
  badge,
  badgeTone = 'neutral',
  open,
  onToggle,
  children,
}) => (
  <div className="rounded-xl border border-border bg-surface-elevated/40 overflow-hidden">
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-surface-hover/60 transition-colors"
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className="text-primary shrink-0">{icon}</span>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-200 truncate">
          {title}
        </span>
      </span>

      <span className="flex items-center gap-2 shrink-0">
        {badge && (
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
              badgeTone === 'emerald'
                ? 'bg-emerald-950/50 text-emerald-300 border-emerald-700/50'
                : badgeTone === 'active'
                ? 'bg-primary/15 text-primary-light border-primary/40'
                : 'bg-surface text-slate-400 border-border'
            }`}
          >
            {badge}
          </span>
        )}
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </span>
    </button>

    {open && <div className="p-2 pt-0 border-t border-border/50">{children}</div>}
  </div>
);

export const SettingsTab: React.FC = () => {
  const [openMap, setOpenMap] = useState<Record<SectionId, boolean>>(DEFAULT_OPEN);

  const exportQuality = useEditorStore((s) => s.exportQuality);
  const stripMetadata = useEditorStore((s) => s.stripMetadata);
  const editorMode = useEditorStore((s) => s.editorMode);
  const directFillFrame = useEditorStore((s) => s.directConfig.fillFrame);
  const videoSlot = useEditorStore((s) => s.videoSlot);
  const antiFingerprint = useEditorStore((s) => s.antiFingerprint);
  const introOutro = useEditorStore((s) => s.introOutro);
  const activeSettings = useActiveSettings();
  const activeBorder = useActiveBorderSettings();

  const toggle = (id: SectionId) =>
    setOpenMap((prev) => ({ ...prev, [id]: !prev[id] }));

  const allExpanded = ALL_SECTIONS.every((id) => openMap[id]);
  const toggleAll = () => {
    const nextVal = !allExpanded;
    const next = {} as Record<SectionId, boolean>;
    for (const id of ALL_SECTIONS) next[id] = nextVal;
    setOpenMap(next);
  };

  const manualCrop = activeBorder.manualCrop || { top: 0, bottom: 0, left: 0, right: 0 };
  const hasManualCrop =
    manualCrop.top > 0 || manualCrop.bottom > 0 || manualCrop.left > 0 || manualCrop.right > 0;
  const hasTransform =
    activeSettings.zoom !== 1 ||
    activeSettings.offsetX !== 0 ||
    activeSettings.offsetY !== 0 ||
    activeSettings.rotation !== 0 ||
    Boolean(activeSettings.flipH);
  const trimEnabled = activeSettings.trimEnabled ?? true;
  const trimStart = activeSettings.trimStart ?? 0.5;
  const trimEnd = activeSettings.trimEnd ?? 0.5;
  const captionsCount = (activeSettings.captions || []).filter((c) => c.text.trim()).length;
  const overlaysCount = (activeSettings.overlays || []).length;
  const wmActive = Boolean(activeSettings.watermark?.enabled && activeSettings.watermark.text.trim());
  const hasIntro = Boolean(introOutro.introFilename || introOutro.introLocalPath);
  const hasOutro = Boolean(introOutro.outroFilename || introOutro.outroLocalPath);
  const bumperBadge = hasIntro && hasOutro ? 'Intro + Outro' : hasIntro ? 'Intro' : hasOutro ? 'Outro' : 'Off';

  return (
    <div className="space-y-2.5 pb-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-primary" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-200">
            Configurações
          </h2>
        </div>

        <button
          type="button"
          onClick={toggleAll}
          className="text-[10px] font-semibold text-slate-400 hover:text-white px-2 py-0.5 rounded border border-border bg-surface-elevated hover:bg-surface-hover transition-colors"
        >
          {allExpanded ? 'Recolher tudo' : 'Expandir tudo'}
        </button>
      </div>

      <AccordionItem
        title="Qualidade de Exportação"
        icon={<Tv className="w-3.5 h-3.5" />}
        badge={exportQuality === 'original' ? 'Original' : exportQuality}
        badgeTone={exportQuality === 'original' ? 'neutral' : 'active'}
        open={openMap.quality}
        onToggle={() => toggle('quality')}
      >
        <div className="pt-2">
          <QualitySettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Metadados"
        icon={<ShieldCheck className="w-3.5 h-3.5" />}
        badge={stripMetadata ? 'Apagar' : 'Manter'}
        badgeTone={stripMetadata ? 'emerald' : 'neutral'}
        open={openMap.metadata}
        onToggle={() => toggle('metadata')}
      >
        <div className="pt-2">
          <MetadataSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Anti-Fingerprint (Variação Única)"
        icon={<Fingerprint className="w-3.5 h-3.5" />}
        badge={antiFingerprint.enabled ? 'Ativo' : 'Off'}
        badgeTone={antiFingerprint.enabled ? 'emerald' : 'neutral'}
        open={openMap.antiFingerprint}
        onToggle={() => toggle('antiFingerprint')}
      >
        <div className="pt-2">
          <AntiFingerprintSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Marca d'Água (@perfil)"
        icon={<AtSign className="w-3.5 h-3.5" />}
        badge={wmActive ? activeSettings.watermark.position : 'Off'}
        badgeTone={wmActive ? 'active' : 'neutral'}
        open={openMap.watermark}
        onToggle={() => toggle('watermark')}
      >
        <div className="pt-2">
          <WatermarkSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Enquadramento & Bordas"
        icon={<Maximize2 className="w-3.5 h-3.5" />}
        badge={activeSettings.fit === 'auto' ? 'Auto' : activeSettings.fit}
        badgeTone="active"
        open={openMap.fit}
        onToggle={() => toggle('fit')}
      >
        <div className="pt-2">
          <FitSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Velocidade"
        icon={<Gauge className="w-3.5 h-3.5" />}
        badge={`${(activeSettings.speed || 1).toFixed(2)}x`}
        badgeTone={(activeSettings.speed || 1) !== 1 ? 'active' : 'neutral'}
        open={openMap.speed}
        onToggle={() => toggle('speed')}
      >
        <div className="pt-2">
          <SpeedSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Corte nas Pontas (Trim)"
        icon={<Scissors className="w-3.5 h-3.5" />}
        badge={trimEnabled && (trimStart > 0 || trimEnd > 0) ? `-${trimStart}s / -${trimEnd}s` : 'Off'}
        badgeTone={trimEnabled && (trimStart > 0 || trimEnd > 0) ? 'emerald' : 'neutral'}
        open={openMap.trim}
        onToggle={() => toggle('trim')}
      >
        <div className="pt-2">
          <TrimSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Vinhetas (Intro / Outro)"
        icon={<Clapperboard className="w-3.5 h-3.5" />}
        badge={bumperBadge}
        badgeTone={hasIntro || hasOutro ? 'emerald' : 'neutral'}
        open={openMap.introOutro}
        onToggle={() => toggle('introOutro')}
      >
        <div className="pt-2">
          <IntroOutroSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Área do Vídeo (Slot)"
        icon={<Crosshair className="w-3.5 h-3.5" />}
        badge={
          editorMode === 'direct' && directFillFrame
            ? 'Tela Cheia'
            : `${videoSlot.width}×${videoSlot.height}`
        }
        badgeTone={editorMode === 'direct' && directFillFrame ? 'emerald' : 'neutral'}
        open={openMap.position}
        onToggle={() => toggle('position')}
      >
        <div className="pt-2">
          <PositionSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Imagens Sobrepostas"
        icon={<ImagePlus className="w-3.5 h-3.5" />}
        badge={overlaysCount > 0 ? `${overlaysCount} img` : '0'}
        badgeTone={overlaysCount > 0 ? 'active' : 'neutral'}
        open={openMap.overlays}
        onToggle={() => toggle('overlays')}
      >
        <div className="pt-2">
          <ImageOverlaySettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Legendas (Manual / .SRT / IA)"
        icon={<Captions className="w-3.5 h-3.5" />}
        badge={captionsCount > 0 ? `${captionsCount} trecho(s)` : '0'}
        badgeTone={captionsCount > 0 ? 'active' : 'neutral'}
        open={openMap.captions}
        onToggle={() => toggle('captions')}
      >
        <div className="pt-2">
          <CaptionSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Transformação (H-Flip / Zoom / Girar)"
        icon={<Move className="w-3.5 h-3.5" />}
        badge={
          hasTransform
            ? `${activeSettings.flipH ? 'H-Flip • ' : ''}${Math.round(activeSettings.zoom * 100)}%`
            : 'Padrão'
        }
        badgeTone={hasTransform ? 'active' : 'neutral'}
        open={openMap.transform}
        onToggle={() => toggle('transform')}
      >
        <div className="pt-2">
          <TransformSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Limpeza Automática de Bordas"
        icon={<Sparkles className="w-3.5 h-3.5" />}
        badge={activeBorder.enabled ? 'Ativo' : 'Off'}
        badgeTone={activeBorder.enabled ? 'emerald' : 'neutral'}
        open={openMap.borders}
        onToggle={() => toggle('borders')}
      >
        <div className="pt-2">
          <BorderRemovalSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Crop Manual Fino"
        icon={<Crop className="w-3.5 h-3.5" />}
        badge={hasManualCrop ? 'Ativo' : '0px'}
        badgeTone={hasManualCrop ? 'active' : 'neutral'}
        open={openMap.manualCrop}
        onToggle={() => toggle('manualCrop')}
      >
        <div className="pt-2">
          <ManualCropSettings />
        </div>
      </AccordionItem>

      <AccordionItem
        title="Armazenamento & Cache"
        icon={<HardDrive className="w-3.5 h-3.5" />}
        open={openMap.storage}
        onToggle={() => toggle('storage')}
      >
        <div className="pt-2">
          <StorageSettings />
        </div>
      </AccordionItem>
    </div>
  );
};
