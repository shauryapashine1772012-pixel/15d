import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Pause, Play, Radio } from 'lucide-react';
import {
  BUILT_IN_PRESETS,
  BUILT_IN_TRACKS,
  DEFAULT_EQ,
  DEFAULT_SPATIAL,
  REVERB_SPACES,
  STORAGE_KEYS,
} from './audio/constants';
import { audioEngine } from './audio/engine';
import {
  formatLiveErrorMessage,
  stripFileExtension,
  validateAudioFile,
  type LibraryFilter,
} from './audio/spatialMath';
import type {
  AppView,
  EqBandId,
  EqGains,
  LiveInputSnapshot,
  PlaybackSnapshot,
  RepeatMode,
  SpatialPreset,
  SpatialSettings,
  TrackItem,
} from './types/audio';
import { readStorage, writeStorage } from './utils/storage';
import { CoverArt } from './components/CoverArt';
import { LibraryPanel } from './components/LibraryPanel';
import { PresetsView } from './components/PresetsView';
import { SpatialMotionStrip } from './components/SpatialMotionStrip';
import { SpatialOrbitDisplay } from './components/SpatialOrbitDisplay';
import { SpatialRack, type StudioTab } from './components/SpatialRack';
import { SpectrumBar } from './components/SpectrumBar';
import { TopBar } from './components/TopBar';
import { TransportBar } from './components/TransportBar';

