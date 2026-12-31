/**
 * Embeddable DR3Viewer Web: the 3D playfield, HUD, spectrum and hit effects drawn into a caller's
 * canvas. Ported from dr3viewer-web's main.js without its page UI. The viewer owns no audio: the
 * caller supplies the song clock and plays hitsounds itself.
 */
import { parseChart, prepareChart } from './chart.js';
import { ARROR_ALPHA_RANGE, ARROR_SIZE_RANGE, arrorStyle, DEFAULTS, Playfield } from './playfield.js';
import { SceneRenderer } from './renderer.js';
import { Spectrum } from './spectrum.js';
import { Hud } from './hud.js';
import { loadImage } from './ui-canvas.js';
import { HitEffects, JudgeSprites } from './particles.js';
import * as measure from './measure-settings.js';

export interface Viewer3DSettings {
  /** 1-15, the game's labelled scroll speed. */
  scrollSpeed: number;
  /** 1-4, the game's tap arrow size slider. */
  tapArrowSize: number;
  /** 1-4, the game's flick arrow size slider. */
  flickArrowSize: number;
  /** 0-3, the game's arrow alpha slider (drawn at value / 3). */
  arrowOpacity: number;
  /** Hit particles on/off; the PERFECT text always shows. */
  hitEffects: boolean;
  /** Combine overlapping hit effects of the same preset at nearly identical positions and sizes. */
  mergeHitEffects: boolean;
  /** 0-3, level into measure-settings thickness scale. */
  measureLineWidth: number;
  /** 0-3, level into measure-settings opacity scale. */
  measureLineOpacity: number;
  /** 0-10, DR3 ParamEQ / Highpass / Lowpass filter intensity. */
  effectParamEQLevel: number;
  /** 0-10, DR3 Gater attenuation intensity. */
  effectGater: number;
}

/** The standalone viewer's stats readout, averaged over each report window. */
export interface Viewer3DStats {
  fps: number;
  /** Average main-thread time per frame, in ms. */
  cpuMs: number;
  drawCalls: number;
  triangles: number;
  liveNotes: number;
  particles: number;
}

export interface Viewer3DChartMeta {
  title?: string;
  artist?: string;
  tier?: number;
  /** Song illustration; the placeholder cover shows when unset. */
  cover?: HTMLImageElement | null;
}

export interface Viewer3D {
  /** Resolves once every asset has loaded and the renderer is warmed up. Rejects if loading fails. */
  ready: Promise<void>;
  /**
   * Parses and shows a chart. Returns an error message (and keeps showing the last good chart) if it
   * cannot be read, or null on success. Callable before `ready`: the chart is shown once loaded.
   */
  setChartText(text: string): string | null;
  /** Updates the given song-info fields without touching the chart or the score. Callable before `ready`. */
  setChartMeta(meta: Viewer3DChartMeta): void;
  setSettings(s: Partial<Viewer3DSettings>): void;
  /**
   * The decoded song, for the spectrum bars. `bufferOffsetMs` is the buffer position at song time 0
   * (the mp3 encoder delay the clock already subtracts); the spectrum samples at clock + offset.
   */
  setAudioBuffer(buf: AudioBuffer | null, bufferOffsetMs?: number): void;
  /** Starts the viewer's own requestAnimationFrame loop. */
  start(): void;
  /** Stops the frame loop (the last frame stays on the canvas). */
  stop(): void;
  /** CSS-pixel size of the canvas; pixelRatio defaults to devicePixelRatio, capped at 2. */
  resize(width: number, height: number, pixelRatio?: number): void;
  /** Stops the loop and frees every GPU resource, including the WebGL context. */
  dispose(): void;
}

export interface Viewer3DOptions {
  canvas: HTMLCanvasElement;
  /** Base URL of the viewer assets, ending in '/', e.g. import.meta.env.BASE_URL + 'viewer3d-assets/'. */
  assetBase: string;
  /** Song time in ms (audio buffer position minus encoder delay). */
  clock: () => number;
  isPlaying: () => boolean;
  /** Post-DSP audio analyser node for live spectrum rendering. */
  getAnalyser?: () => AnalyserNode | null;
  /** Called about every 500ms while the frame loop runs. */
  onStats?: (stats: Viewer3DStats) => void;
}

