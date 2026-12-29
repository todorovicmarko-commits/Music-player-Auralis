import { AudioFormat } from '../types/audio';

export interface ParsedAudioMeta {
  title: string;
  artist: string;
  album: string;
  year?: string;
  format: AudioFormat;
  sampleRate?: number;
  bitDepth?: number;
  channels?: number;
  bitrateKbps?: number;
  duration?: number;
  coverDataUrl?: string;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length && offset + i < view.byteLength; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function decodeId3Text(bytes: Uint8Array): string {
  if (bytes.length === 0) return '';
  const encoding = bytes[0];
  const payload = bytes.slice(1);
  try {
    if (encoding === 1 || encoding === 2) {
      const decoder = new TextDecoder(encoding === 1 ? 'utf-16' : 'utf-16be');
      return decoder.decode(payload).replace(/\0/g, '').trim();
    }
    if (encoding === 3) {
      return new TextDecoder('utf-8').decode(payload).replace(/\0/g, '').trim();
    }
    return new TextDecoder('iso-8859-1').decode(payload).replace(/\0/g, '').trim();
  } catch {
    return new TextDecoder('latin1').decode(payload).replace(/\0/g, '').trim();
  }
}

function readSynchsafeInt(view: DataView, offset: number): number {
  return (
    ((view.getUint8(offset) & 0x7f) << 21) |
    ((view.getUint8(offset + 1) & 0x7f) << 14) |
    ((view.getUint8(offset + 2) & 0x7f) << 7) |
    (view.getUint8(offset + 3) & 0x7f)
  );
}

function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

export function parseWavHeader(buffer: ArrayBuffer): Partial<ParsedAudioMeta> {
  if (buffer.byteLength < 44) return {};
  const view = new DataView(buffer);
  const riff = readAscii(view, 0, 4);
  const wave = readAscii(view, 8, 4);
  if (riff !== 'RIFF' || wave !== 'WAVE') return {};

  let offset = 12;
  let sampleRate: number | undefined;
  let bitDepth: number | undefined;
  let channels: number | undefined;
  let byteRate: number | undefined;
  let dataSize: number | undefined;

  while (offset + 8 <= view.byteLength) {
    const chunkId = readAscii(view, offset, 4);
    const chunkSize = view.getUint32(offset + 4, true);
    const chunkDataStart = offset + 8;

    if (chunkId === 'fmt ' && chunkSize >= 16 && chunkDataStart + 16 <= view.byteLength) {
      channels = view.getUint16(chunkDataStart + 2, true);
      sampleRate = view.getUint32(chunkDataStart + 4, true);
      byteRate = view.getUint32(chunkDataStart + 8, true);
      bitDepth = view.getUint16(chunkDataStart + 14, true);
    } else if (chunkId === 'data') {
      dataSize = chunkSize;
      break;
    }

    offset = chunkDataStart + chunkSize + (chunkSize % 2);
  }

  const duration = byteRate && dataSize ? dataSize / byteRate : undefined;
  const bitrateKbps = byteRate ? Math.round((byteRate * 8) / 1000) : undefined;

  return {
    sampleRate,
    bitDepth,
    channels,
    bitrateKbps,
    duration,
  };
}

export function parseId3v2(buffer: ArrayBuffer): Partial<ParsedAudioMeta> {
  if (buffer.byteLength < 10) return {};
  const view = new DataView(buffer);
  if (readAscii(view, 0, 3) !== 'ID3') return {};

  const majorVersion = view.getUint8(3);
  const tagSize = readSynchsafeInt(view, 6);
  const end = Math.min(10 + tagSize, buffer.byteLength);
  let offset = 10;

  const meta: Partial<ParsedAudioMeta> = {};
  const raw = new Uint8Array(buffer);

  while (offset + 10 <= end) {
    const frameId = readAscii(view, offset, 4);
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;

    const frameSize =
      majorVersion === 4
        ? readSynchsafeInt(view, offset + 4)
        : view.getUint32(offset + 4, false);

    if (frameSize <= 0 || offset + 10 + frameSize > buffer.byteLength) break;

    const frameData = raw.subarray(offset + 10, offset + 10 + frameSize);

    if (frameId === 'TIT2') meta.title = decodeId3Text(frameData);
    else if (frameId === 'TPE1') meta.artist = decodeId3Text(frameData);
    else if (frameId === 'TALB') meta.album = decodeId3Text(frameData);
    else if (frameId === 'TYER' || frameId === 'TDRC') {
      meta.year = decodeId3Text(frameData).slice(0, 4);
    } else if (frameId === 'APIC' && !meta.coverDataUrl && frameData.length > 16) {
      let idx = 1; // skip text encoding
      let mimeEnd = idx;
      while (mimeEnd < frameData.length && frameData[mimeEnd] !== 0) mimeEnd++;
      const mime =
        new TextDecoder('iso-8859-1').decode(frameData.subarray(idx, mimeEnd)) || 'image/jpeg';
      idx = mimeEnd + 2; // skip null terminator + picture type byte
      // skip description (null-terminated)
      if (frameData[0] === 1 || frameData[0] === 2) {
        while (idx + 1 < frameData.length && !(frameData[idx] === 0 && frameData[idx + 1] === 0)) {
          idx += 2;
        }
        idx += 2;
      } else {
        while (idx < frameData.length && frameData[idx] !== 0) idx++;
        idx += 1;
      }
      if (idx < frameData.length && frameData.length - idx < 3 * 1024 * 1024) {
        const imgBytes = frameData.subarray(idx);
        meta.coverDataUrl = bytesToDataUrl(imgBytes, mime);
      }
    }

    offset += 10 + frameSize;
  }

  return meta;
}

export function deriveFromFileName(fileName: string): { title: string; artist: string } {
  const base = fileName.replace(/\.(mp3|wav)$/i, '').replace(/[_]+/g, ' ').trim();
  const dashIdx = base.indexOf(' - ');
  if (dashIdx > 0 && dashIdx < base.length - 3) {
    return {
      artist: base.slice(0, dashIdx).trim(),
      title: base.slice(dashIdx + 3).trim(),
    };
  }
  return {
    title: base || 'Untitled Track',
    artist: 'Unknown Artist',
  };
}

export async function parseAudioFile(file: File): Promise<{
  meta: ParsedAudioMeta;
  waveform: number[];
  duration: number;
}> {
  const lower = file.name.toLowerCase();
  const isWav = lower.endsWith('.wav') || file.type === 'audio/wav' || file.type === 'audio/x-wav';
  const format: AudioFormat = isWav ? 'WAV' : 'MP3';

  const buffer = await file.arrayBuffer();
  const fallback = deriveFromFileName(file.name);

  let parsed: Partial<ParsedAudioMeta> = {};
  if (format === 'WAV') {
    parsed = parseWavHeader(buffer);
  } else {
    parsed = parseId3v2(buffer);
  }

  let duration = parsed.duration ?? 0;
  let sampleRate = parsed.sampleRate;
  let channels = parsed.channels;
  let waveform = generateFallbackWaveform(file.name, 96);

  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      const ctx = new AudioCtx();
      try {
        const decoded = await ctx.decodeAudioData(buffer.slice(0));
        duration = decoded.duration || duration;
        sampleRate = sampleRate || decoded.sampleRate;
        channels = channels || decoded.numberOfChannels;
        waveform = computeWaveform(decoded, 96);
      } finally {
        void ctx.close();
      }
    }
  } catch {
    // Keep header metadata & fallback contour if decoding fails in headless environments
  }

  const bitrateKbps =
    parsed.bitrateKbps ||
    (duration > 0 ? Math.round((file.size * 8) / 1000 / duration) : undefined);

  return {
    meta: {
      title: parsed.title || fallback.title,
      artist: parsed.artist || fallback.artist,
      album: parsed.album || (format === 'WAV' ? 'Lossless WAV Library' : 'MP3 Collection'),
      year: parsed.year,
      format,
      sampleRate,
      bitDepth: parsed.bitDepth,
      channels,
      bitrateKbps,
      duration,
      coverDataUrl: parsed.coverDataUrl,
    },
    waveform,
    duration,
  };
}

export function computeWaveform(audioBuffer: AudioBuffer, samples = 96): number[] {
  const channelData = audioBuffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channelData.length / samples));
  const peaks: number[] = [];

  for (let i = 0; i < samples; i++) {
    const start = i * blockSize;
    const end = Math.min(start + blockSize, channelData.length);
    let max = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    for (let j = start; j < end; j += stride) {
      const v = Math.abs(channelData[j]);
      if (v > max) max = v;
    }
    peaks.push(max);
  }

  const globalMax = Math.max(...peaks, 0.001);
  return peaks.map((p) => Math.max(0.08, Math.min(1, p / globalMax)));
}

export function generateFallbackWaveform(seed: string, samples = 96): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    const r = ((h >>> 0) % 1000) / 1000;
    const envelope = 0.35 + 0.65 * Math.sin((i / samples) * Math.PI);
    out.push(Math.max(0.12, Math.min(1, (0.28 + r * 0.72) * envelope)));
  }
  return out;
}
