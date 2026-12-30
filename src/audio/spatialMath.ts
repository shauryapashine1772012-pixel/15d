import type {
  ReverbStyle,
  SpatialPattern,
  SpatialPosition,
  SpatialPreset,
  SpatialSettings,
  EqGains,
  TrackCategory,
  TrackItem,
} from '../types/audio';

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export interface ComputePositionOptions {
  pattern: SpatialPattern;
  radius: number;
  elevationDepth: number;
  manualX?: number;
  manualY?: number;
  manualZ?: number;
  /** Optional bounce intensity (0 to 1) layered across any 16D pattern. */
  jumpAmount?: number;
  /** Optional continuous jump cycle phase in radians. */
  jumpPhaseRad?: number;
}

/**
 * Computes a snappy parabolic bounce pulse in [0, 1] simulating vertical 16D jumping.
 */
export function computeJumpPulse(jumpPhaseRad: number): number {
  if (!Number.isFinite(jumpPhaseRad)) return 0;
  const raw = Math.abs(Math.sin(jumpPhaseRad));
  return Number(Math.pow(raw, 0.72).toFixed(4));
}

export function computeLapSeconds(speedRpm: number): number {
  const safeRpm = clamp(speedRpm, 0.5, 40);
  return Number((60 / safeRpm).toFixed(1));
}

export function computeClosenessPct(radius: number): number {
  // 0.8m = 100% close around ears, 4.5m = 10% distant room
  const t = clamp((4.5 - radius) / (4.5 - 0.8), 0, 1);
  return Math.round(10 + t * 90);
}

/**
 * Computes 3D sound source coordinates in meters around the listener origin (0,0,0).
 * Web Audio PannerNode convention:
 *   +X = right ear, -X = left ear
 *   +Y = overhead,  -Y = beneath listener
 *   -Z = in front,  +Z = behind
 */
export function computeSpatialPosition(
  phaseRad: number,
  options: ComputePositionOptions,
): SpatialPosition {
  const r = clamp(options.radius, 0.5, 6);
  const elev = clamp(options.elevationDepth, 0, 4);
  const jumpAmt = clamp(options.jumpAmount ?? 0, 0, 1);
  const jumpPhase = options.jumpPhaseRad ?? phaseRad * 2.0;
  const jumpPulse = jumpAmt > 0 || options.pattern === 'jumping'
    ? computeJumpPulse(jumpPhase)
    : 0;

  let x = 0;
  let y = 0;
  let z = -r;

  switch (options.pattern) {
    case 'circle': {
      x = Math.sin(phaseRad) * r;
      z = -Math.cos(phaseRad) * r;
      y = Math.sin(phaseRad * 2) * (elev * 0.25);
      break;
    }
    case 'figure8': {
      x = Math.sin(phaseRad) * r;
      z = -Math.sin(phaseRad * 2) * (r * 0.85);
      y = Math.cos(phaseRad) * (elev * 0.5);
      break;
    }
    case 'helix': {
      x = Math.sin(phaseRad) * r;
      z = -Math.cos(phaseRad) * r;
      y = Math.sin(phaseRad * 0.5) * elev;
      break;
    }
    case 'pendulum': {
      const swing = Math.sin(phaseRad);
      x = swing * r * 1.05;
      z = -(Math.cos(swing * (Math.PI / 2)) * r * 0.9);
      y = Math.sin(phaseRad * 2) * (elev * 0.2);
      break;
    }
    case 'breathing': {
      const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.cos(phaseRad * 2));
      x = Math.sin(phaseRad) * r * pulse;
      z = -Math.cos(phaseRad) * r * pulse;
      y = Math.sin(phaseRad * 3) * (elev * 0.45);
      break;
    }
    case 'jumping': {
      // Signature 16D "around, over and under" smooth multi-lobe peanut/clover orbit.
      // Pinches tightly near the ears on the sides while swinging wide front & back,
      // eliminating harsh stepped discontinuities and metallic clicks.
      const lobe = 0.72 + 0.34 * Math.cos(phaseRad * 2);
      const effectiveJump = Math.max(0.45, jumpAmt);
      x = Math.sin(phaseRad) * r * (0.86 + 0.24 * Math.cos(phaseRad * 2));
      z = -Math.cos(phaseRad) * r * lobe * 1.1;
      // Smooth continuous over-and-under elevation leap twice per lap
      y = Math.sin(phaseRad * 2) * Math.max(elev, 1.35) * effectiveJump;
      break;
    }
    case 'manual': {
      const mx = clamp(options.manualX ?? 0, -1, 1);
      const mz = clamp(options.manualZ ?? -0.6, -1, 1);
      const my = clamp(options.manualY ?? 0, -1, 1);
      x = mx * r;
      z = mz * r;
      y = my * Math.max(elev, 1);
      break;
    }
  }

  // Layer optional gentle vertical bounce onto other automated patterns without clipping
  if (options.pattern !== 'jumping' && options.pattern !== 'manual' && jumpAmt > 0) {
    const hopOffset = (jumpPulse * 1.1 - 0.35) * Math.max(0.7, elev * 0.65) * jumpAmt;
    y += hopOffset;
  }

  const distance = Math.sqrt(x * x + y * y + z * z);
  const azimuthRad = Math.atan2(x, -z);
  const azimuthDeg = Math.round(((azimuthRad * 180) / Math.PI + 360) % 360);
  const horiz = Math.sqrt(x * x + z * z);
  const elevationDeg = Math.round((Math.atan2(y, horiz) * 180) / Math.PI);

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    z: Number(z.toFixed(4)),
    azimuthDeg,
    elevationDeg,
    distance: Number(distance.toFixed(3)),
    jumpPulse: Number(
      (options.pattern === 'jumping'
        ? Math.abs(Math.sin(phaseRad * 2)) * Math.max(0.45, jumpAmt)
        : jumpPulse * jumpAmt
      ).toFixed(4),
    ),
  };
}

