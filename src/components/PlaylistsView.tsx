import { useState } from 'react';
import { Plus, Play, Trash2, X } from 'lucide-react';
import { Playlist, Track, formatDuration } from '../types/audio';
import { Artwork } from './Artwork';

interface PlaylistsViewProps {
  playlists: Playlist[];
  tracks: Track[];
  currentTrackId: string | null;
  onCreatePlaylist: (name: string, description: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onPlayPlaylist: (playlistId: string) => void;
  onSelectTrack: (trackId: string, queueIds: string[]) => void;
  onRemoveTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  onAddTrackToPlaylist: (playlistId: string, trackId: string) => void;
}

export function PlaylistsView({
  playlists,
  tracks,
  currentTrackId,
  onCreatePlaylist,
  onDeletePlaylist,
  onPlayPlaylist,
  onSelectTrack,
  onRemoveTrackFromPlaylist,
  onAddTrackToPlaylist,
}: PlaylistsViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(playlists[0]?.id ?? null);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [addingTrack, setAddingTrack] = useState(false);

  const trackMap = new Map(tracks.map((t) => [t.id, t]));
  const activePlaylist =
    playlists.find((p) => p.id === selectedId) ?? playlists[0] ?? null;
  const activeTracks = activePlaylist
    ? activePlaylist.trackIds.map((id) => trackMap.get(id)).filter((t): t is Track => Boolean(t))
    : [];
  const availableToAdd = activePlaylist
    ? tracks.filter((t) => !activePlaylist.trackIds.includes(t.id))
    : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed, newDesc.trim() || 'Custom collection');
    setNewName('');
    setNewDesc('');
    setCreating(false);
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] overflow-hidden">
      {/* Playlist rail */}
      <aside className="flex h-full min-h-0 flex-col border-b lg:border-b-0 lg:border-r border-white/8 bg-[#090D15]/60 p-6">
        <div className="flex items-center justify-between">
          <h1 className="font-display text-2xl font-semibold text-white">Playlists</h1>
          <button
            onClick={() => setCreating((v) => !v)}
            aria-label="New playlist"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-[#06080E] hover:bg-cyan-300 transition-colors cursor-pointer"
          >
            <Plus size={15} />
            New
          </button>
        </div>

        {creating && (
          <form
            onSubmit={handleSubmit}
            className="mt-4 space-y-2.5 rounded-xl border border-white/10 bg-[#0D131F] p-3.5"
          >
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Playlist name"
              autoFocus
              className="h-10 w-full rounded-lg border border-white/10 bg-[#060910] px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short note (optional)"
              className="h-10 w-full rounded-lg border border-white/10 bg-[#060910] px-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="h-9 rounded-lg px-3 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-cyan-400 px-3.5 text-xs font-semibold text-[#06080E] hover:bg-cyan-300 cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        )}

        <div className="mt-5 flex-1 space-y-1.5 overflow-y-auto tv-scroll">
          {playlists.length === 0 ? (
            <p className="text-sm text-slate-500 py-6">No playlists created yet.</p>
          ) : (
            playlists.map((pl) => {
              const selected = activePlaylist?.id === pl.id;
              const cover = pl.trackIds.map((id) => trackMap.get(id)?.coverUrl).find(Boolean);
              const validCount = pl.trackIds.filter((id) => trackMap.has(id)).length;
              return (
                <button
                  key={pl.id}
                  onClick={() => {
                    setSelectedId(pl.id);
                    setAddingTrack(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'bg-cyan-400/12 border border-cyan-400/30'
                      : 'border border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <Artwork
                    src={cover}
                    alt={pl.name}
                    className="h-12 w-12 shrink-0 rounded-lg border border-white/8"
                    iconSize={18}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-sm font-medium ${selected ? 'text-cyan-200' : 'text-white'}`}>
                      {pl.name}
                    </div>
                    <div className="mt-0.5 font-mono text-xs text-slate-400 tabular-nums">
                      {validCount} {validCount === 1 ? 'track' : 'tracks'}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active playlist detail */}
      <section className="flex h-full min-h-0 flex-col px-6 py-6 lg:px-12 lg:py-8 overflow-y-auto tv-scroll">
        {!activePlaylist ? (
          <div className="flex flex-1 items-center justify-center text-slate-400">
            Select or create a playlist to organize your MP3 and WAV library.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-end justify-between gap-6 pb-7 border-b border-white/8">
              <div className="flex items-center gap-5">
                <Artwork
                  src={activeTracks[0]?.coverUrl}
                  alt={activePlaylist.name}
                  className="h-24 w-24 shrink-0 rounded-xl border border-white/12 shadow-xl"
                  iconSize={32}
                />
                <div>
                  <h2 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white">
                    {activePlaylist.name}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400 max-w-xl">
                    {activePlaylist.description}
                  </p>
                  <div className="mt-2 font-mono text-xs text-slate-500 tabular-nums">
                    {activeTracks.length} {activeTracks.length === 1 ? 'track' : 'tracks'} ·{' '}
                    {formatDuration(activeTracks.reduce((sum, t) => sum + t.duration, 0))} total
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  onClick={() => onPlayPlaylist(activePlaylist.id)}
                  disabled={activeTracks.length === 0}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-white px-5 text-sm font-semibold text-[#06080E] transition-colors hover:bg-cyan-200 disabled:opacity-40 cursor-pointer"
                >
                  <Play size={16} className="fill-[#06080E]" />
                  Play All
                </button>
                <button
                  onClick={() => setAddingTrack((v) => !v)}
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/12 bg-white/[0.04] px-4 text-sm font-medium text-slate-200 hover:bg-white/[0.08] cursor-pointer"
                >
                  <Plus size={16} />
                  Add Tracks
                </button>
                <button
                  onClick={() => onDeletePlaylist(activePlaylist.id)}
                  aria-label="Delete playlist"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 text-slate-400 hover:border-rose-500/40 hover:bg-rose-500/12 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>

            {addingTrack && (
              <div className="mt-5 rounded-xl border border-white/10 bg-[#0C121E] p-4">
                <div className="flex items-center justify-between pb-3">
                  <h3 className="text-sm font-medium text-white">Add from library</h3>
                  <button
                    onClick={() => setAddingTrack(false)}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Done
                  </button>
                </div>
                {availableToAdd.length === 0 ? (
                  <p className="text-xs text-slate-500">All library tracks are already in this playlist.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto tv-scroll">
                    {availableToAdd.map((t) => (
                      <button
                        key={t.id}
                        onClick={() => onAddTrackToPlaylist(activePlaylist.id, t.id)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-white/8 bg-white/[0.025] px-3 py-2 text-left hover:border-cyan-400/40 hover:bg-cyan-400/8 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-sm text-white">{t.title}</div>
                          <div className="truncate text-xs text-slate-400">
                            {t.artist} · {t.format}
                          </div>
                        </div>
                        <Plus size={15} className="shrink-0 text-cyan-300" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 space-y-1">
              {activeTracks.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/12 py-14 text-center text-sm text-slate-400">
                  This playlist is empty. Select Add Tracks above to build your listening queue.
                </div>
              ) : (
                activeTracks.map((track, idx) => {
                  const active = track.id === currentTrackId;
                  return (
                    <div
                      key={track.id}
                      className={`group flex items-center gap-4 rounded-xl px-4 py-3 transition-colors ${
                        active
                          ? 'bg-cyan-400/10 border border-cyan-400/28'
                          : 'border border-transparent hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className="w-6 font-mono text-xs text-slate-500 tabular-nums">
                        {idx + 1}
                      </span>
                      <button
                        onClick={() =>
                          onSelectTrack(
                            track.id,
                            activeTracks.map((t) => t.id)
                          )
                        }
                        className="flex min-w-0 flex-1 items-center gap-3.5 text-left cursor-pointer"
                      >
                        <Artwork
                          src={track.coverUrl}
                          alt={track.title}
                          format={track.format}
                          className="h-11 w-11 shrink-0 rounded-lg border border-white/8"
                          iconSize={16}
                        />
                        <div className="min-w-0">
                          <div className={`truncate text-sm font-medium ${active ? 'text-cyan-200' : 'text-white'}`}>
                            {track.title}
                          </div>
                          <div className="truncate text-xs text-slate-400">
                            {track.artist} · {track.format}
                          </div>
                        </div>
                      </button>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatDuration(track.duration)}
                      </span>
                      <button
                        onClick={() => onRemoveTrackFromPlaylist(activePlaylist.id, track.id)}
                        aria-label={`Remove ${track.title} from playlist`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white/[0.08] hover:text-white cursor-pointer"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
