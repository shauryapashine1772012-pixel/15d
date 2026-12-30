import type {
  EqBandId,
  EqGains,
  LiveInputSnapshot,
  LiveSourceType,
  PlaybackSnapshot,
  ReverbSpace,
  SpatialPosition,
  SpatialSettings,
  TrackItem,
} from '../types/audio';
import { DEFAULT_EQ, DEFAULT_SPATIAL, EQ_BANDS, REVERB_SPACES } from './constants';
import {
  buildWavBuffer,
  clamp,
  computeInputMeterPct,
  computePinnaCutoffHz,
  computeSpatialPosition,
  generateImpulseSamples,
} from './spatialMath';
import { synthesizeTrackBuffer } from './synthTracks';

type Listener = (snapshot: PlaybackSnapshot) => void;
type LiveListener = (snapshot: LiveInputSnapshot) => void;

const ENGINE_TICK_MS = 16; // stable ~62Hz hardware-clock scheduler (independent of scroll/RAF stalls)
const LOOKAHEAD_SEC = 0.022; // tight 22ms audio-rate ramp window: click-free + ultra-low latency
const UI_EMIT_MS = 75;

export class AuraAudioEngine {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private preGain: GainNode | null = null;
  private bassShelf: BiquadFilterNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private pinnaFilter: BiquadFilterNode | null = null;
  private panner: PannerNode | null = null;
  private dryGain: GainNode | null = null;
  private reverbSendA: GainNode | null = null;
  private reverbNodeA: ConvolverNode | null = null;
  private reverbGainA: GainNode | null = null;
  private reverbSendB: GainNode | null = null;
  private reverbNodeB: ConvolverNode | null = null;
  private reverbGainB: GainNode | null = null;
  private activeReverbSlot: 'A' | 'B' = 'A';
  private delaySendGain: GainNode | null = null;
  private delayLeft: DelayNode | null = null;
  private delayRight: DelayNode | null = null;
  private delayFbLeft: GainNode | null = null;
  private delayFbRight: GainNode | null = null;
  private delayGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private activeBuffer: AudioBuffer | null = null;
  private activeTrack: TrackItem | null = null;
  private uploadedBuffers = new Map<string, AudioBuffer>();
  private impulseCache = new Map<string, AudioBuffer>();
  private prewarmStarted = false;

  private isPlaying = false;
  private startCtxTime = 0;
  private pausedOffset = 0;
  private lastAudioClock = 0;
  private phaseRad = 0;
  private jumpPhaseRad = 0;
  private duration = 48;
  private tickTimerId: number | null = null;
  private lastEmitMs = 0;
  private volume = 0.82;
  private muted = false;
  private spatial: SpatialSettings = { ...DEFAULT_SPATIAL };
  private eq: EqGains = { ...DEFAULT_EQ };
  private lastPosition: SpatialPosition = computeSpatialPosition(0, {
    ...DEFAULT_SPATIAL,
    jumpPhaseRad: 0,
  });

  private listeners = new Set<Listener>();
  private liveListeners = new Set<LiveListener>();
  private onEndedCallback: (() => void) | null = null;
  private freqData = new Uint8Array(64);
  private waveData = new Uint8Array(128);

  // Live audio input chain (Microphone / AUX or Browser Tab Audio)
  private liveStream: MediaStream | null = null;
  private liveNode: MediaStreamAudioSourceNode | null = null;
  private liveGainNode: GainNode | null = null;
  private liveAnalyser: AnalyserNode | null = null;
  private liveTimeData = new Uint8Array(128);
  private liveSource: LiveSourceType = 'off';
  private liveLabel = '';
  private liveInputGain = 1.0;
  private liveInputLevel = 0;
  private liveEchoGuard = true;

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeLive(listener: LiveListener): () => void {
    this.liveListeners.add(listener);
    listener(this.getLiveSnapshot());
    return () => {
      this.liveListeners.delete(listener);
    };
  }

  public getLiveSnapshot(): LiveInputSnapshot {
    return {
      source: this.liveSource,
      label: this.liveLabel,
      inputGain: this.liveInputGain,
      inputLevel: this.liveInputLevel,
      latencyMs: this.getLatencyMs(),
      echoGuard: this.liveEchoGuard,
    };
  }

  private emitLive(): void {
    const snap = this.getLiveSnapshot();
    this.liveListeners.forEach((l) => l(snap));
  }

  private isAudioActive(): boolean {
    return this.isPlaying || this.liveSource !== 'off';
  }

  public setOnEnded(cb: () => void): void {
    this.onEndedCallback = cb;
  }

