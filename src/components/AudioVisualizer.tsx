import { useEffect, useRef } from 'react';
import { VisualizerMode } from '../types/audio';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  mode: VisualizerMode;
  className?: string;
  children?: React.ReactNode;
}

export function AudioVisualizer({
  analyser,
  isPlaying,
  mode,
  className = '',
  children,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakRef = useRef<Float32Array>(new Float32Array(72));
  const smoothRef = useRef<Float32Array>(new Float32Array(128));
  const phaseRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const freqBuffer = new Uint8Array(analyser ? analyser.frequencyBinCount : 256);
    const timeBuffer = new Uint8Array(analyser ? analyser.fftSize : 512);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    resize();

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = canvas.width / dpr;
      const height = canvas.height / dpr;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      if (analyser && isPlaying && !prefersReduced) {
        analyser.getByteFrequencyData(freqBuffer);
        analyser.getByteTimeDomainData(timeBuffer);
      } else {
        phaseRef.current += 0.018;
        for (let i = 0; i < freqBuffer.length; i++) {
          const idle =
            prefersReduced
              ? 0.06
              : (0.04 + 0.03 * Math.sin(phaseRef.current + i * 0.22)) *
                Math.max(0.15, 1 - i / freqBuffer.length);
          freqBuffer[i] = Math.round(idle * 255);
        }
        for (let i = 0; i < timeBuffer.length; i++) {
          timeBuffer[i] = prefersReduced
            ? 128
            : Math.round(128 + Math.sin(phaseRef.current * 1.4 + i * 0.05) * 3.5);
        }
      }

      if (mode === 'radial') {
        drawRadialHalo(ctx, width, height, freqBuffer, smoothRef.current, isPlaying);
      } else if (mode === 'spectrum') {
        drawSpectrumBars(ctx, width, height, freqBuffer, smoothRef.current, peakRef.current);
      } else {
        drawDualWave(ctx, width, height, timeBuffer, freqBuffer);
      }

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [analyser, isPlaying, mode]);

  return (
    <div className={`relative w-full h-full flex items-center justify-center ${className}`}>
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      {children}
    </div>
  );
}

