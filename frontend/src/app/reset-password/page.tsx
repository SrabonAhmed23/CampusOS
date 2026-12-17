"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import InteractiveAuthShell from "@/components/InteractiveAuthShell";
import { resetPassword } from "@/lib/api";

function ResetPasswordInner() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (newPassword !== confirm) {
      setErr("Passwords do not match.");
      return;
    }
    try {
      const res = await resetPassword(token, newPassword);
      setMsg(res.message || "Password updated! Redirecting to sign in...");
      setTimeout(() => router.push("/login"), 2000);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Reset failed");
    }
  }

  return (
    <InteractiveAuthShell maxWidth="max-w-md" badgeText="New Password">
      <h1 className="text-2xl font-bold text-white">Set New Password</h1>
      <p className="text-xs text-slate-400 mt-1">Enter your new CampusOS password below.</p>
      {err && <div className="mt-4 p-3 rounded-xl bg-red-500/15 text-red-200 text-xs border border-red-400/30">{err}</div>}
      {msg && <div className="mt-4 p-3 rounded-xl bg-emerald-500/15 text-emerald-200 text-xs border border-emerald-400/30">{msg}</div>}
      <form onSubmit={handleSubmit} className="mt-5 space-y-3">
        <input type="password" placeholder="New Password *" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400" required />
        <input type="password" placeholder="Confirm New Password *" value={confirm} onChange={(e) => setConfirm(e.target.value)} className="w-full rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400" required />
        <button type="submit" className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-sky-500 text-slate-950 font-bold text-sm">
          Update Password
        </button>
      </form>
      <p className="mt-5 text-center text-xs text-slate-400">
        <Link href="/login" className="text-emerald-400 font-semibold hover:underline">Back to Sign In</Link>
      </p>
    </InteractiveAuthShell>
  );
}

export default function ResetPasswordPage() {
  return <Suspense fallback={<div className="p-8 text-center">Loading...</div>}><ResetPasswordInner /></Suspense>;
}