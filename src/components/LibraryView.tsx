import { useMemo, useState } from 'react';
import {
  Search,
  Upload,
  FolderOpen,
  Play,
  Pause,
  Heart,
  Trash2,
  ListPlus,
  X,
} from 'lucide-react';
import {
  LibraryFilter,
  LibrarySort,
  Playlist,
  Track,
  formatDuration,
  formatFileSize,
  formatSampleRate,
} from '../types/audio';
import { Artwork } from './Artwork';

interface LibraryViewProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  playlists: Playlist[];
  importing: boolean;
  onSelectTrack: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteTrack: (id: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
  onImportFiles: () => void;
  onImportFolder: () => void;
}

const FILTER_TABS: Array<{ id: LibraryFilter; label: string }> = [
  { id: 'all', label: 'All Tracks' },
  { id: 'WAV', label: 'WAV' },
  { id: 'MP3', label: 'MP3' },
  { id: 'favorites', label: 'Favorites' },
];

export function LibraryView({
  tracks,
  currentTrackId,
  isPlaying,
  playlists,
  importing,
  onSelectTrack,
  onToggleFavorite,
  onDeleteTrack,
  onAddTrackToPlaylist,
  onImportFiles,
  onImportFolder,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [sort, setSort] = useState<LibrarySort>('recent');
  const [menuTrackId, setMenuTrackId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let wav = 0;
    let mp3 = 0;
    let fav = 0;
    for (const t of tracks) {
      if (t.format === 'WAV') wav++;
      if (t.format === 'MP3') mp3++;
      if (t.isFavorite) fav++;
    }
    return { all: tracks.length, WAV: wav, MP3: mp3, favorites: fav };
  }, [tracks]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = tracks.filter((t) => {
      if (filter === 'WAV' && t.format !== 'WAV') return false;
      if (filter === 'MP3' && t.format !== 'MP3') return false;
      if (filter === 'favorites' && !t.isFavorite) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.fileName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'artist') return a.artist.localeCompare(b.artist);
      if (sort === 'duration') return b.duration - a.duration;
      return b.addedAt - a.addedAt;
    });
  }, [tracks, query, filter, sort]);

  return (
    <div className="flex h-full min-h-0 flex-col px-6 py-6 lg:px-12 lg:py-8">
      {/* Header & Import Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white">
            Music Library
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {counts.all} tracks · {counts.WAV} lossless WAV · {counts.MP3} MP3
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={onImportFolder}
            disabled={importing}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-4 text-sm font-medium text-slate-100 transition-colors hover:border-white/25 hover:bg-white/[0.08] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FolderOpen size={16} />
            Add Folder
          </button>
          <button
            onClick={onImportFiles}
            disabled={importing}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-cyan-400 px-4 text-sm font-semibold text-[#06080E] transition-colors hover:bg-cyan-300 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload size={16} />
            {importing ? 'Decoding…' : 'Add MP3 / WAV'}
          </button>
        </div>
      </div>

      {/* Filter bar + Search + Sort */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/8">
        <div
          role="tablist"
          aria-label="Filter library"
          className="inline-flex items-center gap-1 rounded-lg border border-white/8 bg-white/[0.03] p-1"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`h-9 rounded-md px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-white text-[#06080E]'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {tab.label}
                <span className={`ml-1.5 font-mono text-[11px] tabular-nums ${active ? 'text-slate-700' : 'text-slate-500'}`}>
                  {counts[tab.id]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-1 sm:flex-initial items-center gap-3 min-w-[260px]">
          <div className="relative flex-1 sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks or artists"
              aria-label="Search library"
              className="h-10 w-full rounded-lg border border-white/10 bg-[#0C111B] pl-10 pr-8 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            {query && (
              <button
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as LibrarySort)}
            aria-label="Sort tracks"
            className="h-10 rounded-lg border border-white/10 bg-[#0C111B] px-3 text-xs font-medium text-slate-200 focus:border-cyan-400/60 focus:outline-none cursor-pointer"
          >
            <option value="recent">Recent</option>
            <option value="title">Title</option>
            <option value="artist">Artist</option>
            <option value="duration">Duration</option>
          </select>
        </div>
      </div>

      {/* Track table */}
      <div className="mt-3 flex-1 min-h-0 overflow-y-auto tv-scroll pr-1">
        {filtered.length === 0 ? (
          <div className="flex h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-white/12 bg-white/[0.015] text-center px-6">
            <p className="font-display text-xl text-white">No matching tracks</p>
            <p className="mt-1.5 text-sm text-slate-400">
              {query
                ? 'Try a different search term or reset your filter.'
                : 'Drag and drop MP3 or WAV files anywhere in the window to add them.'}
            </p>
          </div>
        ) : (
          <div className="space-y-1 pb-6">
            <div className="hidden md:grid grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_140px_90px_132px] items-center gap-4 px-4 py-2 text-xs text-slate-500">
              <span>Track</span>
              <span>Album</span>
              <span>Format</span>
              <span className="text-right">Time</span>
              <span className="text-right">Actions</span>
            </div>

            {filtered.map((track) => {
              const active = track.id === currentTrackId;
              const specs = [
                track.format,
                track.sampleRate ? formatSampleRate(track.sampleRate) : '',
                track.bitDepth ? `${track.bitDepth}-bit` : track.bitrateKbps ? `${track.bitrateKbps}k` : '',
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <div
                  key={track.id}
                  className={`group relative grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.2fr)_140px_90px_132px] items-center gap-4 rounded-xl px-4 py-3 transition-colors ${
                    active
                      ? 'bg-cyan-400/10 border border-cyan-400/28'
                      : 'border border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <button
                    onClick={() => onSelectTrack(track.id)}
                    className="flex min-w-0 items-center gap-3.5 text-left cursor-pointer"
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/8 bg-[#111827]">
                      <Artwork
                        src={track.coverUrl}
                        alt={track.title}
                        format={track.format}
                        className="h-full w-full"
                        iconSize={18}
                      />
                      <div
                        className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
                          active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {active && isPlaying ? (
                          <Pause size={16} className="fill-cyan-300 text-cyan-300" />
                        ) : (
                          <Play size={16} className="fill-white text-white ml-0.5" />
                        )}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className={`truncate text-sm font-medium ${active ? 'text-cyan-200' : 'text-white'}`}>
                        {track.title}
                      </div>
                      <div className="mt-0.5 truncate text-xs text-slate-400">
                        {track.artist}
                        {track.isDemo && (
                          <>
                            <span aria-hidden="true" className="mx-1.5 text-slate-600">·</span>
                            <span className="text-slate-500">Sample</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="hidden md:block truncate text-sm text-slate-400">
                    {track.album}
                  </div>

                  <div className="hidden md:block">
                    <div className="font-mono text-xs text-slate-300 tabular-nums">{specs}</div>
                    <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatFileSize(track.fileSize)}
                    </div>
                  </div>

                  <div className="hidden md:block text-right font-mono text-xs text-slate-400 tabular-nums">
                    {formatDuration(track.duration)}
                  </div>

                  <div className="flex items-center justify-end gap-1">
                    <button
                      onClick={() => onToggleFavorite(track.id)}
                      aria-label={track.isFavorite ? 'Remove favorite' : 'Favorite'}
                      className={`flex h-9 w-9 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                        track.isFavorite
                          ? 'text-cyan-300 hover:bg-cyan-400/12'
                          : 'text-slate-400 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <Heart size={16} className={track.isFavorite ? 'fill-cyan-300' : ''} />
                    </button>

                    <div className="relative">
                      <button
                        onClick={() => setMenuTrackId(menuTrackId === track.id ? null : track.id)}
                        aria-label="Add to playlist"
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-white cursor-pointer"
                      >
                        <ListPlus size={16} />
                      </button>

                      {menuTrackId === track.id && (
                        <div className="absolute right-0 top-10 z-30 w-52 rounded-xl border border-white/12 bg-[#101622] p-1.5 shadow-2xl">
                          <div className="px-2.5 py-1.5 text-[11px] font-medium text-slate-400">
                            Add to playlist
                          </div>
                          {playlists.length === 0 ? (
                            <div className="px-2.5 py-2 text-xs text-slate-500">
                              Create a playlist first
                            </div>
                          ) : (
                            playlists.map((pl) => {
                              const already = pl.trackIds.includes(track.id);
                              return (
                                <button
                                  key={pl.id}
                                  disabled={already}
                                  onClick={() => {
                                    onAddTrackToPlaylist(pl.id, track.id);
                                    setMenuTrackId(null);
                                  }}
                                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs text-slate-200 hover:bg-white/[0.08] disabled:opacity-45 cursor-pointer"
                                >
                                  <span className="truncate">{pl.name}</span>
                                  {already && <span className="text-[11px] text-cyan-300">Added</span>}
                                </button>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>

                    <button
                      onClick={() => onDeleteTrack(track.id)}
                      aria-label={`Remove ${track.title}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-500/12 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
