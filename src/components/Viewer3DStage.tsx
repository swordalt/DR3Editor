import { useEffect, useRef, useState } from 'react';
import {
  createViewer3D,
  type Viewer3D,
  type Viewer3DChartMeta,
  type Viewer3DSettings,
  type Viewer3DStats,
} from '../viewer3d/embed';
import { loadImage } from '../viewer3d/ui-canvas';

interface Viewer3DStageProps {
  /** Preview Mode is showing. The viewer is created on first activation and kept (hidden) afterwards. */
  isActive: boolean;
  /** Song time in ms, read once per frame. */
  getSongMs: () => number;
  isPlaying: () => boolean;
  /** Optional post-DSP audio analyser node for live spectrum rendering. */
  getAnalyser?: () => AnalyserNode | null;
  /** Lazily built DR3 chart text; only called when the chart revision changed while active. */
  getChartText: () => string;
  chartRevision: unknown;
  chartMeta: Viewer3DChartMeta;
  illustration: File | null;
  settings: Viewer3DSettings;
  audioBuffer: AudioBuffer | null;
  bufferOffsetMs: number;
  onStats?: (stats: Viewer3DStats) => void;
}

const ASSET_BASE = `${import.meta.env.BASE_URL}viewer3d-assets/`;
const CHART_PUSH_DEBOUNCE_MS = 150;

export default function Viewer3DStage({
  isActive,
  getSongMs,
  isPlaying,
  getAnalyser,
  getChartText,
  chartRevision,
  chartMeta,
  illustration,
  settings,
  audioBuffer,
  bufferOffsetMs,
  onStats,
}: Viewer3DStageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<Viewer3D | null>(null);
  const shownRevisionRef = useRef<unknown>(undefined);
  const callbacksRef = useRef({ getSongMs, isPlaying, getAnalyser, getChartText, onStats });
  callbacksRef.current = { getSongMs, isPlaying, getAnalyser, getChartText, onStats };
  const [hasActivated, setHasActivated] = useState(isActive);
  const [viewerVersion, setViewerVersion] = useState(0);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [chartError, setChartError] = useState<string | null>(null);

  useEffect(() => {
    if (isActive) setHasActivated(true);
  }, [isActive]);

  // Create once, after the first activation; dispose on unmount.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!hasActivated || !canvas) return;

    let viewer: Viewer3D;
    try {
      viewer = createViewer3D({
        canvas,
        assetBase: ASSET_BASE,
        clock: () => callbacksRef.current.getSongMs(),
        isPlaying: () => callbacksRef.current.isPlaying(),
        getAnalyser: () => callbacksRef.current.getAnalyser?.() ?? null,
        onStats: (stats) => callbacksRef.current.onStats?.(stats),
      });
    } catch (error) {
      console.error('Failed to start the 3D preview:', error);
      setLoadState('failed');
      return;
    }
    viewerRef.current = viewer;
    shownRevisionRef.current = undefined;
    setLoadState('loading');
    setViewerVersion(version => version + 1);
    viewer.ready.then(
      () => {
        if (viewerRef.current === viewer) setLoadState('ready');
      },
      (error) => {
        console.error('Failed to load the 3D preview assets:', error);
        if (viewerRef.current === viewer) setLoadState('failed');
      },
    );

    const resize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) viewer.resize(rect.width, rect.height);
    };
    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);

    return () => {
      observer.disconnect();
      viewer.dispose();
      if (viewerRef.current === viewer) viewerRef.current = null;
    };
  }, [hasActivated]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !isActive) return;
    viewer.start();
    return () => viewer.stop();
  }, [isActive, viewerVersion]);

  useEffect(() => {
    viewerRef.current?.setSettings(settings);
  }, [settings, viewerVersion]);

  useEffect(() => {
    viewerRef.current?.setAudioBuffer(audioBuffer, bufferOffsetMs);
  }, [audioBuffer, bufferOffsetMs, viewerVersion]);

  useEffect(() => {
    viewerRef.current?.setChartMeta(chartMeta);
  }, [chartMeta, viewerVersion]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (!illustration) {
      viewer.setChartMeta({ cover: null });
      return;
    }

    let isCurrent = true;
    const url = URL.createObjectURL(illustration);
    loadImage(url)
      .then(
        (cover) => {
          if (isCurrent) viewer.setChartMeta({ cover: cover as HTMLImageElement });
        },
        (error) => {
          console.warn('Failed to load the illustration for the 3D preview:', error);
          if (isCurrent) viewer.setChartMeta({ cover: null });
        },
      )
      .finally(() => URL.revokeObjectURL(url));
    return () => {
      isCurrent = false;
    };
  }, [illustration, viewerVersion]);

  // Push the chart: at once when entering preview, debounced while editing during preview.
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || !isActive || shownRevisionRef.current === chartRevision) return;

    const push = () => {
      shownRevisionRef.current = chartRevision;
      let error: string | null;
      try {
        error = viewer.setChartText(callbacksRef.current.getChartText());
      } catch (buildError) {
        error = buildError instanceof Error ? buildError.message : String(buildError);
      }
      setChartError(error);
    };

    if (shownRevisionRef.current === undefined) {
      push();
      return;
    }
    const timeoutId = window.setTimeout(push, CHART_PUSH_DEBOUNCE_MS);
    return () => window.clearTimeout(timeoutId);
  }, [chartRevision, isActive, viewerVersion]);

  return (
    <div className={`absolute inset-0 z-[1] bg-black ${isActive ? '' : 'hidden'}`}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {isActive && loadState !== 'ready' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-neutral-400">
          {loadState === 'failed' ? '3D preview failed to load (see console).' : 'Loading 3D preview…'}
        </div>
      )}
      {isActive && chartError && (
        <div className="pointer-events-none absolute left-1/2 top-3 max-w-[80%] -translate-x-1/2 whitespace-pre-wrap rounded-md border border-red-400/40 bg-red-950/80 px-3 py-2 text-xs text-red-100">
          Chart can't be previewed; showing the last valid version.{'\n'}{chartError}
        </div>
      )}
    </div>
  );
}
