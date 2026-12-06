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

const START_LEAD_SECONDS = 0.05;
// ctx.currentTime only advances once per audio callback (~10ms+), so frames read it in uneven
// steps. getTime() glides along performance.now() and eases toward the stepped clock instead.
const SMOOTHING_TIME_CONSTANT_SECONDS = 0.15;
// Past this, the smoothed time snaps to the raw clock (stall, tab throttling, device change).
const SMOOTHING_SNAP_SECONDS = 0.05;

const getAudioContextCtor = () => (
  window.AudioContext
  || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  || null
);

export class SongClock {
  readonly ctx: AudioContext;
  readonly musicGain: GainNode;
  buffer: AudioBuffer | null = null;
  onEnded: (() => void) | null = null;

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
    this.musicGain = this.ctx.createGain();
    this.musicGain.connect(this.ctx.destination);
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
    const raw = this.getRawTime();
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

  /** Unsmoothed playback time, stepping with the audio callback. */
  private getRawTime() {
    return Math.max(0, this.startedAtPlayback + (this.ctx.currentTime - this.startedAtCtx - this.latency) * this.rate);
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
      source.start(when, media);
    } else {
      // Positive chart offset: the music starts after the timeline does.
      source.start(when + -media / this.rate, 0);
    }
    source.onended = () => {
      if (this.source !== source) return;
      this.source = null;
      this.onEnded?.();
    };
    this.source = source;
  }

  private stopSource() {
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