function drawRadialHalo(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freq: Uint8Array,
  smooth: Float32Array,
  isPlaying: boolean
) {
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const baseRadius = minDim * 0.305;
  const bars = 96;

  // Bass energy for subtle outer ring expansion
  let bass = 0;
  for (let i = 1; i <= 8; i++) bass += freq[i] / 255;
  bass /= 8;
  const reactiveR = baseRadius + bass * minDim * 0.022;

  // Outer calibrated hairline dial
  ctx.beginPath();
  ctx.arc(cx, cy, reactiveR + minDim * 0.145, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Inner reference ring
  ctx.beginPath();
  ctx.arc(cx, cy, reactiveR - 6, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(34, 211, 238, ${0.18 + bass * 0.35})`;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  // Ambient cyan bloom behind disc
  const glow = ctx.createRadialGradient(cx, cy, baseRadius * 0.65, cx, cy, reactiveR + minDim * 0.18);
  glow.addColorStop(0, `rgba(34, 211, 238, ${isPlaying ? 0.13 + bass * 0.16 : 0.05})`);
  glow.addColorStop(0.55, 'rgba(6, 182, 212, 0.03)');
  glow.addColorStop(1, 'rgba(6, 8, 14, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, reactiveR + minDim * 0.18, 0, Math.PI * 2);
  ctx.fill();

  const maxBarLen = minDim * 0.145;
  for (let i = 0; i < bars; i++) {
    // Symmetric mirror mapping for balanced stereo aesthetics
    const halfIdx = i < bars / 2 ? i : bars - 1 - i;
    const binRatio = halfIdx / (bars / 2);
    const bin = Math.min(freq.length - 1, Math.floor(Math.pow(binRatio, 1.45) * (freq.length * 0.55)));
    const target = freq[bin] / 255;
    smooth[i] = smooth[i] + (target - smooth[i]) * 0.28;
    const v = smooth[i];

    const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const innerR = reactiveR + 2;
    const outerR = innerR + 3 + v * maxBarLen;

    const x1 = cx + Math.cos(angle) * innerR;
    const y1 = cy + Math.sin(angle) * innerR;
    const x2 = cx + Math.cos(angle) * outerR;
    const y2 = cy + Math.sin(angle) * outerR;

    const grad = ctx.createLinearGradient(x1, y1, x2, y2);
    grad.addColorStop(0, 'rgba(34, 211, 238, 0.48)');
    grad.addColorStop(0.65, `rgba(103, 232, 249, ${0.55 + v * 0.4})`);
    grad.addColorStop(1, v > 0.72 ? 'rgba(245, 158, 11, 0.92)' : 'rgba(244, 247, 251, 0.9)');

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = grad;
    ctx.lineWidth = Math.max(2, (minDim / 220) * 1.4);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
}

function drawSpectrumBars(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  freq: Uint8Array,
  smooth: Float32Array,
  peaks: Float32Array
) {
  const count = 64;
  const padX = Math.max(20, width * 0.06);
  const usableW = width - padX * 2;
  const gap = Math.max(3, usableW * 0.006);
  const barW = Math.max(2, (usableW - gap * (count - 1)) / count);
  const centerY = height * 0.56;
  const maxUp = height * 0.34;
  const maxDown = height * 0.14;

  // Baseline hairline
  ctx.beginPath();
  ctx.moveTo(padX, centerY);
  ctx.lineTo(width - padX, centerY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Horizontal subtle grid ticks
  for (let g = 1; g <= 3; g++) {
    const gy = centerY - (maxUp * g) / 3;
    ctx.beginPath();
    ctx.moveTo(padX, gy);
    ctx.lineTo(width - padX, gy);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (let i = 0; i < count; i++) {
    const ratio = i / (count - 1);
    const bin = Math.min(freq.length - 1, Math.floor(Math.pow(ratio, 1.5) * (freq.length * 0.62)));
    const raw = freq[bin] / 255;
    smooth[i] = smooth[i] + (raw - smooth[i]) * 0.3;
    const v = smooth[i];

    if (v >= peaks[i]) peaks[i] = v;
    else peaks[i] = Math.max(v, peaks[i] - 0.0085);

    const x = padX + i * (barW + gap);
    const hUp = Math.max(3, v * maxUp);
    const hDown = Math.max(2, v * maxDown);

    const grad = ctx.createLinearGradient(x, centerY, x, centerY - hUp);
    grad.addColorStop(0, 'rgba(6, 182, 212, 0.45)');
    grad.addColorStop(0.7, 'rgba(34, 211, 238, 0.85)');
    grad.addColorStop(1, v > 0.78 ? '#F59E0B' : '#F4F7FB');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x, centerY - hUp, barW, hUp, [2, 2, 0, 0]);
    ctx.fill();

    // Subtle reflection below horizon
    const refl = ctx.createLinearGradient(x, centerY, x, centerY + hDown);
    refl.addColorStop(0, 'rgba(34, 211, 238, 0.25)');
    refl.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = refl;
    ctx.fillRect(x, centerY + 1, barW, hDown);

    // Peak hold cap
    const py = centerY - Math.max(4, peaks[i] * maxUp) - 4;
    ctx.fillStyle = peaks[i] > 0.78 ? 'rgba(245, 158, 11, 0.9)' : 'rgba(244, 247, 251, 0.72)';
    ctx.fillRect(x, py, barW, 2);
  }
}

function drawDualWave(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: Uint8Array,
  freq: Uint8Array
) {
  const padX = Math.max(20, width * 0.04);
  const usableW = width - padX * 2;
  const midY = height / 2;
  const amp = height * 0.3;

  // Baseline
  ctx.beginPath();
  ctx.moveTo(padX, midY);
  ctx.lineTo(width - padX, midY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let energy = 0;
  for (let i = 0; i < 24; i++) energy += freq[i] / 255;
  energy /= 24;

  // Secondary harmonic echo ribbon
  ctx.beginPath();
  for (let i = 0; i < time.length; i++) {
    const t = i / (time.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const sample = (time[i] - 128) / 128;
    const x = padX + t * usableW;
    const y = midY - sample * amp * 0.75 * envelope;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = `rgba(245, 158, 11, ${0.18 + energy * 0.25})`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Primary luminous cyan wave
  const strokeGrad = ctx.createLinearGradient(padX, 0, width - padX, 0);
  strokeGrad.addColorStop(0, 'rgba(34, 211, 238, 0.15)');
  strokeGrad.addColorStop(0.25, 'rgba(34, 211, 238, 0.95)');
  strokeGrad.addColorStop(0.5, 'rgba(244, 247, 251, 0.98)');
  strokeGrad.addColorStop(0.75, 'rgba(34, 211, 238, 0.95)');
  strokeGrad.addColorStop(1, 'rgba(34, 211, 238, 0.15)');

  ctx.beginPath();
  for (let i = 0; i < time.length; i++) {
    const t = i / (time.length - 1);
    const envelope = Math.sin(t * Math.PI);
    const sample = (time[i] - 128) / 128;
    const x = padX + t * usableW;
    const y = midY + sample * amp * envelope;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = strokeGrad;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle fill gradient beneath main wave
  ctx.lineTo(width - padX, midY);
  ctx.lineTo(padX, midY);
  ctx.closePath();
  const fillGrad = ctx.createLinearGradient(0, midY - amp * 0.6, 0, midY + amp * 0.6);
  fillGrad.addColorStop(0, `rgba(34, 211, 238, ${0.14 + energy * 0.1})`);
  fillGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.02)');
  fillGrad.addColorStop(1, `rgba(34, 211, 238, ${0.1 + energy * 0.08})`);
  ctx.fillStyle = fillGrad;
  ctx.fill();
}
