// language: TypeScript, file: frontend/src/components/editor/TemplateLayer.tsx
import React from 'react';
import type { TemplateData } from '../../types/editor';

interface TemplateLayerProps {
  template: TemplateData;
}

export const TemplateLayer: React.FC<TemplateLayerProps> = ({ template }) => {
  return (
    <div
      style={{
        width: `${template.width}px`,
        height: `${template.height}px`,
      }}
      className="absolute inset-0 pointer-events-none z-10"
    >
      <img
        src={template.url}
        alt="Template Visual"
        className="w-full h-full object-fill pointer-events-none select-none"
        draggable={false}
      />
    </div>
  );
};
