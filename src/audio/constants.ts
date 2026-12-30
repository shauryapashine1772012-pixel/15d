import type {
  EqBandMeta,
  EqGains,
  ReverbSpace,
  SpatialPattern,
  SpatialPreset,
  SpatialSettings,
  TrackItem,
} from '../types/audio';

export const EQ_BANDS: EqBandMeta[] = [
  { id: 'sub', label: 'Sub', freqLabel: '60 Hz', frequency: 60, type: 'lowshelf' },
  { id: 'bass', label: 'Bass', freqLabel: '230 Hz', frequency: 230, type: 'peaking' },
  { id: 'mid', label: 'Mid', freqLabel: '910 Hz', frequency: 910, type: 'peaking' },
  { id: 'presence', label: 'Vocal', freqLabel: '3.6 kHz', frequency: 3600, type: 'peaking' },
  { id: 'air', label: 'Air', freqLabel: '12 kHz', frequency: 12000, type: 'highshelf' },
];

export const DEFAULT_EQ: EqGains = {
  sub: 1.5,
  bass: 0.5,
  mid: 0,
  presence: 0.5,
  air: 1.0,
};

export const DEFAULT_SPATIAL: SpatialSettings = {
  enabled: true,
  pattern: 'jumping',
  speedRpm: 19.4, // ~3.1 s lap around, over & under
  radius: 1.05,   // intimate close ear wrap (~94% closeness)
  elevationDepth: 1.8,
  reverbMix: 0.24,
  reverbSpace: 'concert',
  echoMix: 0.08,
  immersion: 0.95,
  bassBoost: 2.0,
  manualX: 0.5,
  manualZ: -0.6,
  manualY: 0.25,
  reverse: false,
  jumpAmount: 0.85,
  jumpRate: 1.8,
};

export const SPATIAL_PATTERNS: Array<{
  id: SpatialPattern;
  label: string;
  hint: string;
}> = [
  { id: 'jumping', label: '16D Loop', hint: 'Around, over & under peanut leap' },
  { id: 'helix', label: 'Helix', hint: '360° orbit with overhead lift' },
  { id: 'circle', label: 'Orbit', hint: 'Smooth horizontal surround circle' },
  { id: 'figure8', label: 'Fig 8', hint: 'Cross-ear infinity sweep' },
  { id: 'pendulum', label: 'Arc', hint: 'Wide left-right stereo swing' },
  { id: 'breathing', label: 'Pulse', hint: 'Close-to-far radial zoom' },
];

export const REVERB_CATEGORIES: Array<{
  id: 'All' | 'Room' | 'Hall' | 'Echo' | 'FX';
  label: string;
}> = [
  { id: 'All', label: 'All (20)' },
  { id: 'Room', label: 'Room' },
  { id: 'Hall', label: 'Hall' },
  { id: 'Echo', label: 'Echo' },
  { id: 'FX', label: 'FX' },
];

