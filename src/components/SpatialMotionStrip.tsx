import { computeStereoPan } from '../audio/spatialMath';
import type { SpatialPosition, SpatialSettings } from '../types/audio';

interface SpatialMotionStripProps {
  spatial: SpatialSettings;
  position: SpatialPosition;
  isPlaying: boolean;
}

/**
 * Clean non-interactive live spatial telemetry strip styled in Porcelain Sound Studio.
 */
export function SpatialMotionStrip({
  spatial,
  position,
  isPlaying,
}: SpatialMotionStripProps) {
  const immersion = spatial.immersion ?? 0.95;
  const pan = spatial.enabled ? computeStereoPan(position.x, Math.max(0.8, spatial.radius), immersion) : 0;
  const panPct = 50 + pan * 46;

  const depthNorm = spatial.enabled
    ? Math.max(-1, Math.min(1, position.z / Math.max(0.8, spatial.radius)))
    : -0.5;
  const depthPct = 50 + depthNorm * 46;

  const elevMax = Math.max(1, spatial.elevationDepth);
  const elevNorm = spatial.enabled ? Math.max(-1, Math.min(1, position.y / elevMax)) : 0;
  const elevPct = 50 + elevNorm * 46;

  const panLabel =
    Math.abs(pan) < 0.04
      ? 'Center'
      : pan < 0
        ? `Left ${Math.round(Math.abs(pan) * 100)}%`
        : `Right ${Math.round(Math.abs(pan) * 100)}%`;

  const depthLabel =
    Math.abs(depthNorm) < 0.14 ? 'Beside' : depthNorm < 0 ? 'Front' : 'Behind';

  const elevLabel =
    Math.abs(position.elevationDeg) < 6
      ? 'Level'
      : position.elevationDeg > 0
        ? `Over +${position.elevationDeg}°`
        : `Under ${position.elevationDeg}°`;

  const jumpPct = spatial.enabled
    ? Math.round(Math.max(0, Math.min(1, position.jumpPulse ?? 0)) * 100)
    : 0;
  const jumpLabel =
    !spatial.enabled || (spatial.pattern !== 'jumping' && (spatial.jumpAmount ?? 0) <= 0.01)
      ? 'Off'
      : jumpPct < 10
        ? 'Low'
        : `Hop ${jumpPct}%`;

  return (
    <div
      data-testid="spatial-motion-strip"
      aria-label="Live spatial motion readout"
      className="rounded-2xl bg-white px-4 py-3.5 border border-[#E2E8F0]/80 shadow-[0_4px_20px_-10px_rgba(15,23,42,0.08)] space-y-3"
    >
      {/* Ear-to-Ear Pan */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-[#475569]">Ear-to-Ear Pan</span>
          <span className="font-mono tabular-nums font-medium text-[#0F172A]">{panLabel}</span>
        </div>
        <div className="relative h-2 rounded-full bg-[#E8EFFF] overflow-hidden">
          <div aria-hidden="true" className="absolute top-0 bottom-0 w-px left-1/2 bg-[#CBD5E1]" />
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 bg-[#60A5FA]/55 transition-[left,width] duration-75"
            style={{
              left: `${Math.min(50, panPct)}%`,
              width: `${Math.abs(panPct - 50)}%`,
            }}
          />
          <div
            aria-hidden="true"
            className={`absolute top-0 bottom-0 w-2.5 -translate-x-1/2 rounded-full transition-[left] duration-75 ${
              spatial.enabled && isPlaying ? 'bg-[#2563EB]' : 'bg-[#64748B]'
            }`}
            style={{ left: `${panPct}%` }}
          />
        </div>
        <div className="flex justify-between font-mono text-[10px] text-[#64748B]">
          <span>L</span>
          <span>Center</span>
          <span>R</span>
        </div>
      </div>

      {/* Depth / Height / Jump */}
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px]">
            <span className="text-[#64748B]">Depth</span>
            <span className="font-mono tabular-nums font-medium text-[#0F172A] truncate">
              {depthLabel}
            </span>
          </div>
          <div className="relative h-1.5 rounded-full bg-[#E8EFFF]">
            <div aria-hidden="true" className="absolute top-0 bottom-0 w-px left-1/2 bg-[#CBD5E1]" />
            <div
              aria-hidden="true"
              className="absolute -top-0.5 -bottom-0.5 w-2 -translate-x-1/2 rounded-full bg-[#2563EB] transition-[left] duration-75"
              style={{ left: `${depthPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px]">
            <span className="text-[#64748B]">Height</span>
            <span className="font-mono tabular-nums font-medium text-[#0F172A] truncate">
              {elevLabel}
            </span>
          </div>
          <div className="relative h-1.5 rounded-full bg-[#E8EFFF]">
            <div aria-hidden="true" className="absolute top-0 bottom-0 w-px left-1/2 bg-[#CBD5E1]" />
            <div
              aria-hidden="true"
              className="absolute -top-0.5 -bottom-0.5 w-2 -translate-x-1/2 rounded-full bg-[#2563EB] transition-[left] duration-75"
              style={{ left: `${elevPct}%` }}
            />
          </div>
        </div>

        <div className="space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-1 text-[11px]">
            <span className="text-[#64748B]">Jump</span>
            <span className="font-mono tabular-nums font-medium text-[#0F172A] truncate">
              {jumpLabel}
            </span>
          </div>
          <div className="relative h-1.5 rounded-full bg-[#E8EFFF] overflow-hidden">
            <div
              aria-hidden="true"
              className="h-full rounded-full bg-[#2563EB] transition-[width] duration-75"
              style={{ width: `${jumpPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
