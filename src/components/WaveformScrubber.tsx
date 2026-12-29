import { useRef, useState } from 'react';
import { formatDuration } from '../types/audio';

interface WaveformScrubberProps {
  waveform: number[];
  currentTime: number;
  duration: number;
  onSeek: (timeSec: number) => void;
  compact?: boolean;
}

export function WaveformScrubber({
  waveform,
  currentTime,
  duration,
  onSeek,
  compact = false,
}: WaveformScrubberProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const safeDuration = duration > 0 ? duration : 1;
  const progress = Math.max(0, Math.min(1, currentTime / safeDuration));

  const ratioFromClientX = (clientX: number): number => {
    const el = containerRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    const ratio = ratioFromClientX(e.clientX);
    onSeek(ratio * safeDuration);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ratio = ratioFromClientX(e.clientX);
    setHoverRatio(ratio);
    if (dragging) {
      onSeek(ratio * safeDuration);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      onSeek(Math.min(safeDuration, currentTime + 5));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      onSeek(Math.max(0, currentTime - 5));
    }
  };

  const bars = waveform.length > 0 ? waveform : new Array(64).fill(0.25);

  return (
    <div className="w-full select-none">
      <div
        ref={containerRef}
        role="slider"
        tabIndex={0}
        aria-label="Audio playback progress"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration)}
        aria-valuenow={Math.round(currentTime)}
        aria-valuetext={`${formatDuration(currentTime)} of ${formatDuration(duration)}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          setHoverRatio(null);
          setDragging(false);
        }}
        onKeyDown={handleKeyDown}
        className={`group relative flex w-full items-center gap-[2px] sm:gap-[3px] cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-cyan-400 focus-visible:outline-offset-4 ${
          compact ? 'h-9' : 'h-14'
        }`}
      >
        {bars.map((peak, idx) => {
          const barRatio = (idx + 0.5) / bars.length;
          const isPlayed = barRatio <= progress;
          const isHovered =
            hoverRatio !== null &&
            ((barRatio > progress && barRatio <= hoverRatio) ||
              (barRatio <= progress && barRatio > hoverRatio));
          const pct = Math.max(12, Math.round(peak * 100));

          return (
            <div
              key={idx}
              className="flex-1 h-full flex items-center justify-center"
              aria-hidden="true"
            >
              <span
                style={{ height: `${pct}%` }}
                className={`block w-full rounded-full transition-colors duration-100 ${
                  isPlayed
                    ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.28)]'
                    : isHovered
                      ? 'bg-cyan-200/55'
                      : 'bg-white/16 group-hover:bg-white/24'
                }`}
              />
            </div>
          );
        })}

        {/* Active playhead line */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 w-[2px] rounded-full bg-white shadow-[0_0_10px_rgba(244,247,251,0.85)]"
          style={{ left: `calc(${progress * 100}% - 1px)` }}
          aria-hidden="true"
        />

        {/* Hover timestamp readout */}
        {hoverRatio !== null && duration > 0 && (
          <div
            className="pointer-events-none absolute -top-7 -translate-x-1/2 rounded bg-[#131A27] border border-white/12 px-2 py-0.5 font-mono text-[11px] text-slate-200 tabular-nums whitespace-nowrap"
            style={{ left: `${Math.max(5, Math.min(95, hoverRatio * 100))}%` }}
          >
            {formatDuration(hoverRatio * safeDuration)}
          </div>
        )}
      </div>

      <div className="mt-2 flex items-center justify-between font-mono text-xs text-slate-400 tabular-nums">
        <span>{formatDuration(currentTime)}</span>
        <span>-{formatDuration(Math.max(0, duration - currentTime))}</span>
      </div>
    </div>
  );
}