  public getSnapshot(): PlaybackSnapshot {
    return {
      isPlaying: this.isPlaying,
      currentTime: this.getCurrentTime(),
      duration: this.duration,
      phaseRad: this.phaseRad,
      position: this.lastPosition,
    };
  }

  public getCurrentTime(): number {
    if (!this.isPlaying || !this.ctx) {
      return clamp(this.pausedOffset, 0, Math.max(0.01, this.duration));
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.startCtxTime);
    return clamp(this.pausedOffset + elapsed, 0, Math.max(0.01, this.duration));
  }

  public getPhaseRad(): number {
    return this.phaseRad;
  }

  public getJumpPhaseRad(): number {
    return this.jumpPhaseRad;
  }

  public getSpatialPosition(): SpatialPosition {
    return this.lastPosition;
  }

  public getSpatialSettings(): SpatialSettings {
    return this.spatial;
  }

  public getFrequencyData(): Uint8Array {
    if (this.analyser && this.isAudioActive()) {
      this.analyser.getByteFrequencyData(this.freqData);
    } else {
      for (let i = 0; i < this.freqData.length; i++) {
        this.freqData[i] = Math.max(0, this.freqData[i] - 4);
      }
    }
    return this.freqData;
  }

  public getWaveformData(): Uint8Array {
    if (this.analyser && this.isAudioActive()) {
      this.analyser.getByteTimeDomainData(this.waveData);
    } else {
      this.waveData.fill(128);
    }
    return this.waveData;
  }

  public getAudioEnergy(): number {
    const data = this.getFrequencyData();
    let sum = 0;
    const count = Math.min(20, data.length);
    for (let i = 0; i < count; i++) sum += data[i];
    return count > 0 ? sum / (count * 255) : 0;
  }

  public getLatencyMs(): number {
    if (!this.ctx) return 0;
    const base = (this.ctx.baseLatency ?? 0) * 1000;
    const out = (this.ctx.outputLatency ?? 0) * 1000;
    return Math.round(base + out);
  }