export const REVERB_SPACES: Array<{
  id: ReverbSpace;
  label: string;
  category: 'Room' | 'Hall' | 'Echo' | 'FX';
  style: 'room' | 'hall' | 'plate' | 'spring' | 'tunnel' | 'shimmer' | 'gated' | 'reverse';
  durationSec: number;
  decay: number;
  preDelaySec: number;
  damping: number;
  hint: string;
}> = [
  // Room
  { id: 'studio', label: 'Studio Booth', category: 'Room', style: 'room', durationSec: 0.9, decay: 3.6, preDelaySec: 0.008, damping: 0.58, hint: 'Tight vocal room' },
  { id: 'bedroom', label: 'Cozy Bedroom', category: 'Room', style: 'room', durationSec: 1.2, decay: 3.1, preDelaySec: 0.012, damping: 0.65, hint: 'Soft intimate warmth' },
  { id: 'woodroom', label: 'Wood Room', category: 'Room', style: 'room', durationSec: 1.6, decay: 2.8, preDelaySec: 0.016, damping: 0.52, hint: 'Acoustic timber sheen' },
  { id: 'tiledbath', label: 'Tiled Room', category: 'Room', style: 'plate', durationSec: 1.5, decay: 2.4, preDelaySec: 0.01, damping: 0.18, hint: 'Bright lively slap' },
  { id: 'club', label: 'Night Club', category: 'Room', style: 'room', durationSec: 2.1, decay: 2.5, preDelaySec: 0.022, damping: 0.62, hint: 'Punchy dark bass air' },

  // Hall & Sacred
  { id: 'concert', label: 'Concert Hall', category: 'Hall', style: 'hall', durationSec: 2.6, decay: 2.2, preDelaySec: 0.028, damping: 0.42, hint: 'Balanced wide stage' },
  { id: 'opera', label: 'Grand Opera', category: 'Hall', style: 'hall', durationSec: 3.3, decay: 2.0, preDelaySec: 0.036, damping: 0.36, hint: 'Silky balcony bloom' },
  { id: 'cathedral', label: 'Cathedral', category: 'Hall', style: 'hall', durationSec: 4.5, decay: 1.65, preDelaySec: 0.048, damping: 0.28, hint: 'Towering stone tail' },
  { id: 'temple', label: 'Temple Dome', category: 'Hall', style: 'shimmer', durationSec: 5.0, decay: 1.55, preDelaySec: 0.052, damping: 0.34, hint: 'Sacred resonant dome' },
  { id: 'arena', label: 'Stadium Arena', category: 'Hall', style: 'tunnel', durationSec: 4.2, decay: 1.8, preDelaySec: 0.068, damping: 0.48, hint: 'Massive crowd space' },

  // Echo & Cavern
  { id: 'tunnel', label: 'Deep Tunnel', category: 'Echo', style: 'tunnel', durationSec: 3.2, decay: 1.95, preDelaySec: 0.038, damping: 0.64, hint: 'Rolling corridor echo' },
  { id: 'subway', label: 'Subway Vault', category: 'Echo', style: 'tunnel', durationSec: 2.8, decay: 2.1, preDelaySec: 0.03, damping: 0.44, hint: 'Metallic transit bounce' },
  { id: 'cave', label: 'Deep Cave', category: 'Echo', style: 'tunnel', durationSec: 4.8, decay: 1.7, preDelaySec: 0.055, damping: 0.58, hint: 'Subterranean chamber' },
  { id: 'canyon', label: 'Canyon Echo', category: 'Echo', style: 'tunnel', durationSec: 5.8, decay: 1.55, preDelaySec: 0.085, damping: 0.5, hint: 'Wide multi-tap valley' },
  { id: 'openair', label: 'Open Air', category: 'Echo', style: 'room', durationSec: 1.8, decay: 2.9, preDelaySec: 0.02, damping: 0.72, hint: 'Breezy outdoor space' },

  // FX & Creative
  { id: 'plate', label: 'Vintage Plate', category: 'FX', style: 'plate', durationSec: 2.2, decay: 2.2, preDelaySec: 0.014, damping: 0.22, hint: 'Silky studio metal sheen' },
  { id: 'spring', label: 'Retro Spring', category: 'FX', style: 'spring', durationSec: 1.9, decay: 2.35, preDelaySec: 0.008, damping: 0.32, hint: 'Bouncy analog coil verb' },
  { id: 'shimmer', label: 'Shimmer', category: 'FX', style: 'shimmer', durationSec: 6.2, decay: 1.35, preDelaySec: 0.042, damping: 0.2, hint: 'Airy celestial dream tail' },
  { id: 'gated', label: '80s Gated', category: 'FX', style: 'gated', durationSec: 0.75, decay: 1.25, preDelaySec: 0.006, damping: 0.34, hint: 'Hard-cutoff punchy bloom' },
  { id: 'reverse', label: 'Reverse', category: 'FX', style: 'reverse', durationSec: 2.4, decay: 2.1, preDelaySec: 0.012, damping: 0.28, hint: 'Cinematic rising tail' },
];

