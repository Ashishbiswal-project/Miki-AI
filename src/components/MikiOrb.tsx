import { useEffect, useRef } from "react";
import type { AssistantPhase, CallStatus } from "../types";

interface MikiOrbProps {
  callStatus: CallStatus;
  phase: AssistantPhase;
  inputLevelRef: React.MutableRefObject<number>;
  outputLevelRef: React.MutableRefObject<number>;
  size?: "large" | "compact";
}

export function MikiOrb({
  callStatus,
  phase,
  inputLevelRef,
  outputLevelRef,
  size = "large",
}: MikiOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ callStatus, phase });
  stateRef.current = { callStatus, phase };

  const dimension = size === "large" ? 280 : 64;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = dimension * dpr;
    canvas.height = dimension * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let rafId = 0;
    let t = 0;
    let smoothOut = 0;
    let smoothIn = 0;

    const render = () => {
      const { callStatus: status, phase: currentPhase } = stateRef.current;
      const targetOut = outputLevelRef.current || 0;
      const targetIn = inputLevelRef.current || 0;
      smoothOut = smoothOut * 0.78 + targetOut * 0.22;
      smoothIn = smoothIn * 0.76 + targetIn * 0.24;

      if (!reducedMotion) {
        t += currentPhase === "speaking" ? 0.045 : currentPhase === "searching" ? 0.038 : 0.016;
      }

      ctx.clearRect(0, 0, dimension, dimension);
      const cx = dimension / 2;
      const cy = dimension / 2;
      const isCompact = size === "compact";
      const baseR = isCompact ? 15 : 54;

      const isActive = status === "connected";
      const isConnecting = status === "connecting";
      const isSpeaking = currentPhase === "speaking";
      const isSearching = currentPhase === "searching";

      // Soft acoustic radial ambience behind the iris
      const auraR =
        baseR *
        (isCompact ? 2.0 : 2.15 + Math.sin(t) * 0.04 + smoothOut * 0.42 + smoothIn * 0.22);
      const aura = ctx.createRadialGradient(cx, cy, baseR * 0.2, cx, cy, auraR);
      if (isSpeaking || isSearching) {
        aura.addColorStop(0, `rgba(217, 160, 91, ${isCompact ? 0.28 : 0.16 + smoothOut * 0.18})`);
        aura.addColorStop(0.55, `rgba(217, 160, 91, ${0.05 + smoothOut * 0.07})`);
        aura.addColorStop(1, "rgba(217, 160, 91, 0)");
      } else if (isActive) {
        aura.addColorStop(0, `rgba(241, 242, 244, ${0.09 + smoothIn * 0.14})`);
        aura.addColorStop(0.6, `rgba(217, 160, 91, ${0.04 + smoothIn * 0.06})`);
        aura.addColorStop(1, "rgba(241, 242, 244, 0)");
      } else {
        aura.addColorStop(0, "rgba(241, 242, 244, 0.055)");
        aura.addColorStop(1, "rgba(241, 242, 244, 0)");
      }
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle outer precision tick ring (large mode only)
      if (!isCompact) {
        const tickR = baseR + 58;
        const tickCount = 60;
        ctx.save();
        ctx.translate(cx, cy);
        for (let i = 0; i < tickCount; i++) {
          const angle = (i / tickCount) * Math.PI * 2;
          const isMajor = i % 5 === 0;
          const wave = Math.sin(angle * 3 - t * 1.4) * 0.5 + 0.5;
          const boost = (smoothOut * 5.5 + smoothIn * 3) * wave;
          const len = (isMajor ? 7 : 3) + boost;
          ctx.beginPath();
          ctx.moveTo(Math.cos(angle) * tickR, Math.sin(angle) * tickR);
          ctx.lineTo(Math.cos(angle) * (tickR + len), Math.sin(angle) * (tickR + len));
          if (isSpeaking && wave > 0.45) {
            ctx.strokeStyle = `rgba(217, 160, 91, ${0.22 + smoothOut * 0.5})`;
          } else if (isActive && smoothIn > 0.06 && wave > 0.5) {
            ctx.strokeStyle = `rgba(241, 242, 244, ${0.18 + smoothIn * 0.42})`;
          } else {
            ctx.strokeStyle = isMajor ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.07)";
          }
          ctx.lineWidth = isMajor ? 1.25 : 0.85;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Concentric harmonic waveform rings
      const ringCount = isCompact ? 2 : 3;
      for (let r = 0; r < ringCount; r++) {
        const offset = r * (isCompact ? 6 : 15);
        const radius =
          baseR +
          offset +
          (isCompact ? 2 : 12) +
          (isActive ? smoothOut * (isCompact ? 4 : 11) + smoothIn * (isCompact ? 2.5 : 7) : 0);

        ctx.beginPath();
        const segments = isCompact ? 48 : 96;
        for (let i = 0; i <= segments; i++) {
          const theta = (i / segments) * Math.PI * 2;
          const amp = isSpeaking
            ? (isCompact ? 1.8 : 4.2 + smoothOut * 14) * (1 - r * 0.22)
            : isActive
              ? (isCompact ? 0.7 : 1.5 + smoothIn * 7.5) * (1 - r * 0.2)
              : isCompact
                ? 0.4
                : 1.1;
          const displacement =
            Math.sin(theta * (3 + r) + t * (1.2 + r * 0.35)) * amp * 0.6 +
            Math.cos(theta * (5 - r * 0.5) - t * 0.9) * amp * 0.4;
          const px = cx + Math.cos(theta) * (radius + displacement);
          const py = cy + Math.sin(theta) * (radius + displacement);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();

        if (isSpeaking) {
          ctx.strokeStyle = `rgba(217, 160, 91, ${0.58 - r * 0.16})`;
          ctx.lineWidth = r === 0 ? (isCompact ? 1.4 : 1.8) : 1.1;
        } else if (isSearching) {
          ctx.strokeStyle = `rgba(217, 160, 91, ${0.42 - r * 0.11})`;
          ctx.lineWidth = 1.25;
        } else if (isActive) {
          ctx.strokeStyle = `rgba(241, 242, 244, ${0.26 - r * 0.06 + smoothIn * 0.25})`;
          ctx.lineWidth = r === 0 ? 1.4 : 1;
        } else {
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.14 - r * 0.035})`;
          ctx.lineWidth = 1;
        }
        ctx.stroke();
      }

      // Rotating precision arc while connecting or searching the web
      if (isConnecting || isSearching) {
        const arcR = baseR + (isCompact ? 9 : 26);
        ctx.beginPath();
        ctx.arc(cx, cy, arcR, t * 2.1, t * 2.1 + Math.PI * 0.72);
        ctx.strokeStyle = "#D9A05B";
        ctx.lineWidth = isCompact ? 1.8 : 2;
        ctx.lineCap = "round";
        ctx.stroke();
      }

      // Inner sculpted metallic core sphere
      const coreR =
        baseR *
        (isCompact
          ? 0.92 + smoothOut * 0.16 + smoothIn * 0.08
          : 0.94 + Math.sin(t * 0.85) * 0.018 + smoothOut * 0.11 + smoothIn * 0.05);

      const coreGrad = ctx.createRadialGradient(
        cx - coreR * 0.28,
        cy - coreR * 0.28,
        coreR * 0.08,
        cx,
        cy,
        coreR
      );
      if (isSpeaking || isSearching) {
        coreGrad.addColorStop(0, "#F3DFC1");
        coreGrad.addColorStop(0.45, "#D9A05B");
        coreGrad.addColorStop(1, "#5C4223");
      } else if (isActive) {
        coreGrad.addColorStop(0, "#E7EAF0");
        coreGrad.addColorStop(0.5, "#6E7685");
        coreGrad.addColorStop(1, "#1D2129");
      } else {
        coreGrad.addColorStop(0, "#3B414D");
        coreGrad.addColorStop(0.65, "#1E222A");
        coreGrad.addColorStop(1, "#111419");
      }

      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Crisp inner hairline rim
      ctx.strokeStyle =
        isSpeaking || isSearching
          ? "rgba(248, 232, 204, 0.55)"
          : isActive
            ? "rgba(241, 242, 244, 0.34)"
            : "rgba(255, 255, 255, 0.12)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // Central acoustic bar motif inside large core
      if (!isCompact) {
        const bars = 5;
        const gap = 7;
        const totalW = (bars - 1) * gap;
        const startX = cx - totalW / 2;
        for (let i = 0; i < bars; i++) {
          const weight = 1 - Math.abs(i - 2) * 0.22;
          const level = isSpeaking
            ? Math.max(0.18, smoothOut * 1.15)
            : isActive
              ? Math.max(0.12, smoothIn * 0.9)
              : 0.1;
          const idleRipple = Math.sin(t * 2 + i * 0.9) * 0.5 + 0.5;
          const h = Math.max(4, (6 + level * 26 + idleRipple * 4) * weight);
          const x = startX + i * gap;
          ctx.beginPath();
          ctx.moveTo(x, cy - h / 2);
          ctx.lineTo(x, cy + h / 2);
          ctx.strokeStyle =
            isSpeaking || isSearching
              ? "rgba(20, 14, 8, 0.72)"
              : isActive
                ? "rgba(18, 21, 26, 0.72)"
                : "rgba(241, 242, 244, 0.35)";
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [dimension, inputLevelRef, outputLevelRef, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: dimension, height: dimension }}
      className="block select-none"
      aria-hidden="true"
    />
  );
}
