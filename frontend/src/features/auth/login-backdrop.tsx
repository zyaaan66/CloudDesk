"use client";

import { useEffect, useRef } from "react";

interface WaveLayer {
  leftY: number;
  rightY: number;
  amp1: number;
  amp2: number;
  freq1: number;
  freq2: number;
  speed: number;
  phase: number;
  breathSpeed: number;
  stops: Array<[number, string]>;
  rimColor?: string;
  rimGlowColor?: string;
}

const BACK_LAYERS: WaveLayer[] = [
  {
    leftY: 0.62,
    rightY: 0.28,
    amp1: 0.07,
    amp2: 0.032,
    freq1: 1.12,
    freq2: 1.8,
    speed: 0.1,
    phase: 0.2,
    breathSpeed: 0.16,
    stops: [
      [0.0, "rgba(186, 230, 253, 0.30)"],
      [0.36, "rgba(125, 211, 252, 0.34)"],
      [0.7, "rgba(167, 139, 250, 0.32)"],
      [1.0, "rgba(147, 197, 253, 0.24)"],
    ],
  },
  {
    leftY: 0.7,
    rightY: 0.34,
    amp1: 0.08,
    amp2: 0.036,
    freq1: 1.28,
    freq2: 2.05,
    speed: -0.13,
    phase: 1.8,
    breathSpeed: 0.2,
    stops: [
      [0.0, "rgba(56, 189, 248, 0.24)"],
      [0.4, "rgba(59, 130, 246, 0.36)"],
      [0.72, "rgba(99, 102, 241, 0.28)"],
      [1.0, "rgba(196, 181, 253, 0.26)"],
    ],
  },
];

const FRONT_LAYERS: WaveLayer[] = [
  {
    leftY: 0.75,
    rightY: 0.42,
    amp1: 0.066,
    amp2: 0.03,
    freq1: 1.18,
    freq2: 1.9,
    speed: 0.16,
    phase: 3.3,
    breathSpeed: 0.22,
    stops: [
      [0.0, "rgba(34, 211, 238, 0.20)"],
      [0.32, "rgba(56, 189, 248, 0.34)"],
      [0.64, "rgba(37, 99, 235, 0.30)"],
      [1.0, "rgba(167, 139, 250, 0.28)"],
    ],
    rimColor: "rgba(255, 255, 255, 0.62)",
    rimGlowColor: "rgba(125, 211, 252, 0.22)",
  },
  {
    leftY: 0.82,
    rightY: 0.49,
    amp1: 0.054,
    amp2: 0.026,
    freq1: 1.4,
    freq2: 2.2,
    speed: -0.2,
    phase: 4.9,
    breathSpeed: 0.25,
    stops: [
      [0.0, "rgba(224, 242, 254, 0.36)"],
      [0.38, "rgba(147, 197, 253, 0.28)"],
      [0.72, "rgba(96, 165, 250, 0.24)"],
      [1.0, "rgba(216, 180, 254, 0.22)"],
    ],
    rimColor: "rgba(255, 255, 255, 0.48)",
    rimGlowColor: "rgba(224, 242, 254, 0.18)",
  },
];

function buildWavePoints(
  layer: WaveLayer,
  width: number,
  height: number,
  t: number,
  segments: number
): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  const phase = layer.phase + t * layer.speed;
  const breath = Math.sin(t * layer.breathSpeed + layer.phase) * (height * 0.014);

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const x = -24 + u * (width + 48);
    const easeU = u * u * (3 - 2 * u);
    const baseY = height * (layer.leftY + (layer.rightY - layer.leftY) * easeU) + breath;
    const w1 = Math.sin(u * Math.PI * 2 * layer.freq1 + phase) * (height * layer.amp1);
    const w2 = Math.cos(u * Math.PI * 2 * layer.freq2 - phase * 0.72 + layer.phase) * (height * layer.amp2);
    points.push({ x, y: baseY + w1 + w2 });
  }
  return points;
}

function traceSmoothCurve(ctx: CanvasRenderingContext2D, points: Array<{ x: number; y: number }>) {
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
}

/**
 * Dual-canvas GPU-composited fluid waves:
 * - Back canvas renders at 0.5x with CSS blur (zero per-frame CPU blur cost).
 * - Front canvas renders crisp satin ribbons & layered glow strokes at full 60-120fps.
 */
