"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import InteractiveAuthShell from "@/components/InteractiveAuthShell";
import { EmailNotVerifiedError, identifyAccount, login } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [detectedBadge, setDetectedBadge] = useState("");
  const [error, setError] = useState("");
  const [unverifiedEmail, setUnverifiedEmail] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const q = username.trim();
    if (q.length < 3) {
      setDetectedBadge("");
      return;
    }
    const timer = setTimeout(() => {
      identifyAccount(q).then(setDetectedBadge);
    }, 220);
    return () => clearTimeout(timer);
  }, [username]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setUnverifiedEmail("");
    setLoading(true);
    try {
      await login(username.trim(), password);
      router.push("/dashboard");
    } catch (err: unknown) {
      if (err instanceof EmailNotVerifiedError) {
        setError(err.message);
        setUnverifiedEmail(err.email);
      } else {
        setError(err instanceof Error ? err.message : "Login failed. Make sure the backend server is running.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <InteractiveAuthShell maxWidth="max-w-md" badgeText={detectedBadge || "MBSTU"}>
      <h1 className="text-2xl font-bold text-white tracking-tight">Welcome Back</h1>
      <p className="text-xs text-slate-400 mt-1">
        Sign in with your Student ID, Username, or MBSTU Email.
      </p>

      {error && (
        <div className={`mt-4 p-3 rounded-xl text-xs border space-y-2 ${
          unverifiedEmail
            ? "bg-amber-500/15 text-amber-200 border-amber-400/35"
            : "bg-red-500/15 text-red-200 border-red-400/30"
        }`}>
          <div>{error}</div>
          {unverifiedEmail && (
            <Link
              href={`/verify-otp?email=${encodeURIComponent(unverifiedEmail)}`}
              className="inline-block px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold transition"
            >
              Verify Email with 6-Digit OTP &rarr;
            </Link>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-slate-300">
            Username / Student ID / Email
          </label>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter your username, Student ID, or email"
            className="mt-1.5 w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
            required
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-300">Password</label>
          <div className="relative mt-1.5">
            <input
              type={showPw ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 focus:ring-1 focus:ring-emerald-400 transition"
              required
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-emerald-300"
              aria-label="Toggle password visibility"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <Link href="/forgot-password" className="text-xs text-slate-400 hover:text-emerald-300 transition">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 hover:from-emerald-300 hover:to-sky-400 text-slate-950 font-bold text-sm shadow-lg shadow-emerald-500/20 transition disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-400">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="text-emerald-400 font-semibold hover:underline">
          Sign up
        </Link>
      </p>
    </InteractiveAuthShell>
  );
}