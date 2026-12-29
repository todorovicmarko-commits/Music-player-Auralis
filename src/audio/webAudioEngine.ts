import { EQ_FREQUENCIES } from '../types/audio';

export interface EngineCallbacks {
  onTimeUpdate: (timeSec: number) => void;
  onDurationChange: (durationSec: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onEnded: () => void;
  onAnalyserReady: (analyser: AnalyserNode) => void;
}

/**
 * Pure Web Audio API playback engine using AudioBufferSourceNode.
 * Unlike <audio> + createMediaElementSource(), decoded PCM flows directly through
 * BiquadFilterNode (EQ) and AnalyserNode (visualizers) even on Google TV / Android TV
 * WebViews that hardware-offload the <audio> element.
 */
export class WebAudioEngine {
  private ctx: AudioContext | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private bufferCache = new Map<string, AudioBuffer>();
  private currentTrackId: string | null = null;
  private currentBuffer: AudioBuffer | null = null;
  private source: AudioBufferSourceNode | null = null;

  private eqGains: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  private volume = 0.78;
  private muted = false;
  private playbackRate = 1;

  private isPlaying = false;
  private pauseOffset = 0;
  private startedAtCtxTime = 0;
  private manualStop = false;
  private loadToken = 0;
  private tickTimer: number | null = null;

  // Fallback HTML audio element only if decodeAudioData fails on an unusual codec
  private fallbackAudio: HTMLAudioElement | null = null;
  private usingFallback = false;

  private callbacks: EngineCallbacks;

