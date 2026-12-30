"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import InteractiveAuthShell from "@/components/InteractiveAuthShell";
import {
  DepartmentItem,
  getDepartments,
  getHalls,
  getSessions,
  HallItem,
  normalizeBloodGroup,
  registerUser,
  SessionItem,
} from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [halls, setHalls] = useState<HallItem[]>([]);

  const [form, setForm] = useState({
    full_name: "",
    father_name: "",
    email: "",
    password: "",
    role: "STUDENT",
    gender: "",
    department_code: "CSE",
    session_name: "2023-24",
    student_id: "",
    hall_id: "",
    nid_or_birth_id: "",
    blood_group: "",
  });
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [verifyUrl, setVerifyUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [transitioning, setTransitioning] = useState(false);

  useEffect(() => {
    getDepartments().then(setDepartments);
    getSessions().then((s) => {
      setSessions(s);
      if (s.length > 0) setForm((prev) => ({ ...prev, session_name: s[0].name }));
    });
    getHalls().then(setHalls);
  }, []);

  const selectedDept = departments.find((d) => d.code === form.department_code);
  const idPrefix = selectedDept?.id_prefix || (form.department_code === "ICT" ? "IT" : "CE");
  const isStudent = form.role === "STUDENT";
  const filteredHalls = form.gender
    ? halls.filter((h) => (h.gender || "MALE") === form.gender)
    : [];

  const fieldCls =
    "rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400";
  const selectCls =
    "rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white focus:outline-none focus:border-cyan-400";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setVerifyUrl("");
    setLoading(true);
    try {
      const cleanId = form.student_id.trim().toUpperCase();
      const cleanEmail = form.email.trim().toLowerCase();
      if (!form.gender) {
        setError("Please select your Gender.");
        setLoading(false);
        return;
      }
      if (isStudent && !cleanEmail.endsWith("@mbstu.ac.bd")) {
        setError("Students must register with their official @mbstu.ac.bd email address. Only Alumni can use a personal email.");
        setLoading(false);
        return;
      }
      const res = await registerUser({
        full_name: form.full_name.trim(),
        email: cleanEmail,
        password: form.password,
        role: form.role,
        gender: form.gender,
        department_code: form.department_code,
        session_name: form.session_name,
        student_id: cleanId,
        username: cleanId,
        father_name: isStudent ? form.father_name.trim() : "",
        hall_id: isStudent && form.hall_id ? Number(form.hall_id) : null,
        nid_or_birth_id: isStudent ? form.nid_or_birth_id.trim() : "",
        blood_group: isStudent ? normalizeBloodGroup(form.blood_group) : "",
      });
      const targetEmail = encodeURIComponent(res.email || cleanEmail);
      const cooldown = Number(res.resend_cooldown_seconds || 30);
      setTransitioning(true);
      setTimeout(() => {
        router.push(`/verify-otp?email=${targetEmail}&cooldown=${cooldown}`);
      }, 280);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <InteractiveAuthShell maxWidth="max-w-xl">
      <div className={`transition-all duration-300 ${transitioning ? "opacity-0 -translate-y-3 scale-95" : "opacity-100 translate-y-0 scale-100"}`}>
      <h1 className="text-2xl font-bold text-white tracking-tight">Create CampusOS Account</h1>
      <p className="text-xs text-slate-400 mt-1">
        Student &amp; Alumni registrations verify via email and are approved by your Department Chairman / Admin.
      </p>

      {error && (
        <div className="mt-4 p-3 rounded-xl bg-red-500/15 text-red-200 text-xs border border-red-400/30">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="mt-4 p-4 rounded-xl bg-emerald-500/15 text-emerald-200 text-xs border border-emerald-400/30 space-y-2">
          <div className="font-semibold">{successMsg}</div>
          {verifyUrl && (
            <a href={verifyUrl} className="inline-block px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-bold">
              Verify Email Now
            </a>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
        <input
          placeholder="Full Name *"
          value={form.full_name}
          onChange={(e) => setForm({ ...form, full_name: e.target.value })}
          className={isStudent ? fieldCls : `md:col-span-2 ${fieldCls}`}
          required
        />
        {isStudent && (
          <input
            placeholder="Father's Name (for ID & Admit Card)"
            value={form.father_name}
            onChange={(e) => setForm({ ...form, father_name: e.target.value })}
            className={fieldCls}
          />
        )}
        <select value={form.department_code} onChange={(e) => setForm({ ...form, department_code: e.target.value })} className={selectCls}>
          {departments.length > 0 ? (
            departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)
          ) : (
            <>
              <option value="CSE">CSE — Computer Science and Engineering</option>
              <option value="ICT">ICT — Information and Communication Technology</option>
            </>
          )}
        </select>
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={selectCls}>
          <option value="STUDENT">Student</option>
          <option value="ALUMNI">Alumni</option>
        </select>
        <select
          value={form.gender}
          onChange={(e) => setForm({ ...form, gender: e.target.value, hall_id: "" })}
          className={selectCls}
          required
        >
          <option value="">Select Gender *</option>
          <option value="MALE">Male</option>
          <option value="FEMALE">Female</option>
        </select>
        <select value={form.session_name} onChange={(e) => setForm({ ...form, session_name: e.target.value })} className={selectCls}>
          {sessions.map((s) => <option key={s.id} value={s.name}>{s.batch_label ? `${s.batch_label} — ` : ""}Session {s.name}</option>)}
        </select>
        <input
          placeholder={`Student ID / Username * (e.g. ${idPrefix}24029)`}
          value={form.student_id}
          onChange={(e) => setForm({ ...form, student_id: e.target.value.toUpperCase() })}
          className={`md:col-span-2 ${fieldCls}`}
          required
        />
        {isStudent && (
          <>
            <select
              value={form.hall_id}
              disabled={!form.gender}
              onChange={(e) => setForm({ ...form, hall_id: e.target.value })}
              className={`md:col-span-2 ${selectCls} disabled:opacity-50`}
            >
              <option value="">
                {!form.gender
                  ? "Select Gender first to view Residential Halls"
                  : form.gender === "FEMALE"
                  ? "Select Residential Hall (Girls' Halls)"
                  : "Select Residential Hall (Boys' Halls)"}
              </option>
              {filteredHalls.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
            </select>
            <input placeholder="NID / Birth Certificate Number" value={form.nid_or_birth_id} onChange={(e) => setForm({ ...form, nid_or_birth_id: e.target.value })} className={fieldCls} />
            <input
              placeholder="Blood Group (A+, B-, AB+, O+, etc.)"
              value={form.blood_group}
              onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
              onBlur={() => setForm((prev) => ({ ...prev, blood_group: normalizeBloodGroup(prev.blood_group) }))}
              className={fieldCls}
            />
          </>
        )}
        <div className="md:col-span-2 space-y-1">
          <input
            type="email"
            placeholder={
              isStudent
                ? `Official MBSTU Email * (${idPrefix.toLowerCase()}24029@mbstu.ac.bd)`
                : "Personal or MBSTU Email * (e.g. yourname@gmail.com)"
            }
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className={`w-full ${fieldCls}`}
            required
          />
          <p className="text-[11px] text-slate-400 px-1">
            {isStudent
              ? "Students must use an @mbstu.ac.bd email. A 6-digit OTP will be sent there."
              : "Alumni may use a personal email address. A 6-digit OTP will be sent there."}
          </p>
        </div>
        <input type="password" placeholder="Password *" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={`md:col-span-2 ${fieldCls}`} required />
        <button
          type="submit"
          disabled={loading}
          className="md:col-span-2 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-sm shadow-lg shadow-cyan-500/20"
        >
          {loading ? "Submitting..." : "Submit Registration"}
        </button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-400">
        Already approved?{" "}
        <Link href="/login" className="text-cyan-400 font-semibold hover:underline">Sign in</Link>
      </p>
      </div>
    </InteractiveAuthShell>
  );
}