export const VIEWER3D_DEFAULT_SETTINGS: Viewer3DSettings = {
  scrollSpeed: 6,
  tapArrowSize: DEFAULTS.tapSize,
  flickArrowSize: DEFAULTS.flickSize,
  arrowOpacity: DEFAULTS.tapAlpha,
  hitEffects: true,
  mergeHitEffects: false,
  measureLineWidth: 1,
  measureLineOpacity: 1,
  effectParamEQLevel: 7,
  effectGater: 7,
};

// A chart with no notes, so the stage renders before any chart is loaded.
const EMPTY_CHART = '#OFFSET=0;\n#BEAT=1;\n#BPM_NUMBER=1;\n#BPM [0]=120;\n#BPMS[0]=0;\n';
// While a tab is hidden rAF stops but the song keeps playing; a frame that jumps further than this
// is a seek, not a step, or every skipped note would be judged (and spawn effects) at once.
const MAX_STEP_MS = 250;
const STATS_INTERVAL_MS = 500;

const clamp = (v: unknown, lo: number, hi: number, step: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n / step) * step)) : fallback;
};

function normalizeSettings(s: Viewer3DSettings): Viewer3DSettings {
  const d = VIEWER3D_DEFAULT_SETTINGS;
  const [sizeLo, sizeHi] = ARROR_SIZE_RANGE as [number, number];
  const [alphaLo, alphaHi] = ARROR_ALPHA_RANGE as [number, number];
  return {
    scrollSpeed: clamp(s.scrollSpeed, 1, 15, 0.5, d.scrollSpeed),
    tapArrowSize: clamp(s.tapArrowSize, sizeLo, sizeHi, 1, d.tapArrowSize),
    flickArrowSize: clamp(s.flickArrowSize, sizeLo, sizeHi, 1, d.flickArrowSize),
    arrowOpacity: clamp(s.arrowOpacity, alphaLo, alphaHi, 1, d.arrowOpacity),
    hitEffects: typeof s.hitEffects === 'boolean' ? s.hitEffects : d.hitEffects,
    mergeHitEffects: typeof s.mergeHitEffects === 'boolean' ? s.mergeHitEffects : d.mergeHitEffects,
    measureLineWidth: clamp(s.measureLineWidth, 0, measure.thickness.maxLevel, 1, d.measureLineWidth),
    measureLineOpacity: clamp(s.measureLineOpacity, 0, measure.opacity.maxLevel, 1, d.measureLineOpacity),
    effectParamEQLevel: clamp(s.effectParamEQLevel, 0, 10, 1, d.effectParamEQLevel),
    effectGater: clamp(s.effectGater, 0, 10, 1, d.effectGater),
  };
}