  constructor(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  public setCallbacks(callbacks: EngineCallbacks) {
    this.callbacks = callbacks;
  }

  public ensureContext(): AudioContext | null {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const filters = EQ_FREQUENCIES.map((band, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = band.frequency;
        filter.Q.value = idx === 0 || idx === EQ_FREQUENCIES.length - 1 ? 0.7 : 1.05;
        filter.gain.value = this.eqGains[idx];
        return filter;
      });

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.78;

      const gainNode = ctx.createGain();
      gainNode.gain.value = this.muted ? 0 : this.volume;

      // Gentle safety limiter so heavy EQ boosts never clip TV speakers
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -2;
      compressor.knee.value = 8;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.005;
      compressor.release.value = 0.12;

      for (let i = 0; i < filters.length - 1; i++) {
        filters[i].connect(filters[i + 1]);
      }
      filters[filters.length - 1].connect(analyser);
      analyser.connect(gainNode);
      gainNode.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.filters = filters;
      this.analyser = analyser;
      this.gainNode = gainNode;
      this.compressor = compressor;
      this.callbacks.onAnalyserReady(analyser);
    }

    if (this.ctx.state !== 'running') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public setEqGains(gains: [number, number, number, number, number]) {
    this.eqGains = [...gains] as [number, number, number, number, number];
    if (!this.ctx || this.filters.length === 0) return;
    const now = this.ctx.currentTime;
    this.filters.forEach((f, idx) => {
      try {
        f.gain.cancelScheduledValues(now);
        f.gain.setValueAtTime(gains[idx], now);
      } catch {
        // fallback below
      }
      f.gain.value = gains[idx];
    });
  }

  public setVolume(volume: number, muted: boolean) {
    this.volume = volume;
    this.muted = muted;
    const target = muted ? 0 : volume;
    if (this.ctx && this.gainNode) {
      const now = this.ctx.currentTime;
      try {
        this.gainNode.gain.cancelScheduledValues(now);
        this.gainNode.gain.setValueAtTime(target, now);
      } catch {
        // fallback below
      }
      this.gainNode.gain.value = target;
    }
    if (this.fallbackAudio) {
      this.fallbackAudio.volume = target;
      this.fallbackAudio.muted = muted;
    }
  }

  public setPlaybackRate(rate: number) {
    if (this.isPlaying && !this.usingFallback && this.ctx) {
      this.pauseOffset = this.computeCurrentTime();
      this.startedAtCtxTime = this.ctx.currentTime;
    }
    this.playbackRate = rate;
    if (this.source) {
      this.source.playbackRate.value = rate;
    }
    if (this.fallbackAudio) {
      this.fallbackAudio.playbackRate = rate;
    }
  }

  private computeCurrentTime(): number {
    if (this.usingFallback && this.fallbackAudio) {
      return this.fallbackAudio.currentTime || 0;
    }
    if (!this.currentBuffer) return this.pauseOffset;
    if (!this.isPlaying || !this.ctx) {
      return Math.max(0, Math.min(this.currentBuffer.duration, this.pauseOffset));
    }
    const elapsed = (this.ctx.currentTime - this.startedAtCtxTime) * this.playbackRate;
    return Math.max(0, Math.min(this.currentBuffer.duration, this.pauseOffset + elapsed));
  }

  public getCurrentTime(): number {
    return this.computeCurrentTime();
  }

  private startTicker() {
    this.stopTicker();
    this.tickTimer = window.setInterval(() => {
      if (this.isPlaying) {
        this.callbacks.onTimeUpdate(this.computeCurrentTime());
      }
    }, 150);
  }

  private stopTicker() {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private stopActiveSource() {
    if (this.source) {
      this.manualStop = true;
      try {
        this.source.onended = null;
        this.source.stop();
      } catch {
        // ignore if already stopped
      }
      try {
        this.source.disconnect();
      } catch {
        // ignore
      }
      this.source = null;
    }
  }

  private stopFallback() {
    if (this.fallbackAudio) {
      this.fallbackAudio.pause();
      this.fallbackAudio.onended = null;
      this.fallbackAudio.ontimeupdate = null;
    }
  }

  private startBufferAt(offsetSec: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.currentBuffer || this.filters.length === 0) return;

    this.stopActiveSource();
    this.stopFallback();
    this.usingFallback = false;

    const clamped = Math.max(0, Math.min(Math.max(0, this.currentBuffer.duration - 0.05), offsetSec));
    const source = ctx.createBufferSource();
    source.buffer = this.currentBuffer;
    source.playbackRate.value = this.playbackRate;
    source.connect(this.filters[0]);

    this.manualStop = false;
    source.onended = () => {
      if (this.manualStop || this.source !== source) return;
      this.source = null;
      this.isPlaying = false;
      this.pauseOffset = this.currentBuffer?.duration ?? 0;
      this.stopTicker();
      this.callbacks.onPlayStateChange(false);
      this.callbacks.onEnded();
    };

    this.source = source;
    this.pauseOffset = clamped;
    this.startedAtCtxTime = ctx.currentTime;
    this.isPlaying = true;

    source.start(0, clamped);
    this.startTicker();
    this.callbacks.onPlayStateChange(true);
    this.callbacks.onTimeUpdate(clamped);
  }

  private startFallback(blob: Blob, startOffset: number) {
    this.stopActiveSource();
    this.usingFallback = true;
    if (!this.fallbackAudio) {
      this.fallbackAudio = new Audio();
    }
    const audio = this.fallbackAudio;
    const url = URL.createObjectURL(blob);
    audio.src = url;
    audio.volume = this.muted ? 0 : this.volume;
    audio.muted = this.muted;
    audio.playbackRate = this.playbackRate;
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        this.callbacks.onDurationChange(audio.duration);
      }
      if (startOffset > 0) audio.currentTime = startOffset;
    };
    audio.ontimeupdate = () => {
      this.callbacks.onTimeUpdate(audio.currentTime);
    };
    audio.onended = () => {
      this.isPlaying = false;
      this.stopTicker();
      this.callbacks.onPlayStateChange(false);
      URL.revokeObjectURL(url);
      this.callbacks.onEnded();
    };
    void audio
      .play()
      .then(() => {
        this.isPlaying = true;
        this.callbacks.onPlayStateChange(true);
      })
      .catch(() => {
        this.isPlaying = false;
        this.callbacks.onPlayStateChange(false);
      });
  }

