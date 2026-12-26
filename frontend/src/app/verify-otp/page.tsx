"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Check, Mail } from "lucide-react";
import { OTPCooldownError, resendEmailOTP, resendResetOTP, verifyEmailOTP, verifyResetOTP } from "@/lib/api";

type Phase = "idle" | "checking" | "error" | "clearing" | "verified";

function VerifyOTPContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = searchParams.get("mode") === "reset" ? "reset" : "signup";
  const isResetMode = mode === "reset";
  const initialEmail = searchParams.get("email") || "";
  const initialCooldown = Math.max(0, Number(searchParams.get("cooldown") || "30") || 0);

  const [email, setEmail] = useState(initialEmail);
  const [editingEmail, setEditingEmail] = useState(!initialEmail);
  const [digits, setDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [resetToken, setResetToken] = useState("");
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [expiresIn, setExpiresIn] = useState(300);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("Your email is confirmed.");
  const [entered, setEntered] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setEntered(true), 40);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (entered && phase === "idle" && !editingEmail) {
      inputRefs.current[0]?.focus();
    }
  }, [entered, phase, editingEmail]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((p) => (p > 1 ? p - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  useEffect(() => {
    if (phase === "verified" || expiresIn <= 0) return;
    const t = setInterval(() => setExpiresIn((p) => (p > 1 ? p - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [phase, expiresIn]);

  const mins = Math.floor(expiresIn / 60);
  const secs = expiresIn % 60;
  const formattedExpiry = `${mins}:${secs.toString().padStart(2, "0")}`;

  async function submitCode(code: string) {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setEditingEmail(true);
      setErrorMsg("Please enter your registered email address first.");
      return;
    }
    setErrorMsg("");
    setPhase("checking");
    const minSpinDelay = new Promise((r) => setTimeout(r, 1150));

    try {
      if (isResetMode) {
        const [res] = await Promise.all([verifyResetOTP(cleanEmail, code), minSpinDelay]);
        setResetToken(res.reset_token);
        setSuccessMsg(res.message || "OTP verified! Proceed to set your new password.");
        setPhase("verified");
      } else {
        const [res] = await Promise.all([verifyEmailOTP(cleanEmail, code), minSpinDelay]);
        setSuccessMsg(res.message || "Your email is confirmed.");
        setPhase("verified");
      }
    } catch (err: unknown) {
      await minSpinDelay;
      setErrorMsg(err instanceof Error ? err.message : "That code isn't right.");
      setPhase("error");
      // Smoothly roll/clear the digits after shake so the user can re-enter immediately
      setTimeout(() => {
        setPhase("clearing");
        setTimeout(() => {
          setDigits(["", "", "", "", "", ""]);
          setPhase("idle");
          setTimeout(() => inputRefs.current[0]?.focus(), 60);
        }, 320);
      }, 950);
    }
  }

  function handleDigitChange(index: number, raw: string) {
    if (phase === "checking" || phase === "verified" || phase === "clearing") return;
    const clean = raw.replace(/\D/g, "");
    if (!clean) {
      const next = [...digits];
      next[index] = "";
      setDigits(next);
      return;
    }
    // Support pasting full or partial OTP
    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < 6 && i < clean.length; i++) {
        next[i] = clean[i];
      }
      setDigits(next);
      setErrorMsg("");
      const joined = next.join("");
      if (joined.length === 6) {
        submitCode(joined);
      } else {
        inputRefs.current[Math.min(5, clean.length)]?.focus();
      }
      return;
    }
    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    setErrorMsg("");
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
    const joined = next.join("");
    if (joined.length === 6) {
      submitCode(joined);
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  async function handleResend() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setEditingEmail(true);
      setErrorMsg("Enter your registered email address first.");
      return;
    }
    setResending(true);
    setErrorMsg("");
    try {
      if (isResetMode) {
        const res = await resendResetOTP(cleanEmail);
        setCooldown(Number(res.cooldown_seconds || 60));
        setExpiresIn(Number(res.otp_expires_in_seconds || 300));
        setDigits(["", "", "", "", "", ""]);
        setPhase("idle");
        setTimeout(() => inputRefs.current[0]?.focus(), 50);
      } else {
        const res = await resendEmailOTP(cleanEmail);
        if (res.already_verified) {
          setSuccessMsg(res.message);
          setPhase("verified");
          return;
        }
        setCooldown(Number(res.cooldown_seconds || 60));
        setExpiresIn(Number(res.otp_expires_in_seconds || 300));
        setDigits(["", "", "", "", "", ""]);
        setPhase("idle");
        setTimeout(() => inputRefs.current[0]?.focus(), 50);
      }
    } catch (err: unknown) {
      if (err instanceof OTPCooldownError) {
        setCooldown(err.cooldownSeconds);
        setErrorMsg(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Could not resend OTP");
      }
    } finally {
      setResending(false);
    }
  }

  const isSpinning = phase === "checking";
  const isVerified = phase === "verified";
  const isError = phase === "error";
  const isClearing = phase === "clearing";

  const headline = isVerified
    ? "You're verified"
    : isSpinning
    ? "Checking your code"
    : isError || isClearing
    ? "Let's try again"
    : "Check your email";

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#071038] via-[#0c1957] to-[#1a1348] flex items-center justify-center p-4">
      <style>{`
        @keyframes otp-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes otp-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-8px); }
          40% { transform: translateX(8px); }
          60% { transform: translateX(-6px); }
          80% { transform: translateX(6px); }
        }
        @keyframes badge-pop {
          0% { transform: scale(0.35); opacity: 0; }
          65% { transform: scale(1.12); opacity: 1; }
          100% { transform: scale(1); opacity: 1; }
        }
        .animate-otp-spin {
          animation: otp-spin 1.35s linear infinite;
        }
        .animate-otp-shake {
          animation: otp-shake 0.42s ease-in-out;
        }
        .animate-badge-pop {
          animation: badge-pop 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
        }
      `}</style>

      <div
        className={`w-full max-w-[420px] rounded-[32px] bg-white text-slate-900 shadow-[0_28px_80px_rgba(0,0,0,0.45)] px-7 py-8 relative overflow-hidden transition-all duration-500 ${
          entered ? "opacity-100 translate-y-0 scale-100" : "opacity-0 translate-y-6 scale-95"
        }`}
      >
        {/* Top Back Button */}
        <div className="flex items-center justify-between">
          <Link
            href={isResetMode ? "/forgot-password" : "/register"}
            className="inline-flex items-center justify-center w-9 h-9 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition"
            aria-label={isResetMode ? "Back to forgot password" : "Back to registration"}
          >
            <ArrowLeft className="w-5 h-5" />
          </Link>
          {!isVerified && (
            <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
              expiresIn > 0 ? "bg-indigo-50 text-indigo-600" : "bg-rose-50 text-rose-600"
            }`}>
              {expiresIn > 0 ? `Expires in ${formattedExpiry}` : "Expired"}
            </span>
          )}
        </div>

        {/* Floating Mail Envelope Icon */}
        <div className="mt-2 flex justify-center">
          <div
            className={`w-16 h-12 rounded-2xl bg-gradient-to-br from-[#5b6cf9] to-[#4353e8] shadow-lg shadow-indigo-500/30 flex items-center justify-center text-white transition-transform duration-500 ${
              isVerified ? "scale-110" : isSpinning ? "scale-95" : "scale-100"
            }`}
          >
            <Mail className="w-7 h-7" />
          </div>
        </div>

        {/* Dynamic Headline & Subtext */}
        <div className="mt-5 text-center min-h-[68px]">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 transition-all duration-300">
            {headline}
          </h1>
          {isVerified ? (
            <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{successMsg}</p>
          ) : isSpinning ? (
            <p className="text-xs text-slate-400 mt-1.5">Verifying your 6-digit OTP...</p>
          ) : errorMsg ? (
            <p className="text-xs text-rose-500 font-medium mt-1.5">{errorMsg}</p>
          ) : (
            <div className="text-xs text-slate-500 mt-1.5">
              <span>Enter the code sent to </span>
              {!editingEmail && email ? (
                <button
                  type="button"
                  onClick={() => setEditingEmail(true)}
                  className="font-semibold text-slate-800 hover:text-indigo-600 underline decoration-dotted"
                >
                  {email}
                </button>
              ) : (
                <span>your email</span>
              )}
            </div>
          )}
        </div>

        {/* Optional Email Field if navigated directly */}
        {editingEmail && !isVerified && !isSpinning && (
          <div className="mt-3">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              onBlur={() => { if (email.trim()) setEditingEmail(false); }}
              placeholder="Enter your registered email"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
            />
          </div>
        )}

        {/* MORPHING 6-BOX -> 6-PETAL SPINNER -> SCALLOPED CHECKMARK STAGE */}
        <div
          className={`relative h-44 flex items-center justify-center select-none ${
            isError ? "animate-otp-shake" : ""
          }`}
        >
          <div
            className={`relative w-full h-full flex items-center justify-center ${
              isSpinning ? "animate-otp-spin" : ""
            }`}
          >
            {digits.map((d, i) => {
              const rowX = (i - 2.5) * 54;
              const angleDeg = i * 60;

              let transform = `translate(${rowX}px, 0px) rotate(0deg)`;
              let width = 46;
              let height = 58;
              let borderRadius = "14px";

              if (isSpinning) {
                transform = `rotate(${angleDeg}deg) translateY(-34px)`;
                width = 22;
                height = 42;
                borderRadius = "9999px";
              } else if (isVerified) {
                transform = `rotate(${angleDeg}deg) translateY(-14px)`;
                width = 48;
                height = 48;
                borderRadius = "9999px";
              } else if (!entered) {
                transform = `translate(${rowX}px, 22px) rotate(0deg)`;
              }

              const morphStyle: React.CSSProperties = {
                position: "absolute",
                width: `${width}px`,
                height: `${height}px`,
                borderRadius,
                transform,
                transition: `all 520ms cubic-bezier(0.34, 1.45, 0.64, 1) ${!entered ? i * 45 : 0}ms`,
              };

              const isFilled = Boolean(d);
              return (
                <div
                  key={i}
                  style={morphStyle}
                  className={`flex items-center justify-center overflow-hidden ${
                    isSpinning || isVerified
                      ? "bg-gradient-to-b from-[#a855f7] to-[#7c3aed] border-transparent shadow-md shadow-purple-500/25"
                      : isError
                      ? "bg-rose-50 border-2 border-rose-400 text-rose-700"
                      : isFilled
                      ? "bg-white border-2 border-indigo-500 text-slate-900 shadow-sm"
                      : "bg-slate-50/70 border border-slate-300 text-slate-900 focus-within:border-2 focus-within:border-indigo-500 focus-within:bg-white"
                  }`}
                >
                  {!isSpinning && !isVerified && (
                    <input
                      ref={(el) => { inputRefs.current[i] = el; }}
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={d}
                      onChange={(e) => handleDigitChange(i, e.target.value)}
                      onKeyDown={(e) => handleKeyDown(i, e)}
                      aria-label={`OTP digit ${i + 1}`}
                      className={`w-full h-full bg-transparent text-center text-xl font-bold outline-none transition-all duration-300 ${
                        isClearing ? "translate-y-7 opacity-0" : "translate-y-0 opacity-100"
                      }`}
                    />
                  )}
                </div>
              );
            })}

            {/* Center Checkmark Badge when Verified */}
            {isVerified && (
              <div className="relative z-10 w-16 h-16 rounded-full bg-gradient-to-br from-[#9333ea] to-[#6366f1] flex items-center justify-center text-white shadow-lg animate-badge-pop">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Area */}
        <div className="mt-2 text-center min-h-[56px] flex flex-col items-center justify-center">
          {isVerified ? (
            <button
              type="button"
              onClick={() =>
                router.push(
                  isResetMode && resetToken
                    ? `/reset-password?token=${encodeURIComponent(resetToken)}`
                    : "/login"
                )
              }
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#6366f1] to-[#4f46e5] hover:from-[#5558ee] hover:to-[#4338ca] text-white font-semibold text-sm shadow-lg shadow-indigo-500/30 transition animate-badge-pop"
            >
              {isResetMode ? "Set New Password" : "Back to log in"}
            </button>
          ) : !isSpinning ? (
            <button
              type="button"
              disabled={resending || cooldown > 0}
              onClick={handleResend}
              className="text-xs font-medium text-slate-500 hover:text-indigo-600 disabled:text-slate-400 disabled:cursor-not-allowed transition"
            >
              {resending
                ? "Sending new code..."
                : cooldown > 0
                ? `Resend code in ${cooldown}s`
                : "Resend code"}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function VerifyOTPPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#071038] text-slate-200 flex items-center justify-center">Loading verification...</div>}>
      <VerifyOTPContent />
    </Suspense>
  );
}
