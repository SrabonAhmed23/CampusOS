"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  askCopilot,
  CampusUser,
  getMe,
  getTeacherRoutine,
  TeacherRoutineResponse,
} from "@/lib/api";

const ROUTINE_DAYS = ["All", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday"];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [routineData, setRoutineData] = useState<TeacherRoutineResponse | null>(null);
  const [dayFilter, setDayFilter] = useState("All");
  const [prompt, setPrompt] = useState("");
  const [aiReply, setAiReply] = useState("");
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => {
    getMe()
      .then((u) => {
        // Student & Alumni dashboard IS their Personal Profile & Results page!
        if (u.role === "STUDENT" || u.role === "ALUMNI") {
          router.replace("/profile");
          return;
        }
        setUser(u);
        if (["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN"].includes(u.role)) {
          getTeacherRoutine()
            .then(setRoutineData)
            .catch(() => {});
        }
      })
      .catch(() => router.push("/login"));
  }, [router]);

  async function handleAskAI(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setAiLoading(true);
    try {
      const res = await askCopilot(prompt);
      setAiReply(res.reply);
    } catch {
      setAiReply("AI Service is not running on port 8001 yet.");
    } finally {
      setAiLoading(false);
    }
  }

  if (!user) return <CampusLoader variant="skeleton" fullScreen label="Loading your CampusOS Dashboard..." />;

  const isTeacher = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN"].includes(user.role);
  const isExamCtrl = user.role === "EXAM_CONTROLLER";

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        {/* Welcome Banner */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm flex flex-wrap justify-between items-center gap-4">
          <div className="flex items-center gap-4">
            {user.photo_data && <img src={user.photo_data} alt={user.full_name} className="w-14 h-14 rounded-full object-cover border-2 border-navy-800" />}
            <div>
            <h1 className="text-xl font-bold text-navy-900">Welcome, {user.full_name}</h1>
            <p className="text-sm text-slate-600 mt-1">
              <strong>{user.role_display}</strong> &bull; {user.department_name || "Computer Science and Engineering"}
              {user.managed_hall_name && <> &bull; Hall: <strong>{user.managed_hall_name}</strong></>}
            </p>
            </div>
          </div>
        </section>

        {/* TEACHER & EXAM CONTROLLER HOME: Teaching Routine & Exam Controller Banner */}
        {isTeacher && (
          <>
            {isExamCtrl && (
              <section className="bg-amber-50 border border-amber-300 rounded-xl p-5 flex flex-wrap justify-between items-center gap-4">
                <div>
                  <h3 className="font-bold text-amber-950">Appointed Role: Batch Exam Controller — 21st Batch (2023-24)</h3>
                  <p className="text-xs text-amber-900 mt-1">
                    Review Chairman&apos;s departmental change requests (pre-approval required) and manage batch examination records.
                  </p>
                </div>
                <Link href="/approvals" className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold">
                  Open Pre-Approval Queue &rarr;
                </Link>
              </section>
            )}

            <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
              <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
                <div>
                  <h3 className="text-lg font-bold text-navy-900">
                    My Teaching Routine {routineData?.teacher_initial ? `(${routineData.teacher_initial})` : ""}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Official MBSTU CSE Class Routine &bull; Effective from: <strong>{routineData?.effective_from || "26/09/2026"}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ROUTINE_DAYS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDayFilter(d)}
                      className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                        dayFilter === d ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {d === "All" ? "All Days" : d.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>
              {(() => {
                const rows = (routineData?.routine || []).filter(
                  (r) => dayFilter === "All" || r.day === dayFilter
                );
                if (rows.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      No classes scheduled {dayFilter === "All" ? "for your profile in this routine" : `on ${dayFilter}`}.
                    </p>
                  );
                }
                return (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm border-collapse">
                      <thead>
                        <tr className="bg-navy-900 text-white">
                          <th className="p-2 text-left">Day</th>
                          <th className="p-2 text-left">Time</th>
                          <th className="p-2 text-left">Course</th>
                          <th className="p-2 text-center">Room / Lab</th>
                          <th className="p-2 text-center">Semester &amp; Batch</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r, i) => (
                          <tr key={`${r.day}-${r.start_24h}-${r.course_code}-${i}`} className={`border-b ${i % 2 === 1 ? "bg-slate-50/70" : "bg-white"}`}>
                            <td className="p-2 font-semibold text-navy-900">{r.day}</td>
                            <td className="p-2 whitespace-nowrap">{r.time}</td>
                            <td className="p-2 font-medium text-navy-900">{r.course}</td>
                            <td className="p-2 text-center font-semibold text-slate-700 whitespace-nowrap">{r.room}</td>
                            <td className="p-2 text-center text-xs text-slate-600">
                              <span className="font-semibold text-navy-900">{r.semester_label}</span> &bull; {r.batch}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}
            </section>
          </>
        )}

        {/* Campus Copilot */}
        <section className="bg-white rounded-xl border border-blue-200 p-6 shadow-sm">
          <h2 className="font-bold text-navy-900">Campus Copilot (Role-Aware Agentic AI)</h2>
          <form onSubmit={handleAskAI} className="mt-3 flex gap-2">
            <input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask Campus Copilot anything for your role..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" disabled={aiLoading} className="px-4 py-2 rounded-lg bg-navy-800 text-white text-sm font-semibold">
              {aiLoading ? "Thinking..." : "Ask"}
            </button>
          </form>
          {aiReply && (
            <div className="mt-3 p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm whitespace-pre-wrap">
              {aiReply}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}