import type { RefObject } from 'react';
import { formatTranslation, translations } from '../lang';

export interface EditorDevStatsRefs {
  chartTime: RefObject<HTMLSpanElement>;
  measure: RefObject<HTMLSpanElement>;
  mediaTime: RefObject<HTMLSpanElement>;
  syncDrift: RefObject<HTMLSpanElement>;
  playbackSpeed: RefObject<HTMLSpanElement>;
  audioOffset: RefObject<HTMLSpanElement>;
}

export default function EditorPerformanceStats({
  fps,
  renderedObjects,
  isBackdropBlurDisabled,
  isDevModeEnabled,
  devStatsRefs,
  onMouseEnter,
  onMouseLeave,
}: {
  fps: number;
  renderedObjects: number;
  isBackdropBlurDisabled: boolean;
  isDevModeEnabled: boolean;
  devStatsRefs: EditorDevStatsRefs;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const text = translations;
  const panelClassName = isBackdropBlurDisabled
    ? 'border-neutral-700 bg-neutral-950 shadow-2xl shadow-black/40'
    : 'border-neutral-700 bg-neutral-950/90 shadow-2xl shadow-black/40 backdrop-blur';
  const detailClassName = isBackdropBlurDisabled
    ? 'border-neutral-700 bg-neutral-950 shadow-2xl shadow-black/40'
    : 'border-neutral-700 bg-neutral-950/95 shadow-2xl shadow-black/40 backdrop-blur';

  // Values are written straight to these nodes from the render loop rather than through state,
  // the same way the timeline readout is driven: at 60fps a setState per field would cost more
  // than everything it is measuring.
  const devRow = (label: string, ref: RefObject<HTMLSpanElement>) => (
    <div className="flex items-center justify-between gap-6">
      <span className="text-neutral-500">{label}</span>
      <span ref={ref} className="text-white">-</span>
    </div>
  );

  return (
    <div
      className="group fixed bottom-4 left-1/2 z-40 -translate-x-1/2 select-none"
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      tabIndex={0}
      aria-label={formatTranslation(text.performance.statisticsLabel, { fps, renderedObjects })}
    >
      <div className={`pointer-events-none absolute bottom-full left-1/2 mb-2 min-w-40 -translate-x-1/2 translate-y-1 rounded-xl border px-3 py-2 font-mono text-xs text-neutral-300 opacity-0 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 ${detailClassName}`}>
        <div className={isDevModeEnabled ? 'flex items-center justify-between gap-6' : 'text-center'}>
          {isDevModeEnabled
            ? <span className="text-neutral-500">{text.performance.renderedObjects}</span>
            : <>{text.performance.renderedObjects} </>}
          <span className="text-white">{renderedObjects}</span>
        </div>
        {isDevModeEnabled && (
          <div className="mt-2 space-y-1 border-t border-neutral-800 pt-2 text-left">
            {devRow(text.performance.devChartTime, devStatsRefs.chartTime)}
            {devRow(text.performance.devMeasure, devStatsRefs.measure)}
            {devRow(text.performance.devMediaTime, devStatsRefs.mediaTime)}
            {devRow(text.performance.devSyncDrift, devStatsRefs.syncDrift)}
            {devRow(text.performance.devPlaybackSpeed, devStatsRefs.playbackSpeed)}
            {devRow(text.performance.devAudioOffset, devStatsRefs.audioOffset)}
          </div>
        )}
      </div>
      <div className={`rounded-xl border px-3 py-2 font-mono text-sm text-neutral-300 ${panelClassName}`}>
        {text.performance.fps} <span className="ml-2 inline-block min-w-8 text-right text-white">{fps}</span>
      </div>
    </div>
  );
}