  private ensureContext(): AudioContext {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx({ latencyHint: 'interactive' });
    this.ctx = ctx;

    ctx.onstatechange = () => {
      if (ctx.state === 'running' && this.isPlaying) {
        this.lastAudioClock = ctx.currentTime;
      }
    };

    // Clean headroom pre-gain so loud uploaded songs never clip or distort
    const preGain = ctx.createGain();
    preGain.gain.value = 0.68;

    // Gentle low-end bass shelf
    const bassShelf = ctx.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = 82;
    bassShelf.gain.value = this.spatial.enabled ? clamp(this.spatial.bassBoost, 0, 12) : 0;

    // 5-band Graphic EQ chain
    const eqNodes = EQ_BANDS.map((band) => {
      const node = ctx.createBiquadFilter();
      node.type = band.type;
      node.frequency.value = band.frequency;
      node.Q.value = band.type === 'peaking' ? 1.15 : 0.7;
      node.gain.value = this.eq[band.id];
      return node;
    });

    // Dynamic Pinna shadowing filter (smoothly dulls highs behind listener's head)
    const pinnaFilter = ctx.createBiquadFilter();
    pinnaFilter.type = 'lowpass';
    pinnaFilter.frequency.value = 18500;
    pinnaFilter.Q.value = 0.62;

    // Pure HRTF 3D Spatial Panner (front / back / overhead / under)
    // Gentle inverse rolloff keeps close 16D orbits punchy without volume pumping
    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.25;
    panner.maxDistance = 18;
    panner.rolloffFactor = 0.48;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;
    panner.coneOuterGain = 1;

    const listener = ctx.listener;
    if (listener.forwardX) {
      listener.forwardX.value = 0;
      listener.forwardY.value = 0;
      listener.forwardZ.value = -1;
      listener.upX.value = 0;
      listener.upY.value = 1;
      listener.upZ.value = 0;
    }

    // Dry + Dual A/B gated Reverb (only feeds active slot so idle slot drains silently)
    const dryGain = ctx.createGain();
    const reverbSendA = ctx.createGain();
    const reverbNodeA = ctx.createConvolver();
    const reverbGainA = ctx.createGain();
    reverbSendA.gain.value = 1;
    reverbGainA.gain.value = 0;

    const reverbSendB = ctx.createGain();
    const reverbNodeB = ctx.createConvolver();
    const reverbGainB = ctx.createGain();
    reverbSendB.gain.value = 0;
    reverbGainB.gain.value = 0;

    // Gated warm damped Ping-Pong Echo (muted at send when echoMix == 0)
    const delaySendGain = ctx.createGain();
    delaySendGain.gain.value = 0;
    const delayLeft = ctx.createDelay(0.9);
    delayLeft.delayTime.value = 0.21;
    const delayRight = ctx.createDelay(0.9);
    delayRight.delayTime.value = 0.29;
    const delayDampLeft = ctx.createBiquadFilter();
    delayDampLeft.type = 'lowpass';
    delayDampLeft.frequency.value = 2300;
    const delayDampRight = ctx.createBiquadFilter();
    delayDampRight.type = 'lowpass';
    delayDampRight.frequency.value = 2300;
    const delayFbLeft = ctx.createGain();
    delayFbLeft.gain.value = 0.2;
    const delayFbRight = ctx.createGain();
    delayFbRight.gain.value = 0.2;
    const delayPanLeft = ctx.createStereoPanner();
    delayPanLeft.pan.value = -0.78;
    const delayPanRight = ctx.createStereoPanner();
    delayPanRight.pan.value = 0.78;
    const delayGain = ctx.createGain();

    // Transparent soft master limiter
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -6;
    compressor.knee.value = 24;
    compressor.ratio.value = 2.5;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.18;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : this.volume;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.76;
    this.freqData = new Uint8Array(analyser.frequencyBinCount);
    this.waveData = new Uint8Array(analyser.fftSize);

    // Connect clean zero-comb-filter graph
    preGain.connect(bassShelf);
    let tail: AudioNode = bassShelf;
    for (const eqNode of eqNodes) {
      tail.connect(eqNode);
      tail = eqNode;
    }
    tail.connect(pinnaFilter);

    pinnaFilter.connect(panner);
    panner.connect(dryGain);
    dryGain.connect(compressor);

    panner.connect(reverbSendA);
    reverbSendA.connect(reverbNodeA);
    reverbNodeA.connect(reverbGainA);
    reverbGainA.connect(compressor);

    panner.connect(reverbSendB);
    reverbSendB.connect(reverbNodeB);
    reverbNodeB.connect(reverbGainB);
    reverbGainB.connect(compressor);

    pinnaFilter.connect(delaySendGain);
    delaySendGain.connect(delayLeft);
    delayLeft.connect(delayDampLeft);
    delayDampLeft.connect(delayFbLeft);
    delayFbLeft.connect(delayRight);
    delayRight.connect(delayDampRight);
    delayDampRight.connect(delayFbRight);
    delayFbRight.connect(delayLeft);
    delayDampLeft.connect(delayPanLeft);
    delayDampRight.connect(delayPanRight);
    delayPanLeft.connect(delayGain);
    delayPanRight.connect(delayGain);
    delayGain.connect(compressor);

    compressor.connect(masterGain);
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.preGain = preGain;
    this.bassShelf = bassShelf;
    this.eqNodes = eqNodes;
    this.pinnaFilter = pinnaFilter;
    this.panner = panner;
    this.dryGain = dryGain;
    this.reverbSendA = reverbSendA;
    this.reverbNodeA = reverbNodeA;
    this.reverbGainA = reverbGainA;
    this.reverbSendB = reverbSendB;
    this.reverbNodeB = reverbNodeB;
    this.reverbGainB = reverbGainB;
    this.activeReverbSlot = 'A';
    this.delaySendGain = delaySendGain;
    this.delayLeft = delayLeft;
    this.delayRight = delayRight;
    this.delayFbLeft = delayFbLeft;
    this.delayFbRight = delayFbRight;
    this.delayGain = delayGain;
    this.compressor = compressor;
    this.masterGain = masterGain;
    this.analyser = analyser;

    this.applyReverbImpulse(this.spatial.reverbSpace, true);
    this.applyMixNodes(false);
    this.schedulePannerPosition(this.lastPosition, true);
    this.scheduleImpulsePrewarm();

    return ctx;
  }

  private scheduleImpulsePrewarm(): void {
    if (this.prewarmStarted || !this.ctx) return;
    this.prewarmStarted = true;
    const queue = REVERB_SPACES.map((s) => s.id).filter((id) => id !== this.spatial.reverbSpace);
    let idx = 0;

    const buildNext = () => {
      if (!this.ctx || idx >= queue.length) return;
      const id = queue[idx++];
      this.getImpulseBuffer(this.ctx, id);
      window.setTimeout(buildNext, 90);
    };

    window.setTimeout(buildNext, 450);
  }

