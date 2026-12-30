import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWavBuffer,
  clamp,
  computeClosenessPct,
  computeJumpPulse,
  computeLapSeconds,
  computeOrbitTrail,
  computePinnaCutoffHz,
  computeSpatialPosition,
  computeStereoPan,
  createCustomPreset,
  filterTracks,
  formatTime,
  generateImpulseSamples,
  stripFileExtension,
  validateAudioFile,
} from './spatialMath';
import { BUILT_IN_PRESETS, BUILT_IN_TRACKS, DEFAULT_EQ, DEFAULT_SPATIAL, REVERB_SPACES } from './constants';

test('clamp constrains numbers and handles non-finite inputs', () => {
  assert.equal(clamp(5, 0, 10), 5);
  assert.equal(clamp(-2, 0, 10), 0);
  assert.equal(clamp(99, 0, 10), 10);
  assert.equal(clamp(Number.NaN, 1, 5), 1);
});

test('formatTime produces stable m:ss strings', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(9), '0:09');
  assert.equal(formatTime(75.9), '1:15');
  assert.equal(formatTime(-10), '0:00');
});

test('computeSpatialPosition covers circle azimuths cleanly', () => {
  const front = computeSpatialPosition(0, { pattern: 'circle', radius: 3, elevationDepth: 0 });
  assert.equal(front.azimuthDeg, 0);
  assert.ok(front.z < 0);

  const right = computeSpatialPosition(Math.PI / 2, { pattern: 'circle', radius: 3, elevationDepth: 0 });
  assert.equal(right.azimuthDeg, 90);
  assert.ok(right.x > 0);

  const back = computeSpatialPosition(Math.PI, { pattern: 'circle', radius: 3, elevationDepth: 0 });
  assert.equal(back.azimuthDeg, 180);
  assert.ok(back.z > 0);
});

test('computeSpatialPosition helix pattern lifts overhead and dips below', () => {
  const up = computeSpatialPosition(Math.PI, { pattern: 'helix', radius: 2.5, elevationDepth: 2 });
  assert.ok(up.y > 1.5, 'Expected positive overhead elevation');
  const down = computeSpatialPosition(Math.PI * 3, { pattern: 'helix', radius: 2.5, elevationDepth: 2 });
  assert.ok(down.y < -1.5, 'Expected negative below-floor elevation');
});

test('computeSpatialPosition manual mode clamps normalized offsets', () => {
  const pos = computeSpatialPosition(1.23, {
    pattern: 'manual',
    radius: 2,
    elevationDepth: 1,
    manualX: 5,
    manualZ: -5,
    manualY: 2,
  });
  assert.equal(pos.x, 2);
  assert.equal(pos.z, -2);
  assert.equal(pos.y, 1);
});

test('computeOrbitTrail returns closed loop for automated patterns and single point for manual', () => {
  const circleTrail = computeOrbitTrail({ pattern: 'circle', radius: 2.5, elevationDepth: 0.5 }, 64);
  assert.equal(circleTrail.length, 65);
  const manualTrail = computeOrbitTrail({ pattern: 'manual', radius: 2.5, elevationDepth: 0.5, manualX: 0.2, manualZ: -0.4 }, 64);
  assert.equal(manualTrail.length, 1);
});

test('computePinnaCutoffHz rolls off highs smoothly behind listener', () => {
  const frontHz = computePinnaCutoffHz(-2.5, 2.5, 1.0);
  const rearHz = computePinnaCutoffHz(2.5, 2.5, 1.0);
  assert.ok(frontHz > 17000);
  assert.ok(rearHz < 5000);
  assert.ok(frontHz > rearHz);
});

test('computeStereoPan scales by immersion and clamps bounds', () => {
  assert.equal(computeStereoPan(3, 3, 1.0), 1);
  assert.equal(computeStereoPan(-3, 3, 0.5), -0.5);
  assert.equal(computeStereoPan(10, 2, 1.0), 1);
});

test('validateAudioFile accepts valid audio and rejects empty or unsupported files', () => {
  assert.deepEqual(validateAudioFile({ name: 'song.mp3', type: 'audio/mpeg', size: 1024 }), { valid: true });
  assert.deepEqual(validateAudioFile({ name: 'master.flac', type: '', size: 4096 }), { valid: true });

  const empty = validateAudioFile({ name: 'empty.mp3', type: 'audio/mpeg', size: 0 });
  assert.equal(empty.valid, false);

  const pdf = validateAudioFile({ name: 'notes.pdf', type: 'application/pdf', size: 2048 });
  assert.equal(pdf.valid, false);
});

test('stripFileExtension cleans filenames nicely', () => {
  assert.equal(stripFileExtension('Kesariya_16D-Slowed.mp3'), 'Kesariya 16D Slowed');
  assert.equal(stripFileExtension('track.wav'), 'track');
});

