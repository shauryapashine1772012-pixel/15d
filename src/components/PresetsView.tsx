import { useState, type FormEvent } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { EqGains, SpatialPreset, SpatialSettings } from '../types/audio';
import { createCustomPreset } from '../audio/spatialMath';

interface PresetsViewProps {
  presets: SpatialPreset[];
  activePresetId: string | null;
  currentSpatial: SpatialSettings;
  currentEq: EqGains;
  onApplyPreset: (preset: SpatialPreset) => void;
  onSavePreset: (preset: SpatialPreset) => void;
  onDeletePreset: (presetId: string) => void;
}

export function PresetsView({
  presets,
  activePresetId,
  currentSpatial,
  currentEq,
  onApplyPreset,
  onSavePreset,
  onDeletePreset,
}: PresetsViewProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = createCustomPreset(name, description, currentSpatial, currentEq, presets);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    onSavePreset(res.preset);
    setName('');
    setDescription('');
  };

  const factoryPresets = presets.filter((p) => !p.isCustom);
  const customPresets = presets.filter((p) => p.isCustom);

  return (
    <section
      aria-label="16D acoustic presets"
      className="max-w-5xl mx-auto w-full py-6 sm:py-8 px-4 sm:px-6 space-y-8"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#E2E8F0] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F172A]">
            Acoustic Presets
          </h1>
          <p className="text-sm text-[#64748B] mt-1 max-w-xl">
            Switch between tuned 8D and 16D listening chambers or save your current live studio setup.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-[#64748B] whitespace-nowrap">
          {presets.length} profiles
        </span>
      </div>

      {/* Save Current Settings Form */}
      <form
        onSubmit={handleSubmit}
        noValidate
        className="grid grid-cols-1 md:grid-cols-[1fr_1.4fr_auto] gap-3 items-start bg-white border border-[#E2E8F0] rounded-3xl p-4 sm:p-5 shadow-[0_4px_20px_-10px_rgba(15,23,42,0.06)]"
      >
        <div className="space-y-1.5">
          <label htmlFor="preset-name-input" className="block text-xs font-semibold text-[#475569]">
            Preset Name
          </label>
          <input
            id="preset-name-input"
            type="text"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Late Drive 16D"
            className="w-full h-11 px-3.5 text-sm bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="preset-desc-input" className="block text-xs font-semibold text-[#475569]">
            Note (optional)
          </label>
          <input
            id="preset-desc-input"
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deep hall reverb with crisp overhead lift"
            className="w-full h-11 px-3.5 text-sm bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] border border-[#E2E8F0] rounded-xl focus:outline-none focus:border-[#2563EB] focus:bg-white"
          />
        </div>

        <button
          type="submit"
          className="h-11 md:mt-[22px] px-5 inline-flex items-center justify-center gap-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Save Current
        </button>

        {error && (
          <p role="alert" className="md:col-span-3 text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        )}
      </form>

      {/* Saved Custom Presets */}
      {customPresets.length > 0 && (
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">Your Saved Profiles</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {customPresets.map((preset) => {
              const active = preset.id === activePresetId;
              return (
                <div
                  key={preset.id}
                  className={`flex flex-col justify-between p-4 rounded-3xl border-2 transition-colors ${
                    active
                      ? 'bg-[#EEF3FE] border-[#2563EB]'
                      : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <h3 className="font-display text-base font-semibold text-[#0F172A]">
                        {preset.name}
                      </h3>
                      <button
                        type="button"
                        onClick={() => onDeletePreset(preset.id)}
                        aria-label={`Delete preset ${preset.name}`}
                        className="p-1.5 text-[#94A3B8] hover:text-[#DC2626] rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed mb-4">
                      {preset.description}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]/70">
                    <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                      {preset.spatial.speedRpm.toFixed(1)} RPM · {preset.spatial.reverbSpace}
                    </span>
                    <button
                      type="button"
                      onClick={() => onApplyPreset(preset)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                      }`}
                    >
                      {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                      {active ? 'Active' : 'Apply'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Factory Presets */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-semibold text-[#0F172A]">Studio Profiles</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {factoryPresets.map((preset) => {
            const active = preset.id === activePresetId;
            return (
              <div
                key={preset.id}
                className={`flex flex-col justify-between p-4 rounded-3xl border-2 transition-colors ${
                  active
                    ? 'bg-[#EEF3FE] border-[#2563EB]'
                    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                }`}
              >
                <div>
                  <h3 className="font-display text-base font-semibold text-[#0F172A] mb-1.5">
                    {preset.name}
                  </h3>
                  <p className="text-xs text-[#64748B] leading-relaxed mb-4">
                    {preset.description}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#E2E8F0]/70">
                  <span className="font-mono text-[11px] tabular-nums text-[#64748B]">
                    {preset.spatial.speedRpm.toFixed(1)} RPM · {preset.spatial.reverbSpace}
                  </span>
                  <button
                    type="button"
                    onClick={() => onApplyPreset(preset)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                    {active ? 'Active' : 'Apply'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
