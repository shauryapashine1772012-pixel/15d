import {
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatTime } from '../audio/spatialMath';
import type { RepeatMode, TrackItem } from '../types/audio';
import { CoverArt } from './CoverArt';

interface TransportBarProps {
  track: TrackItem;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  isFavorite: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  volume: number;
  muted: boolean;
  spatialEnabled: boolean;
  spatialModeLabel: string;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (seconds: number) => void;
  onToggleFavorite: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onVolumeChange: (v: number) => void;
  onToggleMute: () => void;
  onToggleSpatial: () => void;
}

export function TransportBar({
  track,
  isPlaying,
  currentTime,
  duration,
  isFavorite,
  shuffle,
  repeat,
  volume,
  muted,
  spatialEnabled,
  spatialModeLabel,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onToggleFavorite,
  onToggleShuffle,
  onCycleRepeat,
  onVolumeChange,
  onToggleMute,
  onToggleSpatial,
}: TransportBarProps) {
  const safeDuration = Math.max(1, duration);
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  return (
    <footer
      aria-label="Audio transport controls"
      className="relative z-20 shrink-0 border-t border-[#E2E8F0] bg-white/95 backdrop-blur-xl px-4 sm:px-6 py-2 sm:py-2.5 shadow-[0_-4px_20px_-10px_rgba(15,23,42,0.08)]"
    >
      <div className="max-w-[1440px] mx-auto grid grid-cols-[1fr_auto] md:grid-cols-[260px_1fr_240px] items-center gap-3 md:gap-6">
        {/* Left: Active track summary (always visible on mobile & desktop) */}
        <div className="flex items-center gap-3 min-w-0">
          <CoverArt motif={track.motif} title={track.title} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#0F172A] truncate leading-tight">
              {track.title}
            </p>
            <p className="text-xs text-[#64748B] truncate leading-tight mt-0.5">
              {track.artist}
              <span aria-hidden="true"> · </span>
              {spatialEnabled ? spatialModeLabel : 'Stereo'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'Remove current track from favorites' : 'Add current track to favorites'}
            aria-pressed={isFavorite}
            className={`hidden sm:flex w-9 h-9 items-center justify-center rounded-xl shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              isFavorite ? 'text-[#2563EB] bg-[#EEF3FE]' : 'text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#2563EB]' : ''}`} aria-hidden="true" />
          </button>
        </div>

        {/* Mobile compact play + next */}
        <div className="flex md:hidden items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pause' : 'Play'}
            className="w-11 h-11 flex items-center justify-center rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-md shadow-[#2563EB]/25 active:scale-95 transition-transform"
          >
            {isPlaying ? (
              <Pause className="w-5 h-5 fill-white" aria-hidden="true" />
            ) : (
              <Play className="w-5 h-5 fill-white translate-x-[1px]" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Next track"
            className="w-10 h-10 flex items-center justify-center rounded-full text-[#334155] hover:bg-[#F1F5F9] transition-colors"
          >
            <SkipForward className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Desktop Center: Full transport & live scrubber */}
        <div className="hidden md:flex flex-col items-center gap-1 w-full">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                shuffle ? 'text-[#2563EB] bg-[#EEF3FE]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="w-9 h-9 flex items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-md shadow-[#2563EB]/25 transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-white" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 fill-white translate-x-[1px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="w-9 h-9 flex items-center justify-center rounded-lg text-[#0F172A] hover:bg-[#F1F5F9] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onCycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                repeat !== 'off' ? 'text-[#2563EB] bg-[#EEF3FE]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {repeat === 'one' ? (
                <Repeat1 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Repeat className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="w-full max-w-xl flex items-center gap-2.5">
            <span className="font-mono text-[11px] tabular-nums text-[#64748B] w-9 text-right">
              {formatTime(currentTime)}
            </span>
            <div className="relative flex-1 flex items-center">
              <div className="absolute inset-x-0 h-1 bg-[#E2E8F0] rounded-full pointer-events-none overflow-hidden">
                <div className="h-full bg-[#2563EB]" style={{ width: `${progressPct}%` }} />
              </div>
              <label htmlFor="transport-seek" className="sr-only">
                Seek playback position
              </label>
              <input
                id="transport-seek"
                type="range"
                min={0}
                max={safeDuration}
                step={0.1}
                value={Math.min(currentTime, safeDuration)}
                onChange={(e) => onSeek(parseFloat(e.target.value))}
                className="relative z-10 w-full aura-slider"
              />
            </div>
            <span className="font-mono text-[11px] tabular-nums text-[#64748B] w-9">
              {formatTime(safeDuration)}
            </span>
          </div>
        </div>

        {/* Desktop Right: Quick Spatial toggle & Volume */}
        <div className="hidden md:flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onToggleSpatial}
            aria-pressed={spatialEnabled}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              spatialEnabled
                ? 'border-[#2563EB]/40 text-[#2563EB] bg-[#EEF3FE]'
                : 'border-[#CBD5E1] text-[#64748B] bg-white hover:text-[#0F172A]'
            }`}
          >
            {spatialEnabled ? spatialModeLabel : 'Stereo'}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <label htmlFor="transport-volume" className="sr-only">
            Master volume
          </label>
          <div className="relative w-24 flex items-center">
            <div className="absolute inset-x-0 h-1 bg-[#E2E8F0] rounded-full pointer-events-none overflow-hidden">
              <div
                className="h-full bg-[#2563EB]"
                style={{ width: `${(muted ? 0 : volume) * 100}%` }}
              />
            </div>
            <input
              id="transport-volume"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={muted ? 0 : volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="relative z-10 w-full aura-slider"
            />
          </div>
        </div>
      </div>
    </footer>
  );
}