export function LoginBackdrop() {
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const backCanvas = backCanvasRef.current;
    const frontCanvas = frontCanvasRef.current;
    if (!backCanvas || !frontCanvas) return;

    const backCtx = backCanvas.getContext("2d", { alpha: false });
    const frontCtx = frontCanvas.getContext("2d", { alpha: true });
    if (!backCtx || !frontCtx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = frontCanvas.clientWidth || window.innerWidth;
      height = frontCanvas.clientHeight || window.innerHeight;

      // Back canvas at 0.5x for ultra-fast GPU-blurred atmospheric depth
      backCanvas.width = Math.max(1, Math.floor(width * 0.5));
      backCanvas.height = Math.max(1, Math.floor(height * 0.5));
      backCtx.setTransform(0.5, 0, 0, 0.5, 0, 0);

      frontCanvas.width = Math.max(1, Math.floor(width * dpr));
      frontCanvas.height = Math.max(1, Math.floor(height * dpr));
      frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = (now - start) / 1000;

      // --- Back Canvas (Sky + Ambient Glow + Soft Blurred Waves) ---
      const sky = backCtx.createLinearGradient(0, 0, width, height);
      sky.addColorStop(0.0, "#F8FBFF");
      sky.addColorStop(0.45, "#EAF3FF");
      sky.addColorStop(0.78, "#DCEBFF");
      sky.addColorStop(1.0, "#EAE6FF");
      backCtx.fillStyle = sky;
      backCtx.fillRect(0, 0, width, height);

      const glowX = width * (0.58 + Math.sin(t * 0.08) * 0.05);
      const glowY = height * (0.55 + Math.cos(t * 0.06) * 0.04);
      const ambient = backCtx.createRadialGradient(glowX, glowY, 20, glowX, glowY, Math.max(width, height) * 0.55);
      ambient.addColorStop(0.0, "rgba(56, 189, 248, 0.22)");
      ambient.addColorStop(0.45, "rgba(129, 140, 248, 0.14)");
      ambient.addColorStop(1.0, "rgba(255, 255, 255, 0)");
      backCtx.fillStyle = ambient;
      backCtx.fillRect(0, 0, width, height);

      for (const layer of BACK_LAYERS) {
        const pts = buildWavePoints(layer, width, height, t, 56);
        backCtx.beginPath();
        traceSmoothCurve(backCtx, pts);
        backCtx.lineTo(width + 40, height + 40);
        backCtx.lineTo(-40, height + 40);
        backCtx.closePath();

        const grad = backCtx.createLinearGradient(0, height * 0.25, width, height);
        for (const [offset, color] of layer.stops) grad.addColorStop(offset, color);
        backCtx.fillStyle = grad;
        backCtx.fill();
      }

      // --- Front Canvas (Crisp Satin Ribbons + Layered Soft Glow Strokes) ---
      frontCtx.clearRect(0, 0, width, height);
      for (const layer of FRONT_LAYERS) {
        const pts = buildWavePoints(layer, width, height, t, 88);

        frontCtx.beginPath();
        traceSmoothCurve(frontCtx, pts);
        frontCtx.lineTo(width + 40, height + 40);
        frontCtx.lineTo(-40, height + 40);
        frontCtx.closePath();

        const grad = frontCtx.createLinearGradient(0, height * 0.35, width, height);
        for (const [offset, color] of layer.stops) grad.addColorStop(offset, color);
        frontCtx.fillStyle = grad;
        frontCtx.fill();

        // Fast multi-pass glow without expensive shadowBlur
        if (layer.rimGlowColor) {
          frontCtx.beginPath();
          traceSmoothCurve(frontCtx, pts);
          frontCtx.strokeStyle = layer.rimGlowColor;
          frontCtx.lineWidth = 14;
          frontCtx.stroke();

          frontCtx.lineWidth = 6;
          frontCtx.stroke();
        }
        if (layer.rimColor) {
          frontCtx.beginPath();
          traceSmoothCurve(frontCtx, pts);
          frontCtx.strokeStyle = layer.rimColor;
          frontCtx.lineWidth = 1.8;
          frontCtx.stroke();
        }
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div className="auth-backdrop" aria-hidden="true">
      <canvas
        ref={backCanvasRef}
        style={{
          position: "absolute",
          inset: "-24px",
          width: "calc(100% + 48px)",
          height: "calc(100% + 48px)",
          display: "block",
          filter: "blur(22px)",
          transform: "translateZ(0)",
        }}
      />
      <canvas
        ref={frontCanvasRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          display: "block",
          transform: "translateZ(0)",
        }}
      />
    </div>
  );
}