  private async decodeTrack(trackId: string, blob: Blob): Promise<AudioBuffer> {
    const cached = this.bufferCache.get(trackId);
    if (cached) return cached;

    const ctx = this.ensureContext();
    if (!ctx) throw new Error('Web Audio API unavailable');

    const arrayBuffer = await blob.arrayBuffer();
    // Use callback wrapper for older Android TV WebView compatibility
    const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      const result = ctx.decodeAudioData(
        arrayBuffer.slice(0),
        (buf) => resolve(buf),
        (err) => reject(err ?? new Error('decodeAudioData failed'))
      );
      if (result && typeof result.then === 'function') {
        result.then(resolve, reject);
      }
    });

    // Keep cache bounded for smart TV RAM
    if (this.bufferCache.size >= 6) {
      const oldestKey = this.bufferCache.keys().next().value;
      if (oldestKey && oldestKey !== trackId) {
        this.bufferCache.delete(oldestKey);
      }
    }
    this.bufferCache.set(trackId, decoded);
    return decoded;
  }

  public async playTrack(trackId: string, blob: Blob, offsetSec = 0): Promise<void> {
    const token = ++this.loadToken;
    this.ensureContext();
    this.stopActiveSource();
    this.stopFallback();
    this.stopTicker();
    this.isPlaying = false;
    this.currentTrackId = trackId;
    this.pauseOffset = offsetSec;

    try {
      const buffer = await this.decodeTrack(trackId, blob);
      if (token !== this.loadToken) return;
      this.currentBuffer = buffer;
      this.callbacks.onDurationChange(buffer.duration);
      this.startBufferAt(offsetSec);
    } catch {
      if (token !== this.loadToken) return;
      this.currentBuffer = null;
      this.startFallback(blob, offsetSec);
    }
  }

  public pause(): void {
    if (!this.isPlaying) return;
    if (this.usingFallback && this.fallbackAudio) {
      this.fallbackAudio.pause();
      this.isPlaying = false;
      this.callbacks.onPlayStateChange(false);
      return;
    }
    this.pauseOffset = this.computeCurrentTime();
    this.stopActiveSource();
    this.isPlaying = false;
    this.stopTicker();
    this.callbacks.onPlayStateChange(false);
    this.callbacks.onTimeUpdate(this.pauseOffset);
  }

  public async resume(trackId: string, blob: Blob): Promise<void> {
    this.ensureContext();
    if (this.usingFallback && this.fallbackAudio && this.currentTrackId === trackId) {
      await this.fallbackAudio.play().catch(() => {});
      this.isPlaying = true;
      this.callbacks.onPlayStateChange(true);
      return;
    }
    if (this.currentTrackId === trackId && this.currentBuffer) {
      const offset =
        this.pauseOffset >= this.currentBuffer.duration - 0.1 ? 0 : this.pauseOffset;
      this.startBufferAt(offset);
      return;
    }
    await this.playTrack(trackId, blob, this.pauseOffset);
  }

  public seek(timeSec: number): void {
    if (this.usingFallback && this.fallbackAudio) {
      const dur = this.fallbackAudio.duration || timeSec;
      const clamped = Math.max(0, Math.min(dur, timeSec));
      this.fallbackAudio.currentTime = clamped;
      this.callbacks.onTimeUpdate(clamped);
      return;
    }
    const dur = this.currentBuffer?.duration ?? timeSec;
    const clamped = Math.max(0, Math.min(dur, timeSec));
    this.pauseOffset = clamped;
    if (this.isPlaying && this.currentBuffer) {
      this.startBufferAt(clamped);
    } else {
      this.callbacks.onTimeUpdate(clamped);
    }
  }

  public removeCachedTrack(trackId: string) {
    this.bufferCache.delete(trackId);
    if (this.currentTrackId === trackId) {
      this.stopActiveSource();
      this.stopFallback();
      this.stopTicker();
      this.currentTrackId = null;
      this.currentBuffer = null;
      this.pauseOffset = 0;
      this.isPlaying = false;
      this.callbacks.onPlayStateChange(false);
    }
  }

  public destroy() {
    this.loadToken++;
    this.stopActiveSource();
    this.stopFallback();
    this.stopTicker();
    this.bufferCache.clear();
    if (this.compressor) {
      try {
        this.compressor.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
