"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import InteractiveAuthShell from "@/components/InteractiveAuthShell";
import { forgotPassword } from "@/lib/api";

function resolveStudentEmail(input: string): string {
  const v = input.trim();
  if (!v) return "";
  if (v.includes("@")) return v.toLowerCase();
  if (/^(ce|it|te|me|ch|ma|ph|st|en)\d{5}$/i.test(v)) {
    return `${v.toLowerCase()}@mbstu.ac.bd`;
  }
  return "";
}

export default function ForgotPasswordPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  const autoEmail = resolveStudentEmail(identifier);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const target = autoEmail || identifier.trim();
      const res = await forgotPassword(target);
      const targetEmail = encodeURIComponent(res.email || target);
      const cooldown = Number(res.cooldown_seconds || 30);
      setTransitioning(true);
      setTimeout(() => {
        router.push(`/verify-otp?mode=reset&email=${targetEmail}&cooldown=${cooldown}`);
      }, 260);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to send verification OTP.");
      setLoading(false);
    }
  }

  return (
    <InteractiveAuthShell maxWidth="max-w-md" badgeText="Password Reset">
      <div className={`transition-all duration-300 ${transitioning ? "opacity-0 -translate-y-3 scale-95" : "opacity-100 translate-y-0 scale-100"}`}>
        <h1 className="text-2xl font-bold text-white">Forgot Password</h1>
        <p className="text-xs text-slate-400 mt-1">
          Enter your Student ID or Email. We will send a 6-digit verification OTP to your email inbox.
        </p>

        {err && (
          <div className="mt-4 p-3 rounded-xl bg-red-500/15 text-red-200 text-xs border border-red-400/30">
            {err}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300">Student ID or Email</label>
            <input
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="Enter Student ID or email"
              className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
              required
            />
            {autoEmail && !identifier.includes("@") && (
              <div className="mt-2 flex items-center justify-between text-xs px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-400/25 text-emerald-300">
                <span>Resolved email: <strong>{autoEmail}</strong></span>
                <button
                  type="button"
                  onClick={() => setIdentifier(autoEmail)}
                  className="underline font-semibold hover:text-white"
                >
                  Use Email
                </button>
              </div>
            )}
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 hover:from-emerald-300 hover:to-sky-400 text-slate-950 font-bold text-sm transition disabled:opacity-50"
          >
            {loading ? "Sending OTP..." : "Send 6-Digit OTP to Email"}
          </button>
        </form>

        <p className="mt-5 text-center text-xs text-slate-400">
          <Link href="/login" className="text-emerald-400 font-semibold hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </InteractiveAuthShell>
  );
}
