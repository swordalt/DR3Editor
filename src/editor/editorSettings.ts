import { VIEWER3D_DEFAULT_SETTINGS, type Viewer3DSettings } from '../viewer3d/embed';
import * as measure from '../viewer3d/measure-settings.js';
import { LANGUAGE_OPTIONS, type LanguageCode } from '../lang';

export const DEFAULT_PIXELS_PER_BEAT = 150;
export const MIN_PIXELS_PER_BEAT = 20;
export const MAX_PIXELS_PER_BEAT = 500;
export const EDITOR_SETTINGS_STORAGE_KEY = 'dancerail3-editor:settings';
export const STATISTICS_REFRESH_RATE_OPTIONS = ['15fps', '30fps', '60fps', 'max'] as const;
export const SELECTION_TYPE_OPTIONS = ['window', 'crossing'] as const;
// Per-user compensation for the latency of whatever the audio actually comes out of. Nothing in
// the editor can measure that -- once the avoidable in-app latency is gone, what is left is the
// device, the driver and, on Bluetooth, 150-300ms of codec buffering -- so the user calibrates
// it by ear. Positive means "the sound reaches me late", so the song is played that much earlier
// against the chart. Stored per user rather than per project: it describes the listener's
// hardware, not the song, and must never leak into an exported chart's #OFFSET=.
export const MIN_AUDIO_CALIBRATION_MS = -500;
export const MAX_AUDIO_CALIBRATION_MS = 500;

export type StatisticsRefreshRate = typeof STATISTICS_REFRESH_RATE_OPTIONS[number];
export type SelectionType = typeof SELECTION_TYPE_OPTIONS[number];

export interface EditorSettings {
  language: LanguageCode;
  isExitWarningEnabled: boolean;
  isBackdropBlurDisabled: boolean;
  isAnimationDisabled: boolean;
  isScrollDirectionInverted: boolean;
  areTimingChangeIndicatorsAdjusted: boolean;
  isEditorJudgementGlowEnabled: boolean;
  isVSyncEnabled: boolean;
  isDr3FpPreviewEnabled: boolean;
  isAudioConversionEnabled: boolean;
  selectionType: SelectionType;
  statisticsRefreshRate: StatisticsRefreshRate;
  musicVolume: number;
  tapSoundVolume: number;
  flickSoundVolume: number;
  gridZoom: number;
  isXPositionGridEnabled: boolean;
  isOutOfBoundsPlacementEnabled: boolean;
  pixelsPerBeat: number;
  viewer3D: Viewer3DSettings;
  audioCalibrationMs: number;
}

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  language: 'en',
  isExitWarningEnabled: true,
  isBackdropBlurDisabled: false,
  isAnimationDisabled: false,
  isScrollDirectionInverted: false,
  areTimingChangeIndicatorsAdjusted: true,
  isEditorJudgementGlowEnabled: true,
  isVSyncEnabled: true,
  isDr3FpPreviewEnabled: false,
  isAudioConversionEnabled: true,
  selectionType: 'window',
  statisticsRefreshRate: '30fps',
  musicVolume: 1,
  tapSoundVolume: 1,
  flickSoundVolume: 1,
  gridZoom: 4,
  isXPositionGridEnabled: true,
  isOutOfBoundsPlacementEnabled: false,
  pixelsPerBeat: DEFAULT_PIXELS_PER_BEAT,
  viewer3D: VIEWER3D_DEFAULT_SETTINGS,
  audioCalibrationMs: 0,
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> => (
  typeof value === 'object' && value !== null && !Array.isArray(value)
);

const isValidVolume = (value: unknown): value is number => (
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 2
);

// Music plays through the element's own volume rather than a gain node (see Editor.tsx), and
// HTMLMediaElement.volume is 0..1, so music cannot be boosted the way the hitsounds can.
const isValidMusicVolume = (value: unknown): value is number => (
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1
);

const isValidAudioCalibrationMs = (value: unknown): value is number => (
  typeof value === 'number'
  && Number.isFinite(value)
  && value >= MIN_AUDIO_CALIBRATION_MS
  && value <= MAX_AUDIO_CALIBRATION_MS
);

const isValidGridZoom = (value: unknown): value is number => (
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0
);

