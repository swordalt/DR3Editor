import type { Dispatch, ReactNode, SetStateAction } from 'react';
import EditorLeftSidebarShell, { type LeftSidebarShellProps } from './EditorLeftSidebarShell';
import { useTranslations } from '../lang';
import type { Viewer3DSettings } from '../viewer3d/embed';
import * as measure from '../viewer3d/measure-settings.js';

interface PreviewSettingToggleProps {
  label: string;
  isEnabled: boolean;
  ariaLabel: string;
  onToggle: () => void;
  isDisabled?: boolean;
}

function PreviewSettingToggle({
  label,
  isEnabled,
  ariaLabel,
  onToggle,
  isDisabled = false,
}: PreviewSettingToggleProps) {
  return (
    <div className={`rounded-md border border-white/10 bg-neutral-950/60 px-3 py-2.5 ${isDisabled ? 'opacity-50' : ''}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm font-medium leading-5 text-white">{label}</p>
        <button
          type="button"
          role="switch"
          aria-checked={isEnabled}
          aria-label={ariaLabel}
          disabled={isDisabled}
          onClick={onToggle}
          className={`relative inline-flex h-7 w-14 shrink-0 items-center rounded-full border transition-colors ${
            isEnabled
              ? 'border-emerald-300/40 bg-emerald-500/90'
              : 'border-white/10 bg-neutral-800'
          } disabled:cursor-not-allowed`}
        >
          <span className="sr-only">{label}</span>
          <span
            className={`absolute left-1 top-1/2 h-5 w-5 -translate-y-1/2 rounded-full bg-white shadow-sm transition-transform ${
              isEnabled ? 'translate-x-7' : 'translate-x-0'
            }`}
          />
        </button>
      </div>
    </div>
  );
}

function PreviewSettingSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{title}</div>
      {children}
    </section>
  );
}

function PreviewSettingSlider({
  label,
  value,
  min,
  max,
  step,
  format = (v) => String(v),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-2 rounded-md border border-white/10 bg-neutral-950/60 px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 text-sm font-medium leading-5 text-white">{label}</span>
        <span className="text-xs tabular-nums text-neutral-400">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.currentTarget.value))}
        className="w-full accent-emerald-500"
      />
    </label>
  );
}

export default function EditorPreviewSidebar({
  isLeftPanelCompact,
  isLeftPanelContentVisible,
  toggleLeftPanelCompact,
  viewer3DSettings,
  setViewer3DSettings,
}: LeftSidebarShellProps & {
  viewer3DSettings: Viewer3DSettings;
  setViewer3DSettings: Dispatch<SetStateAction<Viewer3DSettings>>;
}) {
  const text = useTranslations();
  const update = (patch: Partial<Viewer3DSettings>) => setViewer3DSettings((current) => ({ ...current, ...patch }));

  return (
    <EditorLeftSidebarShell
      isLeftPanelCompact={isLeftPanelCompact}
      isLeftPanelContentVisible={isLeftPanelContentVisible}
      toggleLeftPanelCompact={toggleLeftPanelCompact}
    >
      {isLeftPanelContentVisible && (
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{text.sidebar.previewMode}</div>
        <PreviewSettingSection title={text.sidebar.notes}>
          <PreviewSettingSlider
            label={text.sidebar.previewScrollSpeed}
            value={viewer3DSettings.scrollSpeed}
            min={1}
            max={15}
            step={0.5}
            format={(value) => value.toFixed(1)}
            onChange={(scrollSpeed) => update({ scrollSpeed })}
          />
          <PreviewSettingSlider
            label={text.sidebar.previewTapArrowSize}
            value={viewer3DSettings.tapArrowSize}
            min={1}
            max={4}
            step={1}
            onChange={(tapArrowSize) => update({ tapArrowSize })}
          />
          <PreviewSettingSlider
            label={text.sidebar.previewFlickArrowSize}
            value={viewer3DSettings.flickArrowSize}
            min={1}
            max={4}
            step={1}
            onChange={(flickArrowSize) => update({ flickArrowSize })}
          />
          <PreviewSettingSlider
            label={text.sidebar.previewArrowOpacity}
            value={viewer3DSettings.arrowOpacity}
            min={0}
            max={3}
            step={1}
            onChange={(arrowOpacity) => update({ arrowOpacity })}
          />
        </PreviewSettingSection>
        <PreviewSettingSection title={text.sidebar.previewMeasureLines}>
          <PreviewSettingSlider
            label={text.sidebar.previewMeasureLineThickness}
            value={viewer3DSettings.measureLineWidth}
            min={0}
            max={measure.thickness.maxLevel}
            step={1}
            onChange={(measureLineWidth) => update({ measureLineWidth })}
          />
          <PreviewSettingSlider
            label={text.sidebar.previewMeasureLineOpacity}
            value={viewer3DSettings.measureLineOpacity}
            min={0}
            max={measure.opacity.maxLevel}
            step={1}
            onChange={(measureLineOpacity) => update({ measureLineOpacity })}
          />
        </PreviewSettingSection>
        <PreviewSettingSection title={text.sidebar.previewEffects}>
          <PreviewSettingToggle
            label={text.sidebar.previewHitEffects}
            isEnabled={viewer3DSettings.hitEffects}
            ariaLabel={text.sidebar.previewToggleHitEffects}
            onToggle={() => update({ hitEffects: !viewer3DSettings.hitEffects })}
          />
        </PreviewSettingSection>
        <PreviewSettingSection title={text.sidebar.previewAudioEffects}>
          <PreviewSettingSlider
            label={text.sidebar.previewParamEQ}
            value={viewer3DSettings.effectParamEQLevel}
            min={0}
            max={10}
            step={1}
            onChange={(effectParamEQLevel) => update({ effectParamEQLevel })}
          />
          <PreviewSettingSlider
            label={text.sidebar.previewGater}
            value={viewer3DSettings.effectGater}
            min={0}
            max={10}
            step={1}
            onChange={(effectGater) => update({ effectGater })}
          />
        </PreviewSettingSection>
      </div>
      )}
    </EditorLeftSidebarShell>
  );
}
