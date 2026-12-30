"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  aiCheckSimilarity,
  aiExtractResultPdf,
  aiIngestDocument,
  aiPlanCGPA,
  aiStudyTutor,
  askCopilot,
  CampusUser,
  CourseItem,
  getCourses,
  getMe,
  publishOfficialResultPdf,
} from "@/lib/api";

type AITab = "copilot" | "tutor" | "pdf" | "cgpa" | "similarity" | "results";

export default function AIHubPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [tab, setTab] = useState<AITab>("copilot");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  // 1. Copilot Chat
  const [chatMsg, setChatMsg] = useState("");
  const [chatHistory, setChatHistory] = useState<{
    q: string;
    reply: string;
    agent: string;
    sources: string[];
    actions?: { label: string; url: string; kind: string }[];
    followUps?: string[];
  }[]>([]);

  // 2. Study Tutor & PYQ
  const [tutorCourse, setTutorCourse] = useState("CSE2205");
  const [tutorQ, setTutorQ] = useState("Explain Strategy vs Facade design patterns for final exam");
  const [daysLeft, setDaysLeft] = useState(4);
  const [tutorOut, setTutorOut] = useState<any>(null);

  // 3. PDF Analyzer
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfOut, setPdfOut] = useState<any>(null);

  // 4. CGPA Planner
  const [planned, setPlanned] = useState([
    { code: "CSE3101", credit: 3.0, expected_gp: 4.0 },
    { code: "CSE3105", credit: 3.0, expected_gp: 3.75 },
    { code: "CSE3107", credit: 2.0, expected_gp: 3.75 },
  ]);
  const [cgpaOut, setCgpaOut] = useState<any>(null);

  // 5. Exact-Copy Detector (Teacher / Admin)
  const [simCourse, setSimCourse] = useState("CSE2205");
  const [sub1, setSub1] = useState("The Facade pattern provides a unified simplified interface to a complex subsystem of classes.");
  const [sub2, setSub2] = useState("The Facade pattern provides a unified simplified interface to a complex subsystem of classes.");
  const [sub3, setSub3] = useState("Dijkstra shortest path algorithm uses a min-priority queue for graphs with non-negative weights.");
  const [simOut, setSimOut] = useState<any>(null);

  // 6. Result PDF Extractor (Exam Controller / Chairman / Admin)
  const [resFile, setResFile] = useState<File | null>(null);
  const [resSem, setResSem] = useState("2Y2S");
  const [resPrefix, setResPrefix] = useState("CE24");
  const [resOut, setResOut] = useState<any>(null);
  const [resPubMsg, setResPubMsg] = useState("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(window.location.search);
      const qTab = (qs.get("tab") || "").trim() as AITab;
      const qCourse = (qs.get("course") || "").trim().toUpperCase();
      const qTitle = (qs.get("title") || "").trim();
      if (["copilot", "tutor", "pdf", "cgpa", "similarity", "results"].includes(qTab)) {
        setTab(qTab);
      }
      if (qCourse) {
        setTutorCourse(qCourse);
        setSimCourse(qCourse);
        setTutorQ(
          `Create a focused exam revision plan, key concepts, and likely PYQ topics for ${qCourse}${qTitle ? ` (${qTitle})` : ""}`
        );
      }
    }
    Promise.all([getMe(), getCourses()])
      .then(([u, cList]) => {
        setUser(u);
        setCourses(cList);
      })
      .catch(() => router.push("/login"));
  }, [router]);

  if (!user) return <CampusLoader variant="infinity" fullScreen label="Loading CampusOS AI Hub..." sublabel="Connecting role-aware AI Copilot & study tools" />;

  const isStaff = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const isExamOrAdmin = ["EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const sp = user.student_profile_data;

  async function sendCopilotQuery(text: string) {
    if (!text.trim()) return;
    setLoading(true);
    setErr("");
    try {
      const res = await askCopilot(text.trim());
      setChatHistory((prev) => [
        {
          q: text.trim(),
          reply: res.reply,
          agent: res.agent_used,
          sources: res.data_sources || [],
          actions: res.actions || [],
          followUps: res.follow_up_options || [],
        },
        ...prev,
      ]);
      setChatMsg("");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "AI Service is not running on port 8001.");
    } finally {
      setLoading(false);
    }
  }

  async function runCopilot(e: React.FormEvent) {
    e.preventDefault();
    await sendCopilotQuery(chatMsg);
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="bg-gradient-to-r from-[#08134a] via-[#0f246b] to-[#0a3c5f] text-white rounded-2xl p-6 shadow-md">
          <div className="flex flex-wrap justify-between items-center gap-3">
            <div>
              <span className="text-[11px] uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 font-bold">
                Permission-Aware Agentic AI
              </span>
              <h1 className="text-2xl font-extrabold mt-2">CampusOS AI Hub</h1>
              <p className="text-xs text-blue-200 mt-1">
                Multi-Agent Copilot, Study Tutor &amp; PYQ Heatmap, PDF Ingestion Analyzer, CGPA Planner, Copy Detector &amp; Result PDF Extractor.
              </p>
            </div>
            <span className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold">
              Active Role: {user.role_display}
            </span>
          </div>

          <div className="flex flex-wrap gap-2 mt-5">
            {[
              { id: "copilot", label: "🤖 Campus Copilot" },
              { id: "tutor", label: "📚 Study Tutor & PYQ Plan" },
              { id: "pdf", label: "📄 PDF / Slide AI Analyzer" },
              { id: "cgpa", label: "📈 CGPA & Alumni Planner" },
              ...(isStaff ? [{ id: "similarity", label: "🔍 Exact-Copy Detector" }] : []),
              ...(isExamOrAdmin ? [{ id: "results", label: "🧾 Result PDF Extractor" }] : []),
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => { setTab(t.id as AITab); setErr(""); }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition ${
                  tab === t.id ? "bg-white text-navy-900 shadow" : "bg-white/10 text-blue-100 hover:bg-white/20"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {/* TAB 1: MULTI-AGENT CAMPUS COPILOT */}
        {tab === "copilot" && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900">Multi-Agent Campus Copilot (JWT Role-Enforced)</h2>
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                "Find Taaha vai 2nd year 1st sem notes",
                "Show Hadi vai 2nd year 2nd semester notes",
                "What is CSE2205?",
                "Who is the CSE Chairman?",
                "Check my CGPA and Admit Card status",
                ...(isStaff ? ["Show pending approvals and weekly audit log"] : []),
              ].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => setChatMsg(prompt)}
                  className="px-2.5 py-1 rounded-full bg-blue-50 hover:bg-blue-100 text-blue-800 font-medium"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form onSubmit={runCopilot} className="flex gap-2">
              <input
                value={chatMsg}
                onChange={(e) => setChatMsg(e.target.value)}
                placeholder="Ask CampusOS Copilot anything for your role..."
                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button type="submit" disabled={loading} className="px-5 py-2 rounded-lg bg-navy-900 text-white text-sm font-semibold">
                {loading ? "Thinking..." : "Ask AI"}
              </button>
            </form>
            <div className="space-y-3">
              {loading && (
                <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                  <CampusLoader variant="typing-dots" label="CampusOS AI is thinking..." />
                </div>
              )}
              {chatHistory.map((item, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-sm">
                  <div className="font-bold text-navy-900">You: {item.q}</div>
                  <div className="whitespace-pre-wrap text-slate-800">{item.reply}</div>

                  {/* Direct Download / Browse Action Buttons */}
                  {item.actions && item.actions.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {item.actions.map((act, ai) => (
                        <a
                          key={ai}
                          href={act.url}
                          target={act.kind === "download" ? "_blank" : undefined}
                          rel={act.kind === "download" ? "noreferrer" : undefined}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                            act.kind === "download"
                              ? "bg-emerald-700 hover:bg-emerald-800 text-white"
                              : "bg-navy-900 hover:bg-navy-800 text-white"
                          }`}
                        >
                          {act.kind === "download" ? "⬇ " : "📂 "}
                          {act.label}
                        </a>
                      ))}
                    </div>
                  )}

                  {/* Disambiguation Follow-Up Chips */}
                  {item.followUps && item.followUps.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-amber-800">Clarify:</span>
                      {item.followUps.map((opt) => (
                        <button
                          key={opt}
                          onClick={() => sendCopilotQuery(opt)}
                          className="px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold"
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="text-[11px] text-slate-500 flex flex-wrap gap-2 pt-1 border-t">
                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold">Agent: {item.agent}</span>
                    {item.sources.map((s) => (
                      <span key={s} className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800">Source: {s}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 2: STUDY TUTOR & PYQ HEATMAP */}
        {tab === "tutor" && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900">Study Tutor, PYQ Topic Heatmap &amp; Exam Prep Planner</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select value={tutorCourse} onChange={(e) => setTutorCourse(e.target.value)} className="md:col-span-2 rounded-lg border px-3 py-2 text-sm bg-white">
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>[{c.semester_code}] {c.code} — {c.title}</option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                max={14}
                value={daysLeft}
                onChange={(e) => setDaysLeft(Number(e.target.value) || 4)}
                className="rounded-lg border px-3 py-2 text-sm"
                placeholder="Days left"
              />
              <button
                disabled={loading}
                onClick={async () => {
                  setLoading(true); setErr("");
                  try { setTutorOut(await aiStudyTutor(tutorCourse, tutorQ, daysLeft)); }
                  catch (e: unknown) { setErr(e instanceof Error ? e.message : "AI error"); }
                  finally { setLoading(false); }
                }}
                className="rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
              >
                {loading ? "Analyzing..." : "Generate Tutor Answer & Plan"}
              </button>
            </div>
            <input
              value={tutorQ}
              onChange={(e) => setTutorQ(e.target.value)}
              placeholder="Ask a course concept or exam question..."
              className="w-full rounded-lg border px-3 py-2 text-sm"
            />
            {tutorOut && (
              <div className="space-y-4 pt-2">
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-sm whitespace-pre-wrap text-slate-800">
                  {tutorOut.answer}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl border bg-white space-y-2">
                    <h3 className="font-bold text-navy-900 text-sm">🔥 PYQ High-Frequency Topic Heatmap</h3>
                    {tutorOut.pyq_heatmap.map((t: any, i: number) => (
                      <div key={i} className="flex justify-between items-center text-xs p-2 rounded bg-slate-50 border">
                        <span className="font-medium">{t.topic}</span>
                        <span className={`px-2 py-0.5 rounded-full font-bold ${t.priority === "High" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                          {t.frequency} ({t.priority})
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="p-4 rounded-xl border bg-white space-y-2">
                    <h3 className="font-bold text-navy-900 text-sm">📅 {daysLeft}-Day Exam Prep Plan</h3>
                    {tutorOut.exam_prep_plan.map((p: string, i: number) => (
                      <div key={i} className="text-xs p-2 rounded bg-emerald-50/70 border border-emerald-200 text-slate-800">{p}</div>
                    ))}
                  </div>
                </div>
                {tutorOut.citations?.length > 0 && (
                  <div className="p-4 rounded-xl border bg-slate-50 space-y-1">
                    <h3 className="font-bold text-navy-900 text-xs uppercase">Grounded Knowledge Hub Citations</h3>
                    {tutorOut.citations.map((c: any, i: number) => (
                      <div key={i} className="text-xs text-slate-700">
                        • <strong>{c.title}</strong> ({c.type}) — {c.teacher} ({c.contributor})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: PDF / SLIDE AI INGESTION ANALYZER */}
        {tab === "pdf" && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900">PDF / Lecture Slide AI Ingestion &amp; RAG Chunk Analyzer</h2>
            <p className="text-xs text-slate-500">
              Upload any MBSTU syllabus, lecture slide, notice, or PYQ PDF — the AI service extracts text, detects the course code, splits into RAG chunks, and extracts top keywords.
            </p>
            <div className="flex flex-wrap gap-3 items-center">
              <input type="file" accept=".pdf" onChange={(e) => setPdfFile(e.target.files?.[0] || null)} className="text-xs border rounded-lg p-2 bg-white" />
              <button
                disabled={loading || !pdfFile}
                onClick={async () => {
                  if (!pdfFile) return;
                  setLoading(true); setErr("");
                  try { setPdfOut(await aiIngestDocument(pdfFile)); }
                  catch (e: unknown) { setErr(e instanceof Error ? e.message : "PDF analysis failed"); }
                  finally { setLoading(false); }
                }}
                className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold disabled:opacity-50"
              >
                {loading ? "Extracting..." : "Analyze PDF with AI"}
              </button>
            </div>
            {pdfOut && (
              <div className="space-y-3 pt-2">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="p-3 rounded-lg bg-slate-50 border"><div className="text-[11px] text-slate-500">Detected Course</div><div className="font-bold text-navy-900">{pdfOut.detected_course}</div></div>
                  <div className="p-3 rounded-lg bg-slate-50 border"><div className="text-[11px] text-slate-500">Pages</div><div className="font-bold text-navy-900">{pdfOut.page_count}</div></div>
                  <div className="p-3 rounded-lg bg-slate-50 border"><div className="text-[11px] text-slate-500">RAG Chunks</div><div className="font-bold text-emerald-700">{pdfOut.chunk_count}</div></div>
                  <div className="p-3 rounded-lg bg-slate-50 border"><div className="text-[11px] text-slate-500">Characters</div><div className="font-bold text-navy-900">{pdfOut.character_count}</div></div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pdfOut.keywords.map((k: string) => (
                    <span key={k} className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-semibold">#{k}</span>
                  ))}
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border text-xs text-slate-700">
                  <strong>Summary Preview:</strong> {pdfOut.summary}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: CGPA & ALUMNI GRADUATION PLANNER */}
        {tab === "cgpa" && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900">What-If Credit-Weighted CGPA &amp; Alumni Credit Planner</h2>
            <p className="text-xs text-slate-500">
              Current Profile: <strong>{sp ? `${sp.total_earned_credit.toFixed(2)} / ${sp.required_credits.toFixed(2)} Cr., Avg CGPA ${sp.average_cgpa.toFixed(2)}` : "Sample 19.75 / 160.00 Cr., CGPA 3.91"}</strong>
            </p>
            <div className="space-y-2">
              {planned.map((p, idx) => (
                <div key={idx} className="grid grid-cols-3 gap-2 text-xs">
                  <input value={p.code} onChange={(e) => { const n = [...planned]; n[idx].code = e.target.value; setPlanned(n); }} className="border rounded px-2.5 py-1.5" />
                  <input type="number" step="0.25" value={p.credit} onChange={(e) => { const n = [...planned]; n[idx].credit = Number(e.target.value); setPlanned(n); }} className="border rounded px-2.5 py-1.5" placeholder="Credit" />
                  <input type="number" step="0.25" min={0} max={4} value={p.expected_gp} onChange={(e) => { const n = [...planned]; n[idx].expected_gp = Number(e.target.value); setPlanned(n); }} className="border rounded px-2.5 py-1.5" placeholder="Expected GP" />
                </div>
              ))}
            </div>
            <button
              disabled={loading}
              onClick={async () => {
                setLoading(true); setErr("");
                try {
                  const res = await aiPlanCGPA({
                    current_earned_credits: sp?.total_earned_credit ?? 19.75,
                    current_cgpa: sp?.average_cgpa ?? 3.91,
                    required_graduation_credits: sp?.required_credits ?? 160.0,
                    planned_courses: planned,
                  });
                  setCgpaOut(res);
                } catch (e: unknown) { setErr(e instanceof Error ? e.message : "Planner error"); }
                finally { setLoading(false); }
              }}
              className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold"
            >
              Simulate Projected CGPA
            </button>
            {cgpaOut && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-950 space-y-1">
                <div><strong>Projected Credit-Weighted CGPA:</strong> {cgpaOut.projected_cgpa.toFixed(2)}</div>
                <div><strong>Projected Earned Credits:</strong> {cgpaOut.projected_earned_credits} (Remaining for Alumni: {cgpaOut.remaining_credits_for_alumni})</div>
                <div className="text-xs text-emerald-800">{cgpaOut.advice}</div>
              </div>
            )}
          </section>
        )}

        {/* TAB 5: EXACT-COPY & SIMILARITY DETECTOR */}
        {tab === "similarity" && isStaff && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900">Smart Classroom Exact-Copy &amp; Similarity Detector</h2>
            <p className="text-xs text-slate-500">Uses SHA-256 exact-copy hashing + 3-gram Jaccard similarity to flag copied student submissions.</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div><label className="font-bold">CE24029 Submission</label><textarea rows={3} value={sub1} onChange={(e) => setSub1(e.target.value)} className="w-full border rounded p-2 mt-1" /></div>
              <div><label className="font-bold">CE24030 Submission</label><textarea rows={3} value={sub2} onChange={(e) => setSub2(e.target.value)} className="w-full border rounded p-2 mt-1" /></div>
              <div><label className="font-bold">CE24028 Submission</label><textarea rows={3} value={sub3} onChange={(e) => setSub3(e.target.value)} className="w-full border rounded p-2 mt-1" /></div>
            </div>
            <button
              disabled={loading}
              onClick={async () => {
                setLoading(true); setErr("");
                try {
                  setSimOut(await aiCheckSimilarity({
                    course_code: simCourse,
                    assignment_title: "Assignment Check",
                    submissions: [
                      { student_id: "CE24029", content: sub1 },
                      { student_id: "CE24030", content: sub2 },
                      { student_id: "CE24028", content: sub3 },
                    ],
                  }));
                } catch (e: unknown) { setErr(e instanceof Error ? e.message : "Error"); }
                finally { setLoading(false); }
              }}
              className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold"
            >
              Run Exact-Copy Check
            </button>
            {simOut && (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2 text-xs">
                <div className="font-bold text-amber-950">{simOut.summary}</div>
                {simOut.flagged_pairs.map((p: any, i: number) => (
                  <div key={i} className="p-2 rounded bg-white border border-red-200 text-red-800 font-semibold">
                    ⚠️ {p.student_a} &harr; {p.student_b}: {Math.round(p.similarity * 100)}% match ({p.match_type})
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TAB 6: EXAM CONTROLLER RESULT PDF EXTRACTOR */}
        {tab === "results" && isExamOrAdmin && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="font-bold text-navy-900">Exam Controller AI Result PDF Extraction Agent</h2>
            <p className="text-xs text-slate-500">
              Upload an MBSTU Semester Result PDF (from the external result system) to extract Student IDs, GPAs, grades, and backlog flags for Exam Controller review before private publishing.
            </p>
            <div className="flex flex-wrap gap-3 items-center">
              <input type="file" accept=".pdf,.txt,.csv" onChange={(e) => setResFile(e.target.files?.[0] || null)} className="text-xs border rounded-lg p-2 bg-white" />
              <select value={resSem} onChange={(e) => setResSem(e.target.value)} className="text-xs border rounded-lg px-2.5 py-2 bg-white">
                <option value="1Y1S">1Y1S</option>
                <option value="1Y2S">1Y2S</option>
                <option value="2Y1S">2Y1S</option>
                <option value="2Y2S">2Y2S</option>
                <option value="3Y1S">3Y1S</option>
                <option value="3Y2S">3Y2S</option>
              </select>
              <input
                value={resPrefix}
                onChange={(e) => setResPrefix(e.target.value)}
                placeholder="Batch Prefix (e.g. CE24)"
                className="text-xs border rounded-lg px-2.5 py-2 w-32"
              />
              <button
                disabled={loading || !resFile}
                onClick={async () => {
                  if (!resFile) return;
                  setLoading(true); setErr(""); setResPubMsg("");
                  try { setResOut(await aiExtractResultPdf(resFile)); }
                  catch (e: unknown) { setErr(e instanceof Error ? e.message : "Extraction failed"); }
                  finally { setLoading(false); }
                }}
                className="px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold disabled:opacity-50"
              >
                {loading ? "Extracting..." : "1. Preview AI Extraction"}
              </button>
              <button
                disabled={loading || !resFile}
                onClick={async () => {
                  if (!resFile) return;
                  setLoading(true); setErr(""); setResPubMsg("");
                  try {
                    const pub = await publishOfficialResultPdf(resFile, resSem, resPrefix);
                    setResPubMsg(pub.message);
                  } catch (e: unknown) { setErr(e instanceof Error ? e.message : "Publish failed"); }
                  finally { setLoading(false); }
                }}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold disabled:opacity-50"
              >
                2. Publish to All Matching Profiles (Regular + Backlog)
              </button>
            </div>
            {resPubMsg && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                {resPubMsg}
              </div>
            )}
            {resOut && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border"><div className="text-slate-500">Extracted Students</div><div className="font-bold text-lg text-navy-900">{resOut.total_students_extracted}</div></div>
                  <div className="p-3 rounded-lg bg-emerald-50 border"><div className="text-emerald-700">Passed</div><div className="font-bold text-lg text-emerald-800">{resOut.passed_count}</div></div>
                  <div className="p-3 rounded-lg bg-red-50 border"><div className="text-red-700">Backlog / Fail</div><div className="font-bold text-lg text-red-800">{resOut.backlog_or_fail_count}</div></div>
                  <div className="p-3 rounded-lg bg-blue-50 border"><div className="text-blue-700">Courses Detected</div><div className="font-bold text-lg text-blue-900">{resOut.detected_courses.length}</div></div>
                </div>
                {resOut.records.length > 0 && (
                  <div className="overflow-x-auto border rounded-lg max-h-72">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-navy-900 text-white">
                          <th className="p-2 text-left">Student ID</th>
                          <th className="p-2 text-center">Detected GPA</th>
                          <th className="p-2 text-center">Status</th>
                          <th className="p-2 text-left">Extracted Row</th>
                        </tr>
                      </thead>
                      <tbody>
                        {resOut.records.map((r: any) => (
                          <tr key={r.student_id} className="border-b">
                            <td className="p-2 font-bold">{r.student_id}</td>
                            <td className="p-2 text-center">{r.detected_gpa ?? "—"}</td>
                            <td className="p-2 text-center font-semibold">{r.status}</td>
                            <td className="p-2 text-slate-500 truncate max-w-xs">{r.raw_excerpt}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
