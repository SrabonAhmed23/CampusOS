"use client";
import { useEffect, useRef, useState } from "react";
import CampusOSLogo from "@/components/CampusOSLogo";

interface Pulse {
  isHorizontal: boolean;
  index: number;
  pos: number;
  speed: number;
  color: string;
}

interface Sonar {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

export default function InteractiveAuthShell({
  children,
  maxWidth = "max-w-md",
  badgeText = "MBSTU",
}: {
  children: React.ReactNode;
  maxWidth?: string;
  badgeText?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [spotlight, setSpotlight] = useState({ x: 50, y: 50 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let t = 0;

    const spacing = 48;
    const mouse = { x: width / 2, y: height / 2, active: false };
    const sonars: Sonar[] = [];

    const makePulse = (): Pulse => ({
      isHorizontal: Math.random() > 0.5,
      index: Math.floor(Math.random() * 32),
      pos: -120,
      speed: 2.2 + Math.random() * 2.5,
      color: Math.random() > 0.45 ? "16, 185, 129" : "56, 189, 248", // emerald & sky
    });
    const pulses: Pulse[] = Array.from({ length: 14 }, makePulse);

    function onResize() {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }
    function onMove(e: MouseEvent) {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
      setSpotlight({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100,
      });
    }
    function onClick(e: MouseEvent) {
      sonars.push({ x: e.clientX, y: e.clientY, r: 10, alpha: 0.7 });
    }

    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("click", onClick);

    function draw() {
      if (!ctx) return;
      t += 0.015;
      ctx.clearRect(0, 0, width, height);

      const cols = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      // 1. Subtle interactive magnetic blueprint grid (bends gently near cursor)
      ctx.lineWidth = 1;
      for (let c = 0; c <= cols; c++) {
        const baseX = c * spacing;
        ctx.beginPath();
        for (let r = 0; r <= rows; r++) {
          const baseY = r * spacing;
          const dx = baseX - mouse.x;
          const dy = baseY - mouse.y;
          const dist = Math.hypot(dx, dy);
          let offsetX = Math.sin(t + r * 0.25) * 1.5;
          let offsetY = Math.cos(t + c * 0.25) * 1.5;
          if (mouse.active && dist < 170 && dist > 1) {
            const force = (1 - dist / 170) * 14;
            offsetX += (dx / dist) * force;
            offsetY += (dy / dist) * force;
          }
          const px = baseX + offsetX;
          const py = baseY + offsetY;
          if (r === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = "rgba(56, 189, 248, 0.09)";
        ctx.stroke();
      }

      for (let r = 0; r <= rows; r++) {
        const baseY = r * spacing;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) {
          const baseX = c * spacing;
          const dx = baseX - mouse.x;
          const dy = baseY - mouse.y;
          const dist = Math.hypot(dx, dy);
          let offsetX = Math.sin(t + r * 0.25) * 1.5;
          let offsetY = Math.cos(t + c * 0.25) * 1.5;
          if (mouse.active && dist < 170 && dist > 1) {
            const force = (1 - dist / 170) * 14;
            offsetX += (dx / dist) * force;
            offsetY += (dy / dist) * force;
          }
          const px = baseX + offsetX;
          const py = baseY + offsetY;
          if (c === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = "rgba(16, 185, 129, 0.08)";
        ctx.stroke();
      }

      // 2. Traveling circuit/OS energy beams along grid tracks
      for (const p of pulses) {
        p.pos += p.speed;
        const limit = p.isHorizontal ? width + 140 : height + 140;
        if (p.pos > limit) {
          p.pos = -120;
          p.index = Math.floor(Math.random() * (p.isHorizontal ? rows : cols));
        }
        const grad = p.isHorizontal
          ? ctx.createLinearGradient(p.pos - 90, 0, p.pos, 0)
          : ctx.createLinearGradient(0, p.pos - 90, 0, p.pos);
        grad.addColorStop(0, `rgba(${p.color}, 0)`);
        grad.addColorStop(1, `rgba(${p.color}, 0.65)`);

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (p.isHorizontal) {
          const y = p.index * spacing;
          ctx.moveTo(p.pos - 90, y);
          ctx.lineTo(p.pos, y);
        } else {
          const x = p.index * spacing;
          ctx.moveTo(x, p.pos - 90);
          ctx.lineTo(x, p.pos);
        }
        ctx.stroke();
      }

      // 3. Click sonar waves
      for (let i = sonars.length - 1; i >= 0; i--) {
        const s = sonars[i];
        s.r += 4.2;
        s.alpha *= 0.94;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(16, 185, 129, ${s.alpha})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        if (s.alpha < 0.02) sonars.splice(i, 1);
      }

      animId = requestAnimationFrame(draw);
    }

    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#040b14] text-slate-100 flex items-center justify-center p-4">
      {/* Interactive Aurora Spotlight following cursor */}
      <div
        className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-300"
        style={{
          background: `radial-gradient(520px circle at ${spotlight.x}% ${spotlight.y}%, rgba(16, 185, 129, 0.14), rgba(56, 189, 248, 0.08) 40%, transparent 72%)`,
        }}
      />
      <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0" />

      <div className={`relative z-10 w-full ${maxWidth} rounded-2xl border border-emerald-400/20 bg-slate-950/75 backdrop-blur-xl shadow-[0_24px_80px_rgba(0,0,0,0.75)] p-8`}>
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <CampusOSLogo size={38} />
            <div>
              <div className="font-bold text-white tracking-tight leading-none">
                Campus<span className="text-emerald-400">OS</span>
              </div>
              <div className="text-[10px] text-slate-400 tracking-wider uppercase mt-0.5">
                MBSTU &bull; Intelligent Campus
              </div>
            </div>
          </div>
          <span className="text-[10px] px-2.5 py-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300 font-semibold transition-all">
            {badgeText || "MBSTU"}
          </span>
        </div>
        {children}
      </div>
    </main>
  );
}
