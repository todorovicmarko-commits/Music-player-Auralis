import { Track } from '../types/audio';

export interface DemoTrackBlueprint {
  id: string;
  title: string;
  artist: string;
  album: string;
  year: string;
  coverUrl: string;
  durationSec: number;
  bpm: number;
  rootHz: number;
  mode: 'orbital' | 'horizon' | 'amber' | 'silver';
}

export const DEMO_TRACKS: DemoTrackBlueprint[] = [
  {
    id: 'demo-orbital-drift',
    title: 'Orbital Drift',
    artist: 'Vektor Ensemble',
    album: 'Nocturne Telemetry',
    year: '2026',
    coverUrl: '/src/assets/images/album_orbital_drift_1798559938378.jpg',
    durationSec: 48,
    bpm: 92,
    rootHz: 110, // A2
    mode: 'orbital',
  },
  {
    id: 'demo-glass-horizon',
    title: 'Glass Horizon',
    artist: 'Kira Lindholm',
    album: 'Refraction Studies',
    year: '2026',
    coverUrl: '/src/assets/images/album_glass_horizon_1798559938482.jpg',
    durationSec: 44,
    bpm: 108,
    rootHz: 130.81, // C3
    mode: 'horizon',
  },
  {
    id: 'demo-amber-pulse',
    title: 'Warm Meridian',
    artist: 'Sora Takahashi',
    album: 'Analog Architecture',
    year: '2025',
    coverUrl: '/src/assets/images/album_amber_pulse_1798559939059.jpg',
    durationSec: 52,
    bpm: 84,
    rootHz: 98, // G2
    mode: 'amber',
  },
  {
    id: 'demo-silver-echo',
    title: 'Concentric Stillness',
    artist: 'Henrik Nordin',
    album: 'Brushed Harmonics',
    year: '2026',
    coverUrl: '/src/assets/images/album_silver_echo_1798559939199.jpg',
    durationSec: 46,
    bpm: 76,
    rootHz: 146.83, // D3
    mode: 'silver',
  },
];