const isValidPixelsPerBeat = (value: unknown): value is number => (
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= MIN_PIXELS_PER_BEAT &&
  value <= MAX_PIXELS_PER_BEAT
);

const isValidStatisticsRefreshRate = (value: unknown): value is StatisticsRefreshRate => (
  typeof value === 'string' &&
  STATISTICS_REFRESH_RATE_OPTIONS.includes(value as StatisticsRefreshRate)
);

const isValidSelectionType = (value: unknown): value is SelectionType => (
  typeof value === 'string' &&
  SELECTION_TYPE_OPTIONS.includes(value as SelectionType)
);

const isValidLanguageCode = (value: unknown): value is LanguageCode => (
  typeof value === 'string' &&
  LANGUAGE_OPTIONS.some(option => option.id === value)
);

const readClampedNumber = (value: unknown, min: number, max: number, step: number, fallback: number) => (
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value / step) * step))
    : fallback
);

const normalizeViewer3DSettings = (saved: Record<string, unknown>): Viewer3DSettings => {
  const defaults = VIEWER3D_DEFAULT_SETTINGS;
  return {
    scrollSpeed: readClampedNumber(saved.scrollSpeed, 1, 15, 0.5, defaults.scrollSpeed),
    tapArrowSize: readClampedNumber(saved.tapArrowSize, 1, 4, 1, defaults.tapArrowSize),
    flickArrowSize: readClampedNumber(saved.flickArrowSize, 1, 4, 1, defaults.flickArrowSize),
    arrowOpacity: readClampedNumber(saved.arrowOpacity, 0, 3, 1, defaults.arrowOpacity),
    hitEffects: typeof saved.hitEffects === 'boolean' ? saved.hitEffects : defaults.hitEffects,
    mergeHitEffects: typeof saved.mergeHitEffects === 'boolean' ? saved.mergeHitEffects : defaults.mergeHitEffects,
    measureLineWidth: readClampedNumber(saved.measureLineWidth, 0, measure.thickness.maxLevel, 1, defaults.measureLineWidth),
    measureLineOpacity: readClampedNumber(saved.measureLineOpacity, 0, measure.opacity.maxLevel, 1, defaults.measureLineOpacity),
    effectParamEQLevel: readClampedNumber(saved.effectParamEQLevel, 0, 10, 1, defaults.effectParamEQLevel),
    effectGater: readClampedNumber(saved.effectGater, 0, 10, 1, defaults.effectGater),
  };
};

export const getStatisticsRefreshIntervalMs = (refreshRate: StatisticsRefreshRate) => {
  if (refreshRate === 'max') {
    return 0;
  }

  return 1000 / Number(refreshRate.replace('fps', ''));
};

