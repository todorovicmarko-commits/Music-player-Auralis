export type AudioFormat = 'MP3' | 'WAV';

export type VisualizerMode = 'radial' | 'spectrum' | 'wave';

export type RepeatMode = 'off' | 'all' | 'one';

export type AppView = 'playing' | 'library' | 'playlists';

export type LibraryFilter = 'all' | 'WAV' | 'MP3' | 'favorites';

export type LibrarySort = 'recent' | 'title' | 'artist' | 'duration';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string;
  year?: string;
  format: AudioFormat;
  fileName: string;
  fileSize: number;
  duration: number;
  sampleRate?: number;
  bitDepth?: number;
  channels?: number;
  bitrateKbps?: number;
  coverUrl?: string;
  waveform: number[];
  addedAt: number;
  isDemo?: boolean;
  isFavorite: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  trackIds: string[];
  createdAt: number;
}

export interface EqBand {
  frequency: number;
  label: string;
  gain: number;
}

export interface EqPreset {
  id: string;
  name: string;
  gains: [number, number, number, number, number];
}

export const EQ_FREQUENCIES: Array<{ frequency: number; label: string }> = [
  { frequency: 60, label: '60 Hz' },
  { frequency: 230, label: '230 Hz' },
  { frequency: 910, label: '910 Hz' },
  { frequency: 3600, label: '3.6 kHz' },
  { frequency: 14000, label: '14 kHz' },
];

export const EQ_PRESETS: EqPreset[] = [
  { id: 'flat', name: 'Flat Reference', gains: [0, 0, 0, 0, 0] },
  { id: 'cinema', name: 'TV Cinema', gains: [4.5, 2, -0.5, 2.5, 3.5] },
  { id: 'bass', name: 'Deep Bass', gains: [6.5, 4, 0.5, -1, 0] },
  { id: 'studio', name: 'Studio Warm', gains: [2.5, 1.5, 0, 1, -1] },
  { id: 'vocal', name: 'Vocal Clarity', gains: [-2, -0.5, 3.5, 4, 1.5] },
  { id: 'night', name: 'Late Night', gains: [-3, 1.5, 2, 0.5, -3.5] },
];

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatSampleRate(hz?: number): string {
  if (!hz) return '';
  if (hz >= 1000) {
    const khz = hz / 1000;
    return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`;
  }
  return `${hz} Hz`;
}

export function formatTrackSpecs(track: Track): string {
  const parts: string[] = [track.format];
  if (track.sampleRate) parts.push(formatSampleRate(track.sampleRate));
  if (track.bitDepth) parts.push(`${track.bitDepth}-bit`);
  else if (track.bitrateKbps) parts.push(`${track.bitrateKbps} kbps`);
  if (track.channels) {
    parts.push(track.channels === 1 ? 'Mono' : track.channels === 2 ? 'Stereo' : `${track.channels}ch`);
  }
  return parts.join(' · ');
}
