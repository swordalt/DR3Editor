/**
 * Music playback on a single WebAudio clock (ported from DR3Viewer Web's SongPlayer).
 *
 * The song is decoded once into an AudioBuffer and played with AudioBufferSourceNodes scheduled
 * slightly in the future. The playback position is derived only from `ctx.currentTime`, so it cannot
 * drift from what is heard, and seeking while paused just stores a number (no media-element seeks).
 *
 * Times on this API are editor "playback time" (seconds on the chart timeline). The mapping to the
 * buffer is `media = playback - offset + mediaStartTime` (see audioTiming.ts); a negative media time
 * (positive chart offset) simply delays the start of the source.
 */

import { AudioEffectRack } from '../viewer3d/audio-effects.js';
import {
  buildDR3FilterCurves,
  DEFAULT_FILTER_LEAD_MS,
  scheduleDR3FilterCurves,
} from '../viewer3d/audio-filters.js';
import { NoteKind } from '../viewer3d/chart.js';
import { FFT_SIZE } from '../viewer3d/spectrum.js';

const START_LEAD_SECONDS = 0.05;
// ctx.currentTime only advances once per audio callback (~10ms+), so frames read it in uneven
// steps. getTime() glides along performance.now() and eases toward the stepped clock instead.
const SMOOTHING_TIME_CONSTANT_SECONDS = 0.15;
// Past this, the smoothed time snaps to the raw clock (stall, tab throttling, device change).
const SMOOTHING_SNAP_SECONDS = 0.05;

export const DEFAULT_EFFECT_PARAM_EQ_LEVEL = 7;
export const DEFAULT_EFFECT_GATER_LEVEL = 7;

export interface SongEffectChart {
  notes?: Array<{ kind: number; ms: number; parent_ms?: number }>;
  fakeNotes?: Array<{ kind: number; ms: number; parent_ms?: number }>;
}

interface GaterInterval {
  start: number;
  end: number;
}

const getAudioContextCtor = () => (
  window.AudioContext
  || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  || null
);

export class SongClock {
  readonly ctx: AudioContext;
  readonly masterGain: GainNode;
  readonly musicGain: GainNode;
  readonly fxGain: GainNode;
  readonly spectrumAnalyser: AnalyserNode;
  buffer: AudioBuffer | null = null;
  onEnded: (() => void) | null = null;

  private readonly spectrumSplitter: ChannelSplitterNode;
  private readonly musicEffects: AudioEffectRack;
  private readonly mixEffects: AudioEffectRack;
  private readonly gaterGain: GainNode;
  private filterDSP: AudioWorkletNode | null = null;
  private filterInit: Promise<boolean> | null = null;
  private filterCurves: ReturnType<typeof buildDR3FilterCurves> | null = null;
  private filterLevel = DEFAULT_EFFECT_PARAM_EQ_LEVEL;
  private filterLeadMs = DEFAULT_FILTER_LEAD_MS;
  private gaterLevel = DEFAULT_EFFECT_GATER_LEVEL;
  private gaterAttenuation = (10 - DEFAULT_EFFECT_GATER_LEVEL) / 10;
  private gaterIntervals: GaterInterval[] = [];
  private generation = 0;
  private dspRunning = false;
  private sourceStart = 0;
  private sourceStartSongTime = 0;

  private source: AudioBufferSourceNode | null = null;
  private offsetSeconds = 0;
  private mediaStartTime = 0;
  private rate = 1;
  private playing = false;
  private pausedAt = 0;
  /** ctx time at which playback time `startedAtPlayback` is being output. */
  private startedAtCtx = 0;
  private startedAtPlayback = 0;
  private loadToken = 0;
  /** Last smoothed playback time and the performance.now() (seconds) it was computed at. */
  private smoothTime: number | null = null;
  private smoothPerf = 0;

  constructor() {
    const Ctor = getAudioContextCtor();
    if (!Ctor) throw new Error('AudioContext is not supported.');
    this.ctx = new Ctor({ latencyHint: 'interactive' });
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);

    // Observe the final mix on channel 0 without altering the audible path.
    this.spectrumSplitter = this.ctx.createChannelSplitter(2);
    this.spectrumAnalyser = this.ctx.createAnalyser();
    this.spectrumAnalyser.fftSize = FFT_SIZE;
    this.masterGain.connect(this.spectrumSplitter);
    this.spectrumSplitter.connect(this.spectrumAnalyser, 0);

