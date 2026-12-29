import { useEffect, useRef } from 'react';
import { Play, Pause, SkipBack, SkipForward, Minimize2 } from 'lucide-react';
import { Track, VisualizerMode, formatTrackSpecs } from '../types/audio';
import { AudioVisualizer } from './AudioVisualizer';
import { Artwork } from './Artwork';
import { WaveformScrubber } from './WaveformScrubber';

interface CinemaModeProps {
  open: boolean;
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  visualizer: VisualizerMode;
  analyser: AnalyserNode | null;
  onSelectVisualizer: (mode: VisualizerMode) => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (timeSec: number) => void;
  onClose: () => void;
}

export function CinemaMode({
  open,
  track,
  isPlaying,
  currentTime,
  duration,
  visualizer,
  analyser,
  onSelectVisualizer,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onClose,
}: CinemaModeProps) {
  const exitBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => exitBtnRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!open || !track) return null;

  return (
    <div
      data-tv-scope="true"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[#05070C] overflow-hidden"
    >
      {/* Subtle acoustic studio backdrop */}
      <img
        src="/src/assets/images/cinema_backdrop_1798559939175.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#05070C] via-[#05070C]/55 to-[#05070C]/80"
      />

      {/* Top minimal chrome */}
      <div className="relative z-10 flex items-center justify-between px-8 pt-7">
        <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-black/40 p-1 backdrop-blur-md">
          {(['radial', 'spectrum', 'wave'] as VisualizerMode[]).map((m) => (
            <button
              key={m}
              onClick={() => onSelectVisualizer(m)}
              className={`h-9 rounded-md px-3.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                visualizer === m
                  ? 'bg-cyan-400/20 text-cyan-200'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <button
          ref={exitBtnRef}
          onClick={onClose}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/12 bg-black/45 px-4 text-xs font-medium text-slate-200 backdrop-blur-md transition-colors hover:bg-white/12 cursor-pointer"
        >
          <Minimize2 size={15} />
          Exit Cinema
        </button>
      </div>

      {/* Full-stage visualizer */}
      <div className="relative z-10 flex-1 min-h-[260px] px-8">
        <AudioVisualizer
          analyser={analyser}
          isPlaying={isPlaying}
          mode={visualizer}
          waveform={track.waveform}
          currentTime={currentTime}
          duration={duration || track.duration}
        >
          {visualizer === 'radial' && (
            <div className="aspect-square w-[260px] sm:w-[300px] overflow-hidden rounded-full border border-white/16 shadow-[0_30px_100px_rgba(0,0,0,0.9)]">
              <Artwork
                src={track.coverUrl}
                alt={track.title}
                format={track.format}
                className="h-full w-full"
                iconSize={52}
              />
            </div>
          )}
        </AudioVisualizer>
      </div>

      {/* Floating bottom track + transport strip */}
      <div className="relative z-10 px-8 pb-8 lg:px-14">
        <div className="mx-auto max-w-5xl rounded-2xl border border-white/10 bg-[#070B12]/72 px-7 py-5 backdrop-blur-xl">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display truncate text-2xl sm:text-3xl font-semibold text-white">
                {track.title}
              </h2>
              <p className="mt-0.5 text-sm text-slate-300">
                {track.artist}
                <span aria-hidden="true" className="mx-2 text-slate-600">·</span>
                <span className="font-mono text-xs text-cyan-300/90 tabular-nums">
                  {formatTrackSpecs(track)}
                </span>
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={onPrev}
                aria-label="Previous track"
                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <SkipBack size={21} />
              </button>
              <button
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-13 w-13 items-center justify-center rounded-full bg-white text-[#06080E] hover:scale-105 transition-transform cursor-pointer"
              >
                {isPlaying ? (
                  <Pause size={22} className="fill-[#06080E]" />
                ) : (
                  <Play size={22} className="fill-[#06080E] ml-0.5" />
                )}
              </button>
              <button
                onClick={onNext}
                aria-label="Next track"
                className="flex h-11 w-11 items-center justify-center rounded-full text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <SkipForward size={21} />
              </button>
            </div>
          </div>

          <div className="mt-4">
            <WaveformScrubber
              waveform={track.waveform}
              currentTime={currentTime}
              duration={duration || track.duration}
              onSeek={onSeek}
              compact
            />
          </div>
        </div>
      </div>
    </div>
  );
}
