import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bluetooth,
  Cable,
  Check,
  Copy,
  Download,
  Gauge,
  Headphones,
  Orbit,
  RefreshCw,
  RotateCcw,
  RotateCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Terminal,
  Volume2,
} from 'lucide-react';
import {
  ADB_GRANT_PERMISSIONS,
  ANDROID_PACKAGE_ID,
  MANIFEST_ONLY_PERMISSIONS,
  buildAdbBatteryExemptCommand,
  buildAdbGrantCommand,
  buildAdbVerifyCommand,
  buildAllAdbCommands,
} from '../audio/adbPermissions';
import { EQ_BANDS, REVERB_CATEGORIES, REVERB_SPACES, SPATIAL_PATTERNS } from '../audio/constants';
import { OUTPUT_PROFILES, formatBalanceLabel, getOutputProfileSpec } from '../audio/outputProfiles';
import { computeClosenessPct, computeLapSeconds } from '../audio/spatialMath';
import type {
  AudioOutputSettings,
  EqBandId,
  EqGains,
  OutputProfileId,
  ReverbCategory,
  ReverbSpace,
  SpatialPattern,
  SpatialSettings,
} from '../types/audio';

export type StudioTab = 'spatial' | 'eq' | 'reverb' | 'output' | 'adb';

interface SpatialRackProps {
  spatial: SpatialSettings;
  eq: EqGains;
  output: AudioOutputSettings;
  isExporting: boolean;
  activeTab?: StudioTab;
  onTabChange?: (tab: StudioTab) => void;
  onUpdateSpatial: (patch: Partial<SpatialSettings>) => void;
  onUpdateEq: (band: EqBandId, value: number) => void;
  onApplyEqCurve: (gains: EqGains) => void;
  onResetEq: () => void;
  onResetSpatial: () => void;
  onUpdateOutput: (patch: Partial<AudioOutputSettings>) => void;
  onTestChannel: (channel: 'left' | 'right' | 'both') => void;
  onSelectSinkDevice: (deviceId: string) => void;
  onExportWav: () => void;
  onNotify?: (message: string, tone?: 'info' | 'error') => void;
}

const EQ_CURVES: Array<{ id: string; label: string; gains: EqGains }> = [
  { id: 'flat', label: 'Flat', gains: { sub: 0, bass: 0, mid: 0, presence: 0, air: 0 } },
  { id: 'bass', label: 'Bass', gains: { sub: 4.5, bass: 3.0, mid: -0.5, presence: 0.5, air: 1.0 } },
  { id: 'vocal', label: 'Vocal', gains: { sub: -0.5, bass: 0, mid: 2.0, presence: 3.5, air: 2.0 } },
  { id: 'warm', label: 'Warm', gains: { sub: 2.0, bass: 2.5, mid: 0.5, presence: -0.5, air: -1.0 } },
  { id: 'air', label: 'Crisp', gains: { sub: 1.0, bass: 0, mid: 0.5, presence: 2.0, air: 4.0 } },
];

interface DottedSliderProps {
  id: string;
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step: number;
  disabled?: boolean;
  onChange: (v: number) => void;
}

/**
 * Material-You-inspired bold tactile dotted live slider matching the Sound Studio reference.
 * Pointer drags update the Web Audio engine synchronously for zero-latency live feel.
 */
function DottedSlider({
  id,
  label,
  valueLabel,
  value,
  min,
  max,
  step,
  disabled,
  onChange,
}: DottedSliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / Math.max(0.0001, max - min)) * 100));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-sm">
        <label
          htmlFor={id}
          className={`font-medium truncate ${disabled ? 'text-[#94A3B8]' : 'text-[#0F172A]'}`}
        >
          {label}
        </label>
        <span
          className={`font-mono text-xs font-semibold tabular-nums shrink-0 ${
            disabled ? 'text-[#94A3B8]' : 'text-[#2563EB]'
          }`}
        >
          {valueLabel}
        </span>
      </div>

      <div className="relative h-7 flex items-center">
        {/* Background track */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 h-3.5 rounded-full bg-[#E6ECFA] overflow-hidden pointer-events-none"
        >
          {/* Active filled track with crisp tick dots */}
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{
              width: `${pct}%`,
              background: disabled
                ? '#CBD5E1'
                : 'radial-gradient(circle, rgba(255,255,255,0.85) 1.6px, transparent 1.9px) 8px center / 18px 100% repeat-x, #2563EB',
            }}
          />
          {/* Subtle inactive dots */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle, rgba(37,99,235,0.18) 1.5px, transparent 1.8px) 8px center / 18px 100% repeat-x',
            }}
          />
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onInput={(e) => onChange(parseFloat((e.target as HTMLInputElement).value))}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="relative z-10 w-full studio-slider disabled:opacity-45"
        />
      </div>
    </div>
  );
}