export const BUILT_IN_PRESETS: SpatialPreset[] = [
  {
    id: 'preset-16d-helix',
    name: '16D Close Loop',
    description: 'Fast 3.1s around, over & under orbit tightly wrapped around the ears.',
    isCustom: false,
    spatial: { ...DEFAULT_SPATIAL },
    eq: { ...DEFAULT_EQ },
  },
  {
    id: 'preset-16d-jump',
    name: '16D Hyper Jump',
    description: 'Crisp high-closeness ear-to-ear vertical leaps with tight hall clarity.',
    isCustom: false,
    spatial: {
      enabled: true,
      pattern: 'jumping',
      speedRpm: 24.0,
      radius: 0.85,
      elevationDepth: 2.1,
      reverbMix: 0.22,
      reverbSpace: 'concert',
      echoMix: 0.06,
      immersion: 1.0,
      bassBoost: 3.0,
      manualX: 0,
      manualZ: -0.7,
      manualY: 0,
      reverse: false,
      jumpAmount: 1.0,
      jumpRate: 2.2,
    },
    eq: { sub: 2.0, bass: 1.0, mid: 0, presence: 0.5, air: 1.0 },
  },
  {
    id: 'preset-8d-classic',
    name: '8D Classic Sweep',
    description: 'Iconic smooth circular panning around the head with deep hall reverb.',
    isCustom: false,
    spatial: {
      enabled: true,
      pattern: 'circle',
      speedRpm: 7.0,
      radius: 2.8,
      elevationDepth: 0.4,
      reverbMix: 0.42,
      reverbSpace: 'concert',
      echoMix: 0.14,
      immersion: 0.95,
      bassBoost: 2.5,
      manualX: 0,
      manualZ: -0.8,
      manualY: 0,
      reverse: false,
      jumpAmount: 0,
      jumpRate: 1.2,
    },
    eq: { sub: 1.5, bass: 1, mid: 0, presence: 2, air: 2.5 },
  },
  {
    id: 'preset-infinity-weave',
    name: 'Infinity Cross-Ear',
    description: 'Binaural figure-eight motion sweeping closely behind both ears.',
    isCustom: false,
    spatial: {
      enabled: true,
      pattern: 'figure8',
      speedRpm: 7.5,
      radius: 2.4,
      elevationDepth: 1.6,
      reverbMix: 0.3,
      reverbSpace: 'plate',
      echoMix: 0.22,
      immersion: 1.0,
      bassBoost: 3,
      manualX: 0,
      manualZ: -0.7,
      manualY: 0,
      reverse: false,
      jumpAmount: 0.25,
      jumpRate: 1.5,
    },
    eq: { sub: 2, bass: 1.5, mid: -0.5, presence: 2, air: 3 },
  },
  {
    id: 'preset-bass-tunnel',
    name: 'Bass Tunnel',
    description: 'Heavy low-end pulse zooming close and far through an echoing chamber.',
    isCustom: false,
    spatial: {
      enabled: true,
      pattern: 'breathing',
      speedRpm: 5.0,
      radius: 3.1,
      elevationDepth: 1.4,
      reverbMix: 0.52,
      reverbSpace: 'canyon',
      echoMix: 0.28,
      immersion: 0.95,
      bassBoost: 7.5,
      manualX: 0,
      manualZ: -0.7,
      manualY: 0,
      reverse: false,
      jumpAmount: 0.45,
      jumpRate: 1.1,
    },
    eq: { sub: 5.5, bass: 4, mid: -1, presence: 0.5, air: 1.5 },
  },
  {
    id: 'preset-cathedral',
    name: 'Cosmic Shimmer',
    description: 'Expansive celestial orbit floating overhead in a shimmering dream tail.',
    isCustom: false,
    spatial: {
      enabled: true,
      pattern: 'helix',
      speedRpm: 3.4,
      radius: 3.6,
      elevationDepth: 2.8,
      reverbMix: 0.64,
      reverbSpace: 'shimmer',
      echoMix: 0.22,
      immersion: 0.9,
      bassBoost: 2,
      manualX: 0,
      manualZ: -0.8,
      manualY: 0.5,
      reverse: false,
      jumpAmount: 0.15,
      jumpRate: 0.8,
    },
    eq: { sub: 1, bass: 0.5, mid: 0.5, presence: 1, air: 3.5 },
  },
  {
    id: 'preset-night-focus',
    name: 'Late Night Arc',
    description: 'Gentle front-stage stereo pendulum with intimate room warmth.',
    isCustom: false,
    spatial: {
      enabled: true,
      pattern: 'pendulum',
      speedRpm: 3.5,
      radius: 2.0,
      elevationDepth: 0.6,
      reverbMix: 0.22,
      reverbSpace: 'woodroom',
      echoMix: 0.1,
      immersion: 0.75,
      bassBoost: 1.5,
      manualX: 0,
      manualZ: -0.8,
      manualY: 0,
      reverse: false,
      jumpAmount: 0,
      jumpRate: 1.0,
    },
    eq: { sub: 1, bass: 1.5, mid: 0.5, presence: 0.5, air: 1 },
  },
];

