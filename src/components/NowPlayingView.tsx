import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1,
  Heart,
  Volume2,
  VolumeX,
  SlidersHorizontal,
  Maximize2,
  FolderPlus,
} from 'lucide-react';
import {
  RepeatMode,
  Track,
  VisualizerMode,
  formatDuration,
  formatTrackSpecs,
} from '../types/audio';
import { AudioVisualizer } from './AudioVisualizer';
import { Artwork } from './Artwork';
import { WaveformScrubber } from './WaveformScrubber';
import { PWAInstallButton } from './PWAInstallButton';

interface NowPlayingViewProps {
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  visualizer: VisualizerMode;
  analyser: AnalyserNode | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (id: string) => void;
  onSelectVisualizer: (mode: VisualizerMode) => void;
  onSelectTrack: (id: string) => void;
  onOpenEq: () => void;
  onEnterCinema: () => void;
  onTriggerImport: () => void;
  eqLabel?: string;
}

const VIZ_OPTIONS: Array<{ id: VisualizerMode; label: string }> = [
  { id: 'radial', label: 'Radial' },
  { id: 'spectrum', label: 'Spectrum' },
  { id: 'wave', label: 'Wave' },
];

export function NowPlayingView({
  currentTrack,
  queue,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  visualizer,
  analyser,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onSelectVisualizer,
  onSelectTrack,
  onOpenEq,
  onEnterCinema,
  onTriggerImport,
  eqLabel,
}: NowPlayingViewProps) {
  if (!currentTrack) {
    return (
      <div className="flex h-full items-center justify-center p-10">
        <div className="max-w-lg text-center">
          <h1 className="font-display text-4xl font-semibold tracking-tight text-white">
            Your living room stage awaits
          </h1>
          <p className="mt-3 text-base text-slate-400">
            Load MP3 or lossless WAV audio files from your device, or drop a folder anywhere on screen.
          </p>
          <button
            onClick={onTriggerImport}
            className="mt-8 inline-flex items-center gap-2.5 rounded-lg bg-cyan-400 px-6 py-3.5 text-sm font-semibold text-[#06080E] transition-colors hover:bg-cyan-300 cursor-pointer"
          >
            <FolderPlus size={18} />
            Import MP3 or WAV
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="grid h-full grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] overflow-hidden">
      {/* Main hero audio stage */}
      <section className="flex h-full min-h-0 flex-col justify-between overflow-y-auto tv-scroll px-5 py-3 sm:px-8 sm:py-4 lg:px-12 lg:py-6">
        {/* Top stage controls: visualizer mode selector + cinema & EQ triggers */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div
            role="tablist"
            aria-label="Visualizer mode"
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] p-1"
          >
            {VIZ_OPTIONS.map((opt) => {
              const active = visualizer === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => onSelectVisualizer(opt.id)}
                  className={`h-9 sm:h-10 rounded-md px-3.5 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-400 text-[#06080E]'
                      : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onOpenEq}
              aria-label="Open equalizer"
              className="inline-flex h-10 sm:h-11 items-center gap-2 rounded-lg border border-white/14 bg-white/[0.05] px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-cyan-400/50 hover:bg-white/[0.1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal size={15} className="text-cyan-300" />
              {eqLabel ? `EQ · ${eqLabel}` : 'Equalizer'}
            </button>
            <button
              type="button"
              onClick={onEnterCinema}
              aria-label="Open cinema fullscreen mode"
              className="inline-flex h-10 sm:h-11 items-center gap-2 rounded-lg border border-white/14 bg-white/[0.05] px-3.5 sm:px-4 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-cyan-400/50 hover:bg-white/[0.1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Maximize2 size={15} />
              Cinema
            </button>
          </div>
        </div>

        {/* Center reactive canvas + artwork */}
        <div className="relative my-1.5 sm:my-2 flex min-h-[140px] flex-1 items-center justify-center">
          <div className="relative w-full h-full max-w-[780px] max-h-[420px] flex items-center justify-center">
            <AudioVisualizer
              analyser={analyser}
              isPlaying={isPlaying}
              mode={visualizer}
              waveform={currentTrack.waveform}
              currentTime={currentTime}
              duration={duration || currentTrack.duration}
            >
              {visualizer === 'radial' && (
                <div className="relative aspect-square h-[58%] max-h-[230px] min-h-[92px] overflow-hidden rounded-full border border-white/14 shadow-[0_24px_70px_rgba(0,0,0,0.75)]">
                  <Artwork
                    src={currentTrack.coverUrl}
                    alt={`${currentTrack.title} album art`}
                    format={currentTrack.format}
                    className={`h-full w-full transition-transform duration-700 ${
                      isPlaying ? 'scale-[1.03]' : 'scale-100'
                    }`}
                    iconSize={40}
                  />
                  {/* Subtle vinyl center spindle ring */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/10"
                  />
                </div>
              )}
            </AudioVisualizer>
          </div>
        </div>

        {/* Track identity + waveform scrubber + transport controls */}
        <div className="w-full max-w-[820px] mx-auto shrink-0">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0 flex items-center gap-3.5">
              {visualizer !== 'radial' && (
                <Artwork
                  src={currentTrack.coverUrl}
                  alt={`${currentTrack.title} album art`}
                  format={currentTrack.format}
                  className="hidden sm:block h-14 w-14 shrink-0 rounded-lg border border-white/12 shadow-lg"
                  iconSize={20}
                />
              )}
              <div className="min-w-0">
                <h1 className="font-display truncate text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-white">
                  {currentTrack.title}
                </h1>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-slate-300">
                  <span className="truncate font-medium">{currentTrack.artist}</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="truncate text-slate-400">{currentTrack.album}</span>
                  {currentTrack.year && (
                    <>
                      <span aria-hidden="true" className="text-slate-600">·</span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {currentTrack.year}
                      </span>
                    </>
                  )}
                </div>
                <div className="mt-0.5 font-mono text-[11px] sm:text-xs text-cyan-300/85 tabular-nums tracking-wide">
                  {formatTrackSpecs(currentTrack)}
                </div>
              </div>
            </div>

            <button
              onClick={() => onToggleFavorite(currentTrack.id)}
              aria-label={currentTrack.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer ${
                currentTrack.isFavorite
                  ? 'border-cyan-400/50 bg-cyan-400/12 text-cyan-300'
                  : 'border-white/10 bg-white/[0.03] text-slate-400 hover:border-white/25 hover:text-white'
              }`}
            >
              <Heart size={18} className={currentTrack.isFavorite ? 'fill-cyan-300' : ''} />
            </button>
          </div>

          {/* Interactive waveform progress bar */}
          <div className="mt-3 sm:mt-4">
            <WaveformScrubber
              waveform={currentTrack.waveform}
              currentTime={currentTime}
              duration={duration || currentTrack.duration}
              onSeek={onSeek}
              compact
            />
          </div>

          {/* Transport deck + volume control */}
          <div className="mt-2.5 sm:mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 sm:gap-3">
              <button
                onClick={onToggleShuffle}
                aria-label="Toggle shuffle"
                aria-pressed={shuffle}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  shuffle
                    ? 'bg-cyan-400/14 text-cyan-300'
                    : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Shuffle size={18} />
              </button>

              <button
                onClick={onPrev}
                aria-label="Previous track"
                className="flex h-12 w-12 items-center justify-center rounded-full text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <SkipBack size={22} />
              </button>

              <button
                onClick={onTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-15 w-15 items-center justify-center rounded-full bg-white text-[#06080E] shadow-[0_10px_30px_rgba(34,211,238,0.28)] transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause size={24} className="fill-[#06080E]" />
                ) : (
                  <Play size={24} className="fill-[#06080E] ml-0.5" />
                )}
              </button>

              <button
                onClick={onNext}
                aria-label="Next track"
                className="flex h-12 w-12 items-center justify-center rounded-full text-slate-200 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
              >
                <SkipForward size={22} />
              </button>

              <button
                onClick={onCycleRepeat}
                aria-label={`Repeat mode: ${repeat}`}
                className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors cursor-pointer ${
                  repeat !== 'off'
                    ? 'bg-cyan-400/14 text-cyan-300'
                    : 'text-slate-400 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
              </button>
            </div>

            <div className="flex items-center gap-3 min-w-[168px]">
              <button
                onClick={onToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/[0.06] hover:text-white transition-colors cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX size={19} /> : <Volume2 size={19} />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                aria-label="Volume"
                onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
                className="auralis-slider w-28"
              />
              <span className="w-9 text-right font-mono text-xs text-slate-400 tabular-nums">
                {Math.round((muted ? 0 : volume) * 100)}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Right Up Next Queue Rail */}
      <aside className="hidden xl:flex h-full min-h-0 flex-col border-l border-white/8 bg-[#090D15]/70 backdrop-blur-md">
        <div className="flex items-baseline justify-between px-6 pt-6 pb-4 border-b border-white/6">
          <h2 className="font-display text-lg font-semibold text-white">Up Next</h2>
          <span className="font-mono text-xs text-slate-400 tabular-nums">
            {queue.length} {queue.length === 1 ? 'track' : 'tracks'}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto tv-scroll px-3 py-3 space-y-1">
          {queue.map((track, idx) => {
            const active = track.id === currentTrack.id;
            return (
              <button
                key={track.id}
                onClick={() => onSelectTrack(track.id)}
                className={`group flex w-full items-center gap-3.5 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-cyan-400/12 border border-cyan-400/30'
                    : 'border border-transparent hover:bg-white/[0.04]'
                }`}
              >
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-[#111827]">
                  <Artwork
                    src={track.coverUrl}
                    alt={track.title}
                    format={track.format}
                    className="h-full w-full"
                    iconSize={18}
                  />
                  {active && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                      {isPlaying ? (
                        <Pause size={16} className="fill-cyan-300 text-cyan-300" />
                      ) : (
                        <Play size={16} className="fill-cyan-300 text-cyan-300 ml-0.5" />
                      )}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div
                    className={`truncate text-sm font-medium ${
                      active ? 'text-cyan-200' : 'text-slate-100 group-hover:text-white'
                    }`}
                  >
                    {track.title}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-400 truncate">
                    <span className="truncate">{track.artist}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="font-mono text-[11px] text-slate-500">{track.format}</span>
                  </div>
                </div>

                <div className="shrink-0 font-mono text-xs text-slate-500 tabular-nums">
                  {active ? `${idx + 1}/${queue.length}` : formatDuration(track.duration)}
                </div>
              </button>
            );
          })}
        </div>

        <div className="border-t border-white/6 px-6 py-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Remote keys</span>
            <span className="font-mono text-slate-400">Space · ←/→ · E · V · F</span>
          </div>
        </div>
      </aside>
    </div>
  );
}
