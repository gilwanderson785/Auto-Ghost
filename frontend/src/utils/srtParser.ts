// language: TypeScript, file: frontend/src/utils/srtParser.ts
import type { CaptionCue } from '../types/editor';

const TIME_RE =
  /(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})/;

function hmsToSeconds(h: string, m: string, s: string, ms: string): number {
  const msPadded = ms.padEnd(3, '0').slice(0, 3);
  return Number(h) * 3600 + Number(m) * 60 + Number(s) + Number(msPadded) / 1000;
}

/** Parses standard .srt (or VTT-style) subtitle content into CaptionCue items. */
export function parseSrtText(raw: string): CaptionCue[] {
  const cleaned = (raw || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = cleaned.trim().split(/\n{2,}/);
  const cues: CaptionCue[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) continue;

    let timeIdx = -1;
    let match: RegExpMatchArray | null = null;
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(TIME_RE);
      if (m) {
        timeIdx = i;
        match = m;
        break;
      }
    }
    if (!match || timeIdx < 0) continue;

    const start = hmsToSeconds(match[1], match[2], match[3], match[4]);
    const end = hmsToSeconds(match[5], match[6], match[7], match[8]);
    const text = lines
      .slice(timeIdx + 1)
      .join('\n')
      .replace(/<[^>]+>/g, '')
      .trim();

    if (text && end > start) {
      cues.push({
        text,
        start: Math.round(start * 1000) / 1000,
        end: Math.round(end * 1000) / 1000,
      });
    }
  }
  return cues;
}
