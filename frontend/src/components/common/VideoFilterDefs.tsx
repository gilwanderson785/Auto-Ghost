// language: TypeScript, file: frontend/src/components/common/VideoFilterDefs.tsx
import React from 'react';
import { useEditorStore, effectiveFilters } from '../../store/useEditorStore';
import { computeFilterMath, FILTER_SVG_ID, filterIdFor } from '../../utils/filters';
import type { VideoFilters } from '../../types/editor';

const row3 = (m: number[]) => `${m[0]} ${m[1]} ${m[2]} 0 0  ${m[3]} ${m[4]} ${m[5]} 0 0  ${m[6]} ${m[7]} ${m[8]} 0 0  0 0 0 1 0`;

const FilterDef: React.FC<{ id: string; filters: VideoFilters }> = ({ id, filters }) => {
  const m = computeFilterMath(filters);
  return (
    <filter id={id} colorInterpolationFilters="sRGB" x="0" y="0" width="100%" height="100%">
      <feComponentTransfer>
        <feFuncR type="linear" slope={m.slope} intercept={m.intercept} />
        <feFuncG type="linear" slope={m.slope} intercept={m.intercept} />
        <feFuncB type="linear" slope={m.slope} intercept={m.intercept} />
      </feComponentTransfer>
      <feColorMatrix type="saturate" values={String(Math.max(0, m.saturate))} />
      {m.temperature && <feColorMatrix type="matrix" values={row3(m.temperature)} />}
      {m.gray && <feColorMatrix type="matrix" values={row3(m.gray)} />}
      {m.sepia && <feColorMatrix type="matrix" values={row3(m.sepia)} />}
      {m.sharpKernel && (
        <feConvolveMatrix order="3" kernelMatrix={m.sharpKernel} divisor="1" edgeMode="duplicate" preserveAlpha="true" />
      )}
      {m.blurSigma > 0 && <feGaussianBlur stdDeviation={m.blurSigma} edgeMode="duplicate" />}
    </filter>
  );
};

/**
 * Filtros SVG montados uma vez no App:
 * - `vf-live-filter`: filtros do vídeo selecionado (editor e miniatura de corte);
 * - `vf-live-filter-<id>`: filtros de cada vídeo (mosaico de pré-visualização).
 */
export const VideoFilterDefs: React.FC = () => {
  const filters = useEditorStore((s) => s.filters);
  const individualFilters = useEditorStore((s) => s.individualFilters);
  const videos = useEditorStore((s) => s.videos);
  const selectedVideoId = useEditorStore((s) => s.selectedVideoId);

  return (
    <svg width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} aria-hidden="true" focusable="false">
      <defs>
        <FilterDef id={FILTER_SVG_ID} filters={effectiveFilters(filters, individualFilters, selectedVideoId)} />
        {videos.map((v) => (
          <FilterDef key={v.id} id={filterIdFor(v.id)} filters={effectiveFilters(filters, individualFilters, v.id)} />
        ))}
      </defs>
    </svg>
  );
};
