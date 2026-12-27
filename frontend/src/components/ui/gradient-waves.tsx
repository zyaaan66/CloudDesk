"use client";

import { useEffect, useRef } from "react";

export interface GradientWavesProps {
  /** Base horizon sky color (top/fog). */
  horizonColor?: string;
  /** Primary rolling wave body color. */
  waveColor?: string;
  /** Secondary lavender/periwinkle blend color. */
  lavenderColor?: string;
  /** Luminous cyan/white crest highlight color. */
  crestColor?: string;
  /** Animation speed multiplier. */
  speed?: number;
  /** Wave height/amplitude. */
  amplitude?: number;
  /** Diagonal tilt of the silk wave. */
  tilt?: number;
  className?: string;
}

function hexToRgbVec(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const num = parseInt(full, 16);
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

const VERTEX_SHADER = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_mouse;
uniform vec3 u_horizon;
uniform vec3 u_wave;
uniform vec3 u_lavender;
uniform vec3 u_crest;
uniform float u_amplitude;
uniform float u_tilt;

// Smooth 2D value noise for organic liquid-silk motion
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.82, 0.57, -0.57, 0.82);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 1.95 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  float t = u_time;
  // Subtle cursor influence
  vec2 mouseOffset = (u_mouse - 0.5) * 0.08;

  // Domain warping for organic fluid silk folds
  vec2 warpPos = vec2(p.x * 1.15 - t * 0.11, p.y * 1.35 + t * 0.06) + mouseOffset;
  float n1 = fbm(warpPos);
  float n2 = fbm(warpPos * 1.35 + vec2(n1 * 1.4, -t * 0.09));

  // Diagonal sweeping silk wave surface (lower-left -> upper-right)
  float diag = p.y - p.x * u_tilt + 0.08;
  float wave1 = diag
    + sin(p.x * 2.1 + t * 0.45 + n1 * 2.2) * (0.11 * u_amplitude)
    + cos(p.x * 1.1 - t * 0.30 + n2 * 1.8) * (0.08 * u_amplitude);

  float wave2 = diag - 0.09
    + sin(p.x * 1.75 - t * 0.35 + n2 * 2.5) * (0.12 * u_amplitude)
    + (n1 - 0.5) * 0.18;

  // Soft horizon & depth blending (transparent, airy, no harsh edges)
  float bodyMask = 1.0 - smoothstep(-0.26, 0.34, wave1);
  float secondaryMask = 1.0 - smoothstep(-0.34, 0.28, wave2);

  // Luminous satin crest along the main fold
  float crestGlow = exp(-pow(wave1 * 7.2, 2.0));
  float softRibbon = exp(-pow((wave2 + 0.05) * 5.0, 2.0)) * 0.65;

  // Color mixing: airy white/ice-blue sky -> cyan/light-blue -> soft lavender depth
  vec3 skyColor = mix(u_horizon, vec3(0.84, 0.94, 1.0), smoothstep(0.0, 1.0, uv.x * 0.65 + (1.0 - uv.y) * 0.35));
  vec3 silkColor = mix(u_wave, u_lavender, smoothstep(0.15, 0.85, n2 * 0.85 + (1.0 - uv.y) * 0.28));

  vec3 color = mix(skyColor, silkColor, bodyMask * 0.72);
  color = mix(color, mix(u_lavender, u_wave, 0.45), secondaryMask * 0.34);

  // Ambient cyan & white satin highlights along wave crests
  color += u_crest * crestGlow * 0.42;
  color += vec3(0.88, 0.96, 1.0) * softRibbon * 0.28;

  // Soft upper-left & top atmospheric haze so logo/hero text stays crisp
  float topHaze = smoothstep(0.45, 0.98, uv.y);
  color = mix(color, u_horizon, topHaze * 0.52);

  // Subtle soft vignette glow
  float radialGlow = exp(-length(p - vec2(-0.18, -0.05)) * 1.6);
  color += vec3(0.85, 0.94, 1.0) * radialGlow * 0.10;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * React Bits – Gradient Waves: GPU-accelerated fluid satin wave background.
 */
export function GradientWaves({
  horizonColor = "#F5FAFF",
  waveColor = "#66B8FF",
  lavenderColor = "#A8B8FF",
  crestColor = "#A5F3FC",
  speed = 0.75,
  amplitude = 1.0,
  tilt = 0.22,
  className,
}: GradientWavesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", { alpha: false, antialias: true, powerPreference: "low-power" });
    if (!gl) return;

    const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vert || !frag) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    gl.useProgram(program);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, "a_position");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(program, "u_time");
    const uRes = gl.getUniformLocation(program, "u_resolution");
    const uMouse = gl.getUniformLocation(program, "u_mouse");
    const uHorizon = gl.getUniformLocation(program, "u_horizon");
    const uWave = gl.getUniformLocation(program, "u_wave");
    const uLavender = gl.getUniformLocation(program, "u_lavender");
    const uCrest = gl.getUniformLocation(program, "u_crest");
    const uAmp = gl.getUniformLocation(program, "u_amplitude");
    const uTilt = gl.getUniformLocation(program, "u_tilt");

    gl.uniform3fv(uHorizon, hexToRgbVec(horizonColor));
    gl.uniform3fv(uWave, hexToRgbVec(waveColor));
    gl.uniform3fv(uLavender, hexToRgbVec(lavenderColor));
    gl.uniform3fv(uCrest, hexToRgbVec(crestColor));
    gl.uniform1f(uAmp, amplitude);
    gl.uniform1f(uTilt, tilt);

    let mouseX = 0.5;
    let mouseY = 0.5;
    let targetX = 0.5;
    let targetY = 0.5;

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX / Math.max(window.innerWidth, 1);
      targetY = 1.0 - e.clientY / Math.max(window.innerHeight, 1);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.floor((canvas.clientWidth || window.innerWidth) * dpr);
      const h = Math.floor((canvas.clientHeight || window.innerHeight) * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(uRes, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);

    let raf = 0;
    const start = performance.now();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const render = (now: number) => {
      const elapsed = reducedMotion ? 0 : ((now - start) / 1000) * speed;
      mouseX += (targetX - mouseX) * 0.04;
      mouseY += (targetY - mouseY) * 0.04;

      gl.uniform1f(uTime, elapsed);
      gl.uniform2f(uMouse, mouseX, mouseY);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!reducedMotion) {
        raf = requestAnimationFrame(render);
      }
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vert);
      gl.deleteShader(frag);
    };
  }, [horizonColor, waveColor, lavenderColor, crestColor, speed, amplitude, tilt]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{ width: "100%", height: "100%", display: "block" }}
    />
  );
}
