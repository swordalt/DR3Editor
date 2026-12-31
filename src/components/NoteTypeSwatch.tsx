import {
  HOLD_CENTER_TYPES,
  HOLD_END_TYPES,
  HOLD_START_TYPES,
  NOTE_TYPES,
  UNKNOWN_NOTE_TYPE,
  getEditorNumberedNoteLabel,
} from '../constants/editorConstants';

interface NoteTypeSwatchProps {
  type: number;
  className?: string;
}

const ARROW_SYMBOLS: Record<number, string> = {
  13: '🡨',
  14: '🡪',
  15: '🡩',
  16: '🡫',
};

const getNoteGlyph = (type: number): string | null => {
  const numberedLabel = getEditorNumberedNoteLabel(type);
  if (numberedLabel) return numberedLabel;
  if (type === 1 || type === 2) return '⯆';
  if (type === 9) return '🞅';
  if (type in ARROW_SYMBOLS) return ARROW_SYMBOLS[type];
  if (HOLD_START_TYPES.includes(type)) return 'S';
  if (HOLD_CENTER_TYPES.includes(type)) return 'C';
  if (HOLD_END_TYPES.includes(type)) return 'E';
  if (!(type in NOTE_TYPES)) return '?';
  return null;
};

const isLightBackgroundColor = (hexColor: string): boolean => {
  const normalized = hexColor.trim().replace(/^#/, '');
  const fullHex = normalized.length === 3
    ? normalized.split('').map(char => char + char).join('')
    : normalized;
  if (!/^[0-9a-fA-F]{6}$/.test(fullHex)) return false;

  const r = parseInt(fullHex.slice(0, 2), 16);
  const g = parseInt(fullHex.slice(2, 4), 16);
  const b = parseInt(fullHex.slice(4, 6), 16);
  // YIQ perceived brightness threshold
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150;
};

export default function NoteTypeSwatch({ type, className = '' }: NoteTypeSwatchProps) {
  const noteTypeInfo = NOTE_TYPES[type] || UNKNOWN_NOTE_TYPE;
  const glyph = getNoteGlyph(type);
  const useDarkText = glyph === '?' || isLightBackgroundColor(noteTypeInfo.color);

  return (
    <div
      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded border border-neutral-700 shadow-sm ${className}`}
      style={{ backgroundColor: noteTypeInfo.color }}
      aria-hidden="true"
    >
      {glyph && (
        <span
          className={`select-none text-[20px] font-bold leading-none ${useDarkText ? 'text-neutral-950' : 'text-white'}`}
        >
          {glyph}
        </span>
      )}
    </div>
  );
}