  private getImpulseBuffer(ctx: BaseAudioContext, space: ReverbSpace): AudioBuffer {
    const key = `${space}_${ctx.sampleRate}`;
    const cached = this.impulseCache.get(key);
    if (cached && ctx === this.ctx) return cached;

    const spec = REVERB_SPACES.find((s) => s.id === space) ?? REVERB_SPACES[5];
    // Cap live buffer length slightly to prevent mobile FFT stalls while keeping lush tails
    const liveDuration = ctx === this.ctx ? Math.min(spec.durationSec, 4.2) : spec.durationSec;
    const samples = generateImpulseSamples(
      ctx.sampleRate,
      liveDuration,
      spec.decay,
      spec.preDelaySec,
      spec.damping,
      spec.style,
    );
    const buffer = ctx.createBuffer(2, samples.left.length, ctx.sampleRate);
    buffer.getChannelData(0).set(samples.left);
    buffer.getChannelData(1).set(samples.right);
    if (ctx === this.ctx) {
      this.impulseCache.set(key, buffer);
    }
    return buffer;
  }

  private getTargetReverbGain(): number {
    if (!this.spatial.enabled) return 0;
    return clamp(this.spatial.reverbMix, 0, 0.85) * 0.56;
  }

  private applyReverbImpulse(space: ReverbSpace, immediate = false): void {
    if (
      !this.ctx ||
      !this.reverbSendA ||
      !this.reverbNodeA ||
      !this.reverbGainA ||
      !this.reverbSendB ||
      !this.reverbNodeB ||
      !this.reverbGainB
    ) {
      return;
    }
    const buf = this.getImpulseBuffer(this.ctx, space);
    const targetWet = this.getTargetReverbGain();
    const now = this.ctx.currentTime;

    if (immediate) {
      this.reverbNodeA.buffer = buf;
      this.reverbSendA.gain.setValueAtTime(1, now);
      this.reverbGainA.gain.setValueAtTime(targetWet, now);
      this.reverbSendB.gain.setValueAtTime(0, now);
      this.reverbGainB.gain.setValueAtTime(0, now);
      this.activeReverbSlot = 'A';
      return;
    }

    const nextSlot: 'A' | 'B' = this.activeReverbSlot === 'A' ? 'B' : 'A';
    const nextNode = nextSlot === 'A' ? this.reverbNodeA : this.reverbNodeB;
    const nextSend = nextSlot === 'A' ? this.reverbSendA : this.reverbSendB;
    const nextGain = nextSlot === 'A' ? this.reverbGainA : this.reverbGainB;
    const prevSend = nextSlot === 'A' ? this.reverbSendB : this.reverbSendA;
    const prevGain = nextSlot === 'A' ? this.reverbGainB : this.reverbGainA;

    nextNode.buffer = buf;
    nextSend.gain.setValueAtTime(1, now);
    prevSend.gain.setValueAtTime(0, now);

    nextGain.gain.cancelScheduledValues(now);
    prevGain.gain.cancelScheduledValues(now);
    nextGain.gain.setValueAtTime(nextGain.gain.value, now);
    prevGain.gain.setValueAtTime(prevGain.gain.value, now);
    nextGain.gain.linearRampToValueAtTime(targetWet, now + 0.045);
    prevGain.gain.linearRampToValueAtTime(0, now + 0.055);
    this.activeReverbSlot = nextSlot;
  }