export function SpatialRack({
  spatial,
  eq,
  output,
  isExporting,
  activeTab: controlledTab,
  onTabChange,
  onUpdateSpatial,
  onUpdateEq,
  onApplyEqCurve,
  onResetEq,
  onResetSpatial,
  onUpdateOutput,
  onTestChannel,
  onSelectSinkDevice,
  onExportWav,
  onNotify,
}: SpatialRackProps) {
  const [internalTab, setInternalTab] = useState<StudioTab>('spatial');
  const [reverbCategory, setReverbCategory] = useState<'All' | ReverbCategory>('All');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [outputDevices, setOutputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('default');
  const [canSwitchSink, setCanSwitchSink] = useState<boolean>(true);
  const [testingChannel, setTestingChannel] = useState<'left' | 'right' | 'both' | null>(null);

  const activeProfileSpec = getOutputProfileSpec(output.profile);

  const refreshDevices = useCallback(async () => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.enumerateDevices !== 'function'
    ) {
      setCanSwitchSink(false);
      return;
    }
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const outs = list.filter((d) => d.kind === 'audiooutput');
      setOutputDevices(outs);
      setCanSwitchSink(
        typeof (window.AudioContext?.prototype as { setSinkId?: unknown } | undefined)?.setSinkId ===
          'function',
      );
    } catch {
      setOutputDevices([]);
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  const handleRunTest = (channel: 'left' | 'right' | 'both') => {
    setTestingChannel(channel);
    onTestChannel(channel);
    window.setTimeout(() => {
      setTestingChannel((prev) => (prev === channel ? null : prev));
    }, 650);
  };

  const handleCopy = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(`Copied ${label}`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      onNotify?.('Copy blocked — select and copy the command manually.', 'error');
    }
  };

  const activeTab = controlledTab ?? internalTab;
  const setTab = (tab: StudioTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  const is8D = spatial.pattern === 'circle' || spatial.pattern === 'pendulum';
  const closenessPct = computeClosenessPct(spatial.radius);
  const lapSec = computeLapSeconds(spatial.speedRpm);

  const activeChamber = useMemo(
    () => REVERB_SPACES.find((s) => s.id === spatial.reverbSpace) ?? REVERB_SPACES[5],
    [spatial.reverbSpace],
  );

  const visibleChambers = useMemo(
    () =>
      reverbCategory === 'All'
        ? REVERB_SPACES
        : REVERB_SPACES.filter((s) => s.category === reverbCategory),
    [reverbCategory],
  );

  const handleSelectMode = (mode: '8d' | '16d') => {
    if (mode === '8d') {
      onUpdateSpatial({
        enabled: true,
        pattern: 'circle',
        elevationDepth: 0.25,
        jumpAmount: 0,
        speedRpm: Math.min(spatial.speedRpm, 12),
      });
    } else {
      onUpdateSpatial({
        enabled: true,
        pattern: 'jumping',
        elevationDepth: Math.max(spatial.elevationDepth, 1.8),
        jumpAmount: Math.max(spatial.jumpAmount ?? 0.85, 0.75),
        speedRpm: 19.4,
      });
    }
  };

  return (
    <aside
      aria-label="Sound Studio controls"
      className="lg:h-full flex flex-col lg:min-h-0 bg-transparent"
    >
      {/* Studio Header */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 pt-4 pb-3 border-b border-[#E2E8F0]">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-[#0F172A] leading-tight">
            Sound Studio
          </h2>
          <p className="text-xs font-medium text-[#2563EB] mt-0.5">
            {spatial.enabled
              ? `360° Spatial Active · ${is8D ? '8D' : '16D'}`
              : 'Direct Stereo Mode'}
          </p>
        </div>

        <button
          type="button"
          onClick={onResetSpatial}
          title="Reset studio defaults"
          aria-label="Reset studio defaults"
          className="w-10 h-10 flex items-center justify-center rounded-xl text-[#475569] hover:text-[#0F172A] hover:bg-[#EEF3FE] transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <RotateCw className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Clean Underline Tabs: 16D | EQ | Reverb | Output | ADB */}
      <div
        role="tablist"
        aria-label="Sound Studio sections"
        className="shrink-0 grid grid-cols-5 border-b border-[#E2E8F0] px-1 bg-white/60"
      >
        {(
          [
            { id: 'spatial', label: '16D' },
            { id: 'eq', label: 'EQ' },
            { id: 'reverb', label: 'Reverb' },
            { id: 'output', label: 'Output' },
            { id: 'adb', label: 'ADB' },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(tab.id)}
              className={`relative min-h-[44px] px-1.5 text-xs font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#2563EB] ${
                active ? 'text-[#2563EB]' : 'text-[#64748B] hover:text-[#0F172A]'
              }`}
            >
              {tab.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-[3px] rounded-t-full bg-[#2563EB]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Scrollable Tab Body */}
      <div className="lg:flex-1 lg:min-h-0 lg:overflow-y-auto aura-scroll p-3.5 space-y-3">
        {activeTab === 'spatial' && (
          <>
            {/* Signature 8D / 16D 2-Card Mode Switcher */}
            <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Spatial dimension mode">
              <button
                type="button"
                aria-pressed={spatial.enabled && is8D}
                onClick={() => handleSelectMode('8d')}
                className={`p-3.5 rounded-2xl text-left border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  spatial.enabled && is8D
                    ? 'bg-[#EEF3FE] border-[#2563EB] shadow-[0_6px_18px_-8px_rgba(37,99,235,0.28)]'
                    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                }`}
              >
                <RotateCw
                  className={`w-4.5 h-4.5 mb-2 ${
                    spatial.enabled && is8D ? 'text-[#2563EB]' : 'text-[#475569]'
                  }`}
                  aria-hidden="true"
                />
                <p
                  className={`font-display text-lg font-semibold leading-none ${
                    spatial.enabled && is8D ? 'text-[#2563EB]' : 'text-[#0F172A]'
                  }`}
                >
                  8D
                </p>
                <p className="text-[11px] text-[#64748B] leading-snug mt-1">
                  Sweeps past each ear, around your head
                </p>
              </button>

              <button
                type="button"
                aria-pressed={spatial.enabled && !is8D}
                onClick={() => handleSelectMode('16d')}
                className={`p-3.5 rounded-2xl text-left border-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  spatial.enabled && !is8D
                    ? 'bg-[#EEF3FE] border-[#2563EB] shadow-[0_6px_18px_-8px_rgba(37,99,235,0.28)]'
                    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                }`}
              >
                <Orbit
                  className={`w-4.5 h-4.5 mb-2 ${
                    spatial.enabled && !is8D ? 'text-[#2563EB]' : 'text-[#475569]'
                  }`}
                  aria-hidden="true"
                />
                <p
                  className={`font-display text-lg font-semibold leading-none ${
                    spatial.enabled && !is8D ? 'text-[#2563EB]' : 'text-[#0F172A]'
                  }`}
                >
                  16D
                </p>
                <p className="text-[11px] text-[#64748B] leading-snug mt-1">
                  Around, over and under your head
                </p>
              </button>
            </div>

            {/* Motion Card with Bold Dotted Live Sliders */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0] shadow-[0_4px_22px_-12px_rgba(15,23,42,0.08)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#EEF3FE] flex items-center justify-center shrink-0">
                    <Gauge className="w-5 h-5 text-[#2563EB]" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">Motion</h3>
                </div>

                <button
                  type="button"
                  onClick={() => onUpdateSpatial({ reverse: !spatial.reverse })}
                  aria-pressed={spatial.reverse}
                  disabled={!spatial.enabled}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-[#475569] hover:text-[#2563EB] hover:bg-[#EEF3FE] transition-colors disabled:opacity-40 whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                  {spatial.reverse ? 'Reverse' : 'Forward'}
                </button>
              </div>

              <DottedSlider
                id="fader-speed"
                label="Orbit speed"
                valueLabel={`${lapSec.toFixed(1)} s per lap`}
                value={spatial.speedRpm}
                min={2}
                max={30}
                step={0.5}
                disabled={!spatial.enabled}
                onChange={(v) => onUpdateSpatial({ speedRpm: v })}
              />

              <DottedSlider
                id="fader-radius"
                label="Closeness"
                valueLabel={`${closenessPct}%`}
                value={closenessPct}
                min={10}
                max={100}
                step={1}
                disabled={!spatial.enabled}
                onChange={(pct) => {
                  const t = (pct - 10) / 90;
                  const radius = Number((4.5 - t * (4.5 - 0.8)).toFixed(2));
                  onUpdateSpatial({ radius });
                }}
              />

              <DottedSlider
                id="fader-elev"
                label="Over & under height"
                valueLabel={`${spatial.elevationDepth.toFixed(1)} m`}
                value={spatial.elevationDepth}
                min={0}
                max={3.2}
                step={0.1}
                disabled={!spatial.enabled}
                onChange={(v) => onUpdateSpatial({ elevationDepth: v })}
              />

              {!is8D && (
                <div className="grid grid-cols-1 gap-4 pt-2 border-t border-[#F1F5F9]">
                  <DottedSlider
                    id="fader-jump-amount"
                    label="Jump bounce"
                    valueLabel={`${Math.round((spatial.jumpAmount ?? 0.85) * 100)}%`}
                    value={spatial.jumpAmount ?? 0.85}
                    min={0}
                    max={1}
                    step={0.02}
                    disabled={!spatial.enabled}
                    onChange={(v) => onUpdateSpatial({ jumpAmount: v })}
                  />
                  <DottedSlider
                    id="fader-jump-rate"
                    label="Jump speed"
                    valueLabel={`${(spatial.jumpRate ?? 1.8).toFixed(1)}/s`}
                    value={spatial.jumpRate ?? 1.8}
                    min={0.5}
                    max={4.0}
                    step={0.1}
                    disabled={!spatial.enabled}
                    onChange={(v) => onUpdateSpatial({ jumpRate: v })}
                  />
                </div>
              )}
            </div>

            {/* Compact Orbit Path selector */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0] space-y-2.5">
              <span className="text-xs font-semibold text-[#475569]">Orbit Pattern</span>
              <div className="grid grid-cols-3 gap-2">
                {SPATIAL_PATTERNS.map((pat) => {
                  const active = spatial.pattern === pat.id;
                  return (
                    <button
                      key={pat.id}
                      type="button"
                      title={pat.hint}
                      aria-pressed={active}
                      disabled={!spatial.enabled}
                      onClick={() => onUpdateSpatial({ pattern: pat.id as SpatialPattern })}
                      className={`min-h-[40px] px-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap truncate disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-sm shadow-[#2563EB]/20'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#93C5FD] hover:text-[#0F172A]'
                      }`}
                    >
                      {pat.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {activeTab === 'eq' && (
          <div className="space-y-4">
            {/* Quick EQ Curves */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#EEF3FE] flex items-center justify-center shrink-0">
                    <Sliders className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-[#0F172A]">
                    5-Band Equalizer
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={onResetEq}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#2563EB] transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Flat
                </button>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 aura-scroll">
                {EQ_CURVES.map((curve) => (
                  <button
                    key={curve.id}
                    type="button"
                    onClick={() => onApplyEqCurve(curve.gains)}
                    className="px-3 py-1.5 text-xs font-medium rounded-xl bg-[#F1F5F9] hover:bg-[#EEF3FE] text-[#334155] hover:text-[#2563EB] transition-colors whitespace-nowrap shrink-0"
                  >
                    {curve.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3 pt-1">
                {EQ_BANDS.map((band) => {
                  const val = eq[band.id];
                  const sign = val > 0 ? '+' : '';
                  return (
                    <div key={band.id} className="grid grid-cols-[54px_1fr_44px] items-center gap-2.5">
                      <label
                        htmlFor={`eq-${band.id}`}
                        className="text-xs font-medium text-[#475569] whitespace-nowrap"
                      >
                        {band.freqLabel}
                      </label>
                      <input
                        id={`eq-${band.id}`}
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={val}
                        onInput={(e) => onUpdateEq(band.id, parseFloat((e.target as HTMLInputElement).value))}
                        onChange={(e) => onUpdateEq(band.id, parseFloat(e.target.value))}
                        className="w-full aura-eq-slider"
                      />
                      <span className="font-mono text-xs tabular-nums text-right font-semibold text-[#0F172A]">
                        {sign}
                        {val.toFixed(1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sub Bass Punch */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0]">
              <DottedSlider
                id="fader-bass"
                label="Sub bass punch"
                valueLabel={`+${spatial.bassBoost.toFixed(1)} dB`}
                value={spatial.bassBoost}
                min={0}
                max={12}
                step={0.5}
                disabled={!spatial.enabled}
                onChange={(v) => onUpdateSpatial({ bassBoost: v })}
              />
            </div>

            <button
              type="button"
              onClick={onExportWav}
              disabled={isExporting}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 text-sm font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-2xl shadow-sm shadow-[#2563EB]/20 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              {isExporting ? 'Rendering 16D WAV...' : 'Export 16D WAV'}
            </button>
          </div>
        )}

        {activeTab === 'reverb' && (
          <div className="space-y-4">
            {/* Reverb / Echo / Immersion Live Mix */}
            <div className="rounded-3xl bg-white p-4 sm:p-5 border border-[#E2E8F0] space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#EEF3FE] flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0F172A] leading-tight">
                    Room & Effects
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Active: {activeChamber.label} · {activeChamber.durationSec.toFixed(1)}s
                  </p>
                </div>
              </div>

              <DottedSlider
                id="fader-reverb"
                label="Reverb amount"
                valueLabel={`${Math.round(spatial.reverbMix * 100)}%`}
                value={spatial.reverbMix}
                min={0}
                max={0.8}
                step={0.02}
                disabled={!spatial.enabled}
                onChange={(v) => onUpdateSpatial({ reverbMix: v })}
              />

              <DottedSlider
                id="fader-echo"
                label="Echo shimmer"
                valueLabel={`${Math.round(spatial.echoMix * 100)}%`}
                value={spatial.echoMix}
                min={0}
                max={0.45}
                step={0.01}
                disabled={!spatial.enabled}
                onChange={(v) => onUpdateSpatial({ echoMix: v })}
              />

              <DottedSlider
                id="fader-immersion"
                label="Immersion depth"
                valueLabel={`${Math.round((spatial.immersion ?? 0.95) * 100)}%`}
                value={spatial.immersion ?? 0.95}
                min={0.1}
                max={1}
                step={0.02}
                disabled={!spatial.enabled}
                onChange={(v) => onUpdateSpatial({ immersion: v })}
              />
            </div>

            {/* Categorized 20 Reverb Chambers */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0] space-y-3">
              <div
                role="tablist"
                aria-label="Filter reverb categories"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5 aura-scroll"
              >
                {REVERB_CATEGORIES.map((cat) => {
                  const active = reverbCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      disabled={!spatial.enabled}
                      onClick={() => setReverbCategory(cat.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="reverb-chamber-grid"
                className="grid grid-cols-2 gap-2 max-h-[260px] overflow-y-auto pr-0.5 aura-scroll"
              >
                {visibleChambers.map((space) => {
                  const active = spatial.reverbSpace === space.id;
                  return (
                    <button
                      key={space.id}
                      type="button"
                      title={space.hint}
                      aria-pressed={active}
                      disabled={!spatial.enabled}
                      onClick={() => onUpdateSpatial({ reverbSpace: space.id as ReverbSpace })}
                      className={`flex items-center justify-between gap-1.5 px-3 py-2.5 text-left rounded-xl border transition-colors min-w-0 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                        active
                          ? 'bg-[#EEF3FE] text-[#2563EB] border-[#2563EB]'
                          : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#93C5FD]'
                      }`}
                    >
                      <span className="text-xs font-semibold truncate">{space.label}</span>
                      <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                        {space.durationSec.toFixed(1)}s
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'output' && (
          <div className="space-y-3.5">
            {/* Headphones / Wired Cable Earphones Output Selector */}
            <div className="rounded-3xl bg-white p-4 sm:p-5 border border-[#E2E8F0] shadow-[0_4px_22px_-12px_rgba(15,23,42,0.08)] space-y-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#EEF3FE] text-[#2563EB] flex items-center justify-center shrink-0">
                  {output.profile === 'wired' ? (
                    <Cable className="w-5 h-5" aria-hidden="true" />
                  ) : output.profile === 'bluetooth' ? (
                    <Bluetooth className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Headphones className="w-5 h-5" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-semibold text-[#0F172A] leading-tight">
                    Headphones &amp; Cable Earphones
                  </h3>
                  <p className="text-xs text-[#64748B] truncate">
                    {activeProfileSpec.label} · {Math.round(activeProfileSpec.lookaheadSec * 1000)}ms ramp
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Audio output profile">
                {OUTPUT_PROFILES.map((prof) => {
                  const active = output.profile === prof.id;
                  const Icon =
                    prof.id === 'wired'
                      ? Cable
                      : prof.id === 'bluetooth'
                        ? Bluetooth
                        : Headphones;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        onUpdateOutput({ profile: prof.id as OutputProfileId })
                      }
                      className={`p-2.5 rounded-2xl border-2 text-left transition-all min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                        active
                          ? 'bg-[#EEF3FE] border-[#2563EB] text-[#2563EB]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] hover:border-[#93C5FD] text-[#334155]'
                      }`}
                    >
                      <Icon className="w-4 h-4 mb-1.5" aria-hidden="true" />
                      <p className="text-[11px] font-semibold leading-tight truncate">
                        {prof.shortLabel}
                      </p>
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-[#64748B] leading-snug">
                {activeProfileSpec.description}
              </p>

              {/* Ultra-Clear 16D Switch */}
              <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-[#F1F5F9]">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0F172A]">Ultra-Clear 16D</p>
                  <p className="text-[11px] text-[#64748B] leading-snug">
                    Cuts low-end mud &amp; reverb smear for crisp vocals
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={output.clearMode}
                  aria-label="Toggle Ultra-Clear 16D tuning"
                  onClick={() => onUpdateOutput({ clearMode: !output.clearMode })}
                  className={`relative w-11 h-6 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                    output.clearMode ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      output.clearMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Working Cable Earphone L / R Channel Test + Balance Corrector */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                  <h4 className="text-xs font-semibold text-[#0F172A]">
                    Earphone L / R Check
                  </h4>
                </div>
                {Math.abs(output.balance) >= 0.03 && (
                  <button
                    type="button"
                    onClick={() => onUpdateOutput({ balance: 0 })}
                    className="text-[11px] font-semibold text-[#2563EB] hover:underline"
                  >
                    Center
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'left', label: 'Test Left' },
                    { id: 'both', label: 'Both' },
                    { id: 'right', label: 'Test Right' },
                  ] as const
                ).map((ch) => {
                  const active = testingChannel === ch.id;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => handleRunTest(ch.id)}
                      className={`min-h-[42px] px-2 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                        active
                          ? 'bg-[#2563EB] text-white border-[#2563EB]'
                          : 'bg-[#F8FAFC] text-[#334155] border-[#E2E8F0] hover:border-[#93C5FD] hover:text-[#2563EB]'
                      }`}
                    >
                      {ch.label}
                    </button>
                  );
                })}
              </div>

              <DottedSlider
                id="fader-balance"
                label="L / R cable balance"
                valueLabel={formatBalanceLabel(output.balance)}
                value={output.balance}
                min={-1}
                max={1}
                step={0.05}
                onChange={(v) => onUpdateOutput({ balance: v })}
              />
            </div>

            {/* Connected Audio Output Device Picker */}
            <div className="rounded-3xl bg-white p-4 border border-[#E2E8F0] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">Output Device</span>
                <button
                  type="button"
                  onClick={() => void refreshDevices()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                >
                  <RefreshCw className="w-3 h-3" aria-hidden="true" />
                  Refresh
                </button>
              </div>

              {canSwitchSink && outputDevices.length > 0 ? (
                <select
                  aria-label="Select audio output device"
                  value={selectedDeviceId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedDeviceId(id);
                    onSelectSinkDevice(id);
                  }}
                  className="w-full min-h-[42px] px-3 text-xs font-medium text-[#0F172A] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  {outputDevices.map((dev, idx) => (
                    <option key={dev.deviceId || idx} value={dev.deviceId}>
                      {dev.label || `Audio Output ${idx + 1}`}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-[11px] text-[#64748B] leading-relaxed">
                  Your plugged-in 3.5mm / Type-C cable earphones or Bluetooth headset are automatically used by your phone or system.
                </p>
              )}
            </div>
          </div>
        )}

        {activeTab === 'adb' && (
          <div className="space-y-3.5">
            {/* ADB Permission Overview Card */}
            <div className="rounded-3xl bg-white p-4 sm:p-5 border border-[#E2E8F0] shadow-[0_4px_22px_-12px_rgba(15,23,42,0.08)] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#EEF3FE] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Terminal className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-[#0F172A] leading-tight">
                      ADB Permissions
                    </h3>
                    <p className="font-mono text-[11px] text-[#64748B] truncate">
                      {ANDROID_PACKAGE_ID}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy('all', buildAllAdbCommands(), 'all ADB commands')
                  }
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] text-xs font-semibold rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors shrink-0 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  {copiedKey === 'all' ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copiedKey === 'all' ? 'Copied' : 'Copy All'}
                </button>
              </div>

              <p className="text-xs text-[#475569] leading-relaxed">
                Android blocks apps from granting ADB permissions to themselves. Run these commands once via PC USB Debugging, Wireless Debugging, or Shizuku/LADB after installing the APK.
              </p>

              {/* Individual Grant Commands */}
              <div className="space-y-2">
                {ADB_GRANT_PERMISSIONS.map((item) => {
                  const cmd = buildAdbGrantCommand(item.permission);
                  const isCopied = copiedKey === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#0F172A] leading-tight">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5 leading-snug">
                            {item.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Copy ${item.label} ADB command`}
                          onClick={() => void handleCopy(item.id, cmd, item.label)}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                            isCopied
                              ? 'bg-[#EEF3FE] border-[#2563EB] text-[#2563EB]'
                              : 'bg-white border-[#E2E8F0] text-[#475569] hover:border-[#93C5FD] hover:text-[#2563EB]'
                          }`}
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <code className="block font-mono text-[10.5px] leading-snug text-[#1E3A8A] bg-white border border-[#E2E8F0] rounded-xl px-2.5 py-2 overflow-x-auto whitespace-nowrap aura-scroll select-all">
                        {cmd}
                      </code>
                    </div>
                  );
                })}
              </div>

              {/* Keep Audio Effects Alive (Battery Whitelist) */}
              <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">
                    Keep Alive (No Battery Kill)
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy(
                        'battery',
                        buildAdbBatteryExemptCommand(),
                        'keep-alive command',
                      )
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    {copiedKey === 'battery' ? (
                      <Check className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    {copiedKey === 'battery' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <code className="block font-mono text-[10.5px] leading-snug text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-2 overflow-x-auto whitespace-nowrap aura-scroll select-all">
                  {buildAdbBatteryExemptCommand()}
                </code>
              </div>

              {/* Verify Command */}
              <div className="pt-2 border-t border-[#F1F5F9] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0F172A]">Verify Grants</span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopy('verify', buildAdbVerifyCommand(), 'verify command')
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline whitespace-nowrap"
                  >
                    {copiedKey === 'verify' ? (
                      <Check className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3 h-3" aria-hidden="true" />
                    )}
                    {copiedKey === 'verify' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <code className="block font-mono text-[10.5px] leading-snug text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-2.5 py-2 overflow-x-auto whitespace-nowrap aura-scroll select-all">
                  {buildAdbVerifyCommand()}
                </code>
              </div>
            </div>

            {/* Manifest Info & 3-Step Tip */}
            <div className="rounded-2xl bg-[#EEF3FE] px-4 py-3 flex items-start gap-2.5 text-xs text-[#1E3A8A]">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-[#2563EB]" aria-hidden="true" />
              <div className="space-y-1 leading-relaxed">
                <p>
                  <strong>Install-time auto-granted:</strong>{' '}
                  <span className="font-mono text-[11px]">{MANIFEST_ONLY_PERMISSIONS.join(', ')}</span>
                </p>
                <p>
                  1. Enable Developer Options &amp; USB/Wireless Debugging. 2. Install the Aura 16D APK. 3. Run the copied ADB commands once.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