test('filterTracks filters by search query, category, and favorites', () => {
  const favs = new Set([BUILT_IN_TRACKS[0].id]);
  assert.equal(filterTracks(BUILT_IN_TRACKS, '', 'Favorites', favs).length, 1);
  assert.equal(filterTracks(BUILT_IN_TRACKS, 'raga', 'All', favs).length, 1);
  assert.equal(filterTracks(BUILT_IN_TRACKS, '', 'Ambient', favs).length, 2);
  assert.equal(filterTracks(BUILT_IN_TRACKS, 'nonexistent-xyz', 'All', favs).length, 0);
});

test('createCustomPreset validates name length and prevents duplicates', () => {
  const short = createCustomPreset('A', '', DEFAULT_SPATIAL, DEFAULT_EQ, BUILT_IN_PRESETS);
  assert.equal(short.ok, false);

  const dup = createCustomPreset('8D Classic Sweep', '', DEFAULT_SPATIAL, DEFAULT_EQ, BUILT_IN_PRESETS);
  assert.equal(dup.ok, false);

  const ok = createCustomPreset('Night Drive Bass', 'Deep pulse for headphones', DEFAULT_SPATIAL, DEFAULT_EQ, BUILT_IN_PRESETS);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.preset.isCustom, true);
    assert.equal(ok.preset.name, 'Night Drive Bass');
  }
});

test('generateImpulseSamples outputs finite decaying stereo samples', () => {
  const ir = generateImpulseSamples(44100, 0.5, 2.5, 0.01, 0.4);
  assert.equal(ir.left.length, 22050);
  assert.equal(ir.right.length, 22050);
  assert.equal(ir.left[0], 0);
  assert.ok(Number.isFinite(ir.left[ir.left.length - 1]));
});

test('buildWavBuffer encodes valid RIFF WAVE PCM16 header and byte size', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 1.0]);
  const wav = buildWavBuffer([samples, samples], 44100);
  assert.equal(wav.byteLength, 44 + 4 * 2 * 2);
  const view = new DataView(wav);
  const sig = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3));
  assert.equal(sig, 'RIFF');
  const format = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
  assert.equal(format, 'WAVE');
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 44100);
});

test('computeJumpPulse stays normalized in [0, 1] and peaks at half-PI', () => {
  assert.equal(computeJumpPulse(0), 0);
  assert.equal(computeJumpPulse(Math.PI / 2), 1);
  assert.equal(computeJumpPulse(Number.NaN), 0);
  assert.ok(computeJumpPulse(Math.PI / 4) > 0.7);
});

test('computeSpatialPosition jumping pattern weaves around, over, and under smoothly', () => {
  const over = computeSpatialPosition(Math.PI * 0.25, {
    pattern: 'jumping',
    radius: 1.05,
    elevationDepth: 1.8,
    jumpAmount: 0.9,
  });
  const under = computeSpatialPosition(Math.PI * 0.75, {
    pattern: 'jumping',
    radius: 1.05,
    elevationDepth: 1.8,
    jumpAmount: 0.9,
  });
  const rightSide = computeSpatialPosition(Math.PI * 0.5, {
    pattern: 'jumping',
    radius: 1.05,
    elevationDepth: 1.8,
    jumpAmount: 0.9,
  });
  const leftSide = computeSpatialPosition(Math.PI * 1.5, {
    pattern: 'jumping',
    radius: 1.05,
    elevationDepth: 1.8,
    jumpAmount: 0.9,
  });
  assert.ok(over.y > 1.0, 'Expected overhead peak');
  assert.ok(under.y < -1.0, 'Expected under-listener dip');
  assert.ok(rightSide.x > 0 && leftSide.x < 0, 'Expected full L/R ear weave');
  assert.ok((over.jumpPulse ?? 0) > 0.7);
});

test('computeLapSeconds and computeClosenessPct format intuitive 16D readouts', () => {
  assert.equal(computeLapSeconds(19.4), 3.1);
  assert.equal(computeLapSeconds(6), 10);
  assert.equal(computeClosenessPct(0.8), 100);
  assert.equal(computeClosenessPct(4.5), 10);
});

test('jumpAmount layers vertical hop onto non-jumping patterns', () => {
  const base = computeSpatialPosition(0, {
    pattern: 'circle',
    radius: 3,
    elevationDepth: 2,
    jumpAmount: 0,
    jumpPhaseRad: Math.PI / 2,
  });
  const boosted = computeSpatialPosition(0, {
    pattern: 'circle',
    radius: 3,
    elevationDepth: 2,
    jumpAmount: 0.8,
    jumpPhaseRad: Math.PI / 2,
  });
  assert.ok(boosted.y > base.y, 'Expected jump bounce to lift elevation');
});