export function computeOrbitTrail(
  options: ComputePositionOptions,
  segments = 96,
): Array<{ x: number; y: number; z: number }> {
  const count = Math.max(16, Math.min(256, Math.floor(segments)));
  if (options.pattern === 'manual') {
    const pt = computeSpatialPosition(0, options);
    return [{ x: pt.x, y: pt.y, z: pt.z }];
  }
  const cycles = options.pattern === 'helix' ? 2 : 1;
  const pts: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i <= count; i++) {
    const phase = (i / count) * Math.PI * 2 * cycles;
    const p = computeSpatialPosition(phase, options);
    pts.push({ x: p.x, y: p.y, z: p.z });
  }
  return pts;
}

/**
 * Models human ear (pinna) air-absorption & rear shadowing:
 * Front sound (-Z) stays bright and crisp (~19 kHz), while sound passing behind (+Z)
 * smoothly rolls off high frequencies (~3.8 kHz to 8 kHz) scaled by immersion strength.
 */
export function computePinnaCutoffHz(
  z: number,
  radius: number,
  immersion = 0.9,
): number {
  const safeRadius = Math.max(0.5, radius);
  const normBack = clamp((z / safeRadius + 1) / 2, 0, 1); // 0 = front, 1 = rear
  const depth = clamp(immersion, 0, 1);
  const minRearHz = 18500 - depth * 14500; // 4000 Hz at full immersion
  return Math.round(clamp(18500 - normBack * (18500 - minRearHz), 2800, 19500));
}

/**
 * Computes crisp ear-to-ear stereo pan (-1 left to +1 right) for speaker & earbud clarity.
 */
export function computeStereoPan(
  x: number,
  radius: number,
  immersion = 0.9,
): number {
  const safeRadius = Math.max(0.5, radius);
  const raw = clamp(x / safeRadius, -1, 1);
  return Number((raw * clamp(immersion, 0, 1)).toFixed(4));
}

