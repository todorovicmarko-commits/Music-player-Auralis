/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Upload,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppView,
  EQ_FREQUENCIES,
  EQ_PRESETS,
  Playlist,
  RepeatMode,
  Track,
  VisualizerMode,
  formatDuration,
} from './types/audio';
import { parseAudioFile } from './audio/metadata';
import { DEMO_TRACKS, createDemoTrackRecord } from './audio/synthSamples';
import {
  deleteUserTrack,
  loadFavoriteIds,
  loadPlaylists,
  loadPrefs,
  loadUserTracks,
  saveFavoriteIds,
  savePlaylists,
  savePrefs,
  saveUserTrack,
} from './audio/storage';
import { NowPlayingView } from './components/NowPlayingView';
import { LibraryView } from './components/LibraryView';
import { PlaylistsView } from './components/PlaylistsView';
import { EqualizerDrawer } from './components/EqualizerDrawer';
import { CinemaMode } from './components/CinemaMode';
import { Artwork } from './components/Artwork';

const VISUALIZER_CYCLE: VisualizerMode[] = ['radial', 'spectrum', 'wave'];

function isAudioFileSupported(file: File): boolean {
  const name = file.name.toLowerCase();
  return (
    name.endsWith('.mp3') ||
    name.endsWith('.wav') ||
    file.type === 'audio/mpeg' ||
    file.type === 'audio/mp3' ||
    file.type === 'audio/wav' ||
    file.type === 'audio/x-wav' ||
    file.type === 'audio/wave'
  );
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [view, setView] = useState<AppView>('playing');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [playlists, setPlaylists] = useState<Playlist[]>(() => loadPlaylists());

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(initialPrefs.volume);
  const [muted, setMuted] = useState(initialPrefs.muted);
  const [shuffle, setShuffle] = useState(initialPrefs.shuffle);
  const [repeat, setRepeat] = useState<RepeatMode>(initialPrefs.repeat);
  const [visualizer, setVisualizer] = useState<VisualizerMode>(initialPrefs.visualizer);
  const [eqGains, setEqGains] = useState<[number, number, number, number, number]>(
    initialPrefs.eqGains
  );
  const [eqPresetId, setEqPresetId] = useState(initialPrefs.eqPresetId);
  const [playbackRate, setPlaybackRate] = useState(initialPrefs.playbackRate);

  const [eqOpen, setEqOpen] = useState(false);
  const [cinemaOpen, setCinemaOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [sleepEndAt, setSleepEndAt] = useState<number | null>(null);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);

  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const filtersRef = useRef<BiquadFilterNode[]>([]);
  const gainNodeRef = useRef<GainNode | null>(null);
  const objectUrlsRef = useRef<Map<string, string>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Build Web Audio graph lazily on first playback gesture
  const ensureAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);

      const filters = EQ_FREQUENCIES.map((band, idx) => {
        const filter = ctx.createBiquadFilter();
        filter.type =
          idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        filter.frequency.value = band.frequency;
        filter.Q.value = 1.1;
        filter.gain.value = eqGains[idx];
        return filter;
      });

      const analyserNode = ctx.createAnalyser();
      analyserNode.fftSize = 512;
      analyserNode.smoothingTimeConstant = 0.82;

      const gainNode = ctx.createGain();
      gainNode.gain.value = muted ? 0 : volume;

      let node: AudioNode = source;
      for (const f of filters) {
        node.connect(f);
        node = f;
      }
      node.connect(analyserNode);
      analyserNode.connect(gainNode);
      gainNode.connect(ctx.destination);

      audioCtxRef.current = ctx;
      filtersRef.current = filters;
      gainNodeRef.current = gainNode;
      setAnalyser(analyserNode);
    }

    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
  }, [eqGains, muted, volume]);

  // Hydrate demo WAV tracks + persisted IndexedDB user tracks on mount
  useEffect(() => {
    let cancelled = false;
    const urlMap = objectUrlsRef.current;

    (async () => {
      const savedFavs = loadFavoriteIds();
      const demoEntries = DEMO_TRACKS.map((bp, idx) => createDemoTrackRecord(bp, idx));
      const userEntries = await loadUserTracks();
      if (cancelled) return;

      const allTracks: Track[] = [];
      for (const entry of [...userEntries, ...demoEntries]) {
        const objUrl = URL.createObjectURL(entry.blob);
        urlMap.set(entry.track.id, objUrl);
        allTracks.push({
          ...entry.track,
          isFavorite: savedFavs ? savedFavs.has(entry.track.id) : entry.track.isFavorite,
        });
      }

      setTracks(allTracks);
      setQueueIds(allTracks.map((t) => t.id));
      if (allTracks.length > 0) {
        setCurrentTrackId(allTracks[0].id);
        setDuration(allTracks[0].duration);
      }
    })();

    return () => {
      cancelled = true;
      for (const u of urlMap.values()) {
        URL.revokeObjectURL(u);
      }
      urlMap.clear();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Persist user preferences
  useEffect(() => {
    savePrefs({
      volume,
      muted,
      repeat,
      shuffle,
      visualizer,
      eqGains,
      eqPresetId,
      playbackRate,
    });
  }, [volume, muted, repeat, shuffle, visualizer, eqGains, eqPresetId, playbackRate]);

  // Persist playlists
  useEffect(() => {
    savePlaylists(playlists);
  }, [playlists]);

  // Apply volume & mute
  useEffect(() => {
    if (gainNodeRef.current) {
      gainNodeRef.current.gain.value = muted ? 0 : volume;
    } else if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
    }
    if (audioRef.current) {
      audioRef.current.muted = muted;
    }
  }, [volume, muted]);

  // Apply playback rate
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Apply EQ gains
  useEffect(() => {
    filtersRef.current.forEach((f, idx) => {
      f.gain.value = eqGains[idx];
    });
  }, [eqGains]);

  // Sleep timer countdown
  useEffect(() => {
    if (!sleepEndAt) {
      setSleepMinutesLeft(null);
      return;
    }
    const tick = () => {
      const remainingMs = sleepEndAt - Date.now();
      if (remainingMs <= 0) {
        setSleepEndAt(null);
        setSleepMinutesLeft(null);
        audioRef.current?.pause();
        setIsPlaying(false);
        showToast('Sleep timer ended — playback paused');
      } else {
        setSleepMinutesLeft(Math.ceil(remainingMs / 60_000));
      }
    };
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, [sleepEndAt, showToast]);

  const trackMap = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const currentTrack = currentTrackId ? trackMap.get(currentTrackId) ?? null : null;
  const queue = useMemo(
    () => queueIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t)),
    [queueIds, trackMap]
  );

  // Sync audio element source when active track changes
  const prevTrackIdRef = useRef<string | null>(null);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrackId) return;
    if (prevTrackIdRef.current === currentTrackId) return;
    prevTrackIdRef.current = currentTrackId;

    const url = objectUrlsRef.current.get(currentTrackId);
    if (!url) return;

    const wasPlaying = isPlaying;
    audio.src = url;
    audio.playbackRate = playbackRate;
    setCurrentTime(0);
    const t = trackMap.get(currentTrackId);
    setDuration(t?.duration ?? 0);

    if (wasPlaying) {
      ensureAudioGraph();
      void audio.play().catch(() => setIsPlaying(false));
    }
  }, [currentTrackId, isPlaying, playbackRate, trackMap, ensureAudioGraph]);

  const playTrackById = useCallback(
    (id: string, customQueueIds?: string[]) => {
      if (customQueueIds) setQueueIds(customQueueIds);
      const url = objectUrlsRef.current.get(id);
      const audio = audioRef.current;
      if (!url || !audio) return;

      ensureAudioGraph();
      if (currentTrackId === id) {
        if (audio.paused) {
          void audio.play().then(() => setIsPlaying(true)).catch(() => {});
        } else {
          audio.pause();
          setIsPlaying(false);
        }
        return;
      }

      prevTrackIdRef.current = id;
      setCurrentTrackId(id);
      audio.src = url;
      audio.currentTime = 0;
      audio.playbackRate = playbackRate;
      setCurrentTime(0);
      setDuration(trackMap.get(id)?.duration ?? 0);
      void audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    },
    [currentTrackId, playbackRate, trackMap, ensureAudioGraph]
  );

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!currentTrackId && tracks.length > 0) {
      playTrackById(tracks[0].id);
      return;
    }
    if (!currentTrackId) return;

    ensureAudioGraph();
    if (!audio.src) {
      const url = objectUrlsRef.current.get(currentTrackId);
      if (url) audio.src = url;
    }

    if (audio.paused) {
      void audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [currentTrackId, tracks, playTrackById, ensureAudioGraph]);

  const handleNext = useCallback(
    (fromEnded = false) => {
      if (queue.length === 0) return;
      const audio = audioRef.current;
      if (fromEnded && repeat === 'one' && audio) {
        audio.currentTime = 0;
        void audio.play().then(() => setIsPlaying(true)).catch(() => {});
        return;
      }
      const idx = queue.findIndex((t) => t.id === currentTrackId);
      if (shuffle && queue.length > 1) {
        let nextIdx = idx;
        while (nextIdx === idx) nextIdx = Math.floor(Math.random() * queue.length);
        playTrackById(queue[nextIdx].id);
        return;
      }
      const isLast = idx >= queue.length - 1;
      if (isLast && fromEnded && repeat === 'off') {
        setIsPlaying(false);
        return;
      }
      const nextTrack = queue[(idx + 1) % queue.length];
      playTrackById(nextTrack.id);
    },
    [queue, currentTrackId, repeat, shuffle, playTrackById]
  );

  const handlePrev = useCallback(() => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 3) {
      audio.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    if (queue.length === 0) return;
    const idx = queue.findIndex((t) => t.id === currentTrackId);
    const prevIdx = (idx - 1 + queue.length) % queue.length;
    playTrackById(queue[prevIdx].id);
  }, [queue, currentTrackId, playTrackById]);

  const handleSeek = useCallback((timeSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(audio.duration || timeSec, timeSec));
    audio.currentTime = clamped;
    setCurrentTime(clamped);
  }, []);

  const handleToggleFavorite = useCallback((id: string) => {
    setTracks((prev) => {
      const next = prev.map((t) => (t.id === id ? { ...t, isFavorite: !t.isFavorite } : t));
      const favIds = new Set(next.filter((t) => t.isFavorite).map((t) => t.id));
      saveFavoriteIds(favIds);
      return next;
    });
  }, []);

  const handleDeleteTrack = useCallback(
    (id: string) => {
      const target = trackMap.get(id);
      if (!target) return;

      if (currentTrackId === id) {
        const remaining = queue.filter((t) => t.id !== id);
        if (remaining.length > 0) {
          playTrackById(remaining[0].id, remaining.map((t) => t.id));
        } else {
          audioRef.current?.pause();
          setIsPlaying(false);
          setCurrentTrackId(null);
          setCurrentTime(0);
          setDuration(0);
        }
      }

      const url = objectUrlsRef.current.get(id);
      if (url) {
        URL.revokeObjectURL(url);
        objectUrlsRef.current.delete(id);
      }

      setTracks((prev) => prev.filter((t) => t.id !== id));
      setQueueIds((prev) => prev.filter((qid) => qid !== id));
      setPlaylists((prev) =>
        prev.map((pl) => ({ ...pl, trackIds: pl.trackIds.filter((tid) => tid !== id) }))
      );

      if (!target.isDemo) {
        void deleteUserTrack(id);
      }
      showToast(`Removed “${target.title}”`);
    },
    [trackMap, currentTrackId, queue, playTrackById, showToast]
  );

  const importFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const all = Array.from(fileList);
      const valid = all.filter(isAudioFileSupported);
      const skipped = all.length - valid.length;

      if (valid.length === 0) {
        showToast('Please select MP3 or WAV audio files');
        return;
      }

      setImporting(true);
      const added: Track[] = [];
      try {
        for (const file of valid) {
          const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const { meta, waveform, duration: decodedDur } = await parseAudioFile(file);
          const track: Track = {
            id,
            title: meta.title,
            artist: meta.artist,
            album: meta.album,
            year: meta.year,
            format: meta.format,
            fileName: file.name,
            fileSize: file.size,
            duration: decodedDur || meta.duration || 0,
            sampleRate: meta.sampleRate,
            bitDepth: meta.bitDepth,
            channels: meta.channels,
            bitrateKbps: meta.bitrateKbps,
            coverUrl: meta.coverDataUrl,
            waveform,
            addedAt: Date.now(),
            isDemo: false,
            isFavorite: false,
          };
          const url = URL.createObjectURL(file);
          objectUrlsRef.current.set(id, url);
          await saveUserTrack(track, file);
          added.push(track);
        }

        setTracks((prev) => [...added, ...prev]);
        setQueueIds((prev) => [...added.map((t) => t.id), ...prev]);

        if (added.length > 0) {
          playTrackById(added[0].id, [...added.map((t) => t.id), ...queueIds]);
        }

        showToast(
          `Added ${added.length} ${added.length === 1 ? 'track' : 'tracks'}${
            skipped > 0 ? ` (${skipped} non-audio skipped)` : ''
          }`
        );
      } finally {
        setImporting(false);
      }
    },
    [playTrackById, queueIds, showToast]
  );

  // Playlists handlers
  const handleCreatePlaylist = useCallback(
    (name: string, description: string) => {
      const pl: Playlist = {
        id: `pl-${Date.now()}`,
        name,
        description,
        trackIds: [],
        createdAt: Date.now(),
      };
      setPlaylists((prev) => [pl, ...prev]);
      showToast(`Created playlist “${name}”`);
    },
    [showToast]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      showToast('Playlist deleted');
    },
    [showToast]
  );

  const handleAddTrackToPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      setPlaylists((prev) =>
        prev.map((pl) =>
          pl.id === playlistId && !pl.trackIds.includes(trackId)
            ? { ...pl, trackIds: [...pl.trackIds, trackId] }
            : pl
        )
      );
      const plName = playlists.find((p) => p.id === playlistId)?.name ?? 'playlist';
      showToast(`Added to ${plName}`);
    },
    [playlists, showToast]
  );

  const handleRemoveTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, trackIds: pl.trackIds.filter((tid) => tid !== trackId) }
          : pl
      )
    );
  }, []);

  const handlePlayPlaylist = useCallback(
    (playlistId: string) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      const validIds = pl.trackIds.filter((id) => trackMap.has(id));
      if (validIds.length === 0) return;
      playTrackById(validIds[0], validIds);
      setView('playing');
    },
    [playlists, trackMap, playTrackById]
  );

  // EQ handlers
  const handleSelectEqPreset = useCallback((presetId: string) => {
    const preset = EQ_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setEqPresetId(preset.id);
    setEqGains([...preset.gains] as [number, number, number, number, number]);
  }, []);

  const handleChangeEqBand = useCallback((idx: number, gainDb: number) => {
    setEqPresetId('custom');
    setEqGains((prev) => {
      const next = [...prev] as [number, number, number, number, number];
      next[idx] = gainDb;
      return next;
    });
  }, []);

  const handleResetEq = useCallback(() => {
    setEqPresetId('flat');
    setEqGains([0, 0, 0, 0, 0]);
  }, []);

  // Media Session API for Google TV / Bluetooth / hardware media remotes
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork: currentTrack.coverUrl
          ? [{ src: currentTrack.coverUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlay());
      navigator.mediaSession.setActionHandler('pause', () => togglePlay());
      navigator.mediaSession.setActionHandler('previoustrack', () => handlePrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => handleNext(false));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') handleSeek(details.seekTime);
      });
    } catch {
      // ignore unsupported handlers
    }
  }, [currentTrack, togglePlay, handlePrev, handleNext, handleSeek]);

  // Global keyboard & Google TV remote bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (cinemaOpen) setCinemaOpen(false);
        else if (eqOpen) setEqOpen(false);
        return;
      }

      if (e.code === 'Space' && tag !== 'BUTTON') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowRight' && e.shiftKey) {
        handleNext(false);
      } else if (e.key === 'ArrowLeft' && e.shiftKey) {
        handlePrev();
      } else if (e.key === ']') {
        handleSeek(currentTime + 10);
      } else if (e.key === '[') {
        handleSeek(currentTime - 10);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((v) => !v);
      } else if (e.key.toLowerCase() === 'n') {
        handleNext(false);
      } else if (e.key.toLowerCase() === 'p') {
        handlePrev();
      } else if (e.key.toLowerCase() === 'e') {
        setEqOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'f') {
        setCinemaOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'v') {
        setVisualizer((curr) => {
          const i = VISUALIZER_CYCLE.indexOf(curr);
          return VISUALIZER_CYCLE[(i + 1) % VISUALIZER_CYCLE.length];
        });
      } else if (e.key === '1') {
        setView('playing');
      } else if (e.key === '2') {
        setView('library');
      } else if (e.key === '3') {
        setView('playlists');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cinemaOpen, eqOpen, togglePlay, handleNext, handlePrev, handleSeek, currentTime]);

  // Drag & drop window listeners
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current++;
      if (e.dataTransfer?.types.includes('Files')) setIsDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current--;
      if (dragDepthRef.current <= 0) {
        dragDepthRef.current = 0;
        setIsDragging(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void importFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [importFiles]);

  const progressPct =
    duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#06080E] text-[#F4F7FB]">
      {/* Atmospheric acoustic studio backdrop layer */}
      <img
        src="/src/assets/images/cinema_backdrop_1798559939175.jpg"
        alt=""
        aria-hidden="true"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.14]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#06080E]/85 via-[#06080E]/75 to-[#06080E]/96"
      />

      {/* Hidden native audio element wired into Web Audio API */}
      <audio
        ref={audioRef}
        crossOrigin="anonymous"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onEnded={() => handleNext(true)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      {/* Hidden file / folder pickers for MP3 and WAV */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={folderInputRef}
        type="file"
        multiple
        accept=".mp3,.wav,audio/mpeg,audio/wav,audio/x-wav"
        webkitdirectory=""
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void importFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Clean 3-zone Top Bar */}
      <header className="relative z-20 flex h-17 shrink-0 items-center justify-between gap-8 border-b border-white/8 bg-[#06080E]/70 px-6 lg:px-10 backdrop-blur-md">
        <button
          onClick={() => setView('playing')}
          className="font-display text-lg font-semibold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Auralis TV
        </button>

        <nav aria-label="Primary navigation" className="flex items-center gap-6 sm:gap-8">
          {(
            [
              { id: 'playing', label: 'Now Playing' },
              { id: 'library', label: 'Library' },
              { id: 'playlists', label: 'Playlists' },
            ] as Array<{ id: AppView; label: string }>
          ).map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setView(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-cyan-400"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-cyan-400 px-4 text-xs font-semibold text-[#06080E] transition-colors hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload size={14} />
            {importing ? 'Importing…' : 'Import Audio'}
          </button>
        </div>
      </header>

      {/* Main view canvas */}
      <main className="relative z-10 min-h-0 flex-1 overflow-hidden">
        {view === 'playing' && (
          <NowPlayingView
            currentTrack={currentTrack}
            queue={queue}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            muted={muted}
            shuffle={shuffle}
            repeat={repeat}
            visualizer={visualizer}
            analyser={analyser}
            onTogglePlay={togglePlay}
            onPrev={handlePrev}
            onNext={() => handleNext(false)}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleShuffle={() => setShuffle((s) => !s)}
            onCycleRepeat={() =>
              setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
            }
            onToggleFavorite={handleToggleFavorite}
            onSelectVisualizer={setVisualizer}
            onSelectTrack={(id) => playTrackById(id)}
            onOpenEq={() => setEqOpen(true)}
            onEnterCinema={() => setCinemaOpen(true)}
            onTriggerImport={() => fileInputRef.current?.click()}
          />
        )}

        {view === 'library' && (
          <LibraryView
            tracks={tracks}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            playlists={playlists}
            importing={importing}
            onSelectTrack={(id) => {
              playTrackById(
                id,
                tracks.map((t) => t.id)
              );
            }}
            onToggleFavorite={handleToggleFavorite}
            onDeleteTrack={handleDeleteTrack}
            onAddTrackToPlaylist={handleAddTrackToPlaylist}
            onImportFiles={() => fileInputRef.current?.click()}
            onImportFolder={() => folderInputRef.current?.click()}
          />
        )}

        {view === 'playlists' && (
          <PlaylistsView
            playlists={playlists}
            tracks={tracks}
            currentTrackId={currentTrackId}
            onCreatePlaylist={handleCreatePlaylist}
            onDeletePlaylist={handleDeletePlaylist}
            onPlayPlaylist={handlePlayPlaylist}
            onSelectTrack={(id, qIds) => {
              playTrackById(id, qIds);
              setView('playing');
            }}
            onRemoveTrackFromPlaylist={handleRemoveTrackFromPlaylist}
            onAddTrackToPlaylist={handleAddTrackToPlaylist}
          />
        )}
      </main>

      {/* Persistent compact playback dock when away from Now Playing */}
      {view !== 'playing' && currentTrack && (
        <div className="relative z-20 shrink-0 border-t border-white/8 bg-[#080C14]/92 backdrop-blur-lg">
          <div className="h-[2px] w-full bg-white/6">
            <div
              className="h-full bg-cyan-400 transition-[width] duration-150"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="flex h-18 items-center justify-between gap-4 px-6 lg:px-10">
            <button
              onClick={() => setView('playing')}
              className="flex min-w-0 items-center gap-3.5 text-left cursor-pointer"
            >
              <Artwork
                src={currentTrack.coverUrl}
                alt={currentTrack.title}
                format={currentTrack.format}
                className="h-11 w-11 shrink-0 rounded-lg border border-white/10"
                iconSize={16}
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-white">
                  {currentTrack.title}
                </div>
                <div className="truncate text-xs text-slate-400">
                  {currentTrack.artist} · {currentTrack.format}
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline font-mono text-xs text-slate-500 tabular-nums mr-2">
                {formatDuration(currentTime)} / {formatDuration(duration || currentTrack.duration)}
              </span>
              <button
                onClick={handlePrev}
                aria-label="Previous track"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/8 cursor-pointer"
              >
                <SkipBack size={18} />
              </button>
              <button
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#06080E] hover:bg-cyan-200 cursor-pointer"
              >
                {isPlaying ? (
                  <Pause size={18} className="fill-[#06080E]" />
                ) : (
                  <Play size={18} className="fill-[#06080E] ml-0.5" />
                )}
              </button>
              <button
                onClick={() => handleNext(false)}
                aria-label="Next track"
                className="flex h-10 w-10 items-center justify-center rounded-full text-slate-300 hover:bg-white/8 cursor-pointer"
              >
                <SkipForward size={18} />
              </button>
            </div>

            <div className="hidden md:flex items-center gap-2">
              <button
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
              >
                {muted || volume === 0 ? <VolumeX size={17} /> : <Volume2 size={17} />}
              </button>
              <button
                onClick={() => setEqOpen(true)}
                aria-label="Open equalizer"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/8 hover:text-white cursor-pointer"
              >
                <SlidersHorizontal size={17} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#06080E]/88 backdrop-blur-md">
          <div className="flex flex-col items-center rounded-3xl border-2 border-dashed border-cyan-400/70 bg-cyan-400/6 px-14 py-12 text-center">
            <Upload size={42} className="text-cyan-300" />
            <h2 className="mt-4 font-display text-3xl font-semibold text-white">
              Drop MP3 or WAV files
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Your tracks will be decoded and saved locally in your browser library
            </p>
          </div>
        </div>
      )}

      {/* Equalizer drawer */}
      <EqualizerDrawer
        open={eqOpen}
        onClose={() => setEqOpen(false)}
        gains={eqGains}
        activePresetId={eqPresetId}
        onSelectPreset={handleSelectEqPreset}
        onChangeBand={handleChangeEqBand}
        onReset={handleResetEq}
        playbackRate={playbackRate}
        onChangePlaybackRate={setPlaybackRate}
        sleepMinutesLeft={sleepMinutesLeft}
        onSetSleepTimer={(mins) => {
          if (mins === null) {
            setSleepEndAt(null);
            showToast('Sleep timer turned off');
          } else {
            setSleepEndAt(Date.now() + mins * 60_000);
            showToast(`Sleep timer set for ${mins} minutes`);
          }
        }}
      />

      {/* Full-screen Cinema TV Mode */}
      <CinemaMode
        open={cinemaOpen}
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        visualizer={visualizer}
        analyser={analyser}
        onSelectVisualizer={setVisualizer}
        onTogglePlay={togglePlay}
        onPrev={handlePrev}
        onNext={() => handleNext(false)}
        onSeek={handleSeek}
        onClose={() => setCinemaOpen(false)}
      />

      {/* Subtle transient feedback toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-lg border border-white/14 bg-[#111827]/95 px-4 py-2.5 text-sm text-white shadow-2xl backdrop-blur-md"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
