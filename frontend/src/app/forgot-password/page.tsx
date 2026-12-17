"use client";
import { useState } from "react";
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
  const [identifier, setIdentifier] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  const autoEmail = resolveStudentEmail(identifier);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setLoading(true);
    try {
      const target = autoEmail || identifier.trim();
      const res = await forgotPassword(target);
      setMsg(res.message || `A password reset link has been sent to ${res.email || target}. Please check your email inbox.`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to send reset link.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <InteractiveAuthShell maxWidth="max-w-md" badgeText="Password Reset">
      <h1 className="text-2xl font-bold text-white">Forgot Password</h1>
      <p className="text-xs text-slate-400 mt-1">
        Enter your Student ID or MBSTU email. We will send a secure reset link directly to your email inbox.
      </p>

      {err && (
        <div className="mt-4 p-3 rounded-xl bg-red-500/15 text-red-200 text-xs border border-red-400/30">
          {err}
        </div>
      )}
      {msg && (
        <div className="mt-4 p-4 rounded-xl bg-emerald-500/15 text-emerald-200 text-xs border border-emerald-400/30">
          {msg}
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
          {loading ? "Sending..." : "Send Reset Link to Email"}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-400">
        <Link href="/login" className="text-emerald-400 font-semibold hover:underline">
          Back to Sign In
        </Link>
      </p>
    </InteractiveAuthShell>
  );
}