import { useEffect, useRef } from 'react';
import { X, RotateCcw, Clock } from 'lucide-react';
import { EQ_FREQUENCIES, EQ_PRESETS } from '../types/audio';

interface EqualizerDrawerProps {
  open: boolean;
  onClose: () => void;
  gains: [number, number, number, number, number];
  activePresetId: string;
  onSelectPreset: (presetId: string) => void;
  onChangeBand: (index: number, gainDb: number) => void;
  onReset: () => void;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  sleepMinutesLeft: number | null;
  onSetSleepTimer: (minutes: number | null) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.15, 1.25, 1.5];
const SLEEP_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: 'Off', value: null },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '60m', value: 60 },
];

export function EqualizerDrawer({
  open,
  onClose,
  gains,
  activePresetId,
  onSelectPreset,
  onChangeBand,
  onReset,
  playbackRate,
  onChangePlaybackRate,
  sleepMinutesLeft,
  onSetSleepTimer,
}: EqualizerDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => closeBtnRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!open) return null;

  // Build SVG smooth response curve across 5 bands
  const svgW = 360;
  const svgH = 92;
  const pts = gains.map((g, i) => {
    const x = 24 + (i / 4) * (svgW - 48);
    const y = svgH / 2 - (g / 12) * (svgH * 0.38);
    return { x, y };
  });
  let curveD = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const cx = (pts[i].x + pts[i + 1].x) / 2;
    curveD += ` C ${cx} ${pts[i].y}, ${cx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
  }
  const areaD = `${curveD} L ${pts[pts.length - 1].x} ${svgH / 2} L ${pts[0].x} ${svgH / 2} Z`;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      role="dialog"
      data-tv-scope="true"
      aria-modal="true"
      aria-label="Equalizer and audio tuning"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0A0E16] p-7 text-slate-100 shadow-2xl tv-scroll overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-6 border-b border-white/8">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
              Equalizer
            </h2>
            <p className="mt-0.5 text-sm text-slate-400">
              5-band acoustic shaping and playback options
            </p>
          </div>
          <button
            ref={closeBtnRef}
            onClick={onClose}
            aria-label="Close equalizer"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/4 text-slate-300 transition-colors hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X size={20} />
          </button>
        </div>

        {/* Presets */}
        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-300">Sound profile</h3>
            <button
              onClick={onReset}
              className="flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-cyan-300 transition-colors cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset flat
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {EQ_PRESETS.map((preset) => {
              const active = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => onSelectPreset(preset.id)}
                  className={`h-11 rounded-lg border px-3 text-left text-sm font-medium transition-colors whitespace-nowrap truncate cursor-pointer ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-400/12 text-cyan-200'
                      : 'border-white/8 bg-white/[0.025] text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </section>

        {/* Live frequency response curve */}
        <section className="mt-7 rounded-xl border border-white/8 bg-[#0D131F] p-4">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="h-24 w-full overflow-visible"
            aria-label="Equalizer frequency curve"
          >
            <defs>
              <linearGradient id="eqFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
              </linearGradient>
            </defs>
            <line
              x1={16}
              y1={svgH / 2}
              x2={svgW - 16}
              y2={svgH / 2}
              stroke="rgba(255,255,255,0.12)"
              strokeDasharray="3 4"
            />
            <path d={areaD} fill="url(#eqFill)" />
            <path d={curveD} fill="none" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
            {pts.map((p, i) => (
              <circle key={i} cx={p.x} cy={p.y} r="4" fill="#F4F7FB" stroke="#22D3EE" strokeWidth="2" />
            ))}
          </svg>

          <div className="mt-4 space-y-4">
            {EQ_FREQUENCIES.map((band, idx) => {
              const g = gains[idx];
              return (
                <div key={band.frequency} className="grid grid-cols-[54px_30px_1fr_30px_54px] items-center gap-2">
                  <span className="font-mono text-xs text-slate-400 tabular-nums">{band.label}</span>
                  <button
                    type="button"
                    aria-label={`Decrease ${band.label}`}
                    onClick={() => onChangeBand(idx, Math.max(-12, Math.round((g - 1) * 2) / 2))}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] font-mono text-sm text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={g}
                    aria-label={`${band.label} gain`}
                    onChange={(e) => onChangeBand(idx, parseFloat(e.target.value))}
                    className="auralis-slider w-full"
                  />
                  <button
                    type="button"
                    aria-label={`Increase ${band.label}`}
                    onClick={() => onChangeBand(idx, Math.min(12, Math.round((g + 1) * 2) / 2))}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] font-mono text-sm text-slate-200 hover:border-cyan-400/50 hover:text-cyan-200 cursor-pointer"
                  >
                    +
                  </button>
                  <span className="text-right font-mono text-xs text-slate-200 tabular-nums">
                    {g > 0 ? `+${g.toFixed(1)}` : g.toFixed(1)} dB
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Playback speed */}
        <section className="mt-7 pt-6 border-t border-white/8">
          <h3 className="text-sm font-medium text-slate-300">Playback speed</h3>
          <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-white/[0.03] p-1 border border-white/8">
            {SPEED_OPTIONS.map((rate) => {
              const active = Math.abs(playbackRate - rate) < 0.01;
              return (
                <button
                  key={rate}
                  onClick={() => onChangePlaybackRate(rate)}
                  className={`flex-1 h-10 rounded-md font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-400 text-[#06080E]'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white'
                  }`}
                >
                  {rate}x
                </button>
              );
            })}
          </div>
        </section>

        {/* Sleep timer */}
        <section className="mt-6 pt-6 border-t border-white/8">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-medium text-slate-300">
              <Clock size={15} className="text-slate-400" />
              Sleep timer
            </h3>
            {sleepMinutesLeft !== null && (
              <span className="font-mono text-xs text-cyan-300 tabular-nums">
                {sleepMinutesLeft} min left
              </span>
            )}
          </div>
          <div className="mt-3 flex items-center gap-1.5 rounded-lg bg-white/[0.03] p-1 border border-white/8">
            {SLEEP_OPTIONS.map((opt) => {
              const active =
                (opt.value === null && sleepMinutesLeft === null) ||
                (opt.value !== null && sleepMinutesLeft !== null && opt.value >= sleepMinutesLeft && opt.value - sleepMinutesLeft < 15);
              return (
                <button
                  key={opt.label}
                  onClick={() => onSetSleepTimer(opt.value)}
                  className={`flex-1 h-10 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-cyan-400/18 text-cyan-200 border border-cyan-400/45'
                      : 'text-slate-300 hover:bg-white/6 hover:text-white border border-transparent'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </section>
      </aside>
    </div>
  );
}
