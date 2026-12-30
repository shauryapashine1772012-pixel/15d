import type { AudioOutputSettings, OutputProfileId } from '../types/audio';

export interface OutputProfileSpec {
  id: OutputProfileId;
  label: string;
  shortLabel: string;
  description: string;
  /** Presence lift around 3.2 kHz for crisp vocal & instrument clarity (dB). */
  presenceDb: number;
  /** High-shelf air lift around 11 kHz (dB). */
  airDb: number;
  /** High-pass mud cleaner cutoff in Hz. */
  highpassHz: number;
  /** Multiplier applied to wet reverb so wired earphones stay ultra-clean. */
  reverbScale: number;
  /** Scale for rear pinna dulling (lower = brighter & clearer behind head). */
  pinnaScale: number;
  /** Audio-rate panner lookahead ramp window in seconds. */
  lookaheadSec: number;
  /** Recommended HRTF reference distance in meters. */
  refDistance: number;
}

export const OUTPUT_PROFILES: OutputProfileSpec[] = [
  {
    id: 'wired',
    label: 'Wired Cable Earphones',
    shortLabel: 'Wired',
    description: 'Zero-lag direct path, crisp vocal clarity & tight close-ear 16D',
    presenceDb: 1.8,
    airDb: 1.2,
    highpassHz: 34,
    reverbScale: 0.72,
    pinnaScale: 0.52,
    lookaheadSec: 0.01,
    refDistance: 1.05,
  },
  {
    id: 'headphones',
    label: 'Over-Ear Headphones',
    shortLabel: 'Over-Ear',
    description: 'Wide open 360° soundstage, balanced warmth & smooth depth',
    presenceDb: 0.6,
    airDb: 0.8,
    highpassHz: 26,
    reverbScale: 0.96,
    pinnaScale: 0.64,
    lookaheadSec: 0.014,
    refDistance: 1.25,
  },
  {
    id: 'bluetooth',
    label: 'Bluetooth / Wireless',
    shortLabel: 'Wireless',
    description: 'Phase-safe clarity & reduced mud for wireless audio codecs',
    presenceDb: 2.0,
    airDb: 1.4,
    highpassHz: 38,
    reverbScale: 0.66,
    pinnaScale: 0.48,
    lookaheadSec: 0.016,
    refDistance: 1.15,
  },
];

export const DEFAULT_OUTPUT: AudioOutputSettings = {
  profile: 'wired',
  balance: 0,
  clearMode: true,
};

export function getOutputProfileSpec(id: OutputProfileId): OutputProfileSpec {
  return OUTPUT_PROFILES.find((p) => p.id === id) ?? OUTPUT_PROFILES[0];
}

export function formatBalanceLabel(balance: number): string {
  if (!Number.isFinite(balance) || Math.abs(balance) < 0.03) return 'Center';
  const pct = Math.min(100, Math.round(Math.abs(balance) * 100));
  return balance < 0 ? `L ${pct}%` : `R ${pct}%`;
}

export function clampBalance(balance: number): number {
  if (!Number.isFinite(balance)) return 0;
  return Math.max(-1, Math.min(1, Number(balance.toFixed(2))));
}