const SUPPORTED_EXTENSIONS = new Set([
  '.mp3',
  '.wav',
  '.m4a',
  '.aac',
  '.ogg',
  '.flac',
  '.webm',
  '.opus',
]);

export interface FileLike {
  name: string;
  type: string;
  size: number;
}

export function validateAudioFile(
  file: FileLike,
): { valid: true } | { valid: false; reason: string } {
  if (file.size <= 0) {
    return { valid: false, reason: 'This audio file appears to be empty.' };
  }
  if (file.size > 120 * 1024 * 1024) {
    return { valid: false, reason: 'File exceeds the 120 MB browser limit.' };
  }
  const dot = file.name.lastIndexOf('.');
  const ext = dot >= 0 ? file.name.slice(dot).toLowerCase() : '';
  const hasAudioMime = file.type.startsWith('audio/');
  if (!hasAudioMime && !SUPPORTED_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      reason: 'Unsupported format. Please select an MP3, WAV, M4A, OGG, or FLAC file.',
    };
  }
  return { valid: true };
}

export function stripFileExtension(filename: string): string {
  const dot = filename.lastIndexOf('.');
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return base.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Imported Track';
}

export type LibraryFilter = 'All' | 'Favorites' | TrackCategory;

export function filterTracks(
  tracks: TrackItem[],
  query: string,
  filter: LibraryFilter,
  favoriteIds: Set<string>,
): TrackItem[] {
  const q = query.trim().toLowerCase();
  return tracks.filter((track) => {
    if (filter === 'Favorites' && !favoriteIds.has(track.id)) return false;
    if (filter !== 'All' && filter !== 'Favorites' && track.category !== filter) {
      return false;
    }
    if (!q) return true;
    return (
      track.title.toLowerCase().includes(q) ||
      track.artist.toLowerCase().includes(q) ||
      track.album.toLowerCase().includes(q) ||
      track.category.toLowerCase().includes(q)
    );
  });
}

export function createCustomPreset(
  name: string,
  description: string,
  spatial: SpatialSettings,
  eq: EqGains,
  existing: SpatialPreset[],
): { ok: true; preset: SpatialPreset } | { ok: false; error: string } {
  const trimmedName = name.trim();
  if (trimmedName.length < 2) {
    return { ok: false, error: 'Preset name must be at least 2 characters.' };
  }
  if (trimmedName.length > 36) {
    return { ok: false, error: 'Preset name must be 36 characters or fewer.' };
  }
  const duplicate = existing.some(
    (p) => p.name.trim().toLowerCase() === trimmedName.toLowerCase(),
  );
  if (duplicate) {
    return { ok: false, error: 'A preset with this name already exists.' };
  }
  return {
    ok: true,
    preset: {
      id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmedName,
      description:
        description.trim() ||
        `${spatial.pattern.charAt(0).toUpperCase() + spatial.pattern.slice(1)} · ${spatial.speedRpm.toFixed(1)} RPM · ${spatial.reverbSpace}`,
      isCustom: true,
      spatial: { ...spatial },
      eq: { ...eq },
    },
  };
}

