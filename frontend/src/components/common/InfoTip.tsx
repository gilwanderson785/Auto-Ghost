// language: TypeScript, file: frontend/src/components/common/InfoTip.tsx
import React, { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';

interface InfoTipProps {
  title?: string;
  children: React.ReactNode;
}

interface Pos { left: number; top: number; placeBelow: boolean }

const BALLOON_WIDTH = 248;

/** Ícone "i" que abre um balão explicativo ao passar o mouse (ou focar via teclado). */
export const InfoTip: React.FC<InfoTipProps> = ({ title, children }) => {
  const ref = useRef<HTMLButtonElement>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const id = useId();

  const show = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left + r.width / 2 - BALLOON_WIDTH / 2), window.innerWidth - BALLOON_WIDTH - 8);
    const placeBelow = r.top < 150;
    setPos({ left, top: placeBelow ? r.bottom + 8 : r.top - 8, placeBelow });
  }, []);
  const hide = useCallback(() => setPos(null), []);

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-describedby={pos ? id : undefined}
        aria-label={title ? `Ajuda: ${title}` : 'Ajuda'}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        className="inline-flex items-center justify-center w-4 h-4 rounded-full text-slate-500 hover:text-sky-300 focus:text-sky-300 focus:outline-none transition-colors cursor-help shrink-0"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      {pos &&
        createPortal(
          <div
            id={id}
            role="tooltip"
            style={{
              position: 'fixed',
              left: pos.left,
              top: pos.top,
              width: BALLOON_WIDTH,
              transform: pos.placeBelow ? undefined : 'translateY(-100%)',
              zIndex: 9999,
            }}
            className="pointer-events-none rounded-lg border border-sky-500/40 bg-slate-950/95 px-3 py-2 text-[11px] leading-snug text-slate-200 shadow-xl shadow-black/60 backdrop-blur"
          >
            {title && <div className="mb-0.5 font-bold text-sky-300">{title}</div>}
            <div className="text-slate-300">{children}</div>
          </div>,
          document.body
        )}
    </>
  );
};
