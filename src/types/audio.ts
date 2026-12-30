export type SpatialPattern =
  | 'circle'
  | 'figure8'
  | 'helix'
  | 'pendulum'
  | 'breathing'
  | 'jumping'
  | 'manual';

export type ReverbCategory = 'Room' | 'Hall' | 'Echo' | 'FX';

export type ReverbStyle =
  | 'room'
  | 'hall'
  | 'plate'
  | 'spring'
  | 'tunnel'
  | 'shimmer'
  | 'gated'
  | 'reverse';

export type ReverbSpace =
  | 'studio'
  | 'bedroom'
  | 'woodroom'
  | 'tiledbath'
  | 'club'
  | 'concert'
  | 'opera'
  | 'cathedral'
  | 'temple'
  | 'arena'
  | 'tunnel'
  | 'subway'
  | 'cave'
  | 'canyon'
  | 'openair'
  | 'plate'
  | 'spring'
  | 'shimmer'
  | 'gated'
  | 'reverse';

export type TrackCategory = 'Ambient' | 'Raga' | 'Electronic' | 'Uploaded';

export type CoverMotif = 'monsoon' | 'raga' | 'orbital' | 'horizon' | 'analog' | 'upload';

export type RepeatMode = 'off' | 'all' | 'one';

export type EqBandId = 'sub' | 'bass' | 'mid' | 'presence' | 'air';

export type EqGains = Record<EqBandId, number>;

export interface EqBandMeta {
  id: EqBandId;
  label: string;
  freqLabel: string;
  frequency: number;
  type: BiquadFilterType;
}

export interface SpatialSettings {
  enabled: boolean;
  pattern: SpatialPattern;
  /** Orbit speed in revolutions per minute (0.5 to 24). */
  speedRpm: number;
  /** Orbit radius in meters (0.6 to 5.0). */
  radius: number;
  /** Vertical elevation depth in meters (0 to 3.5). */
  elevationDepth: number;
  /** Wet mix of room reverb (0 to 0.85). */
  reverbMix: number;
  /** Acoustic impulse response environment. */
  reverbSpace: ReverbSpace;
  /** Subtle cross-ear delay shimmer (0 to 0.45). */
  echoMix: number;
  /** Live 16D binaural immersion & ear-to-ear sweep strength (0 to 1). */
  immersion: number;
  /** Dedicated sub-bass boost in dB (0 to 12). */
  bassBoost: number;
  /** Manual normalized X position (-1 to 1) when pattern is 'manual'. */
  manualX: number;
  /** Manual normalized Z position (-1 to 1) when pattern is 'manual'. */
  manualZ: number;
  /** Manual vertical offset (-1 to 1) when pattern is 'manual'. */
  manualY: number;
  /** Reverse orbit direction. */
  reverse: boolean;
  /** Vertical + stereo 16D jumping bounce strength (0 to 1). */
  jumpAmount: number;
  /** Live jumping hops per second (0.5 to 4.0). */
  jumpRate: number;
}

export interface SpatialPosition {
  x: number;
  y: number;
  z: number;
  azimuthDeg: number;
  elevationDeg: number;
  distance: number;
  /** Normalized live jump height pulse (0 = grounded, 1 = peak leap). */
  jumpPulse?: number;
}

export interface TrackItem {
  id: string;
  title: string;
  artist: string;
  album: string;
  category: TrackCategory;
  bpm: number;
  musicalKey: string;
  duration: number;
  motif: CoverMotif;
  sourceType: 'synth' | 'file';
  fileName?: string;
}

export interface SpatialPreset {
  id: string;
  name: string;
  description: string;
  isCustom: boolean;
  spatial: SpatialSettings;
  eq: EqGains;
}

export interface PlaybackSnapshot {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  phaseRad: number;
  position: SpatialPosition;
}

export type AppView = 'stage' | 'library' | 'presets';

export type WallpaperId = 'aurora' | 'dusk' | 'ocean' | 'obsidian';

export type OutputProfileId = 'wired' | 'headphones' | 'bluetooth';

export interface AudioOutputSettings {
  profile: OutputProfileId;
  /** Stereo L/R balance (-1 full left, 0 center, +1 full right) for uneven cable earphones. */
  balance: number;
  /** Ultra-clear 16D tuning: removes low-end mud, reduces reverb smear, lifts vocal clarity. */
  clearMode: boolean;
}

