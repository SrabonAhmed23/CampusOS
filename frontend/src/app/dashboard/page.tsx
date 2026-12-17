"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import TopNav from "@/components/TopNav";
import { askCopilot, CampusUser, getMe } from "@/lib/api";

const TEACHER_ROUTINE = [
  { day: "Today", time: "10:00 AM - 11:20 AM", course: "CSE2205 Object Oriented Analysis and Design (2.00 Cr)", room: "338", batch: "21st Batch (2023-24)", next: true },
  { day: "Today", time: "12:00 PM - 1:20 PM", course: "CSE2201 Algorithm Design & Analysis (3.00 Cr)", room: "339", batch: "21st Batch (2023-24)", next: false },
  { day: "Tomorrow", time: "9:00 AM - 11:30 AM", course: "CSE2206 Object Oriented Analysis and Design Lab (0.75 Cr)", room: "SOFTWARE-LAB-01", batch: "21st Batch (2023-24)", next: false },
  { day: "Thursday", time: "2:00 PM - 4:30 PM", course: "CSE2208 Assembly Language and Interfacing Lab (0.75 Cr)", room: "HARDWARE-LAB-01", batch: "21st Batch (2023-24)", next: false },
];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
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

  if (!user) return <div className="p-8 text-slate-600">Loading your CampusOS Dashboard...</div>;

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
          <div className="flex flex-wrap gap-2">
            {["SUPER_ADMIN", "CHAIRMAN", "REGISTRAR", "EXAM_CONTROLLER"].includes(user.role) && (
              <Link href="/approvals" className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold">
                {isExamCtrl ? "Batch Exam Controller Panel" : "Open Approvals & Governance"}
              </Link>
            )}
            {["HALL_PROVOST", "SUPER_ADMIN"].includes(user.role) && (
              <Link href="/hall-portal" className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold">
                Hall Provost Portal
              </Link>
            )}
          </div>
        </section>

        {/* TEACHER & EXAM CONTROLLER HOME: Next Class, Routine, Exam Controller Panel, CT Marks, Classroom Slides */}
        {isTeacher && (
          <>
            <section className="bg-gradient-to-r from-navy-900 to-navy-800 text-white rounded-xl p-6 shadow-md flex flex-wrap justify-between items-center gap-4">
              <div>
                <span className="text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 font-semibold">
                  Next Scheduled Class
                </span>
                <h2 className="text-xl font-bold mt-2">{TEACHER_ROUTINE[0].course}</h2>
                <p className="text-sm text-blue-200 mt-1">
                  {TEACHER_ROUTINE[0].day} &bull; {TEACHER_ROUTINE[0].time} &bull; Room {TEACHER_ROUTINE[0].room} &bull; {TEACHER_ROUTINE[0].batch}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href="/classroom" className="px-4 py-2 rounded-lg bg-white text-navy-900 text-xs font-bold">
                  Upload Slides / Classwork
                </Link>
                <Link href="/marks" className="px-4 py-2 rounded-lg bg-blue-500 text-white text-xs font-bold">
                  Enter / Publish CT Marks
                </Link>
              </div>
            </section>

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
              <h3 className="text-lg font-bold text-navy-900 mb-3">My Teaching Routine</h3>
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-navy-900 text-white">
                    <th className="p-2 text-left">Day</th>
                    <th className="p-2 text-left">Time</th>
                    <th className="p-2 text-left">Course</th>
                    <th className="p-2">Room</th>
                    <th className="p-2">Batch</th>
                  </tr>
                </thead>
                <tbody>
                  {TEACHER_ROUTINE.map((r, i) => (
                    <tr key={i} className="border-b">
                      <td className="p-2 font-semibold">{r.day}</td>
                      <td className="p-2">{r.time}</td>
                      <td className="p-2 font-medium text-navy-900">{r.course}</td>
                      <td className="p-2 text-center">{r.room}</td>
                      <td className="p-2 text-center">{r.batch}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        {/* Quick Workspace Shortcuts (Working Skeletons for Every Role) */}
        <section>
          <h3 className="text-lg font-bold text-navy-900 mb-3">Quick Access Workspaces</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            <Link href="/classroom" className="bg-white rounded-xl border p-4 hover:border-blue-500 transition shadow-sm">
              <div className="font-bold text-navy-900 text-sm">Smart Classroom</div>
              <p className="text-xs text-slate-600 mt-1">Upload lecture slides, post assignments &amp; track turn-ins.</p>
            </Link>
            <Link href="/marks" className="bg-white rounded-xl border p-4 hover:border-blue-500 transition shadow-sm">
              <div className="font-bold text-navy-900 text-sm">CT Marks (Draft &rarr; Publish)</div>
              <p className="text-xs text-slate-600 mt-1">Enter marks in Draft and explicitly publish to students.</p>
            </Link>
            <Link href="/notices" className="bg-white rounded-xl border p-4 hover:border-blue-500 transition shadow-sm">
              <div className="font-bold text-navy-900 text-sm">Targeted Notice Board</div>
              <p className="text-xs text-slate-600 mt-1">Role &amp; program-targeted department notices.</p>
            </Link>
            <Link href="/knowledge" className="bg-white rounded-xl border p-4 hover:border-blue-500 transition shadow-sm">
              <div className="font-bold text-navy-900 text-sm">Central Knowledge Hub</div>
              <p className="text-xs text-slate-600 mt-1">PYQs, senior notes, slides &amp; who-taught-what history.</p>
            </Link>
            <Link href="/library" className="bg-white rounded-xl border p-4 hover:border-blue-500 transition shadow-sm">
              <div className="font-bold text-navy-900 text-sm">CSE Seminar Library</div>
              <p className="text-xs text-slate-600 mt-1">Live book counts &amp; unavailable book requests.</p>
            </Link>
            <Link href="/consultations" className="bg-white rounded-xl border p-4 hover:border-blue-500 transition shadow-sm">
              <div className="font-bold text-navy-900 text-sm">Consultation Hours</div>
              <p className="text-xs text-slate-600 mt-1">Weekly office slots &amp; student query bookings.</p>
            </Link>
          </div>
        </section>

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