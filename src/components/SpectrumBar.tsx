import { useEffect, useRef } from 'react';
import { audioEngine } from '../audio/engine';

interface SpectrumBarProps {
  isPlaying: boolean;
  spatialEnabled: boolean;
}

export function SpectrumBar({ isPlaying, spatialEnabled }: SpectrumBarProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const playingRef = useRef(isPlaying);
  const spatialRef = useRef(spatialEnabled);

  playingRef.current = isPlaying;
  spatialRef.current = spatialEnabled;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(120, Math.floor(rect.width));
      height = Math.max(36, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const data = audioEngine.getFrequencyData();
      const bars = Math.min(44, Math.floor(width / 7));
      const gap = 3;
      const barW = Math.max(2.5, (width - gap * (bars - 1)) / bars);

      for (let i = 0; i < bars; i++) {
        const idx = Math.floor((i / bars) * (data.length * 0.72));
        const val = data[idx] ?? 0;
        const norm = playingRef.current ? val / 255 : Math.max(0.08, val / 255);
        const h = Math.max(4, norm * (height - 4));
        const x = i * (barW + gap);
        const y = height - h;

        const alpha = 0.28 + norm * 0.72;
        ctx.fillStyle = spatialRef.current
          ? `rgba(37, 99, 235, ${alpha.toFixed(3)})`
          : `rgba(100, 116, 139, ${(alpha * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, h, 2);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="spectrum-canvas"
      aria-label="Live audio frequency spectrum"
      className="w-full h-12 md:h-24 block"
    />
  );
}
