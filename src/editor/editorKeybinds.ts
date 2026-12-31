import { translations, type Translations } from '../lang';

export const getEditorKeybindGroups = (text: Translations = translations) => [
  {
    title: text.hotkeys.playbackAndNavigation,
    bindings: [
      { keys: ['Space / P'], description: text.hotkeys.playPause },
      { keys: ['I'], description: text.hotkeys.togglePreviewMode },
      { keys: ['Mouse wheel'], description: text.hotkeys.mouseWheel },
    ],
  },
  {
    title: text.hotkeys.gridAndView,
    bindings: [
      { keys: ['W'], description: text.hotkeys.increaseSnapBy4 },
      { keys: ['S'], description: text.hotkeys.decreaseSnapBy4 },
      { keys: ['Shift', 'W'], description: text.hotkeys.increaseSnapBy1 },
      { keys: ['Shift', 'S'], description: text.hotkeys.decreaseSnapBy1 },
      { keys: ['R'], description: text.hotkeys.zoomIn },
      { keys: ['F'], description: text.hotkeys.zoomOut },
    ],
  },
  {
    title: text.hotkeys.noteTools,
    bindings: [
      { keys: ['A'], description: text.hotkeys.previousNoteType },
      { keys: ['D'], description: text.hotkeys.nextNoteType },
      { keys: ['B'], description: text.hotkeys.selectDamageStartNote },
      { keys: ['T'], description: text.hotkeys.selectBlueTapNote },
      { keys: ['Q'], description: text.hotkeys.decreaseNoteWidth },
      { keys: ['E'], description: text.hotkeys.increaseNoteWidth },
    ],
  },
  {
    title: text.hotkeys.canvasEditing,
    bindings: [
      { keys: ['Ctrl', 'Z'], description: text.hotkeys.undo },
      { keys: ['Ctrl', 'Y'], description: text.hotkeys.redo },
      { keys: ['Left click'], description: text.hotkeys.placeNote },
      { keys: ['Right click'], description: text.hotkeys.deleteClickedNote },
      { keys: ['Middle click note'], description: text.hotkeys.selectClickedNote },
      { keys: ['Middle drag empty space'], description: text.hotkeys.drawSelectionBox },
      { keys: ['Ctrl', 'Left click note'], description: text.hotkeys.toggleNoteSelection },
      { keys: ['Shift', 'Left click note'], description: text.hotkeys.moveClickedNote },
      { keys: ['Shift', 'Middle click note'], description: text.hotkeys.moveClickedNote },
      { keys: ['Ctrl', 'C'], description: text.hotkeys.copySelectedNotes },
      { keys: ['Ctrl', 'V'], description: text.hotkeys.pasteCopiedNotes },
      { keys: ['Ctrl', 'Shift', 'V'], description: text.hotkeys.mirrorPasteCopiedNotes },
      { keys: ['Delete'], description: text.hotkeys.deleteSelectedNotes },
      { keys: ['Backspace'], description: text.hotkeys.deleteSelectedNotes },
    ],
  },
  {
    title: text.hotkeys.fields,
    bindings: [
      { keys: ['Enter'], description: text.hotkeys.commitField },
    ],
  },
] as const;
