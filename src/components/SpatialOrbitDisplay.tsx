import { useEffect, useRef } from 'react';
import { REVERB_SPACES } from '../audio/constants';
import { audioEngine } from '../audio/engine';
import {
  computeClosenessPct,
  computeLapSeconds,
  computeOrbitTrail,
  computeSpatialPosition,
} from '../audio/spatialMath';
import type { SpatialSettings } from '../types/audio';

interface SpatialOrbitDisplayProps {
  spatial: SpatialSettings;
  isPlaying: boolean;
  onToggleEnabled?: () => void;
}

/**
 * Strictly read-only (pointer-events-none on canvas) live 360° orbit display
 * styled in the crisp Porcelain Sound Studio aesthetic with electric blue
 * trailing beads synchronized directly to the hardware-clock audio phase.
 */
export function SpatialOrbitDisplay({
  spatial,
  isPlaying,
  onToggleEnabled,
}: SpatialOrbitDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spatialRef = useRef(spatial);
  const playingRef = useRef(isPlaying);
  spatialRef.current = spatial;
  playingRef.current = isPlaying;

  const is8D = spatial.pattern === 'circle' || spatial.pattern === 'pendulum';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(200, Math.round(rect.width));
      const h = Math.max(170, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      resize();
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const cx = w / 2;
      const cy = h / 2;
      const s = spatialRef.current;
      const active = s.enabled;
      const playing = playingRef.current;

      ctx.clearRect(0, 0, w, h);

      const scaleBase = Math.min(w, h) * 0.36;
      const normR = Math.max(0.72, s.radius);
      const project = (x: number, y: number, z: number) => {
        const nx = x / (normR * 1.15);
        const nz = z / (normR * 1.15);
        const ny = y / Math.max(1.6, s.elevationDepth * 1.2);
        return {
          px: cx + nx * scaleBase * 1.05,
          py: cy + nz * scaleBase * 0.92 - ny * scaleBase * 0.14,
        };
      };

      // Soft atmospheric ice-blue glow centered on listener
      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, scaleBase * 1.48);
      bgGrad.addColorStop(0, active ? 'rgba(59, 130, 246, 0.22)' : 'rgba(148, 163, 184, 0.12)');
      bgGrad.addColorStop(0.55, active ? 'rgba(147, 197, 253, 0.14)' : 'rgba(226, 232, 240, 0.06)');
      bgGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle cross axes (L/R, FRONT/BACK)
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - scaleBase * 1.2, cy);
      ctx.lineTo(cx + scaleBase * 1.2, cy);
      ctx.moveTo(cx, cy - scaleBase * 1.08);
      ctx.lineTo(cx, cy + scaleBase * 1.08);
      ctx.stroke();

      // Concentric dashed 3D dome reference rings
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.13)';
      ctx.lineWidth = 1;
      for (const ring of [0.46, 0.78, 1.08]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, scaleBase * ring, scaleBase * ring * 0.86, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Soft outer diagonal dome rings (360° sphere cue)
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy, scaleBase * 1.15, scaleBase * 0.62, 0.45, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(cx, cy, scaleBase * 1.15, scaleBase * 0.62, -0.45, 0, Math.PI * 2);
      ctx.stroke();

      // Continuous orbit curve synced directly to live audio math
      const trail = computeOrbitTrail(s, 144);
      if (trail.length > 1) {
        ctx.beginPath();
        trail.forEach((pt, idx) => {
          const p = project(pt.x, pt.y, pt.z);
          if (idx === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        });
        ctx.strokeStyle = active ? 'rgba(59, 130, 246, 0.52)' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }

      // Direction labels
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(71, 85, 105, 0.7)';
      ctx.fillText('FRONT', cx, cy - scaleBase * 1.14);
      ctx.fillText('BACK', cx, cy + scaleBase * 1.24);
      ctx.textAlign = 'right';
      ctx.fillText('L', cx - scaleBase * 1.26, cy + 3);
      ctx.textAlign = 'left';
      ctx.fillText('R', cx + scaleBase * 1.26, cy + 3);

      // Center listener head + electric blue headphones silhouette
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = active ? '#2563EB' : '#94A3B8';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.arc(cx, cy - 1, 16, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();

      ctx.fillStyle = active ? '#2563EB' : '#94A3B8';
      ctx.beginPath();
      ctx.roundRect(cx - 20, cy - 6, 5.5, 13, 2.75);
      ctx.roundRect(cx + 14.5, cy - 6, 5.5, 13, 2.75);
      ctx.fill();

      // Trailing translucent blue beads synced to BOTH phase & jumpPhaseRad
      const phase = audioEngine.getPhaseRad();
      const jumpPhase = audioEngine.getJumpPhaseRad();
      const dir = s.reverse ? -1 : 1;
      const beadCount = 18;
      if (active) {
        for (let i = beadCount; i >= 1; i--) {
          const backPhase = phase - dir * i * 0.085;
          const pos = computeSpatialPosition(backPhase, { ...s, jumpPhaseRad: jumpPhase });
          const p = project(pos.x, pos.y, pos.z);
          const t = 1 - i / (beadCount + 1);
          ctx.fillStyle = `rgba(59, 130, 246, ${(t * 0.42).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.px, p.py, 2.2 + t * 4.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Active sound source orb
      const headPos = active
        ? computeSpatialPosition(phase, { ...s, jumpPhaseRad: jumpPhase })
        : { x: 0, y: 0, z: -s.radius };
      const head = project(headPos.x, headPos.y, headPos.z);

      const orbGlow = ctx.createRadialGradient(
        head.px,
        head.py,
        2,
        head.px,
        head.py,
        playing ? 26 : 18,
      );
      orbGlow.addColorStop(0, active ? 'rgba(37, 99, 235, 0.55)' : 'rgba(148, 163, 184, 0.35)');
      orbGlow.addColorStop(0.45, active ? 'rgba(96, 165, 250, 0.25)' : 'rgba(148, 163, 184, 0.12)');
      orbGlow.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(head.px, head.py, playing ? 26 : 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = active ? '#2563EB' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(head.px, head.py, 10, 0, Math.PI * 2);
      ctx.fill();

      // Tiny white music-note dot inside the active orb
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(head.px - 1, head.py + 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(head.px + 1, head.py + 2);
      ctx.lineTo(head.px + 1, head.py - 3.5);
      ctx.lineTo(head.px + 3.5, head.py - 2.5);
      ctx.stroke();

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const lapSec = computeLapSeconds(spatial.speedRpm);
  const closenessPct = computeClosenessPct(spatial.radius);
  const chamberLabel =
    REVERB_SPACES.find((r) => r.id === spatial.reverbSpace)?.label ?? 'Concert Hall';

  return (
    <div
      data-testid="spatial-orbit-display"
      aria-label="Live 360 degree spatial audio trajectory"
      className="select-none rounded-3xl bg-white px-5 pt-4 pb-4 shadow-[0_6px_28px_-12px_rgba(37,99,235,0.16)] border border-[#E2E8F0]/80"
    >
      <div className="flex items-start justify-between gap-3 mb-1">
        <div>
          <p className="font-display text-lg font-semibold text-[#0F172A] leading-tight">
            360° Spatial Audio
          </p>
          <p className="text-xs font-medium text-[#2563EB] mt-0.5">
            {!spatial.enabled
              ? 'Direct stereo bypass'
              : is8D
                ? '8D · around your head'
                : '16D · around, over and under'}
          </p>
        </div>

        {onToggleEnabled ? (
          <button
            type="button"
            role="switch"
            aria-checked={spatial.enabled}
            aria-label={spatial.enabled ? 'Disable spatial audio' : 'Enable spatial audio'}
            onClick={onToggleEnabled}
            className={`relative w-12 h-7 rounded-full transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
              spatial.enabled ? 'bg-[#2563EB]' : 'bg-[#CBD5E1]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                spatial.enabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        ) : (
          <span className="font-mono text-[11px] font-medium text-[#64748B]">
            {isPlaying && spatial.enabled ? 'LIVE' : 'READY'}
          </span>
        )}
      </div>

      <canvas
        ref={canvasRef}
        className="w-full h-[196px] sm:h-[224px] block pointer-events-none"
        aria-hidden="true"
      />

      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#F1F5F9] text-center">
        <div>
          <p className="font-mono text-base font-semibold tabular-nums text-[#0F172A]">
            {lapSec.toFixed(1)} s
          </p>
          <p className="text-xs text-[#64748B]">Lap</p>
        </div>
        <div>
          <p className="font-display text-base font-semibold text-[#0F172A] truncate">
            {chamberLabel}
          </p>
          <p className="text-xs text-[#64748B]">Room</p>
        </div>
        <div>
          <p className="font-mono text-base font-semibold tabular-nums text-[#0F172A]">
            {closenessPct}%
          </p>
          <p className="text-xs text-[#64748B]">Closeness</p>
        </div>
      </div>
    </div>
  );
}
