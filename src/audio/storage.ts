import { Playlist, RepeatMode, Track, VisualizerMode } from '../types/audio';

const DB_NAME = 'auralis-tv-library';
const DB_VERSION = 1;
const STORE_TRACKS = 'tracks';
const STORE_BLOBS = 'blobs';

const PREFS_KEY = 'auralis-tv-prefs-v1';
const PLAYLISTS_KEY = 'auralis-tv-playlists-v1';
const FAVORITES_KEY = 'auralis-tv-favorites-v1';

export interface PlayerPrefs {
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  visualizer: VisualizerMode;
  eqGains: [number, number, number, number, number];
  eqPresetId: string;
  playbackRate: number;
}

export const DEFAULT_PREFS: PlayerPrefs = {
  volume: 0.78,
  muted: false,
  repeat: 'all',
  shuffle: false,
  visualizer: 'radial',
  eqGains: [0, 0, 0, 0, 0],
  eqPresetId: 'flat',
  playbackRate: 1,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_TRACKS)) {
        db.createObjectStore(STORE_TRACKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        db.createObjectStore(STORE_BLOBS);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveUserTrack(track: Track, blob: Blob): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_TRACKS).put(track);
      tx.objectStore(STORE_BLOBS).put(blob, track.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Gracefully fall back to in-memory playback if IndexedDB is blocked
  }
}

export async function loadUserTracks(): Promise<Array<{ track: Track; blob: Blob }>> {
  try {
    const db = await openDb();
    const result = await new Promise<Array<{ track: Track; blob: Blob }>>((resolve, reject) => {
      const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readonly');
      const tracksReq = tx.objectStore(STORE_TRACKS).getAll();
      tracksReq.onsuccess = () => {
        const tracks: Track[] = tracksReq.result || [];
        if (tracks.length === 0) {
          resolve([]);
          return;
        }
        const blobStore = tx.objectStore(STORE_BLOBS);
        const items: Array<{ track: Track; blob: Blob }> = [];
        let pending = tracks.length;
        for (const t of tracks) {
          const bReq = blobStore.get(t.id);
          bReq.onsuccess = () => {
            if (bReq.result instanceof Blob) {
              items.push({ track: t, blob: bReq.result });
            }
            pending--;
            if (pending === 0) resolve(items);
          };
          bReq.onerror = () => {
            pending--;
            if (pending === 0) resolve(items);
          };
        }
      };
      tracksReq.onerror = () => reject(tracksReq.error);
    });
    db.close();
    return result;
  } catch {
    return [];
  }
}

export async function deleteUserTrack(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE_TRACKS, STORE_BLOBS], 'readwrite');
      tx.objectStore(STORE_TRACKS).delete(id);
      tx.objectStore(STORE_BLOBS).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      eqGains:
        Array.isArray(parsed.eqGains) && parsed.eqGains.length === 5
          ? (parsed.eqGains as [number, number, number, number, number])
          : DEFAULT_PREFS.eqGains,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: PlayerPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export function loadPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_KEY);
    if (!raw) {
      return [
        {
          id: 'pl-evening-hi-fi',
          name: 'Evening Listening',
          description: 'Atmospheric lossless WAV selections for late-night living room acoustics.',
          trackIds: ['demo-orbital-drift', 'demo-amber-pulse', 'demo-silver-echo'],
          createdAt: Date.now(),
        },
        {
          id: 'pl-studio-focus',
          name: 'Spatial Focus',
          description: 'Minimalist harmonic textures tuned for wide stereo imaging.',
          trackIds: ['demo-glass-horizon', 'demo-orbital-drift'],
          createdAt: Date.now(),
        },
      ];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePlaylists(playlists: Playlist[]): void {
  try {
    localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
  } catch {
    // ignore
  }
}

export function loadFavoriteIds(): Set<string> | null {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return null;
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : null;
  } catch {
    return null;
  }
}

export function saveFavoriteIds(ids: Set<string>): void {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify([...ids]));
  } catch {
    // ignore
  }
}