export function generateImpulseSamples(
  sampleRate: number,
  durationSec: number,
  decay: number,
  preDelaySec: number,
  damping: number,
  style: ReverbStyle = 'hall',
): { left: Float32Array; right: Float32Array } {
  const sr = Math.max(8000, Math.floor(sampleRate));
  const length = Math.max(128, Math.floor(sr * clamp(durationSec, 0.2, 8)));
  const preDelaySamples = Math.min(Math.floor(sr * clamp(preDelaySec, 0, 0.15)), length - 1);
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  let seed = 0x51a71a16;
  const rand = (): number => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  let lpL = 0;
  let lpR = 0;
  let lpL2 = 0;
  let lpR2 = 0;
  const damp = clamp(damping, 0.12, 0.92);
  const tailLen = Math.max(1, length - preDelaySamples);
  const safeDecay = clamp(decay, 1.0, 5.0);

  for (let i = preDelaySamples; i < length; i++) {
    const pos = i - preDelaySamples;
    const t = pos / tailLen;
    let envelope = Math.pow(1 - t, safeDecay);

    switch (style) {
      case 'room': {
        envelope *= pos < sr * 0.025 ? 1.15 : 0.92;
        break;
      }
      case 'plate': {
        // Silky diffuse plate build without periodic ringing
        const build = Math.min(1, pos / Math.max(1, sr * 0.015));
        envelope *= 0.6 + 0.4 * build;
        break;
      }
      case 'spring': {
        // Soft warm analog decay (no harsh high-frequency chirp ringing)
        envelope *= 0.72 + 0.28 * Math.exp(-t * 6.0);
        break;
      }
      case 'tunnel': {
        // Smooth broad corridor reflection bloom (no sharp metallic slap clicks)
        const bloom = Math.sin(t * Math.PI * 3.0) * 0.16;
        envelope *= 0.85 + Math.max(0, bloom);
        break;
      }
      case 'shimmer': {
        // Warm airy swell with gentle high-end smoothness
        const swell = Math.min(1, t * 3.5);
        envelope *= 0.5 + 0.5 * swell;
        break;
      }
      case 'gated': {
        envelope = t < 0.76 ? 0.92 : Math.max(0, (1 - t) / 0.24) * 0.92;
        break;
      }
      case 'reverse': {
        envelope = t < 0.9 ? Math.pow(t / 0.9, 2.1) : Math.max(0, (1 - t) / 0.1);
        break;
      }
      case 'hall':
      default: {
        const build = Math.min(1, pos / Math.max(1, sr * 0.03));
        envelope *= 0.65 + 0.35 * build;
        break;
      }
    }

    const rawL = (rand() * 2 - 1) * envelope;
    const rawR = (rand() * 2 - 1) * envelope;
    // Two-stage gentle lowpass smoothing removes harsh metallic fizz & stringy ringing
    const alpha = clamp(1 - (damp * (0.45 + 0.45 * t)), 0.08, 0.72);
    lpL = lpL + alpha * (rawL - lpL);
    lpR = lpR + alpha * (rawR - lpR);
    lpL2 = lpL2 + alpha * (lpL - lpL2);
    lpR2 = lpR2 + alpha * (lpR - lpR2);
    left[i] = lpL2 * 0.62;
    right[i] = lpR2 * 0.62;
  }

  return { left, right };
}

export function buildWavBuffer(
  channels: Float32Array[],
  sampleRate: number,
): ArrayBuffer {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const length = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = clamp(channels[ch]?.[i] ?? 0, -1, 1);
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return buffer;
}

export function computeInputMeterPct(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 0;
  // Soft perceptual curve so quiet speech and loud music both show responsive movement
  const boosted = Math.pow(clamp(rms * 2.6, 0, 1), 0.72);
  return Math.round(boosted * 100);
}

export function formatLiveErrorMessage(
  source: 'mic' | 'tab',
  err: unknown,
): string {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name)
      : '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return source === 'mic'
      ? 'Microphone permission denied. Allow mic access in browser settings to use Live 16D.'
      : 'Tab audio capture was cancelled. Pick a tab and turn on "Share tab audio".';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return source === 'mic'
      ? 'No microphone detected on this device.'
      : 'No shareable audio tab found.';
  }
  if (name === 'NotSupportedError' || name === 'TypeError') {
    return source === 'tab'
      ? 'Tab audio capture is not supported in this browser. Try Chrome or Edge on desktop, or use Live Mic.'
      : 'Live microphone capture is not supported in this browser.';
  }
  return source === 'mic'
    ? 'Could not start live microphone input.'
    : 'Could not capture live tab audio. Make sure "Share tab audio" is enabled.';
}