interface Notice {
  tone: 'info' | 'error';
  message: string;
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mobileStudioRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const [activeView, setActiveView] = useState<AppView>('stage');
  const [studioTab, setStudioTab] = useState<StudioTab>('spatial');
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const [tracks, setTracks] = useState<TrackItem[]>(BUILT_IN_TRACKS);
  const [currentTrackId, setCurrentTrackId] = useState<string>(BUILT_IN_TRACKS[0].id);
  const [searchQuery, setSearchQuery] = useState('');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilter>('All');

  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => {
    const saved = readStorage<string[]>(STORAGE_KEYS.favorites, ['track-midnight-monsoon']);
    return new Set(Array.isArray(saved) ? saved : []);
  });

  const [customPresets, setCustomPresets] = useState<SpatialPreset[]>(() => {
    const saved = readStorage<SpatialPreset[]>(STORAGE_KEYS.customPresets, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [spatial, setSpatial] = useState<SpatialSettings>(() => {
    const loaded = {
      ...DEFAULT_SPATIAL,
      ...readStorage<Partial<SpatialSettings>>(STORAGE_KEYS.spatial, {}),
    };
    if (loaded.pattern === 'manual') {
      loaded.pattern = 'jumping';
    }
    if (!REVERB_SPACES.some((s) => s.id === loaded.reverbSpace)) {
      loaded.reverbSpace = 'concert';
    }
    loaded.jumpAmount = Number.isFinite(loaded.jumpAmount)
      ? loaded.jumpAmount
      : DEFAULT_SPATIAL.jumpAmount;
    loaded.jumpRate = Number.isFinite(loaded.jumpRate)
      ? loaded.jumpRate
      : DEFAULT_SPATIAL.jumpRate;
    return loaded;
  });

  const [eq, setEq] = useState<EqGains>(() => ({
    ...DEFAULT_EQ,
    ...readStorage<Partial<EqGains>>(STORAGE_KEYS.eq, {}),
  }));

  const [activePresetId, setActivePresetId] = useState<string | null>(() =>
    readStorage<string | null>(STORAGE_KEYS.activePresetId, BUILT_IN_PRESETS[0].id),
  );

  const [volume, setVolume] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.volume, 0.82),
  );
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('all');
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const [playback, setPlayback] = useState<PlaybackSnapshot>(() => audioEngine.getSnapshot());
  const [live, setLive] = useState<LiveInputSnapshot>(() => audioEngine.getLiveSnapshot());
  const isAudioActive = playback.isPlaying || live.source !== 'off';

  const allPresets = useMemo(() => [...BUILT_IN_PRESETS, ...customPresets], [customPresets]);

  const currentTrack = useMemo(
    () => tracks.find((t) => t.id === currentTrackId) ?? tracks[0],
    [tracks, currentTrackId],
  );

  const is8D = spatial.pattern === 'circle' || spatial.pattern === 'pendulum';
  const spatialModeLabel = is8D ? '8D' : '16D';

  const showNotice = useCallback((message: string, tone: Notice['tone'] = 'info') => {
    setNotice({ message, tone });
    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3600);
  }, []);

  const tracksRef = useRef(tracks);
  const currentIdRef = useRef(currentTrackId);
  const shuffleRef = useRef(shuffle);
  const repeatRef = useRef(repeat);
  tracksRef.current = tracks;
  currentIdRef.current = currentTrackId;
  shuffleRef.current = shuffle;
  repeatRef.current = repeat;

  useEffect(() => {
    audioEngine.updateSpatial(spatial);
    audioEngine.updateEq(eq);
    audioEngine.setVolume(volume);
    audioEngine.loadTrack(currentTrack, false);

    const unsubscribe = audioEngine.subscribe(setPlayback);
    const unsubscribeLive = audioEngine.subscribeLive(setLive);
    audioEngine.setOnEnded(() => {
      const list = tracksRef.current;
      if (list.length === 0) return;
      if (repeatRef.current === 'one') {
        audioEngine.seek(0);
        audioEngine.play();
        return;
      }
      const idx = list.findIndex((t) => t.id === currentIdRef.current);
      if (shuffleRef.current && list.length > 1) {
        let nextIdx = idx;
        while (nextIdx === idx) {
          nextIdx = Math.floor(Math.random() * list.length);
        }
        const next = list[nextIdx];
        setCurrentTrackId(next.id);
        audioEngine.loadTrack(next, true);
        return;
      }
      const nextIdx = idx + 1;
      if (nextIdx >= list.length) {
        if (repeatRef.current === 'all') {
          const next = list[0];
          setCurrentTrackId(next.id);
          audioEngine.loadTrack(next, true);
        }
      } else {
        const next = list[nextIdx];
        setCurrentTrackId(next.id);
        audioEngine.loadTrack(next, true);
      }
    });

    return () => {
      unsubscribe();
      unsubscribeLive();
      audioEngine.setOnEnded(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.favorites, Array.from(favoriteIds));
  }, [favoriteIds]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.customPresets, customPresets);
  }, [customPresets]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.spatial, spatial);
  }, [spatial]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.eq, eq);
  }, [eq]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.activePresetId, activePresetId);
  }, [activePresetId]);

  useEffect(() => {
    writeStorage(STORAGE_KEYS.volume, volume);
  }, [volume]);

  useEffect(() => {
    audioEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditable) return;

      if (e.code === 'Space') {
        e.preventDefault();
        audioEngine.togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        audioEngine.seek(audioEngine.getCurrentTime() + 5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        audioEngine.seek(audioEngine.getCurrentTime() - 5);
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectTrack = useCallback(
    (track: TrackItem) => {
      if (track.id === currentTrackId) {
        audioEngine.togglePlay();
        return;
      }
      setCurrentTrackId(track.id);
      audioEngine.loadTrack(track, true);
    },
    [currentTrackId],
  );

  const handlePrev = useCallback(() => {
    if (audioEngine.getCurrentTime() > 3) {
      audioEngine.seek(0);
      return;
    }
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const prevIdx = (idx - 1 + tracks.length) % tracks.length;
    const prev = tracks[prevIdx];
    setCurrentTrackId(prev.id);
    audioEngine.loadTrack(prev, playback.isPlaying);
  }, [tracks, currentTrackId, playback.isPlaying]);

  const handleNext = useCallback(() => {
    const idx = tracks.findIndex((t) => t.id === currentTrackId);
    const nextIdx =
      shuffle && tracks.length > 1
        ? (idx + 1 + Math.floor(Math.random() * (tracks.length - 1))) % tracks.length
        : (idx + 1) % tracks.length;
    const next = tracks[nextIdx];
    setCurrentTrackId(next.id);
    audioEngine.loadTrack(next, playback.isPlaying);
  }, [tracks, currentTrackId, shuffle, playback.isPlaying]);

  const handleToggleFavorite = useCallback((trackId: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) next.delete(trackId);
      else next.add(trackId);
      return next;
    });
  }, []);

  const handleRemoveTrack = useCallback(
    (trackId: string) => {
      audioEngine.removeUploadedBuffer(trackId);
      setTracks((prev) => {
        const remaining = prev.filter((t) => t.id !== trackId);
        if (trackId === currentTrackId && remaining.length > 0) {
          setCurrentTrackId(remaining[0].id);
          audioEngine.loadTrack(remaining[0], false);
        }
        return remaining;
      });
      setFavoriteIds((prev) => {
        const next = new Set(prev);
        next.delete(trackId);
        return next;
      });
      showNotice('Track removed from your queue.');
    },
    [currentTrackId, showNotice],
  );

  const handleImportFiles = useCallback(
    async (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      const file = fileList[0];
      const check = validateAudioFile(file);
      if (!check.valid) {
        showNotice(check.reason, 'error');
        return;
      }

      const id = `upload-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        const duration = await audioEngine.decodeUploadedFile(id, file);
        const newTrack: TrackItem = {
          id,
          title: stripFileExtension(file.name),
          artist: 'Local Audio',
          album: 'Imported',
          category: 'Uploaded',
          bpm: 120,
          musicalKey: 'Stereo',
          duration,
          motif: 'upload',
          sourceType: 'file',
          fileName: file.name,
        };
        setTracks((prev) => [newTrack, ...prev]);
        setCurrentTrackId(newTrack.id);
        audioEngine.loadTrack(newTrack, true);
        setActiveView('stage');
        showNotice(`Loaded "${newTrack.title}" into Sound Studio.`);
      } catch {
        showNotice('Could not decode this audio file. Try an MP3 or WAV track.', 'error');
      } finally {
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    },
    [showNotice],
  );

  // Zero-React-lag live parameter handlers: audio updates synchronously BEFORE React re-renders
  const handleUpdateSpatial = useCallback((patch: Partial<SpatialSettings>) => {
    audioEngine.updateSpatialLive(patch);
    setActivePresetId(null);
    setSpatial((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateEq = useCallback((band: EqBandId, value: number) => {
    audioEngine.updateEqBandLive(band, value);
    setActivePresetId(null);
    setEq((prev) => ({ ...prev, [band]: value }));
  }, []);

  const handleApplyEqCurve = useCallback((gains: EqGains) => {
    audioEngine.updateEq(gains);
    setActivePresetId(null);
    setEq({ ...gains });
  }, []);

  const handleResetEq = useCallback(() => {
    const flat: EqGains = { sub: 0, bass: 0, mid: 0, presence: 0, air: 0 };
    audioEngine.updateEq(flat);
    setActivePresetId(null);
    setEq(flat);
  }, []);

  const handleResetSpatial = useCallback(() => {
    audioEngine.updateSpatial({ ...DEFAULT_SPATIAL });
    audioEngine.updateEq({ ...DEFAULT_EQ });
    setActivePresetId(BUILT_IN_PRESETS[0].id);
    setSpatial({ ...DEFAULT_SPATIAL });
    setEq({ ...DEFAULT_EQ });
    showNotice('Sound Studio reset to 16D default.');
  }, [showNotice]);

  const handleApplyPreset = useCallback(
    (preset: SpatialPreset) => {
      const nextSpatial: SpatialSettings = {
        ...DEFAULT_SPATIAL,
        ...preset.spatial,
      };
      if (nextSpatial.pattern === 'manual') nextSpatial.pattern = 'jumping';
      if (!REVERB_SPACES.some((s) => s.id === nextSpatial.reverbSpace)) {
        nextSpatial.reverbSpace = 'concert';
      }
      audioEngine.updateSpatial(nextSpatial);
      audioEngine.updateEq(preset.eq);
      setSpatial(nextSpatial);
      setEq({ ...preset.eq });
      setActivePresetId(preset.id);
      showNotice(`Applied "${preset.name}".`);
    },
    [showNotice],
  );

  const handleSavePreset = useCallback(
    (preset: SpatialPreset) => {
      setCustomPresets((prev) => [preset, ...prev]);
      setActivePresetId(preset.id);
      showNotice(`Saved "${preset.name}".`);
    },
    [showNotice],
  );

  const handleDeletePreset = useCallback(
    (presetId: string) => {
      setCustomPresets((prev) => prev.filter((p) => p.id !== presetId));
      if (activePresetId === presetId) setActivePresetId(null);
      showNotice('Custom preset deleted.');
    },
    [activePresetId, showNotice],
  );

  const handleExportWav = useCallback(async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const blob = await audioEngine.export16DWav(currentTrack);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentTrack.title.replace(/\s+/g, '_')}_Aura_16D.wav`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(`Exported "${currentTrack.title}" as 16D WAV.`);
    } catch {
      showNotice('Could not export 16D audio for this track.', 'error');
    } finally {
      setIsExporting(false);
    }
  }, [currentTrack, isExporting, showNotice]);

  const handleStartLiveMic = useCallback(async () => {
    try {
      await audioEngine.startLiveMic();
      showNotice('Live Mic active in 16D — wear headphones.');
    } catch (err) {
      showNotice(formatLiveErrorMessage('mic', err), 'error');
    }
  }, [showNotice]);

  const handleStartLiveTab = useCallback(async () => {
    try {
      await audioEngine.startLiveTab();
      showNotice('Live Tab Audio active in 16D.');
    } catch (err) {
      showNotice(formatLiveErrorMessage('tab', err), 'error');
    }
  }, [showNotice]);

  const handleStopLive = useCallback(() => {
    audioEngine.stopLive();
    showNotice('Live stream stopped.');
  }, [showNotice]);

  const handleLiveInputGainChange = useCallback((gain: number) => {
    audioEngine.setLiveInputGain(gain);
  }, []);

  const handleToggleEchoGuard = useCallback(() => {
    audioEngine.setLiveEchoGuard(!live.echoGuard);
  }, [live.echoGuard]);

  const activeReverbLabel =
    REVERB_SPACES.find((s) => s.id === spatial.reverbSpace)?.label ?? 'Concert Hall';

  return (
    <div
      data-playing={playback.isPlaying ? 'true' : 'false'}
      data-spatial={spatial.enabled ? 'on' : 'off'}
      className="relative h-screen flex flex-col overflow-hidden bg-[#F3F6FD] text-[#0F172A]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setIsDraggingFile(false);
        void handleImportFiles(e.dataTransfer.files);
      }}
    >
      {/* Soft atmospheric studio radial wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(60% 45% at 15% 0%, rgba(219, 234, 254, 0.72) 0%, rgba(243, 246, 253, 0) 70%), radial-gradient(50% 40% at 92% 10%, rgba(224, 231, 255, 0.6) 0%, rgba(243, 246, 253, 0) 70%)',
        }}
      />

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac"
        className="hidden"
        onChange={(e) => void handleImportFiles(e.target.files)}
      />

      {isDraggingFile && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/40 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="border-2 border-dashed border-[#2563EB] rounded-3xl px-10 py-12 text-center bg-white shadow-2xl">
            <p className="font-display text-xl font-semibold text-[#0F172A] mb-1">
              Drop audio file to enter 16D
            </p>
            <p className="text-sm text-[#64748B]">Supports MP3, WAV, M4A, OGG, and FLAC</p>
          </div>
        </div>
      )}

      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onTriggerUpload={() => fileInputRef.current?.click()}
      />

      {notice && (
        <div
          role={notice.tone === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl text-xs font-semibold shadow-lg pointer-events-none ${
            notice.tone === 'error'
              ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#0F172A] text-white'
          }`}
        >
          {notice.message}
        </div>
      )}

      <main className="relative z-10 flex-1 min-h-0 overflow-hidden">
        {activeView === 'stage' && (
          <div className="h-full max-w-[1440px] mx-auto px-4 sm:px-7 py-4 lg:py-5 grid grid-cols-1 lg:grid-cols-[1fr_410px] auto-rows-max lg:auto-rows-fr gap-5 lg:gap-6 overflow-y-auto lg:overflow-hidden aura-scroll">
            {/* Left / Center Stage */}
            <section
              aria-label="Sound Studio stage"
              className="flex flex-col lg:min-h-0 lg:overflow-y-auto aura-scroll lg:pr-1 gap-4"
            >
              {/* Compact Hero Track Card */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-3xl bg-white p-4 sm:p-5 border border-[#E2E8F0]/90 shadow-[0_6px_26px_-14px_rgba(37,99,235,0.14)]">
                <div className="flex items-center gap-4 min-w-0">
                  <CoverArt motif={currentTrack.motif} title={currentTrack.title} size="lg" />
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-[#2563EB]">
                      <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Best with headphones</span>
                    </div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A] truncate leading-tight">
                      {currentTrack.title}
                    </h1>
                    <p className="text-xs text-[#64748B] truncate">
                      {currentTrack.artist} · {currentTrack.bpm} BPM · {activeReverbLabel}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => audioEngine.togglePlay()}
                    className="inline-flex items-center justify-center gap-2 px-5 min-h-[44px] text-sm font-semibold rounded-2xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-sm shadow-[#2563EB]/25 transition-colors whitespace-nowrap"
                  >
                    {playback.isPlaying ? (
                      <Pause className="w-4 h-4 fill-white" aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4 fill-white translate-x-[1px]" aria-hidden="true" />
                    )}
                    {playback.isPlaying ? 'Pause' : `Play ${spatialModeLabel}`}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudioTab('live');
                      setActiveView('stage');
                      if (window.innerWidth < 1024) {
                        window.requestAnimationFrame(() => {
                          mobileStudioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        });
                      }
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 min-h-[44px] text-xs font-semibold rounded-2xl transition-colors whitespace-nowrap ${
                      live.source !== 'off'
                        ? 'bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA]'
                        : 'bg-[#EEF3FE] hover:bg-[#DCE7FD] text-[#2563EB]'
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                    {live.source !== 'off' ? 'Live On' : 'Live'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('library')}
                    className="px-4 min-h-[44px] text-xs font-semibold rounded-2xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#334155] transition-colors whitespace-nowrap"
                  >
                    Queue
                  </button>
                </div>
              </div>

              {/* 360° Spatial Audio Live Read-Only Orbit Card + Motion Readout */}
              <div className="grid grid-cols-1 md:grid-cols-[1.1fr_1fr] gap-4 items-stretch">
                <SpatialOrbitDisplay
                  spatial={spatial}
                  isPlaying={isAudioActive}
                  onToggleEnabled={() => handleUpdateSpatial({ enabled: !spatial.enabled })}
                />
                <div className="flex flex-col gap-3.5 min-h-0">
                  <SpatialMotionStrip
                    spatial={spatial}
                    position={playback.position}
                    isPlaying={isAudioActive}
                  />

                  <div className="flex-1 flex flex-col justify-between rounded-2xl bg-white px-4 py-3.5 border border-[#E2E8F0]/80 shadow-[0_4px_20px_-10px_rgba(15,23,42,0.08)] space-y-2 min-h-[118px]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#475569]">
                        {live.source !== 'off'
                          ? `Live ${live.source === 'mic' ? 'Mic' : 'Tab'} Spectrum`
                          : 'Live Spectrum'}
                      </span>
                      <span className="font-mono tabular-nums text-[#64748B]">
                        {playback.position.azimuthDeg}° · {spatial.speedRpm.toFixed(1)} RPM
                      </span>
                    </div>
                    <div className="flex-1 flex items-end pt-2">
                      <SpectrumBar
                        isPlaying={isAudioActive}
                        spatialEnabled={spatial.enabled}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Inline Sound Studio (no hidden drawer needed for live adjustments) */}
              <div
                ref={mobileStudioRef}
                className="lg:hidden shrink-0 rounded-3xl bg-white border border-[#E2E8F0] shadow-[0_6px_26px_-14px_rgba(37,99,235,0.14)] overflow-hidden scroll-mt-3"
              >
                <SpatialRack
                  spatial={spatial}
                  eq={eq}
                  live={live}
                  isExporting={isExporting}
                  activeTab={studioTab}
                  onTabChange={setStudioTab}
                  onUpdateSpatial={handleUpdateSpatial}
                  onUpdateEq={handleUpdateEq}
                  onApplyEqCurve={handleApplyEqCurve}
                  onResetEq={handleResetEq}
                  onResetSpatial={handleResetSpatial}
                  onExportWav={() => void handleExportWav()}
                  onStartLiveMic={() => void handleStartLiveMic()}
                  onStartLiveTab={() => void handleStartLiveTab()}
                  onStopLive={handleStopLive}
                  onLiveInputGainChange={handleLiveInputGainChange}
                  onToggleEchoGuard={handleToggleEchoGuard}
                />
              </div>

              {/* Sound Profile Quick Row */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Sound Profile</span>
                  <button
                    type="button"
                    onClick={() => setActiveView('presets')}
                    className="text-xs font-medium text-[#2563EB] hover:underline"
                  >
                    All presets
                  </button>
                </div>
                <div className="flex items-center gap-2 overflow-x-auto pb-1 aura-scroll">
                  {BUILT_IN_PRESETS.slice(0, 6).map((preset) => {
                    const active = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleApplyPreset(preset)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                          active
                            ? 'bg-[#EEF3FE] text-[#2563EB] border-[#2563EB]'
                            : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#93C5FD]'
                        }`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Up Next Track Strip */}
              <div className="space-y-2 pb-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#475569]">Up Next</span>
                  <button
                    type="button"
                    onClick={() => setActiveView('library')}
                    className="text-xs font-medium text-[#64748B] hover:text-[#2563EB]"
                  >
                    View all
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                  {tracks.slice(0, 5).map((track) => {
                    const isCurrent = track.id === currentTrack.id;
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => handleSelectTrack(track)}
                        className={`flex items-center gap-2.5 p-2 rounded-2xl border text-left transition-colors min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                          isCurrent
                            ? 'bg-[#EEF3FE] border-[#2563EB]'
                            : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD]'
                        }`}
                      >
                        <CoverArt motif={track.motif} title={track.title} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-semibold truncate ${
                              isCurrent ? 'text-[#2563EB]' : 'text-[#0F172A]'
                            }`}
                          >
                            {track.title}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate">{track.category}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Right Desktop Column: Tabbed Porcelain Sound Studio */}
            <div className="hidden lg:flex flex-col min-h-0 rounded-3xl border border-[#E2E8F0] bg-[#F8FAFF]/95 overflow-hidden shadow-[0_10px_36px_-18px_rgba(37,99,235,0.18)]">
              <SpatialRack
                spatial={spatial}
                eq={eq}
                live={live}
                isExporting={isExporting}
                activeTab={studioTab}
                onTabChange={setStudioTab}
                onUpdateSpatial={handleUpdateSpatial}
                onUpdateEq={handleUpdateEq}
                onApplyEqCurve={handleApplyEqCurve}
                onResetEq={handleResetEq}
                onResetSpatial={handleResetSpatial}
                onExportWav={() => void handleExportWav()}
                onStartLiveMic={() => void handleStartLiveMic()}
                onStartLiveTab={() => void handleStartLiveTab()}
                onStopLive={handleStopLive}
                onLiveInputGainChange={handleLiveInputGainChange}
                onToggleEchoGuard={handleToggleEchoGuard}
              />
            </div>
          </div>
        )}

        {activeView === 'library' && (
          <div className="h-full overflow-y-auto aura-scroll">
            <LibraryPanel
              tracks={tracks}
              currentTrackId={currentTrack.id}
              isPlaying={playback.isPlaying}
              favoriteIds={favoriteIds}
              searchQuery={searchQuery}
              activeFilter={libraryFilter}
              onSearchChange={setSearchQuery}
              onFilterChange={setLibraryFilter}
              onSelectTrack={(track) => {
                handleSelectTrack(track);
                setActiveView('stage');
              }}
              onToggleFavorite={handleToggleFavorite}
              onRemoveTrack={handleRemoveTrack}
              onTriggerUpload={() => fileInputRef.current?.click()}
              variant="page"
            />
          </div>
        )}

        {activeView === 'presets' && (
          <div className="h-full overflow-y-auto aura-scroll">
            <PresetsView
              presets={allPresets}
              activePresetId={activePresetId}
              currentSpatial={spatial}
              currentEq={eq}
              onApplyPreset={handleApplyPreset}
              onSavePreset={handleSavePreset}
              onDeletePreset={handleDeletePreset}
            />
          </div>
        )}
      </main>

      <TransportBar
        track={currentTrack}
        isPlaying={playback.isPlaying}
        currentTime={playback.currentTime}
        duration={playback.duration}
        isFavorite={favoriteIds.has(currentTrack.id)}
        shuffle={shuffle}
        repeat={repeat}
        volume={volume}
        muted={muted}
        spatialEnabled={spatial.enabled}
        spatialModeLabel={spatialModeLabel}
        onTogglePlay={() => audioEngine.togglePlay()}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={(sec) => audioEngine.seek(sec)}
        onToggleFavorite={() => handleToggleFavorite(currentTrack.id)}
        onToggleShuffle={() => setShuffle((prev) => !prev)}
        onCycleRepeat={() =>
          setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'))
        }
        onVolumeChange={(v) => {
          setMuted(false);
          audioEngine.setMuted(false);
          audioEngine.setVolume(v);
          setVolume(v);
        }}
        onToggleMute={() => setMuted((prev) => !prev)}
        onToggleSpatial={() => handleUpdateSpatial({ enabled: !spatial.enabled })}
      />
    </div>
  );
}