    // Gater applies only to music; hitsounds enter at mixEffects so they share mixer filters.
    this.musicGain = this.ctx.createGain();
    this.musicEffects = new AudioEffectRack(this.ctx);
    this.gaterGain = this.ctx.createGain();
    this.gaterGain.gain.value = 1;
    this.musicEffects.add('gater', this.gaterGain);

    this.mixEffects = new AudioEffectRack(this.ctx);
    this.musicGain.connect(this.musicEffects.input);
    this.musicEffects.output.connect(this.mixEffects.input);
    this.mixEffects.output.connect(this.masterGain);

    this.fxGain = this.ctx.createGain();
    this.fxGain.connect(this.mixEffects.input);
  }

  get isPlaying() {
    return this.playing;
  }

  /** Decoded buffer length in seconds (0 when nothing is loaded). */
  get mediaDuration() {
    return this.buffer?.duration ?? 0;
  }

  get playbackRate() {
    return this.rate;
  }

  private get latency() {
    return (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0);
  }

  initFilters(): Promise<boolean> {
    if (this.filterDSP) return Promise.resolve(true);
    if (this.filterInit) return this.filterInit;
    this.filterInit = this.createFilterNode().finally(() => {
      this.filterInit = null;
    });
    return this.filterInit;
  }

  private async createFilterNode(): Promise<boolean> {
    if (!this.ctx.audioWorklet || typeof AudioWorkletNode === 'undefined') {
      console.warn('Audio filters are unavailable in this environment.');
      return false;
    }
    try {
      await this.ctx.audioWorklet.addModule(new URL('../viewer3d/filters.worklet.js?no-inline', import.meta.url));
      const node = new AudioWorkletNode(this.ctx, 'dr3-filters', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [2],
        channelCount: 2,
        channelCountMode: 'explicit',
      });
      this.mixEffects.add('filter-dsp', node, { enabled: this.filterCurves?.enabled ?? false });
      this.filterDSP = node;
      node.onprocessorerror = () => {
        console.warn('Audio filter processor failed. Bypassing filters.');
        if (this.filterDSP === node) this.removeFilterNode();
      };
      this.rescheduleEffects(true, false);
      return true;
    } catch (error) {
      if (this.filterDSP) this.removeFilterNode();
      console.warn('Audio filters could not be initialized. Bypassing filters.', error);
      return false;
    }
  }

  private removeFilterNode() {
    if (!this.filterDSP) return;
    this.filterDSP.onprocessorerror = null;
    this.mixEffects.remove('filter-dsp');
    this.filterDSP = null;
    this.dspRunning = false;
  }

  /** Decodes a song; resolves with the buffer, or null if a newer load superseded this one. */
  async load(data: ArrayBuffer): Promise<AudioBuffer | null> {
    const token = ++this.loadToken;
    this.stopSource();
    this.playing = false;
    this.buffer = null;
    const decoded = await this.ctx.decodeAudioData(data);
    if (token !== this.loadToken) return null;
    this.buffer = decoded;
    return decoded;
  }

  unload() {
    this.loadToken += 1;
    this.stopSource();
    this.playing = false;
    this.buffer = null;
    this.gaterIntervals = [];
    this.filterCurves = null;
    if (this.filterDSP) this.mixEffects.setEnabled('filter-dsp', false);
  }

  prepareGater(chart: SongEffectChart | null, level: number = this.gaterLevel) {
    const requestedLevel = Number(level);
    this.gaterLevel = Number.isFinite(requestedLevel)
      ? Math.max(0, Math.min(10, requestedLevel))
      : DEFAULT_EFFECT_GATER_LEVEL;
    this.gaterAttenuation = (10 - this.gaterLevel) / 10;
    this.gaterIntervals = [];

    if (!chart || this.gaterLevel === 0) return;

    const notes = [...(chart.notes ?? []), ...(chart.fakeNotes ?? [])];
    const duration = this.mediaDuration;
    const durationMs = duration * 1000;
    for (const note of notes) {
      if (note.kind !== NoteKind.HOLD_END && note.kind !== NoteKind.HOLD_CENTER) continue;
      const parentMs = Number(note.parent_ms);
      const endMs = Number(note.ms);
      if (!Number.isFinite(parentMs) || !Number.isFinite(endMs)) continue;
      if (endMs <= parentMs || (durationMs > 0 && endMs >= durationMs)) continue;

      const start = Math.max(0, (parentMs + (endMs - parentMs) * 0.5) / 1000);
      const end = duration > 0 ? Math.min(duration, endMs / 1000) : endMs / 1000;
      if (end > start) this.gaterIntervals.push({ start, end });
    }

    this.gaterIntervals.sort((a, b) => a.start - b.start || a.end - b.end);
  }

  private scheduleGater(from: number, when: number) {
    const param = this.gaterGain.gain;
    const now = this.ctx.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(1, now);

    const intervals = this.gaterIntervals;
    const attenuation = this.gaterAttenuation;
    let active = 0;
    const changes = new Map<number, number>();

    for (const interval of intervals) {
      if (interval.start <= from && from < interval.end) active += 1;
      if (interval.start > from) changes.set(interval.start, (changes.get(interval.start) ?? 0) + 1);
      if (interval.end > from) changes.set(interval.end, (changes.get(interval.end) ?? 0) - 1);
    }

    param.setValueAtTime(Math.pow(attenuation, active), when);
    for (const [time, delta] of [...changes].sort((a, b) => a[0] - b[0])) {
      active += delta;
      param.setValueAtTime(Math.pow(attenuation, active), when + (time - from) / this.rate);
    }
  }

  prepareFilters(chart: SongEffectChart | null, level: number = this.filterLevel, leadMs: number = this.filterLeadMs) {
    this.filterLevel = level;
    this.filterLeadMs = leadMs;
    this.filterCurves = chart
      ? buildDR3FilterCurves(chart, this.mediaDuration, level, leadMs)
      : null;
    if (this.filterDSP) this.mixEffects.setEnabled('filter-dsp', Boolean(this.filterCurves?.enabled));
    if (!this.filterCurves?.enabled) this.dspRunning = false;
  }

  private scheduleFilters(from: number, when: number, restart = false) {
    const dsp = this.filterDSP;
    if (!dsp || !this.filterCurves?.enabled) return;
    if (restart || !this.dspRunning) {
      const transport = dsp.parameters.get('generation');
      if (transport) {
        transport.cancelScheduledValues(0);
        this.generation = (this.generation % 65535) + 1;
        transport.setValueAtTime(this.generation, when);
      }
    }
    this.dspRunning = true;
    scheduleDR3FilterCurves(
      dsp.parameters,
      this.filterCurves,
      this.ctx,
      from,
      when,
      Math.max(0, this.mediaDuration - from),
      this.rate,
    );
  }

  setChartEffects(chart: SongEffectChart | null, eq: number, gater: number) {
    this.prepareFilters(chart, eq, this.filterLeadMs);
    this.prepareGater(chart, gater);
    this.rescheduleEffects(true, true);
  }

  setEffectLevels(chart: SongEffectChart | null, eq: number, gater: number) {
    const changeEQ = eq !== this.filterLevel;
    const changeGater = gater !== this.gaterLevel;
    if (changeEQ) this.prepareFilters(chart, eq, this.filterLeadMs);
    if (changeGater) this.prepareGater(chart, gater);
    this.rescheduleEffects(changeEQ, changeGater);
  }

  private rescheduleEffects(changeEQ: boolean, changeGater: boolean) {
    if (!this.playing || (!changeEQ && !changeGater)) return;
    const when = Math.max(this.sourceStart, this.ctx.currentTime);
    const from = Math.max(0, this.sourceStartSongTime + (when - this.sourceStart) * this.rate);
    if (changeGater) this.scheduleGater(from, when);
    if (changeEQ) this.scheduleFilters(from, when);
  }

  /** Chart offset (seconds, editor sign convention) and mp3 encoder-delay correction. */
  setMapping(offsetSeconds: number, mediaStartTime: number) {
    if (offsetSeconds === this.offsetSeconds && mediaStartTime === this.mediaStartTime) return;
    const time = this.getTime();
    this.offsetSeconds = offsetSeconds;
    this.mediaStartTime = mediaStartTime;
    if (this.playing) this.startAt(time);
    else this.pausedAt = time;
  }

  /** Current playback time: what is audible right now, smoothed for per-frame reads. */
  getTime() {
    if (!this.playing) return this.pausedAt;
    const elapsed = this.ctx.currentTime - this.startedAtCtx - this.latency;
    if (elapsed <= 0) {
      // Wait cleanly at startedAtPlayback during the scheduling lead-in / context resume
      // so playback never jumps backwards from the paused or aligned position.
      this.smoothTime = null;
      return this.startedAtPlayback;
    }
    const raw = this.startedAtPlayback + elapsed * this.rate;
    const perf = performance.now() / 1000;
    const prev = this.smoothTime;
    if (prev === null) {
      this.smoothTime = raw;
      this.smoothPerf = perf;
      return raw;
    }

    const dt = perf - this.smoothPerf;
    if (dt <= 0) return prev;
    const predicted = prev + dt * this.rate;
    const error = raw - predicted;
    const next = Math.abs(error) > SMOOTHING_SNAP_SECONDS
      ? raw
      // Never step backwards while playing; a negative error just slows the glide.
      : Math.max(prev, predicted + error * (1 - Math.exp(-dt / SMOOTHING_TIME_CONSTANT_SECONDS)));
    this.smoothTime = next;
    this.smoothPerf = perf;
    return next;
  }

  /** Position inside the decoded buffer minus the encoder delay (= song ms for DR3 charts) in seconds. */
  getSongTime() {
    return this.getTime() - this.offsetSeconds;
  }

  /** The AudioContext time at which playback time `time` will be scheduled for output. */
  contextTimeAt(time: number) {
    if (!this.playing) return this.ctx.currentTime;
    return this.startedAtCtx + (time - this.startedAtPlayback) / this.rate;
  }

  /** Starts playing from `from` (defaults to the paused position). Synchronous; returns the context resume. */
  play(from = this.pausedAt): Promise<void> {
    this.startAt(Math.max(0, from));
    this.playing = true;
    return this.ctx.state === 'running' ? Promise.resolve() : this.ctx.resume().catch(() => {});
  }

  /** Pauses and returns the playback time paused at. */
  pause() {
    if (this.playing) {
      this.pausedAt = this.getTime();
      this.playing = false;
      this.stopSource();
    }
    return this.pausedAt;
  }

  seek(time: number) {
    const target = Math.max(0, time);
    if (this.playing) this.startAt(target);
    else this.pausedAt = target;
  }

  setRate(rate: number) {
    if (rate === this.rate) return;
    const time = this.getTime();
    this.rate = rate;
    if (this.playing) this.startAt(time);
    else this.pausedAt = time;
  }

  setVolume(volume: number) {
    this.musicGain.gain.value = volume;
  }

  dispose() {
    this.unload();
    this.removeFilterNode();
    this.ctx.close().catch(() => {});
  }

  private startAt(time: number) {
    this.stopSource();
    this.smoothTime = null;
    const when = this.ctx.currentTime + START_LEAD_SECONDS;
    this.startedAtCtx = when;
    this.startedAtPlayback = time;
    this.pausedAt = time;

    const buffer = this.buffer;
    if (!buffer) return;
    const media = time - this.offsetSeconds + this.mediaStartTime;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = this.rate;
    source.connect(this.musicGain);
    if (media >= 0) {
      if (media >= buffer.duration) return;
      this.sourceStart = when;
      this.sourceStartSongTime = media;
      this.scheduleGater(media, when);
      this.scheduleFilters(media, when, true);
      source.start(when, media);
    } else {
      // Positive chart offset: the music starts after the timeline does.
      const delayedStart = when + -media / this.rate;
      this.sourceStart = delayedStart;
      this.sourceStartSongTime = 0;
      this.scheduleGater(0, delayedStart);
      this.scheduleFilters(0, delayedStart, true);
      source.start(delayedStart, 0);
    }
    source.onended = () => {
      if (this.source !== source) return;
      this.source = null;
      this.onEnded?.();
    };
    this.source = source;
  }

  private stopSource() {
    if (this.filterDSP && this.dspRunning) {
      const transport = this.filterDSP.parameters.get('generation');
      if (transport) {
        transport.cancelScheduledValues(0);
        transport.setValueAtTime(0, this.ctx.currentTime);
      }
      this.dspRunning = false;
    }
    const gaterParam = this.gaterGain.gain;
    gaterParam.cancelScheduledValues(this.ctx.currentTime);
    gaterParam.setValueAtTime(1, this.ctx.currentTime);

    const source = this.source;
    if (!source) return;
    this.source = null;
    source.onended = null;
    try {
      source.stop();
    } catch {
      // never started
    }
    source.disconnect();
  }
}
