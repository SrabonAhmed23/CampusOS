"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import CampusOSLogo from "@/components/CampusOSLogo";

export default function HomePage() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mouse = { x: width / 2, y: height / 2, tx: width / 2, ty: height / 2 };
    const ripples: { x: number; y: number; r: number; alpha: number }[] = [];

    const rings = [
      { radius: 190, speed: 0.0022, color: "rgba(34, 211, 238, 0.16)", dots: 3, dotColor: "#22d3ee" },
      { radius: 310, speed: -0.0015, color: "rgba(99, 102, 241, 0.14)", dots: 4, dotColor: "#818cf8" },
      { radius: 440, speed: 0.001, color: "rgba(16, 185, 129, 0.12)", dots: 5, dotColor: "#34d399" },
      { radius: 590, speed: -0.0007, color: "rgba(56, 189, 248, 0.08)", dots: 4, dotColor: "#38bdf8" },
    ];

    const stars = Array.from({ length: 55 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.6 + 0.5,
      twinkle: Math.random() * Math.PI * 2,
    }));

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    const onMove = (e: MouseEvent) => {
      mouse.tx = e.clientX;
      mouse.ty = e.clientY;
    };
    const onClick = (e: MouseEvent) => {
      ripples.push({ x: e.clientX, y: e.clientY, r: 8, alpha: 0.45 });
    };

    window.addEventListener("resize", onResize);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("click", onClick);

    let t = 0;
    const draw = () => {
      t += 1;
      mouse.x += (mouse.tx - mouse.x) * 0.06;
      mouse.y += (mouse.ty - mouse.y) * 0.06;

      const bg = ctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        60,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.85
      );
      bg.addColorStop(0, "#0c183d");
      bg.addColorStop(0.55, "#060b1f");
      bg.addColorStop(1, "#03050e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      const glow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 260);
      glow.addColorStop(0, "rgba(34, 211, 238, 0.13)");
      glow.addColorStop(0.5, "rgba(99, 102, 241, 0.06)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      for (const s of stars) {
        const a = 0.25 + 0.35 * Math.sin(t * 0.02 + s.twinkle);
        ctx.fillStyle = `rgba(186, 230, 253, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const ox = width * 0.5 + (mouse.x - width * 0.5) * 0.04;
      const oy = height * 0.5 + (mouse.y - height * 0.5) * 0.04;

      for (const ring of rings) {
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([6, 10]);
        ctx.beginPath();
        ctx.ellipse(ox, oy, ring.radius, ring.radius * 0.62, 0.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        for (let i = 0; i < ring.dots; i++) {
          const angle = t * ring.speed + (i * Math.PI * 2) / ring.dots;
          const rx = ring.radius * Math.cos(angle);
          const ry = ring.radius * 0.62 * Math.sin(angle);
          const rot = 0.18;
          const px = ox + rx * Math.cos(rot) - ry * Math.sin(rot);
          const py = oy + rx * Math.sin(rot) + ry * Math.cos(rot);

          ctx.beginPath();
          ctx.fillStyle = ring.dotColor;
          ctx.shadowColor = ring.dotColor;
          ctx.shadowBlur = 12;
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.r += 4.5;
        rp.alpha *= 0.94;
        ctx.strokeStyle = `rgba(34, 211, 238, ${rp.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
        ctx.stroke();
        if (rp.alpha < 0.02) ripples.splice(i, 1);
      }

      animId = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("click", onClick);
    };
  }, []);

  return (
    <div className="relative h-screen overflow-hidden text-white flex flex-col items-center justify-center px-6 text-center">
      <canvas ref={canvasRef} className="fixed inset-0 w-full h-full pointer-events-none" />

      <main className="relative z-10 max-w-2xl flex flex-col items-center">
        <div className="mb-4">
          <CampusOSLogo size={54} />
        </div>

        <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] font-semibold tracking-wider uppercase bg-white/10 border border-cyan-400/30 text-cyan-200 backdrop-blur-md">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          Mawlana Bhashani Science and Technology University
        </span>

        <h1 className="mt-5 text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight">
          Welcome to{" "}
          <span className="bg-gradient-to-r from-cyan-300 via-blue-400 to-emerald-300 bg-clip-text text-transparent">
            CampusOS
          </span>
        </h1>

        <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-xl">
          One unified intelligent platform for Smart Classroom, Marks &amp; Results,
          Central Knowledge Hub, Seminar Library, Residential Halls, and Agentic AI.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/login"
            className="px-7 py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-cyan-500 via-blue-600 to-indigo-600 hover:brightness-110 text-white shadow-xl shadow-blue-600/30 transition transform hover:-translate-y-0.5"
          >
            Sign In to Portal &rarr;
          </Link>
          <Link
            href="/register"
            className="px-7 py-3 rounded-xl font-bold text-sm bg-white/10 hover:bg-white/15 border border-white/20 text-white backdrop-blur-md transition transform hover:-translate-y-0.5"
          >
            Create Account
          </Link>
        </div>
      </main>
    </div>
  );
}