function writeString(view: DataView, offset: number, text: string) {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/**
 * Generates an authentic stereo 16-bit 44.1 kHz PCM WAV Blob in memory
 * so the player opens ready to audition real waveforms, spectra, and EQ.
 */
export function synthesizeDemoWav(blueprint: DemoTrackBlueprint): {
  blob: Blob;
  waveform: number[];
  sampleRate: number;
  bitDepth: number;
  channels: number;
  bitrateKbps: number;
} {
  const sampleRate = 22050; // Crisp, instant synthesis with tiny memory footprint
  const channels = 2;
  const bitDepth = 16;
  const totalSamples = Math.floor(sampleRate * blueprint.durationSec);
  const bytesPerSample = bitDepth / 8;
  const dataByteLength = totalSamples * channels * bytesPerSample;

  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  // RIFF WAVE header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true);
  view.setUint16(32, channels * bytesPerSample, true);
  view.setUint16(34, bitDepth, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const chordIntervals: Record<DemoTrackBlueprint['mode'], number[][]> = {
    orbital: [
      [1, 1.189, 1.498, 1.782], // Am7
      [0.794, 1, 1.189, 1.498], // Fmaj7
      [0.891, 1.059, 1.335, 1.682], // G6
      [0.667, 0.891, 1.122, 1.335], // Em7
    ],
    horizon: [
      [1, 1.26, 1.498, 1.888], // Cmaj7
      [0.841, 1.059, 1.26, 1.587], // Am7
      [0.667, 0.841, 1, 1.26], // Fmaj7
      [0.749, 0.944, 1.122, 1.498], // Gadd9
    ],
    amber: [
      [1, 1.26, 1.498, 1.782], // G7
      [0.891, 1.059, 1.335, 1.587], // Fmaj7
      [0.794, 1, 1.189, 1.498], // Em7
      [0.749, 0.944, 1.122, 1.414], // Dmin7
    ],
    silver: [
      [1, 1.189, 1.498, 2], // Dm
      [0.891, 1.122, 1.335, 1.682], // C
      [0.794, 1, 1.26, 1.498], // Bbmaj7
      [0.749, 0.944, 1.122, 1.498], // A sus
    ],
  };

  const arpNotes: Record<DemoTrackBlueprint['mode'], number[]> = {
    orbital: [2, 2.378, 2.997, 3.564, 4, 2.997, 2.378, 3.175],
    horizon: [2, 2.52, 2.997, 3.775, 4, 3.775, 2.997, 2.52],
    amber: [2, 2.245, 2.997, 3.364, 2.997, 2.52, 2, 1.782],
    silver: [2, 2.378, 2.997, 4, 3.564, 2.997, 2.378, 2],
  };

  const chords = chordIntervals[blueprint.mode];
  const arp = arpNotes[blueprint.mode];
  const beatSec = 60 / blueprint.bpm;
  const barSec = beatSec * 4;
  const stepSec = beatSec / 2;

  const waveformBins = 96;
  const samplesPerBin = Math.floor(totalSamples / waveformBins);
  const binPeaks = new Array<number>(waveformBins).fill(0);

  let writeOffset = 44;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barSec) % chords.length;
    const barPhase = (t % barSec) / barSec;
    const beatPhase = (t % beatSec) / beatSec;
    const stepIdx = Math.floor(t / stepSec);
    const stepPhase = (t % stepSec) / stepSec;

    // Master intro/outro fade
    const fadeIn = Math.min(1, t / 2.2);
    const fadeOut = Math.min(1, (blueprint.durationSec - t) / 3.2);
    const masterEnv = fadeIn * fadeOut;

    // Lush slow pad with subtle stereo detune
    const chord = chords[barIdx];
    const padEnv = Math.sin(Math.min(1, barPhase) * Math.PI) * 0.65 + 0.35;
    let padL = 0;
    let padR = 0;
    for (let c = 0; c < chord.length; c++) {
      const f = blueprint.rootHz * chord[c];
      const slowDrift = 1 + 0.0018 * Math.sin(2 * Math.PI * 0.14 * t + c);
      padL += Math.sin(2 * Math.PI * f * slowDrift * t + c * 0.6) * (0.14 / (1 + c * 0.18));
      padR += Math.sin(2 * Math.PI * f * (2 - slowDrift) * t + c * 1.1) * (0.14 / (1 + c * 0.18));
    }

    // Warm sub bass anchored to root
    const bassFreq = blueprint.rootHz * 0.5 * chord[0];
    const bassPulse =
      blueprint.mode === 'silver'
        ? 0.55 + 0.45 * Math.sin(2 * Math.PI * (t / (barSec * 0.5)))
        : Math.exp(-beatPhase * 3.1) * 0.6 + 0.4;
    const bass =
      (Math.sin(2 * Math.PI * bassFreq * t) + 0.25 * Math.sin(2 * Math.PI * bassFreq * 2 * t)) *
      0.24 *
      bassPulse;

    // Soft rhythmic kick pulse on orbital / horizon / amber
    let kick = 0;
    if (blueprint.mode !== 'silver') {
      const kickActive = blueprint.mode === 'amber' ? Math.floor(t / beatSec) % 2 === 0 : true;
      if (kickActive && beatPhase < 0.35) {
        const kickFreq = 46 + 98 * Math.exp(-beatPhase * 22);
        kick = Math.sin(2 * Math.PI * kickFreq * (beatPhase * beatSec)) * Math.exp(-beatPhase * 11) * 0.36;
      }
    }

    // Glassy arpeggio melody with gentle ping-pong pan
    const arpMult = arp[stepIdx % arp.length];
    const arpFreq = blueprint.rootHz * arpMult;
    const arpEnv = Math.exp(-stepPhase * (blueprint.mode === 'silver' ? 3.2 : 5.2));
    const arpTone =
      Math.sin(2 * Math.PI * arpFreq * t) * 0.16 +
      Math.sin(2 * Math.PI * arpFreq * 2 * t) * 0.04;
    const pan = 0.5 + 0.42 * Math.sin(stepIdx * 0.85);
    const arpL = arpTone * arpEnv * (1 - pan);
    const arpR = arpTone * arpEnv * pan;

    // Soft echo tail (procedural harmonic shimmer)
    const shimmerFreq = blueprint.rootHz * chord[2] * 4;
    const shimmer =
      Math.sin(2 * Math.PI * shimmerFreq * t + Math.sin(2 * Math.PI * 0.3 * t) * 0.5) *
      0.03 *
      (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.19 * t));

    // Gentle high-hat breath
    let air = 0;
    if (blueprint.mode === 'horizon' || blueprint.mode === 'orbital') {
      const offbeat = ((t + beatSec * 0.5) % beatSec) / beatSec;
      const noise = Math.sin(i * 12.9898) * 43758.5453;
      const white = (noise - Math.floor(noise)) * 2 - 1;
      air = white * Math.exp(-offbeat * 40) * 0.045;
    }

    let sampleL = (padL * padEnv + bass + kick + arpL + shimmer + air) * masterEnv;
    let sampleR = (padR * padEnv + bass + kick + arpR + shimmer - air * 0.5) * masterEnv;

    // Soft limiter
    sampleL = Math.tanh(sampleL * 1.15) * 0.88;
    sampleR = Math.tanh(sampleR * 1.15) * 0.88;

    const peak = Math.max(Math.abs(sampleL), Math.abs(sampleR));
    const bin = Math.min(waveformBins - 1, Math.floor(i / samplesPerBin));
    if (peak > binPeaks[bin]) binPeaks[bin] = peak;

    view.setInt16(writeOffset, Math.round(sampleL * 32767), true);
    view.setInt16(writeOffset + 2, Math.round(sampleR * 32767), true);
    writeOffset += 4;
  }

  const maxPeak = Math.max(...binPeaks, 0.001);
  const waveform = binPeaks.map((p) => Math.max(0.14, Math.min(1, p / maxPeak)));

  return {
    blob: new Blob([buffer], { type: 'audio/wav' }),
    waveform,
    sampleRate,
    bitDepth,
    channels,
    bitrateKbps: Math.round((sampleRate * channels * bitDepth) / 1000),
  };
}

export function createDemoTrackRecord(blueprint: DemoTrackBlueprint, index: number): {
  track: Track;
  blob: Blob;
} {
  const synth = synthesizeDemoWav(blueprint);
  const track: Track = {
    id: blueprint.id,
    title: blueprint.title,
    artist: blueprint.artist,
    album: blueprint.album,
    year: blueprint.year,
    format: 'WAV',
    fileName: `${blueprint.artist} - ${blueprint.title}.wav`,
    fileSize: synth.blob.size,
    duration: blueprint.durationSec,
    sampleRate: synth.sampleRate,
    bitDepth: synth.bitDepth,
    channels: synth.channels,
    bitrateKbps: synth.bitrateKbps,
    coverUrl: blueprint.coverUrl,
    waveform: synth.waveform,
    addedAt: Date.now() - (DEMO_TRACKS.length - index) * 60_000,
    isDemo: true,
    isFavorite: index === 0 || index === 2,
  };
  return { track, blob: synth.blob };
}
