import { formatTranslation, getTranslations } from '../lang';

export interface NoteTypeDefinition {
  readonly name: string;
  color: string;
  sound: string | null;
}

export const UNKNOWN_NOTE_TYPE: NoteTypeDefinition = {
  get name() {
    return getTranslations().noteTypes.unknown;
  },
  color: '#ffffff',
  sound: null,
};

export const HOLD_CONNECTOR_TYPES = [3, 4, 5, 6, 7, 8, 10, 11, 17, 18, 19, 20, 21, 22, 23, 24];
export const HOLD_START_TYPES = [3, 5, 10];
export const HOLD_CENTER_TYPES = [6, 11, 17, 19, 21, 23];
export const HOLD_END_TYPES = [4, 7, 18, 20, 22, 24];
export const OFFICIAL_NOTE_SPEED_LOCKED_TYPES = [...HOLD_CENTER_TYPES, ...HOLD_END_TYPES];

export const isArrowFlickType = (type: number) => type >= 13 && type <= 16;
export const EDITOR_NUMBERED_NOTE_LABELS: Record<number, string> = {
  25: '2',
  26: '3',
  27: '4',
};
export const getEditorNumberedNoteLabel = (type: number) => EDITOR_NUMBERED_NOTE_LABELS[type];

export const canTypeHaveParent = (type: number) => HOLD_CENTER_TYPES.includes(type) || HOLD_END_TYPES.includes(type);
export const shouldOmitParentForType = (type: number) => !canTypeHaveParent(type);
export const isOfficialNoteSpeedLockedType = (type: number) => OFFICIAL_NOTE_SPEED_LOCKED_TYPES.includes(type);

export const getConnectorFill = (noteType: number) => {
  const color = (NOTE_TYPES[noteType] || UNKNOWN_NOTE_TYPE).color;
  const alpha = [10, 17, 18].includes(noteType) ? '70' : '40';
  return `${color}${alpha}`;
};

type KnownNoteTypeId =
  | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 9 | 10 | 11
  | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 | 24
  | 25 | 26 | 27;

const createNoteType = (
  id: KnownNoteTypeId,
  color: string,
  sound: string | null,
): NoteTypeDefinition => ({
  get name() {
    return getTranslations().noteTypes[id];
  },
  color,
  sound,
});

export const NOTE_TYPES: Record<number, NoteTypeDefinition> = {
  1: createNoteType(1, '#0080ff', 'hit.ogg'),
  2: createNoteType(2, '#ffc864', 'hit.ogg'),
  3: createNoteType(3, '#ffc0a0', 'hit.ogg'),
  4: createNoteType(4, '#ff8040', 'hit.ogg'),
  5: createNoteType(5, '#80c0ff', 'hit.ogg'),
  6: createNoteType(6, '#80c0ff', null),
  7: createNoteType(7, '#80c0ff', 'hit.ogg'),
  9: createNoteType(9, '#00ffff', 'flick.ogg'),
  10: createNoteType(10, '#870000', 'hit.ogg'),
  11: createNoteType(11, '#ff8040', null),
  13: createNoteType(13, '#00ffff', 'flick.ogg'),
  14: createNoteType(14, '#ff80ff', 'flick.ogg'),
  15: createNoteType(15, '#00ff80', 'flick.ogg'),
  16: createNoteType(16, '#8000ff', 'flick.ogg'),
  17: createNoteType(17, '#700000', null),
  18: createNoteType(18, '#700000', 'hit.ogg'),
  19: createNoteType(19, '#68ff3f', null),
  20: createNoteType(20, '#68ff3f', 'hit.ogg'),
  21: createNoteType(21, '#f8ff3f', null),
  22: createNoteType(22, '#f8ff3f', 'hit.ogg'),
  23: createNoteType(23, '#feb4b4', null),
  24: createNoteType(24, '#feb4b4', 'hit.ogg'),
  25: createNoteType(25, '#00fc41', 'hit.ogg'),
  26: createNoteType(26, '#fc8500', 'hit.ogg'),
  27: createNoteType(27, '#ff0000', 'hit.ogg'),
};

export const AVAILABLE_NOTE_TYPES = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27];
export const formatUnknownNoteTypeName = (type: number) => formatTranslation(getTranslations().noteTypes.type, { type });