export const BUILT_IN_TRACKS: TrackItem[] = [
  {
    id: 'track-midnight-monsoon',
    title: 'Midnight Monsoon',
    artist: 'Aura Sessions',
    album: 'Nocturne Chambers',
    category: 'Ambient',
    bpm: 78,
    musicalKey: 'D Minor',
    duration: 48,
    motif: 'monsoon',
    sourceType: 'synth',
  },
  {
    id: 'track-amber-raga',
    title: 'Amber Courtyard',
    artist: 'Devika & Ensemble',
    album: 'Dusk Raag',
    category: 'Raga',
    bpm: 72,
    musicalKey: 'C Yaman',
    duration: 48,
    motif: 'raga',
    sourceType: 'synth',
  },
  {
    id: 'track-orbital-drift',
    title: 'Orbital Drift',
    artist: 'Karan Mehta',
    album: 'Spatial Studies',
    category: 'Electronic',
    bpm: 108,
    musicalKey: 'A Minor',
    duration: 48,
    motif: 'orbital',
    sourceType: 'synth',
  },
  {
    id: 'track-velvet-horizon',
    title: 'Velvet Horizon',
    artist: 'Solis Acoustic',
    album: 'Tidal Glass',
    category: 'Ambient',
    bpm: 64,
    musicalKey: 'F Major',
    duration: 48,
    motif: 'horizon',
    sourceType: 'synth',
  },
  {
    id: 'track-analog-pulse',
    title: 'Analog Pulse',
    artist: 'Signal Foundry',
    album: 'Warm Filament',
    category: 'Electronic',
    bpm: 118,
    musicalKey: 'E Minor',
    duration: 48,
    motif: 'analog',
    sourceType: 'synth',
  },
];

export const WALLPAPERS: Array<{
  id: 'aurora' | 'dusk' | 'ocean' | 'obsidian';
  label: string;
  swatch: string;
}> = [
  { id: 'aurora', label: 'Aurora', swatch: 'linear-gradient(135deg, #0D1F26, #1B4242, #D89448)' },
  { id: 'dusk', label: 'Warm Dusk', swatch: 'linear-gradient(135deg, #1B1316, #4C2A24, #E09145)' },
  { id: 'ocean', label: 'Deep Sea', swatch: 'linear-gradient(135deg, #0B1524, #143659, #4D88A8)' },
  { id: 'obsidian', label: 'Obsidian', swatch: 'linear-gradient(135deg, #0C0C0F, #1F1F26, #3A342C)' },
];

export const STORAGE_KEYS = {
  favorites: 'aura16d_favorites_v1',
  customPresets: 'aura16d_custom_presets_v1',
  spatial: 'aura16d_spatial_v1',
  eq: 'aura16d_eq_v1',
  volume: 'aura16d_volume_v1',
  activePresetId: 'aura16d_active_preset_v1',
  wallpaper: 'aura16d_wallpaper_v1',
  output: 'aura16d_output_v1',
} as const;