  private applyMixNodes(skipReverbRamp = false): void {
    if (
      !this.ctx ||
      !this.dryGain ||
      !this.reverbGainA ||
      !this.reverbGainB ||
      !this.delaySendGain ||
      !this.delayGain ||
      !this.bassShelf
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const activeGain = this.activeReverbSlot === 'A' ? this.reverbGainA : this.reverbGainB;
    const idleGain = this.activeReverbSlot === 'A' ? this.reverbGainB : this.reverbGainA;

    if (this.spatial.enabled) {
      const wet = clamp(this.spatial.reverbMix, 0, 0.85);
      const echo = clamp(this.spatial.echoMix, 0, 0.45);
      this.dryGain.gain.setTargetAtTime(0.94 - wet * 0.2, now, 0.01);
      if (!skipReverbRamp) {
        activeGain.gain.setTargetAtTime(wet * 0.56, now, 0.01);
        idleGain.gain.setTargetAtTime(0, now, 0.01);
      }
      this.delaySendGain.gain.setTargetAtTime(echo > 0.005 ? 1 : 0, now, 0.008);
      this.delayGain.gain.setTargetAtTime(echo * 0.48, now, 0.01);
      this.bassShelf.gain.setTargetAtTime(clamp(this.spatial.bassBoost, 0, 12), now, 0.012);
    } else {
      this.dryGain.gain.setTargetAtTime(1, now, 0.01);
      if (!skipReverbRamp) {
        activeGain.gain.setTargetAtTime(0, now, 0.01);
        idleGain.gain.setTargetAtTime(0, now, 0.01);
      }
      this.delaySendGain.gain.setTargetAtTime(0, now, 0.008);
      this.delayGain.gain.setTargetAtTime(0, now, 0.01);
      this.bassShelf.gain.setTargetAtTime(0, now, 0.012);
    }
  }

  private schedulePannerPosition(pos: SpatialPosition, immediate = false): void {
    if (!this.ctx || !this.panner) return;
    const now = this.ctx.currentTime;
    const immersion = clamp(this.spatial.immersion ?? 0.95, 0, 1);
    let target = this.spatial.enabled ? pos : { x: 0, y: 0, z: -1.25 };
    const rawDist = Math.sqrt(target.x * target.x + target.y * target.y + target.z * target.z);
    if (this.spatial.enabled && rawDist > 0.0001 && rawDist < 0.78) {
      const k = 0.78 / rawDist;
      target = { x: target.x * k, y: target.y * k, z: target.z * k };
    }

    if (this.panner.positionX) {
      if (immediate) {
        this.panner.positionX.cancelScheduledValues(now);
        this.panner.positionY.cancelScheduledValues(now);
        this.panner.positionZ.cancelScheduledValues(now);
        this.panner.positionX.setValueAtTime(target.x, now);
        this.panner.positionY.setValueAtTime(target.y, now);
        this.panner.positionZ.setValueAtTime(target.z, now);
      } else {
        // Linear ramp to lookahead target eliminates exponential step jitter & keeps motion silky smooth
        const end = now + LOOKAHEAD_SEC;
        this.panner.positionX.linearRampToValueAtTime(target.x, end);
        this.panner.positionY.linearRampToValueAtTime(target.y, end);
        this.panner.positionZ.linearRampToValueAtTime(target.z, end);
      }
    } else {
      this.panner.setPosition(target.x, target.y, target.z);
    }

    if (this.pinnaFilter) {
      const cutoff = this.spatial.enabled
        ? computePinnaCutoffHz(target.z, Math.max(0.8, this.spatial.radius), immersion * 0.72)
        : 19500;
      if (immediate) {
        this.pinnaFilter.frequency.setValueAtTime(cutoff, now);
      } else {
        this.pinnaFilter.frequency.linearRampToValueAtTime(cutoff, now + LOOKAHEAD_SEC);
      }
    }
  }

  public async decodeUploadedFile(trackId: string, file: File): Promise<number> {
    const ctx = this.ensureContext();
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    this.uploadedBuffers.set(trackId, decoded);
    return decoded.duration;
  }

  public removeUploadedBuffer(trackId: string): void {
    this.uploadedBuffers.delete(trackId);
  }

  public loadTrack(track: TrackItem, autoplay = false): void {
    this.stopSourceOnly();
    this.activeTrack = track;
    this.pausedOffset = 0;

    if (track.sourceType === 'file') {
      const buf = this.uploadedBuffers.get(track.id) ?? null;
      this.activeBuffer = buf;
      this.duration = buf ? buf.duration : track.duration;
    } else {
      this.duration = track.duration;
      if (this.ctx) {
        this.activeBuffer = synthesizeTrackBuffer(this.ctx, track.motif, track.duration);
      } else {
        this.activeBuffer = null;
      }
    }

    if (autoplay) {
      this.play();
    } else {
      this.emit();
    }
  }

  public play(): void {
    if (!this.activeTrack) return;
    if (this.liveSource !== 'off') {
      this.stopLive();
    }
    const ctx = this.ensureContext();

    if (!this.activeBuffer) {
      if (this.activeTrack.sourceType === 'file') {
        this.activeBuffer = this.uploadedBuffers.get(this.activeTrack.id) ?? null;
      } else {
        this.activeBuffer = synthesizeTrackBuffer(
          ctx,
          this.activeTrack.motif,
          this.activeTrack.duration,
        );
      }
    }

    if (!this.activeBuffer || !this.preGain) return;

    this.stopSourceOnly();
    const source = ctx.createBufferSource();
    source.buffer = this.activeBuffer;
    source.connect(this.preGain);

    const offset = clamp(this.pausedOffset, 0, Math.max(0, this.duration - 0.05));
    this.startCtxTime = ctx.currentTime;
    this.lastAudioClock = ctx.currentTime;
    this.pausedOffset = offset;
    this.isPlaying = true;

    source.onended = () => {
      if (this.source !== source) return;
      if (this.isPlaying) {
        this.isPlaying = false;
        this.pausedOffset = 0;
        this.source = null;
        if (!this.isAudioActive()) {
          this.stopLoop();
        }
        this.emit();
        if (this.onEndedCallback) {
          this.onEndedCallback();
        }
      }
    };

    source.start(0, offset);
    this.source = source;
    this.startLoop();
    this.emit();
  }

  public pause(): void {
    if (!this.isPlaying) return;
    this.pausedOffset = this.getCurrentTime();
    this.isPlaying = false;
    this.stopSourceOnly();
    if (!this.isAudioActive()) {
      this.stopLoop();
    }
    this.emit();
  }

  private attachLiveStream(
    ctx: AudioContext,
    stream: MediaStream,
    sourceType: 'mic' | 'tab',
    label: string,
  ): void {
    this.stopLive();
    if (this.isPlaying) {
      this.pause();
    }
    if (!this.preGain) return;

    const liveNode = ctx.createMediaStreamSource(stream);
    const liveGain = ctx.createGain();
    liveGain.gain.value = this.liveInputGain;
    const liveAnalyser = ctx.createAnalyser();
    liveAnalyser.fftSize = 256;
    liveAnalyser.smoothingTimeConstant = 0.68;

    liveNode.connect(liveGain);
    liveGain.connect(liveAnalyser);
    liveGain.connect(this.preGain);

    this.liveStream = stream;
    this.liveNode = liveNode;
    this.liveGainNode = liveGain;
    this.liveAnalyser = liveAnalyser;
    this.liveTimeData = new Uint8Array(liveAnalyser.fftSize);
    this.liveSource = sourceType;
    this.liveLabel = label;
    this.liveInputLevel = 0;

    stream.getAudioTracks().forEach((track) => {
      track.addEventListener('ended', () => {
        if (this.liveStream === stream) {
          this.stopLive();
        }
      });
    });

    this.startLoop();
    this.emit();
    this.emitLive();
  }

  public async startLiveMic(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const err = new Error('getUserMedia not supported');
      err.name = 'NotSupportedError';
      throw err;
    }
    const ctx = this.ensureContext();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: this.liveEchoGuard,
        noiseSuppression: this.liveEchoGuard,
        autoGainControl: false,
      },
      video: false,
    });
    const audioTrack = stream.getAudioTracks()[0];
    const label = audioTrack?.label?.trim() || 'Live Microphone';
    this.attachLiveStream(ctx, stream, 'mic', label);
  }

  public async startLiveTab(): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      const err = new Error('getDisplayMedia not supported');
      err.name = 'NotSupportedError';
      throw err;
    }
    const ctx = this.ensureContext();
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    });
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      stream.getTracks().forEach((t) => t.stop());
      throw new Error('No audio track shared. Select a tab and enable "Share tab audio".');
    }
    // Discard video immediately since Aura only processes live spatial audio
    stream.getVideoTracks().forEach((v) => v.stop());
    const label = audioTracks[0]?.label?.trim() || 'Live Tab Audio';
    this.attachLiveStream(ctx, stream, 'tab', label);
  }

  public stopLive(): void {
    if (this.liveNode) {
      try {
        this.liveNode.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.liveNode = null;
    }
    if (this.liveGainNode) {
      try {
        this.liveGainNode.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.liveGainNode = null;
    }
    if (this.liveAnalyser) {
      try {
        this.liveAnalyser.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.liveAnalyser = null;
    }
    if (this.liveStream) {
      this.liveStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Already stopped
        }
      });
      this.liveStream = null;
    }
    this.liveSource = 'off';
    this.liveLabel = '';
    this.liveInputLevel = 0;
    if (!this.isAudioActive()) {
      this.stopLoop();
    }
    this.emit();
    this.emitLive();
  }

  public setLiveInputGain(gain: number): void {
    this.liveInputGain = clamp(gain, 0.2, 2.0);
    if (this.ctx && this.liveGainNode) {
      this.liveGainNode.gain.setTargetAtTime(this.liveInputGain, this.ctx.currentTime, 0.01);
    }
    this.emitLive();
  }

  public setLiveEchoGuard(enabled: boolean): void {
    this.liveEchoGuard = enabled;
    if (this.liveSource === 'mic' && this.liveStream) {
      const track = this.liveStream.getAudioTracks()[0];
      if (track && typeof track.applyConstraints === 'function') {
        void track.applyConstraints({
          echoCancellation: enabled,
          noiseSuppression: enabled,
          autoGainControl: false,
        }).catch(() => {
          // Some mobile devices disallow live constraint updates
        });
      }
    }
    this.emitLive();
  }

  public togglePlay(): void {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  public seek(seconds: number): void {
    const clamped = clamp(seconds, 0, Math.max(0, this.duration - 0.05));
    this.pausedOffset = clamped;
    if (this.isPlaying) {
      this.play();
    } else {
      this.emit();
    }
  }

  public setVolume(value: number): void {
    this.volume = clamp(value, 0, 1);
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.01);
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.volume,
        this.ctx.currentTime,
        0.01,
      );
    }
  }

  /**
   * Synchronous zero-React-lag live update for sliders and quick mode buttons.
   * Mutates Web Audio nodes immediately inside the pointer event before React re-renders.
   */
  public updateSpatialLive(patch: Partial<SpatialSettings>): void {
    this.updateSpatial({ ...this.spatial, ...patch });
  }

  public updateSpatial(next: SpatialSettings): void {
    const spaceChanged = next.reverbSpace !== this.spatial.reverbSpace;
    const enabledChanged = next.enabled !== this.spatial.enabled;
    this.spatial = { ...next };
    this.lastPosition = computeSpatialPosition(this.phaseRad, {
      ...this.spatial,
      jumpPhaseRad: this.jumpPhaseRad,
    });
    if (this.ctx) {
      if (spaceChanged) {
        this.applyReverbImpulse(next.reverbSpace);
        this.applyMixNodes(true);
      } else {
        this.applyMixNodes(false);
      }
      this.schedulePannerPosition(this.lastPosition, enabledChanged);
    }
    this.emit();
  }

  /**
   * Synchronous zero-React-lag single-band EQ update.
   */
  public updateEqBandLive(bandId: EqBandId, value: number): void {
    const clamped = clamp(value, -12, 12);
    this.eq = { ...this.eq, [bandId]: clamped };
    if (!this.ctx) return;
    const idx = EQ_BANDS.findIndex((b) => b.id === bandId);
    const node = this.eqNodes[idx];
    if (node) {
      node.gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.012);
    }
  }

  public updateEq(next: EqGains): void {
    this.eq = { ...next };
    if (!this.ctx || this.eqNodes.length === 0) return;
    const now = this.ctx.currentTime;
    EQ_BANDS.forEach((band, idx) => {
      const node = this.eqNodes[idx];
      if (node) {
        node.gain.setTargetAtTime(clamp(next[band.id], -12, 12), now, 0.015);
      }
    });
  }

  private stopSourceOnly(): void {
    if (this.source) {
      const prev = this.source;
      this.source = null;
      prev.onended = null;
      try {
        prev.stop();
      } catch {
        // Already stopped
      }
      prev.disconnect();
    }
  }

  private sampleLiveLevel(): number {
    if (!this.liveAnalyser || this.liveSource === 'off') return 0;
    this.liveAnalyser.getByteTimeDomainData(this.liveTimeData);
    let sumSq = 0;
    for (let i = 0; i < this.liveTimeData.length; i++) {
      const n = (this.liveTimeData[i] - 128) / 128;
      sumSq += n * n;
    }
    const rms = Math.sqrt(sumSq / this.liveTimeData.length);
    return computeInputMeterPct(rms);
  }

  private startLoop(): void {
    this.stopLoop();
    if (!this.ctx) return;
    this.lastAudioClock = this.ctx.currentTime;
    this.lastEmitMs = performance.now();

    const step = () => {
      if (!this.isAudioActive() || !this.ctx) return;
      const audioNow = this.ctx.currentTime;
      const dt = Math.min(0.08, Math.max(0, audioNow - this.lastAudioClock));
      this.lastAudioClock = audioNow;

      if (this.spatial.enabled && this.spatial.pattern !== 'manual' && dt > 0) {
        const dir = this.spatial.reverse ? -1 : 1;
        const radPerSec = (this.spatial.speedRpm * 2 * Math.PI) / 60;
        // Wrap phase gently so float precision stays crisp over hours of listening
        this.phaseRad = (this.phaseRad + dir * radPerSec * dt) % (Math.PI * 200);
        const jumpRate = clamp(this.spatial.jumpRate ?? 1.8, 0.5, 4.0);
        this.jumpPhaseRad = (this.jumpPhaseRad + jumpRate * Math.PI * dt) % (Math.PI * 200);
      }

      this.lastPosition = computeSpatialPosition(this.phaseRad, {
        ...this.spatial,
        jumpPhaseRad: this.jumpPhaseRad,
      });
      this.schedulePannerPosition(this.lastPosition, false);

      const msNow = performance.now();
      if (msNow - this.lastEmitMs >= UI_EMIT_MS) {
        this.lastEmitMs = msNow;
        this.emit();
        if (this.liveSource !== 'off') {
          this.liveInputLevel = this.sampleLiveLevel();
          this.emitLive();
        }
      }
    };

    // Drive audio motion off a stable interval synced to hardware AudioContext.currentTime
    // so dragging sliders, touch scrolling, or heavy renders never stall 16D motion.
    this.tickTimerId = window.setInterval(step, ENGINE_TICK_MS);
  }

  private stopLoop(): void {
    if (this.tickTimerId !== null) {
      window.clearInterval(this.tickTimerId);
      this.tickTimerId = null;
    }
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snap));
  }

  public async export16DWav(track: TrackItem): Promise<Blob> {
    const sampleRate = 44100;
    let sourceBuf: AudioBuffer;
    if (track.sourceType === 'file') {
      const existing = this.uploadedBuffers.get(track.id);
      if (!existing) throw new Error('Audio buffer is not loaded yet.');
      sourceBuf = existing;
    } else {
      const tempCtx = this.ensureContext();
      sourceBuf = synthesizeTrackBuffer(tempCtx, track.motif, Math.min(track.duration, 48));
    }

    const renderDuration = Math.min(sourceBuf.duration, 90);
    const frameCount = Math.floor(renderDuration * sampleRate);
    const offline = new OfflineAudioContext(2, frameCount, sampleRate);

    const src = offline.createBufferSource();
    src.buffer = sourceBuf;

    const bassShelf = offline.createBiquadFilter();
    bassShelf.type = 'lowshelf';
    bassShelf.frequency.value = 82;
    bassShelf.gain.value = this.spatial.enabled ? this.spatial.bassBoost : 0;

    let tail: AudioNode = bassShelf;
    src.connect(bassShelf);
    for (const band of EQ_BANDS) {
      const node = offline.createBiquadFilter();
      node.type = band.type;
      node.frequency.value = band.frequency;
      node.Q.value = band.type === 'peaking' ? 1.15 : 0.7;
      node.gain.value = this.eq[band.id];
      tail.connect(node);
      tail = node;
    }

    const pinnaFilter = offline.createBiquadFilter();
    pinnaFilter.type = 'lowpass';
    pinnaFilter.frequency.value = 18500;
    pinnaFilter.Q.value = 0.62;

    const panner = offline.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 1.25;
    panner.maxDistance = 18;
    panner.rolloffFactor = 0.48;

    const immersion = clamp(this.spatial.immersion ?? 0.95, 0, 1);

    const stepSec = 0.04;
    const dir = this.spatial.reverse ? -1 : 1;
    const radPerSec = (this.spatial.speedRpm * 2 * Math.PI) / 60;
    const jumpRate = clamp(this.spatial.jumpRate ?? 1.8, 0.5, 4.0);
    for (let t = 0; t <= renderDuration; t += stepSec) {
      const phase =
        this.spatial.enabled && this.spatial.pattern !== 'manual' ? dir * radPerSec * t : 0;
      const jumpPhase = this.spatial.enabled ? jumpRate * Math.PI * t : 0;
      const pos = this.spatial.enabled
        ? computeSpatialPosition(phase, { ...this.spatial, jumpPhaseRad: jumpPhase })
        : { x: 0, y: 0, z: -1.25 };
      panner.positionX.setValueAtTime(pos.x, t);
      panner.positionY.setValueAtTime(pos.y, t);
      panner.positionZ.setValueAtTime(pos.z, t);
      pinnaFilter.frequency.setValueAtTime(
        this.spatial.enabled
          ? computePinnaCutoffHz(pos.z, Math.max(0.8, this.spatial.radius), immersion * 0.72)
          : 19500,
        t,
      );
    }

    const wet = this.spatial.enabled ? clamp(this.spatial.reverbMix, 0, 0.85) : 0;
    const dryGain = offline.createGain();
    dryGain.gain.value = this.spatial.enabled ? 0.94 - wet * 0.2 : 1;

    const reverb = offline.createConvolver();
    reverb.buffer = this.getImpulseBuffer(offline, this.spatial.reverbSpace);
    const reverbGain = offline.createGain();
    reverbGain.gain.value = wet * 0.56;

    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = -6;
    comp.knee.value = 24;
    comp.ratio.value = 2.5;

    tail.connect(pinnaFilter);
    pinnaFilter.connect(panner);
    panner.connect(dryGain);
    dryGain.connect(comp);
    panner.connect(reverb);
    reverb.connect(reverbGain);
    reverbGain.connect(comp);
    comp.connect(offline.destination);

    src.start(0);
    const rendered = await offline.startRendering();
    const chL = rendered.getChannelData(0);
    const chR = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : chL;
    const wavBytes = buildWavBuffer([chL, chR], sampleRate);
    return new Blob([wavBytes], { type: 'audio/wav' });
  }

  public dispose(): void {
    this.stopLive();
    this.pause();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const audioEngine = new AuraAudioEngine();
