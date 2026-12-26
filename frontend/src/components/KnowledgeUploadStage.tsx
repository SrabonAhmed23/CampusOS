"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileArchive, Upload, X } from "lucide-react";

interface KnowledgeUploadStageProps {
  file: File | null;
  onFileSelect: (file: File | null) => void;
  uploading: boolean;
  progress: number; // 0..100
  completed: boolean;
  onResetComplete?: () => void;
  onDone?: () => void;
  accept?: string;
  helperText?: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  tx: number;
  ty: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

function formatSize(bytes: number): string {
  if (!bytes) return "0 KB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function KnowledgeUploadStage({
  file,
  onFileSelect,
  uploading,
  progress,
  completed,
  onResetComplete,
  onDone,
  accept = ".zip",
  helperText = "ZIP archives up to 3 GB · Organized course folders for AI Auto-Sort",
}: KnowledgeUploadStageProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(progress);
  const [dragging, setDragging] = useState(false);

  progressRef.current = progress;

  // Real 60fps Canvas Particle Dissolve & Stream-to-Pill Animation
  useEffect(() => {
    if (!uploading) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 560;
    const height = 220;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    const particles: Particle[] = [];
    const palette = ["#08090B", "#262B38", "#FFC900", "#F59E0B", "#64748B", "#F9F9F9"];

    const pillLeft = 64;
    const pillWidth = width - 128;
    const pillY = 174;
    const cardW = 74;
    const cardH = 92;
    const cardX = width / 2 - cardW / 2;
    const cardTop = 18;

    function spawnParticles(pct: number) {
      const dissolveY = cardTop + cardH * (1 - Math.min(pct, 100) / 100);
      const targetX = pillLeft + (pillWidth * Math.min(pct, 100)) / 100;
      const count = pct < 98 ? 7 : 2;
      for (let i = 0; i < count; i++) {
        const sx = cardX + 4 + Math.random() * (cardW - 8);
        const sy = dissolveY + (Math.random() - 0.5) * 10;
        const tx = targetX + (Math.random() - 0.5) * 18;
        const ty = pillY + (Math.random() - 0.5) * 16;
        particles.push({
          x: sx,
          y: sy,
          vx: (Math.random() - 0.5) * 1.4,
          vy: 0.6 + Math.random() * 1.4,
          tx,
          ty,
          size: 2 + Math.random() * 2.8,
          color: palette[Math.floor(Math.random() * palette.length)],
          alpha: 0.95,
          life: 0,
          maxLife: 32 + Math.random() * 24,
        });
      }
    }

    function tick() {
      if (!ctx) return;
      ctx.clearRect(0, 0, width, height);
      const pct = Math.max(2, Math.min(100, progressRef.current));
      spawnParticles(pct);

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;
        const t = p.life / p.maxLife;
        // Curved pull toward the progress bar's active wavefront
        p.x += (p.tx - p.x) * (0.065 + t * 0.08) + p.vx * (1 - t);
        p.y += (p.ty - p.y) * (0.075 + t * 0.09) + p.vy * (1 - t);
        p.alpha = t < 0.75 ? 0.95 : Math.max(0, (1 - t) * 4);

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);

        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
        }
      }
      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [uploading]);

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (uploading) return;
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) onFileSelect(dropped);
  }

  const clampedPct = Math.max(0, Math.min(100, Math.round(progress)));
  const uploadedBytes = file ? Math.round((file.size * clampedPct) / 100) : 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      {/* Header strip */}
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-semibold text-slate-800">
          <span className="w-6 h-6 rounded-lg bg-[#08090B] text-[#FFC900] flex items-center justify-center font-black text-[11px]">
            C
          </span>
          <span className="truncate max-w-[260px]">
            {file ? file.name : "Upload Senior Archive (ZIP)"}
          </span>
        </div>
        {file && !uploading && !completed && (
          <button
            type="button"
            onClick={() => onFileSelect(null)}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
            title="Remove selected file"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* STAGE A: IDLE / DROPZONE */}
      {!uploading && !completed && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            onClick={() => inputRef.current?.click()}
            className={`relative cursor-pointer rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-all duration-200 ${
              dragging
                ? "border-[#FFC900] bg-[#FFC900]/10 scale-[1.01]"
                : "border-slate-200 bg-slate-50/80 hover:border-slate-400"
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              className="hidden"
              onChange={(e) => onFileSelect(e.target.files?.[0] || null)}
            />

            {!file ? (
              <div className="flex flex-col items-center gap-2">
                <div className="w-11 h-11 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center text-slate-700">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold text-slate-800">
                  Drag and drop your ZIP bundle here
                </div>
                <span className="text-xs font-medium text-slate-500 underline underline-offset-4">
                  Browse files
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="relative w-16 h-20 rounded-xl bg-gradient-to-br from-[#08090B] via-[#1c2130] to-[#08090B] border border-white/15 shadow-lg flex flex-col items-center justify-center text-[#FFC900]">
                  <FileArchive className="w-7 h-7" />
                  <span className="text-[9px] font-extrabold tracking-widest mt-1 text-white/90">ZIP</span>
                </div>
                <div className="text-sm font-bold text-slate-900 truncate max-w-xs">{file.name}</div>
                <div className="text-xs text-slate-500">
                  {formatSize(file.size)} · Click to change file
                </div>
              </div>
            )}
          </div>

          {/* Recessed Empty Pill Track (V3 signature silhouette) */}
          <div className="max-w-md mx-auto">
            <div className="h-9 rounded-full bg-slate-100 border border-slate-200/80 shadow-inner flex items-center justify-center text-[11px] text-slate-400 font-medium">
              {file ? "Ready to dissolve & upload into Knowledge Hub" : "Progress bar activates on upload"}
            </div>
          </div>

          <p className="text-[11px] text-center text-slate-500">{helperText}</p>
        </div>
      )}

      {/* STAGE B: UPLOADING — PARTICLE DISSOLVE & REASSEMBLY INTO PILL */}
      {uploading && (
        <div className="relative flex flex-col items-center">
          <div className="relative w-full max-w-[560px] h-[220px] mx-auto select-none">
            {/* Dissolving File Card floating above the pill */}
            <div
              className="absolute left-1/2 -translate-x-1/2 top-[18px] w-[74px] h-[92px] rounded-xl bg-gradient-to-br from-[#08090B] via-[#1d2233] to-[#11131a] border border-[#FFC900]/40 shadow-xl flex flex-col items-center justify-center text-[#FFC900] transition-all duration-150"
              style={{
                clipPath: `inset(0 0 ${Math.min(100, clampedPct)}% 0 round 12px)`,
                opacity: clampedPct >= 98 ? 0 : 1,
              }}
            >
              <FileArchive className="w-7 h-7" />
              <span className="text-[9px] font-extrabold tracking-widest mt-1 text-[#F9F9F9]">ZIP</span>
              <div className="w-10 h-1 rounded-full bg-[#FFC900]/60 mt-2" />
            </div>

            {/* Live Particle Dissolve Canvas */}
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-10"
            />

            {/* Recessed Pill Progress Bar */}
            <div className="absolute left-[11%] right-[11%] top-[156px] h-[36px] rounded-full bg-slate-100 border border-slate-200/90 shadow-inner overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#08090B] via-[#1f2433] to-[#FFC900] transition-all duration-200 ease-out relative"
                style={{ width: `${Math.max(5, clampedPct)}%` }}
              >
                <div className="absolute inset-y-0 right-0 w-5 bg-gradient-to-r from-transparent to-white/50 blur-[1px]" />
              </div>
            </div>
          </div>

          <div className="text-xs font-medium text-slate-600 mt-1 tabular-nums">
            Uploading · <span className="font-bold text-slate-900">{clampedPct}%</span>
            {file && (
              <>
                {" "}
                · {formatSize(uploadedBytes)} of {formatSize(file.size)}
              </>
            )}{" "}
            · AI Auto-Sort queued
          </div>
        </div>
      )}

      {/* STAGE C: UPLOAD COMPLETE */}
      {completed && !uploading && (
        <div className="py-5 flex flex-col items-center gap-3 text-center">
          <div className="w-12 h-12 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/30 animate-bounce">
            <Check className="w-6 h-6 stroke-[3]" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900">Upload complete</div>
            <p className="text-xs text-slate-500 mt-0.5">
              AI has sorted your folders — review & confirm below before Librarian approval.
            </p>
          </div>
          <div className="w-full max-w-md h-9 rounded-full bg-gradient-to-r from-[#08090B] via-[#1c2130] to-[#FFC900] shadow-inner flex items-center justify-between px-4 text-xs font-bold text-[#F9F9F9]">
            <span className="truncate max-w-[220px]">{file?.name || "Archive Uploaded"}</span>
            <span className="text-[#08090B] bg-[#FFC900] px-2 py-0.5 rounded-full text-[10px]">100%</span>
          </div>
          <div className="flex items-center gap-2 pt-1">
            {onResetComplete && (
              <button
                type="button"
                onClick={onResetComplete}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
              >
                Upload another
              </button>
            )}
            {onDone && (
              <button
                type="button"
                onClick={onDone}
                className="px-4 py-1.5 rounded-lg bg-[#08090B] text-[#F9F9F9] text-xs font-semibold hover:opacity-90 transition"
              >
                Done
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
