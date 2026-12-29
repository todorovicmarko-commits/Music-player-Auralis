import { useEffect, useRef } from 'react';
import { VisualizerMode } from '../types/audio';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  isPlaying: boolean;
  mode: VisualizerMode;
  waveform?: number[];
  currentTime?: number;
  duration?: number;
  className?: string;
  children?: React.ReactNode;
}

export function AudioVisualizer({
  analyser,
  isPlaying,
  mode,
  waveform = [],
  currentTime = 0,
  duration = 0,
  className = '',
  children,
}: AudioVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakRef = useRef<Float32Array>(new Float32Array(72));
  const smoothRef = useRef<Float32Array>(new Float32Array(128));
  const phaseRef = useRef(0);
  const zeroFramesRef = useRef(0);

  // Store fast-changing playback values in refs so the animation loop never restarts
  const stateRef = useRef({
    analyser,
    isPlaying,
    mode,
    waveform,
    currentTime,
    duration,
  });
  stateRef.current = { analyser, isPlaying, mode, waveform, currentTime, duration };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

    let rafId = 0;
    let freqBuffer = new Uint8Array(256);
    let timeBuffer = new Uint8Array(512);

    const resize = () => {
      const target = canvas.parentElement || canvas;
      const rect = target.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      observer = new ResizeObserver(resize);
      observer.observe(canvas.parentElement);
    }
    window.addEventListener('resize', resize);
    resize();

    const draw = () => {
      try {
        const {
          analyser: activeAnalyser,
          isPlaying: playing,
          mode: activeMode,
          waveform: wf,
          currentTime: curT,
          duration: dur,
        } = stateRef.current;

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = canvas.width / dpr;
        const height = canvas.height / dpr;

        if (width <= 1 || height <= 1) {
          resize();
          rafId = requestAnimationFrame(draw);
          return;
        }

        if (activeAnalyser) {
          if (freqBuffer.length !== activeAnalyser.frequencyBinCount) {
            freqBuffer = new Uint8Array(activeAnalyser.frequencyBinCount);
          }
          if (timeBuffer.length !== activeAnalyser.fftSize) {
            timeBuffer = new Uint8Array(activeAnalyser.fftSize);
          }
        }

        phaseRef.current += playing ? 0.095 : 0.022;
        const phase = phaseRef.current;

        let gotRealSignal = false;
        if (activeAnalyser && playing && !prefersReduced) {
          activeAnalyser.getByteFrequencyData(freqBuffer);
          activeAnalyser.getByteTimeDomainData(timeBuffer);

          // Check whether the device WebView actually supplies live samples
          let freqMax = 0;
          for (let i = 0; i < freqBuffer.length; i += 2) {
            if (freqBuffer[i] > freqMax) freqMax = freqBuffer[i];
          }
          let timeDev = 0;
          for (let i = 0; i < timeBuffer.length; i += 4) {
            const dev = Math.abs(timeBuffer[i] - 128);
            if (dev > timeDev) timeDev = dev;
          }

          if (freqMax > 2 || timeDev > 2) {
            gotRealSignal = true;
            zeroFramesRef.current = 0;
          } else {
            zeroFramesRef.current = Math.min(60, zeroFramesRef.current + 1);
          }
        } else {
          zeroFramesRef.current = 0;
        }

        // If hardware-offloaded Android TV WebView feeds silence into AnalyserNode while playing,
        // synthesize a live contour from the track's actual decoded PCM waveform envelope.
        if (playing && !prefersReduced && !gotRealSignal && zeroFramesRef.current >= 8) {
          const progress = dur > 0 ? Math.max(0, Math.min(1, curT / dur)) : (phase * 0.01) % 1;
          const wfLen = wf.length;
          const wfEnergy =
            wfLen > 0
              ? wf[Math.min(wfLen - 1, Math.floor(progress * wfLen))]
              : 0.65;
          const energy = 0.28 + wfEnergy * 0.72;

          for (let i = 0; i < freqBuffer.length; i++) {
            const norm = i / freqBuffer.length;
            const bassBoost = Math.pow(1 - norm, 1.35);
            const ripple =
              0.5 +
              0.28 * Math.sin(phase * (1.2 + norm * 3.1) + i * 0.34) +
              0.22 * Math.cos(phase * (0.7 + norm * 1.9) - i * 0.19);
            const val = Math.max(0.05, Math.min(1, energy * (0.35 + bassBoost * 0.75) * ripple));
            freqBuffer[i] = Math.round(val * 235);
          }

          for (let i = 0; i < timeBuffer.length; i++) {
            const t = i / timeBuffer.length;
            const w =
              Math.sin(t * Math.PI * 6 + phase * 1.9) * 0.45 +
              Math.sin(t * Math.PI * 14 - phase * 2.7) * 0.28 +
              Math.sin(t * Math.PI * 26 + phase * 1.3) * 0.16;
            timeBuffer[i] = Math.max(0, Math.min(255, Math.round(128 + w * energy * 92)));
          }
        } else if (!playing || prefersReduced) {
          for (let i = 0; i < freqBuffer.length; i++) {
            const norm = i / freqBuffer.length;
            const idle = prefersReduced
              ? 0.08 * (1 - norm * 0.6)
              : (0.08 + 0.05 * Math.sin(phase + i * 0.22)) * Math.max(0.18, 1 - norm * 0.85);
            freqBuffer[i] = Math.round(idle * 255);
          }
          for (let i = 0; i < timeBuffer.length; i++) {
            const t = i / timeBuffer.length;
            const waveIdle = prefersReduced
              ? 0
              : Math.sin(t * Math.PI * 4 + phase * 1.1) * 8 +
                Math.sin(t * Math.PI * 9 - phase * 0.7) * 4;
            timeBuffer[i] = Math.round(128 + waveIdle);
          }
        }

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, width, height);

        if (activeMode === 'radial') {
          drawRadialHalo(ctx, width, height, freqBuffer, smoothRef.current, playing);
        } else if (activeMode === 'spectrum') {
          drawSpectrumBars(ctx, width, height, freqBuffer, smoothRef.current, peakRef.current);
        } else {
          drawDualWave(ctx, width, height, timeBuffer, freqBuffer);
        }

        ctx.restore();
      } catch {
        // Never allow a single WebView quirk to kill the animation loop
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className={`relative w-full h-full flex items-center justify-center ${className}`}>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 block w-full h-full pointer-events-none"
      />
      {children}
    </div>
  );
}

function drawRoundedTopBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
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

  let bass = 0;
  for (let i = 1; i <= 8; i++) bass += freq[i] / 255;
  bass /= 8;
  const reactiveR = baseRadius + bass * minDim * 0.022;

  ctx.beginPath();
  ctx.arc(cx, cy, reactiveR + minDim * 0.145, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(4, reactiveR - 6), 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(34, 211, 238, ${0.2 + bass * 0.35})`;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  const glow = ctx.createRadialGradient(cx, cy, baseRadius * 0.65, cx, cy, reactiveR + minDim * 0.18);
  glow.addColorStop(0, `rgba(34, 211, 238, ${isPlaying ? 0.14 + bass * 0.16 : 0.06})`);
  glow.addColorStop(0.55, 'rgba(6, 182, 212, 0.03)');
  glow.addColorStop(1, 'rgba(6, 8, 14, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, reactiveR + minDim * 0.18, 0, Math.PI * 2);
  ctx.fill();

  const maxBarLen = minDim * 0.145;
  for (let i = 0; i < bars; i++) {
    const halfIdx = i < bars / 2 ? i : bars - 1 - i;
    const binRatio = halfIdx / (bars / 2);
    const bin = Math.min(freq.length - 1, Math.floor(Math.pow(binRatio, 1.45) * (freq.length * 0.55)));
    const target = freq[bin] / 255;
    smooth[i] = smooth[i] + (target - smooth[i]) * 0.28;
    const v = smooth[i];

    const angle = (i / bars) * Math.PI * 2 - Math.PI / 2;
    const innerR = reactiveR + 2;
    const outerR = innerR + 4 + v * maxBarLen;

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
  const count = 56;
  const padX = Math.max(16, width * 0.05);
  const usableW = Math.max(40, width - padX * 2);
  const gap = Math.max(3, usableW * 0.007);
  const barW = Math.max(2, (usableW - gap * (count - 1)) / count);
  const centerY = height * 0.6;
  const maxUp = height * 0.44;
  const maxDown = height * 0.16;

  // Horizon baseline
  ctx.beginPath();
  ctx.moveTo(padX, centerY);
  ctx.lineTo(width - padX, centerY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Horizontal subtle grid lines
  for (let g = 1; g <= 3; g++) {
    const gy = centerY - (maxUp * g) / 3;
    ctx.beginPath();
    ctx.moveTo(padX, gy);
    ctx.lineTo(width - padX, gy);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  for (let i = 0; i < count; i++) {
    const ratio = i / (count - 1);
    const bin = Math.min(freq.length - 1, Math.floor(Math.pow(ratio, 1.45) * (freq.length * 0.6)));
    const raw = freq[bin] / 255;
    smooth[i] = smooth[i] + (raw - smooth[i]) * 0.3;
    const v = smooth[i];

    if (v >= peaks[i]) peaks[i] = v;
    else peaks[i] = Math.max(v, peaks[i] - 0.0085);

    const x = padX + i * (barW + gap);
    const hUp = Math.max(4, v * maxUp);
    const hDown = Math.max(2, v * maxDown);

    const grad = ctx.createLinearGradient(x, centerY, x, centerY - hUp);
    grad.addColorStop(0, 'rgba(6, 182, 212, 0.5)');
    grad.addColorStop(0.7, 'rgba(34, 211, 238, 0.9)');
    grad.addColorStop(1, v > 0.78 ? '#F59E0B' : '#F4F7FB');

    ctx.fillStyle = grad;
    drawRoundedTopBar(ctx, x, centerY - hUp, barW, hUp, 2.5);

    // Subtle reflection below baseline
    const refl = ctx.createLinearGradient(x, centerY, x, centerY + hDown);
    refl.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
    refl.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = refl;
    ctx.fillRect(x, centerY + 1, barW, hDown);

    // Peak hold cap
    const py = centerY - Math.max(6, peaks[i] * maxUp) - 4;
    ctx.fillStyle = peaks[i] > 0.78 ? 'rgba(245, 158, 11, 0.92)' : 'rgba(244, 247, 251, 0.78)';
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
  const padX = Math.max(16, width * 0.04);
  const usableW = Math.max(40, width - padX * 2);
  const midY = height / 2;
  const amp = height * 0.34;

  // Baseline
  ctx.beginPath();
  ctx.moveTo(padX, midY);
  ctx.lineTo(width - padX, midY);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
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
    const y = midY - sample * amp * 0.78 * envelope;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = `rgba(245, 158, 11, ${0.26 + energy * 0.32})`;
  ctx.lineWidth = 1.75;
  ctx.stroke();

  // Primary luminous cyan wave
  const strokeGrad = ctx.createLinearGradient(padX, 0, width - padX, 0);
  strokeGrad.addColorStop(0, 'rgba(34, 211, 238, 0.2)');
  strokeGrad.addColorStop(0.25, 'rgba(34, 211, 238, 0.96)');
  strokeGrad.addColorStop(0.5, 'rgba(244, 247, 251, 0.98)');
  strokeGrad.addColorStop(0.75, 'rgba(34, 211, 238, 0.96)');
  strokeGrad.addColorStop(1, 'rgba(34, 211, 238, 0.2)');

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
  ctx.lineWidth = 2.8;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Subtle fill gradient beneath main wave
  ctx.lineTo(width - padX, midY);
  ctx.lineTo(padX, midY);
  ctx.closePath();
  const fillGrad = ctx.createLinearGradient(0, midY - amp * 0.65, 0, midY + amp * 0.65);
  fillGrad.addColorStop(0, `rgba(34, 211, 238, ${0.18 + energy * 0.12})`);
  fillGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.03)');
  fillGrad.addColorStop(1, `rgba(34, 211, 238, ${0.14 + energy * 0.09})`);
  ctx.fillStyle = fillGrad;
  ctx.fill();
}