test('REVERB_SPACES contains 20 unique acoustic chambers across all styles', () => {
  assert.equal(REVERB_SPACES.length, 20);
  const ids = new Set(REVERB_SPACES.map((s) => s.id));
  assert.equal(ids.size, 20);
  const styles = ['room', 'hall', 'plate', 'spring', 'tunnel', 'shimmer', 'gated', 'reverse'] as const;
  for (const style of styles) {
    const ir = generateImpulseSamples(16000, 0.35, 2.0, 0.01, 0.4, style);
    assert.equal(ir.left.length, 5600);
    assert.ok(ir.left.every((v) => Number.isFinite(v)));
    assert.ok(ir.right.every((v) => Number.isFinite(v)));
  }
});

test('computeSpatialPosition keeps close 16D orbits smooth and continuous', () => {
  let prev = computeSpatialPosition(0, {
    pattern: 'jumping',
    radius: 0.8,
    elevationDepth: 0,
    jumpAmount: 0.5,
  });
  for (let i = 1; i <= 64; i++) {
    const phase = (i / 64) * Math.PI * 2;
    const pos = computeSpatialPosition(phase, {
      pattern: 'jumping',
      radius: 0.8,
      elevationDepth: 0,
      jumpAmount: 0.5,
    });
    const jump = Math.hypot(pos.x - prev.x, pos.y - prev.y, pos.z - prev.z);
    assert.ok(pos.distance > 0.4, `Expected non-zero radius at phase ${phase.toFixed(2)}`);
    assert.ok(jump < 0.35, `Expected smooth continuous curve, got step ${jump.toFixed(3)}`);
    prev = pos;
  }
});

import {
  ADB_GRANT_PERMISSIONS,
  ANDROID_PACKAGE_ID,
  MANIFEST_ONLY_PERMISSIONS,
  buildAdbBatteryExemptCommand,
  buildAdbGrantCommand,
  buildAdbVerifyCommand,
  buildAllAdbCommands,
} from './adbPermissions';

test('adbPermissions builds valid pm grant, keep-alive, and verify commands for Aura APK', () => {
  assert.equal(ANDROID_PACKAGE_ID, 'com.aura.spatial16d');
  assert.ok(ADB_GRANT_PERMISSIONS.some((p) => p.permission === 'android.permission.DUMP'));
  assert.ok(ADB_GRANT_PERMISSIONS.some((p) => p.permission === 'android.permission.RECORD_AUDIO'));
  assert.ok(
    ADB_GRANT_PERMISSIONS.some((p) => p.permission === 'android.permission.BLUETOOTH_CONNECT'),
  );
  // Normal install-time permissions must stay out of pm grant list
  for (const normalPerm of MANIFEST_ONLY_PERMISSIONS) {
    assert.ok(!ADB_GRANT_PERMISSIONS.some((p) => p.permission === normalPerm));
  }
  assert.equal(
    buildAdbGrantCommand('android.permission.DUMP'),
    'adb shell pm grant com.aura.spatial16d android.permission.DUMP',
  );
  assert.equal(
    buildAdbBatteryExemptCommand(),
    'adb shell dumpsys deviceidle whitelist +com.aura.spatial16d',
  );
  const all = buildAllAdbCommands();
  assert.equal(all.split('\n').length, ADB_GRANT_PERMISSIONS.length + 1);
  const verify = buildAdbVerifyCommand();
  assert.match(verify, /dumpsys package com\.aura\.spatial16d/);
  assert.match(verify, /DUMP/);
  assert.match(verify, /BLUETOOTH_CONNECT/);
});

import {
  OUTPUT_PROFILES,
  clampBalance,
  formatBalanceLabel,
  getOutputProfileSpec,
} from './outputProfiles';

test('outputProfiles provides wired cable low-latency spec and safe balance helpers', () => {
  assert.equal(OUTPUT_PROFILES.length, 3);
  const wired = getOutputProfileSpec('wired');
  const hp = getOutputProfileSpec('headphones');
  assert.ok(wired.lookaheadSec <= hp.lookaheadSec, 'Wired cable should use tightest lookahead');
  assert.ok(wired.reverbScale < hp.reverbScale, 'Wired cable should reduce excess reverb smear');
  assert.equal(clampBalance(-2), -1);
  assert.equal(clampBalance(2), 1);
  assert.equal(clampBalance(Number.NaN), 0);
  assert.equal(formatBalanceLabel(0), 'Center');
  assert.equal(formatBalanceLabel(-0.45), 'L 45%');
  assert.equal(formatBalanceLabel(0.8), 'R 80%');
});
