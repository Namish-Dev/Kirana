import { useEffect, useRef } from "react";

/** Live bars from the mic analyser; falls back to a gentle animation (Android). */
export function Waveform({ analyser, active, className = "" }: { analyser: AnalyserNode | null; active: boolean; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !active) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    const bars = 28;
    const buf = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;
    let raf = 0;
    const t0 = performance.now();
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      if (analyser && buf) analyser.getByteFrequencyData(buf);
      const gap = 4;
      const bw = (w - gap * (bars - 1)) / bars;
      for (let i = 0; i < bars; i++) {
        let v: number;
        if (buf) {
          const idx = Math.floor((i / bars) * (buf.length * 0.6));
          v = buf[idx] / 255;
        } else {
          const t = (performance.now() - t0) / 1000;
          v = 0.25 + 0.35 * Math.abs(Math.sin(t * 3 + i * 0.5)) * Math.abs(Math.sin(t * 1.3 + i));
        }
        const bh = Math.max(4, v * h);
        ctx.fillStyle = "#16a34a";
        const x = i * (bw + gap);
        ctx.beginPath();
        ctx.roundRect(x, (h - bh) / 2, bw, bh, bw / 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [analyser, active]);
  if (!active) return <div className={className} />;
  return <canvas ref={ref} className={className} aria-hidden />;
}