export const loadEditorSettings = (): EditorSettings => {
  if (typeof window === 'undefined') return DEFAULT_EDITOR_SETTINGS;

  try {
    const storedSettings = window.localStorage.getItem(EDITOR_SETTINGS_STORAGE_KEY);
    if (!storedSettings) return DEFAULT_EDITOR_SETTINGS;

    const parsedSettings: unknown = JSON.parse(storedSettings);
    if (!isPlainRecord(parsedSettings)) return DEFAULT_EDITOR_SETTINGS;

    return {
      language: isValidLanguageCode(parsedSettings.language)
        ? parsedSettings.language
        : DEFAULT_EDITOR_SETTINGS.language,
      isExitWarningEnabled: typeof parsedSettings.isExitWarningEnabled === 'boolean'
        ? parsedSettings.isExitWarningEnabled
        : DEFAULT_EDITOR_SETTINGS.isExitWarningEnabled,
      isBackdropBlurDisabled: typeof parsedSettings.isBackdropBlurDisabled === 'boolean'
        ? parsedSettings.isBackdropBlurDisabled
        : DEFAULT_EDITOR_SETTINGS.isBackdropBlurDisabled,
      isAnimationDisabled: typeof parsedSettings.isAnimationDisabled === 'boolean'
        ? parsedSettings.isAnimationDisabled
        : DEFAULT_EDITOR_SETTINGS.isAnimationDisabled,
      isScrollDirectionInverted: typeof parsedSettings.isScrollDirectionInverted === 'boolean'
        ? parsedSettings.isScrollDirectionInverted
        : DEFAULT_EDITOR_SETTINGS.isScrollDirectionInverted,
      areTimingChangeIndicatorsAdjusted: typeof parsedSettings.areTimingChangeIndicatorsAdjusted === 'boolean'
        ? parsedSettings.areTimingChangeIndicatorsAdjusted
        : DEFAULT_EDITOR_SETTINGS.areTimingChangeIndicatorsAdjusted,
      isEditorJudgementGlowEnabled: typeof parsedSettings.isEditorJudgementGlowEnabled === 'boolean'
        ? parsedSettings.isEditorJudgementGlowEnabled
        : DEFAULT_EDITOR_SETTINGS.isEditorJudgementGlowEnabled,
      isVSyncEnabled: typeof parsedSettings.isVSyncEnabled === 'boolean'
        ? parsedSettings.isVSyncEnabled
        : DEFAULT_EDITOR_SETTINGS.isVSyncEnabled,
      isDr3FpPreviewEnabled: typeof parsedSettings.isDr3FpPreviewEnabled === 'boolean'
        ? parsedSettings.isDr3FpPreviewEnabled
        : DEFAULT_EDITOR_SETTINGS.isDr3FpPreviewEnabled,
      isAudioConversionEnabled: typeof parsedSettings.isAudioConversionEnabled === 'boolean'
        ? parsedSettings.isAudioConversionEnabled
        : DEFAULT_EDITOR_SETTINGS.isAudioConversionEnabled,
      selectionType: isValidSelectionType(parsedSettings.selectionType)
        ? parsedSettings.selectionType
        : DEFAULT_EDITOR_SETTINGS.selectionType,
      statisticsRefreshRate: isValidStatisticsRefreshRate(parsedSettings.statisticsRefreshRate)
        ? parsedSettings.statisticsRefreshRate
        : DEFAULT_EDITOR_SETTINGS.statisticsRefreshRate,
      musicVolume: isValidMusicVolume(parsedSettings.musicVolume)
        ? parsedSettings.musicVolume
        : Math.min(1, Math.max(0, isValidVolume(parsedSettings.musicVolume)
          ? parsedSettings.musicVolume
          : DEFAULT_EDITOR_SETTINGS.musicVolume)),
      tapSoundVolume: isValidVolume(parsedSettings.tapSoundVolume)
        ? parsedSettings.tapSoundVolume
        : DEFAULT_EDITOR_SETTINGS.tapSoundVolume,
      flickSoundVolume: isValidVolume(parsedSettings.flickSoundVolume)
        ? parsedSettings.flickSoundVolume
        : DEFAULT_EDITOR_SETTINGS.flickSoundVolume,
      gridZoom: isValidGridZoom(parsedSettings.gridZoom)
        ? parsedSettings.gridZoom
        : DEFAULT_EDITOR_SETTINGS.gridZoom,
      isXPositionGridEnabled: typeof parsedSettings.isXPositionGridEnabled === 'boolean'
        ? parsedSettings.isXPositionGridEnabled
        : DEFAULT_EDITOR_SETTINGS.isXPositionGridEnabled,
      isOutOfBoundsPlacementEnabled: typeof parsedSettings.isOutOfBoundsPlacementEnabled === 'boolean'
        ? parsedSettings.isOutOfBoundsPlacementEnabled
        : DEFAULT_EDITOR_SETTINGS.isOutOfBoundsPlacementEnabled,
      pixelsPerBeat: isValidPixelsPerBeat(parsedSettings.pixelsPerBeat)
        ? parsedSettings.pixelsPerBeat
        : DEFAULT_EDITOR_SETTINGS.pixelsPerBeat,
      viewer3D: normalizeViewer3DSettings(
        isPlainRecord(parsedSettings.viewer3D) ? parsedSettings.viewer3D : {},
      ),
      audioCalibrationMs: isValidAudioCalibrationMs(parsedSettings.audioCalibrationMs)
        ? parsedSettings.audioCalibrationMs
        : DEFAULT_EDITOR_SETTINGS.audioCalibrationMs,
    };
  } catch {
    return DEFAULT_EDITOR_SETTINGS;
  }
};

export const saveEditorSettings = (settings: EditorSettings) => {
  if (typeof window === 'undefined') return;

  try {
    window.localStorage.setItem(EDITOR_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Storage can be unavailable in private browsing or restricted iframe contexts.
  }
};
