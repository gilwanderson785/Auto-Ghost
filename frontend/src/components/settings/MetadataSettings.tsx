// language: TypeScript, file: frontend/src/components/settings/MetadataSettings.tsx
import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { InfoTip } from '../common/InfoTip';
import { ShieldCheck } from 'lucide-react';

export const MetadataSettings: React.FC = () => {
  const stripMetadata = useEditorStore((s) => s.stripMetadata);
  const setStripMetadata = useEditorStore((s) => s.setStripMetadata);

  return (
    <section className="rounded-xl border border-border bg-surface-elevated/70 p-3 space-y-3 select-none">
      <header className="flex items-center gap-2">
        <span className="text-sky-400">
          <ShieldCheck className="w-4 h-4" />
        </span>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-200">Metadados</h3>
        <InfoTip title="Metadados">
          Metadados são informações escondidas dentro do arquivo: data de criação, modelo do aparelho, software de edição, localização GPS, etc. Ao ativar, o sistema apaga tudo isso de cada vídeo na hora de exportar.
        </InfoTip>
      </header>

      <label className="flex items-center justify-between gap-3 cursor-pointer rounded-lg border border-border bg-surface px-3 py-2.5 hover:border-emerald-500/50 transition-colors">
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-slate-100">Apagar todos os metadados</span>
          <span className="block text-[10px] text-slate-500">Aplicado em todos os vídeos ao exportar</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={stripMetadata}
          onChange={(e) => setStripMetadata(e.target.checked)}
          className="h-5 w-9 shrink-0 cursor-pointer appearance-none rounded-full bg-slate-700 transition-colors checked:bg-emerald-500 relative before:content-[''] before:absolute before:top-0.5 before:left-0.5 before:h-4 before:w-4 before:rounded-full before:bg-white before:transition-transform checked:before:translate-x-4"
        />
      </label>
    </section>
  );
};
