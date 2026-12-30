import { Heart, Play, Pause, Search, Trash2, Upload, X } from 'lucide-react';
import { formatTime, filterTracks, type LibraryFilter } from '../audio/spatialMath';
import type { TrackItem } from '../types/audio';
import { CoverArt } from './CoverArt';

interface LibraryPanelProps {
  tracks: TrackItem[];
  currentTrackId: string;
  isPlaying: boolean;
  favoriteIds: Set<string>;
  searchQuery: string;
  activeFilter: LibraryFilter;
  onSearchChange: (q: string) => void;
  onFilterChange: (f: LibraryFilter) => void;
  onSelectTrack: (track: TrackItem) => void;
  onToggleFavorite: (trackId: string) => void;
  onRemoveTrack: (trackId: string) => void;
  onTriggerUpload: () => void;
  variant?: 'sidebar' | 'page';
}

const FILTERS: LibraryFilter[] = ['All', 'Favorites', 'Ambient', 'Raga', 'Electronic', 'Uploaded'];

export function LibraryPanel({
  tracks,
  currentTrackId,
  isPlaying,
  favoriteIds,
  searchQuery,
  activeFilter,
  onSearchChange,
  onFilterChange,
  onSelectTrack,
  onToggleFavorite,
  onRemoveTrack,
  onTriggerUpload,
  variant = 'sidebar',
}: LibraryPanelProps) {
  const filtered = filterTracks(tracks, searchQuery, activeFilter, favoriteIds);
  const isPage = variant === 'page';

  return (
    <section
      aria-label="Audio library"
      className={`flex flex-col min-h-0 ${isPage ? 'max-w-4xl mx-auto w-full py-6 px-4 sm:px-6' : 'h-full p-4'}`}
    >
      <div className="flex items-baseline justify-between gap-4 mb-4">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F172A]">
          {isPage ? 'Library' : 'Queue'}
        </h2>
        <span className="font-mono text-xs tabular-nums text-[#64748B]">
          {filtered.length} {filtered.length === 1 ? 'track' : 'tracks'}
        </span>
      </div>

      {/* Live Search */}
      <div className="relative mb-3">
        <Search
          className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <label htmlFor={`library-search-${variant}`} className="sr-only">
          Search tracks
        </label>
        <input
          id={`library-search-${variant}`}
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search library..."
          className="w-full h-11 pl-10 pr-10 text-sm bg-white text-[#0F172A] placeholder:text-[#94A3B8] border border-[#E2E8F0] rounded-2xl focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#64748B] hover:text-[#0F172A]"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter library"
        className="flex items-center gap-1.5 mb-4 overflow-x-auto pb-1 aura-scroll"
      >
        {FILTERS.map((f) => {
          const active = activeFilter === f;
          return (
            <button
              key={f}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onFilterChange(f)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                active
                  ? 'bg-[#2563EB] text-white shadow-sm shadow-[#2563EB]/20'
                  : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#93C5FD]'
              }`}
            >
              {f}
            </button>
          );
        })}
      </div>

      {/* Track List Card */}
      <div className="flex-1 overflow-y-auto min-h-0 aura-scroll rounded-3xl bg-white border border-[#E2E8F0] p-2 sm:p-3">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-12 px-4">
            <p className="text-sm font-semibold text-[#0F172A] mb-1">
              {activeFilter === 'Uploaded'
                ? 'No local audio uploaded yet'
                : activeFilter === 'Favorites'
                  ? 'No favorite tracks saved'
                  : 'No matching tracks'}
            </p>
            <p className="text-xs text-[#64748B] max-w-[28ch] mb-4">
              {activeFilter === 'Uploaded'
                ? 'Import any MP3, WAV, M4A, or FLAC song to experience it in 16D.'
                : 'Try clearing your filters or importing a local audio file.'}
            </p>
            {activeFilter === 'Uploaded' ? (
              <button
                type="button"
                onClick={onTriggerUpload}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Upload Audio File
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onSearchChange('');
                  onFilterChange('All');
                }}
                className="px-4 py-2.5 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] rounded-xl transition-colors whitespace-nowrap"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#F1F5F9]">
            {filtered.map((track) => {
              const isCurrent = track.id === currentTrackId;
              const isFav = favoriteIds.has(track.id);
              return (
                <li
                  key={track.id}
                  className={`group flex items-center gap-2 py-2.5 px-2.5 rounded-2xl transition-colors ${
                    isCurrent ? 'bg-[#EEF3FE]' : 'hover:bg-[#F8FAFC]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track)}
                    aria-label={`${isCurrent && isPlaying ? 'Pause' : 'Play'} ${track.title} by ${track.artist}`}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-xl"
                  >
                    <div className="relative shrink-0">
                      <CoverArt motif={track.motif} title={track.title} size="sm" />
                      <span
                        aria-hidden="true"
                        className={`absolute inset-0 rounded-xl flex items-center justify-center bg-[#0F172A]/45 transition-opacity ${
                          isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {isCurrent && isPlaying ? (
                          <Pause className="w-4 h-4 text-white fill-white" />
                        ) : (
                          <Play className="w-4 h-4 text-white fill-white translate-x-[1px]" />
                        )}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isCurrent ? 'text-[#2563EB]' : 'text-[#0F172A]'
                        }`}
                      >
                        {track.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-[#64748B] truncate">
                        <span className="truncate">{track.artist}</span>
                        <span aria-hidden="true">·</span>
                        <span className="shrink-0">{track.category}</span>
                      </div>
                    </div>

                    {isPage && (
                      <span className="font-mono text-xs tabular-nums text-[#64748B] shrink-0">
                        {formatTime(track.duration)}
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(track.id)}
                      aria-label={isFav ? `Remove ${track.title} from favorites` : `Save ${track.title} to favorites`}
                      aria-pressed={isFav}
                      className={`w-9 h-9 flex items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                        isFav ? 'text-[#2563EB]' : 'text-[#94A3B8] hover:text-[#0F172A]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-[#2563EB]' : ''}`} aria-hidden="true" />
                    </button>

                    {track.sourceType === 'file' && (
                      <button
                        type="button"
                        onClick={() => onRemoveTrack(track.id)}
                        aria-label={`Remove ${track.title}`}
                        className="w-9 h-9 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#DC2626] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Upload CTA */}
      <div className="pt-4">
        <button
          type="button"
          onClick={onTriggerUpload}
          className="w-full min-h-[46px] flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-[#2563EB] bg-[#EEF3FE] hover:bg-[#DCE7FD] rounded-2xl transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Upload className="w-4 h-4" aria-hidden="true" />
          Convert Local Song to 16D
        </button>
      </div>
    </section>
  );
}