/* eslint-disable @typescript-eslint/no-explicit-any -- the vendored viewer modules are untyped JS */
export function createViewer3D(opts: Viewer3DOptions): Viewer3D {
  const { canvas, assetBase, clock, isPlaying, getAnalyser, onStats } = opts;
  const songMs = () => {
    const t = clock();
    return Number.isFinite(t) ? t : 0;
  };

  const renderer: any = new SceneRenderer(canvas);
  const inView = renderer.inView.bind(renderer);
  const hud: any = new Hud(renderer);
  const hitEffects: any = new HitEffects(renderer.mainRoot);
  const judgeSprites: any = new JudgeSprites(renderer.mainRoot);

  let loaded = false;
  let disposed = false;
  let rafId = 0;
  let running = false;
  let placeholderCover: HTMLImageElement | null = null;
  let size: [number, number, number] | null = null; // applied once the stage is built
  let stageBuilt = false;

  let settings = { ...VIEWER3D_DEFAULT_SETTINGS };
  const playfieldSettings: any = { ...DEFAULTS }; // for playfields made later
  let playfield: any = null;
  let chartDuration = 0; // ms, for the HUD progress slider when no audio is set
  let pendingChartText: string | null = null;
  let chartMeta: Viewer3DChartMeta = {};

  let audioBuffer: AudioBuffer | null = null;
  let bufferOffsetMs = 0;
  let spectrum: any = null;

  // Judge() under autoplay: every note is a PERFECT-J, with the hit effect for its kind.
  const onJudge = (note: any, x: number, age = 0) => {
    judgeSprites.spawn('perfectJ', x, age);
    hitEffects.enqueue(note.kind, x, note.width, age);
  };
  const clearEffects = () => {
    hitEffects.clear();
    judgeSprites.clear();
  };

  const applySettings = () => {
    hitEffects.enabled = settings.hitEffects;
    hitEffects.mergeOverlaps = settings.mergeHitEffects;
    if (!settings.hitEffects) hitEffects.clear();
    if (stageBuilt) {
      renderer.setMeasureLineStyle({
        width: measure.thickness.value(settings.measureLineWidth),
        opacity: measure.opacity.value(settings.measureLineOpacity),
      });
    }
    if (!playfield) return;
    playfield.setNoteSpeed(settings.scrollSpeed * 2); // the game's noteSpeed is twice the labelled speed
    const style = arrorStyle(settings.tapArrowSize, settings.flickArrowSize, settings.arrowOpacity);
    Object.assign(playfieldSettings, style);
    playfield.setArrorStyle(style);
  };

  const applyChartMeta = () => {
    hud.setSongInfo({
      title: chartMeta.title ?? '',
      artist: chartMeta.artist ?? '',
      tier: chartMeta.tier ?? 0,
      cover: chartMeta.cover ?? placeholderCover,
    });
  };

  /** Builds the playfield for a chart (loadTier without the audio). Throws if the chart is unreadable. */
  const showChart = (text: string) => {
    const chart: any = prepareChart(parseChart(text));
    const next: any = new Playfield(chart, playfieldSettings);
    playfield = next;
    playfield.onJudge = onJudge;
    chartDuration = Math.max(0, chart.lastNoteTime);
    clearEffects();
    applySettings();
    const now = songMs();
    playfield.seek(now);
    prevSongMs = now;
    hud.setNoteTimes(chart.notes.map((n: any) => n.ms));
    hud.resetCounts(now);
  };

  const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

  // --- frame loop (main.js frame()) ---
  let last = 0;
  let prevSongMs = 0;
  let statsAt = 0;
  let statsFrames = 0;
  let statsCpuMs = 0;
  const resetStats = (now: number) => {
    statsAt = now;
    statsFrames = 0;
    statsCpuMs = 0;
  };
  const reportStats = (nowWall: number) => {
    if (!onStats || nowWall - statsAt < STATS_INTERVAL_MS) return;
    const info = renderer.gl.info.render;
    onStats({
      fps: Math.round((statsFrames * 1000) / (nowWall - statsAt)),
      cpuMs: statsFrames ? statsCpuMs / statsFrames : 0,
      drawCalls: info.calls,
      triangles: info.triangles,
      liveNotes: playfield?.stats.active ?? 0,
      particles: hitEffects.particleCount,
    });
    resetStats(nowWall);
  };
  const frame = (nowWall: number) => {
    rafId = 0;
    if (!running || disposed) return;
    rafId = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.1, (nowWall - last) / 1000) : 0;
    last = nowWall;
    if (!loaded || !playfield) return;
    const cpuStart = performance.now();
    const playing = isPlaying();
    const now = songMs();
    // Effects run on game time: frozen while paused, like the rest of the scene.
    const effectDt = playing ? dt : 0;
    hitEffects.update(effectDt);
    judgeSprites.update(effectDt);
    // A jump forward past one frame's worth, or any step backwards, is a seek: re-place every note
    // instead of stepping, and drop the effects of the time left behind.
    if (now > prevSongMs + MAX_STEP_MS || now < prevSongMs - 1) {
      clearEffects();
      playfield.seek(now);
    } else {
      playfield.update(now, dt, effectDt);
    }
    prevSongMs = now;
    const durationMs = audioBuffer ? audioBuffer.duration * 1000 - bufferOffsetMs : chartDuration;
    hud.update(now, dt, durationMs > 0 ? Math.min(1, Math.max(0, now / durationMs)) : 0);
    const analyser = getAnalyser?.() ?? null;
    if (analyser && (!spectrum || spectrum.sampleRate !== analyser.context.sampleRate)) {
      spectrum = new Spectrum(analyser.context.sampleRate);
      spectrum.sampleRate = analyser.context.sampleRate;
    }
    if (spectrum) {
      renderer.setSpectrum(spectrum.update(playing ? analyser : null, dt));
    }
    renderer.drawFrame(playfield, (camera: unknown) => {
      hitEffects.flush(inView);
      hitEffects.draw(camera, inView);
      judgeSprites.draw(inView);
    });
    statsCpuMs += performance.now() - cpuStart;
    statsFrames++;
    reportStats(nowWall);
  };

  const disposeAll = () => {
    hitEffects.dispose();
    judgeSprites.dispose();
    hud.dispose();
    renderer.dispose();
  };
  // Assets that finished loading after dispose() were attached to the scenes; free them too.
  const lateCleanup = () => {
    hitEffects.dispose();
    judgeSprites.dispose();
    renderer.dispose();
  };

  const ready = (async () => {
    const json = (path: string) =>
      fetch(`${assetBase}${path}`).then((r) => {
        if (!r.ok) throw new Error(`failed to load ${assetBase}${path} (${r.status})`);
        return r.json();
      });
    const [manifest, hudLayout] = await Promise.all([json('manifest.json'), json('hud.json')]);
    if (disposed) return lateCleanup();
    await Promise.all([
      renderer.load(manifest, assetBase),
      hud.load(hudLayout, manifest, assetBase),
      hitEffects.load(manifest, assetBase, loadImage),
      judgeSprites.load(manifest.judge, assetBase, loadImage),
      loadImage(`${assetBase}${manifest.placeholderCover}`).then(
        (img) => { placeholderCover = img; },
        () => {},
      ),
    ]);
    if (disposed) return lateCleanup();
    stageBuilt = true;
    if (size) renderer.resize(...size);
    await renderer.warmUp();
    if (disposed) return lateCleanup();
    loaded = true;
    applyChartMeta();
    showChart(EMPTY_CHART);
    if (pendingChartText !== null) {
      const text = pendingChartText;
      pendingChartText = null;
      try {
        showChart(text);
      } catch (e) {
        console.warn(`Viewer3D: chart could not be read: ${errorMessage(e)}`);
      }
    }
  })();
  // A failed load is reported through `ready`; keep it from also surfacing as unhandled.
  ready.catch(() => {});

  const viewer: Viewer3D = {
    ready,

    setChartText(text) {
      if (disposed) return 'viewer disposed';
      if (!loaded) {
        // Validate now so the caller still gets the error; show it once assets are in.
        try {
          prepareChart(parseChart(text));
        } catch (e) {
          return errorMessage(e);
        }
        pendingChartText = text;
        return null;
      }
      try {
        showChart(text);
        return null;
      } catch (e) {
        return errorMessage(e);
      }
    },

    setChartMeta(meta) {
      if (disposed) return;
      chartMeta = { ...chartMeta, ...meta };
      if (loaded) applyChartMeta();
    },

    setSettings(s) {
      settings = normalizeSettings({ ...settings, ...s });
      applySettings();
    },

    setAudioBuffer(buf, offsetMs = 0) {
      audioBuffer = buf;
      bufferOffsetMs = Number.isFinite(offsetMs) ? offsetMs : 0;
      if (!buf) {
        spectrum = null;
        renderer.setSpectrum?.(new Float32Array(31));
      } else if (!spectrum || spectrum.sampleRate !== buf.sampleRate) {
        spectrum = new Spectrum(buf.sampleRate);
        spectrum.sampleRate = buf.sampleRate;
      }
    },

    start() {
      if (running || disposed) return;
      running = true;
      last = 0;
      resetStats(performance.now());
      prevSongMs = songMs();
      if (loaded && playfield) playfield.seek(prevSongMs);
      rafId = requestAnimationFrame(frame);
    },

    stop() {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
    },

    resize(width, height, pixelRatio) {
      if (disposed) return lateCleanup();
      const dpr = pixelRatio ?? Math.min(canvas.ownerDocument?.defaultView?.devicePixelRatio || 1, 2);
      size = [Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), dpr];
      if (stageBuilt) renderer.resize(...size);
    },

    dispose() {
      if (disposed) return lateCleanup();
      viewer.stop();
      disposed = true;
      pendingChartText = null;
      playfield = null;
      audioBuffer = null;
      spectrum = null;
      disposeAll();
    },
  };
  return viewer;
}
