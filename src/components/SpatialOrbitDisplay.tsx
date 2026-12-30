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
}

/**
 * Strictly read-only (pointer-events-none) live 16D orbit display.
 * Visualizes the continuous "around, over & under" peanut/clover path with
 * 60fps glowing trailing beads directly synced to the Web Audio HRTF phase.
 * Contains zero circle touch/drag handlers.
 */
export function SpatialOrbitDisplay({ spatial, isPlaying }: SpatialOrbitDisplayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spatialRef = useRef(spatial);
  const playingRef = useRef(isPlaying);
  spatialRef.current = spatial;
  playingRef.current = isPlaying;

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
      const h = Math.max(180, Math.round(rect.height));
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
      const normR = Math.max(0.6, s.radius);
      const project = (x: number, y: number, z: number) => {
        const nx = x / (normR * 1.18);
        const nz = z / (normR * 1.18);
        const ny = y / Math.max(1.6, s.elevationDepth * 1.2);
        return {
          px: cx + nx * scaleBase * 1.05,
          py: cy + nz * scaleBase * 0.92 - ny * scaleBase * 0.14,
          depth: ny,
        };
      };

      // Subtle radial glow anchored behind the listener
      const bgGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, scaleBase * 1.45);
      bgGrad.addColorStop(0, active ? 'rgba(224, 145, 69, 0.16)' : 'rgba(148, 163, 184, 0.06)');
      bgGrad.addColorStop(0.55, active ? 'rgba(77, 136, 168, 0.06)' : 'rgba(15, 23, 42, 0)');
      bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle cross axes (L/R, FRONT/BACK)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx - scaleBase * 1.18, cy);
      ctx.lineTo(cx + scaleBase * 1.18, cy);
      ctx.moveTo(cx, cy - scaleBase * 1.06);
      ctx.lineTo(cx, cy + scaleBase * 1.06);
      ctx.stroke();

      // Concentric dashed 3D dome reference ellipses
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1;
      for (const ring of [0.46, 0.78, 1.06]) {
        ctx.beginPath();
        ctx.ellipse(cx, cy, scaleBase * ring, scaleBase * ring * 0.88, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // Outer faint tilted longitude arcs (suggesting over & under 16D sphere)
      ctx.save();
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = 'rgba(224, 145, 69, 0.13)';
      ctx.beginPath();
      ctx.ellipse(cx, cy, scaleBase * 0.42, scaleBase * 0.98, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Full continuous orbit curve matching live audio engine math
      const trail = computeOrbitTrail(s, 144);
      if (trail.length > 1) {
        ctx.beginPath();
        trail.forEach((pt, idx) => {
          const p = project(pt.x, pt.y, pt.z);
          if (idx === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        });
        ctx.strokeStyle = active ? 'rgba(224, 145, 69, 0.48)' : 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Direction labels
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(244, 243, 240, 0.46)';
      ctx.fillText('FRONT', cx, cy - scaleBase * 1.12);
      ctx.fillText('BACK', cx, cy + scaleBase * 1.2);
      ctx.textAlign = 'right';
      ctx.fillText('L', cx - scaleBase * 1.24, cy + 3);
      ctx.textAlign = 'left';
      ctx.fillText('R', cx + scaleBase * 1.24, cy + 3);

      // Center listener head + minimalist headphones mark
      ctx.fillStyle = 'rgba(16, 18, 24, 0.9)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Headphone band
      ctx.strokeStyle = active ? '#E09145' : '#8E8D96';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(cx, cy - 1, 15, Math.PI * 1.05, Math.PI * 1.95);
      ctx.stroke();

      // Headphone earcups
      ctx.fillStyle = active ? '#E09145' : '#8E8D96';
      ctx.beginPath();
      ctx.roundRect(cx - 19, cy - 6, 5, 13, 2.5);
      ctx.roundRect(cx + 14, cy - 6, 5, 13, 2.5);
      ctx.fill();

      // Live glowing trailing beads synced directly to engine phase
      const phase = audioEngine.getPhaseRad();
      const dir = s.reverse ? -1 : 1;
      const beadCount = 18;
      if (active) {
        for (let i = beadCount; i >= 1; i--) {
          const backPhase = phase - dir * i * 0.085;
          const pos = computeSpatialPosition(backPhase, s);
          const p = project(pos.x, pos.y, pos.z);
          const t = 1 - i / (beadCount + 1);
          ctx.fillStyle = `rgba(224, 145, 69, ${(t * 0.55).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.px, p.py, 2.2 + t * 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Active sound source orb
      const headPos = active
        ? computeSpatialPosition(phase, s)
        : { x: 0, y: 0, z: -s.radius };
      const head = project(headPos.x, headPos.y, headPos.z);

      const orbGlow = ctx.createRadialGradient(head.px, head.py, 1, head.px, head.py, playing ? 22 : 15);
      orbGlow.addColorStop(0, active ? 'rgba(244, 243, 240, 0.9)' : 'rgba(148, 163, 184, 0.5)');
      orbGlow.addColorStop(0.35, active ? 'rgba(224, 145, 69, 0.6)' : 'rgba(148, 163, 184, 0.2)');
      orbGlow.addColorStop(1, 'rgba(224, 145, 69, 0)');
      ctx.fillStyle = orbGlow;
      ctx.beginPath();
      ctx.arc(head.px, head.py, playing ? 22 : 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = active ? '#E09145' : '#8E8D96';
      ctx.strokeStyle = '#F4F3F0';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(head.px, head.py, 7.5, 0, Math.PI * 2);
      ctx.fill();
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
      aria-label="Live 16D around, over and under spatial trajectory"
      className="pointer-events-none select-none rounded-2xl border border-white/10 bg-[#0B0D12]/45 backdrop-blur-md px-4 pt-3.5 pb-3"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <div>
          <p className="font-display text-sm font-semibold text-[#F4F3F0] leading-tight">
            360° Spatial Audio
          </p>
          <p className="text-[11px] text-[#E09145]">
            {spatial.enabled ? '16D · around, over and under' : 'Direct stereo bypass'}
          </p>
        </div>
        <span className="font-mono text-[10px] text-[#A7A6B0]">
          {isPlaying && spatial.enabled ? 'LIVE' : 'READY'}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        className="w-full h-[150px] sm:h-[168px] block"
        aria-hidden="true"
      />

      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-center">
        <div>
          <p className="font-mono text-sm font-semibold tabular-nums text-[#F4F3F0]">
            {lapSec.toFixed(1)} s
          </p>
          <p className="text-[10px] text-[#9A99A3]">Lap</p>
        </div>
        <div>
          <p className="font-display text-sm font-semibold text-[#F4F3F0] truncate">
            {chamberLabel}
          </p>
          <p className="text-[10px] text-[#9A99A3]">Room</p>
        </div>
        <div>
          <p className="font-mono text-sm font-semibold tabular-nums text-[#F4F3F0]">
            {closenessPct}%
          </p>
          <p className="text-[10px] text-[#9A99A3]">Closeness</p>
        </div>
      </div>
    </div>
  );
}
