"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import {
  actOnAdmitCard,
  actOnAlumni,
  AdmitCardSuggestionsResponse,
  CampusUser,
  CTOverviewItem,
  formatCTTimestamp,
  getAdmitCardSuggestions,
  getCTMarksOverview,
  getMe,
  getSessions,
  normalizeBloodGroup,
  SemesterResult,
  SessionItem,
  submitAdmitCardInfo,
  updateStudentIDCard,
} from "@/lib/api";

export default function StudentProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [selectedSem, setSelectedSem] = useState<SemesterResult | null>(null);
  const [docMode, setDocMode] = useState<"none" | "marksheet" | "admit" | "idcard">("none");
  const [statusMsg, setStatusMsg] = useState("");
  const [showCorrectForm, setShowCorrectForm] = useState(false);
  const [showAdmitForm, setShowAdmitForm] = useState(false);
  const [admitForm, setAdmitForm] = useState({
    current_semester: "3Y1S",
    session_name: "2023-24",
    father_name: "",
    regular_courses: "",
    backlog_courses: "",
    special_courses: "",
  });
  const [sessionsList, setSessionsList] = useState<SessionItem[]>([]);
  const [admitSuggestions, setAdmitSuggestions] = useState<AdmitCardSuggestionsResponse | null>(null);
  const [showBacklogSug, setShowBacklogSug] = useState(false);
  const [showSpecialSug, setShowSpecialSug] = useState(false);
  const [corrForm, setCorrForm] = useState({ full_name: "", father_name: "", nid_or_birth_id: "", blood_group: "", note: "" });
  const [uploadedPhoto, setUploadedPhoto] = useState("");
  const [publishedCTs, setPublishedCTs] = useState<CTOverviewItem[]>([]);
  const [ctSemester, setCtSemester] = useState<string>("3Y1S");

  function loadSuggestions(studentId: string, sem?: string, sess?: string) {
    getAdmitCardSuggestions(studentId, sem, sess)
      .then((sug) => {
        setAdmitSuggestions(sug);
        setAdmitForm((prev) => ({
          ...prev,
          current_semester: sug.semester,
          session_name: sug.session,
          regular_courses: sug.regular_courses_csv || prev.regular_courses,
        }));
      })
      .catch(() => {});
  }

  function toggleCourseInCsv(field: "backlog_courses" | "special_courses", code: string) {
    setAdmitForm((prev) => {
      const list = prev[field].split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
      const next = list.includes(code.toUpperCase())
        ? list.filter((c) => c !== code.toUpperCase())
        : [...list, code.toUpperCase()];
      return { ...prev, [field]: next.join(", ") };
    });
  }

  function reload() {
    getMe()
      .then((u) => {
        setUser(u);
        setUploadedPhoto(u.photo_data || "");
        setCorrForm({
          full_name: u.full_name,
          father_name: u.father_name || "",
          nid_or_birth_id: u.nid_or_birth_id || "",
          blood_group: normalizeBloodGroup(u.blood_group || ""),
          note: "",
        });
        const spData = u.student_profile_data;
        setAdmitForm((prev) => ({
          ...prev,
          session_name: spData?.session_name || prev.session_name,
          father_name: u.father_name || "",
          regular_courses: spData?.regular_courses || prev.regular_courses,
          backlog_courses: spData?.backlog_courses || "",
          special_courses: spData?.special_courses || "",
        }));
        if (spData?.student_id) {
          loadSuggestions(spData.student_id, undefined, spData.session_name);
        }
      })
      .catch(() => router.push("/login"));
    getCTMarksOverview()
      .then((res) => setPublishedCTs(res.items || []))
      .catch(() => setPublishedCTs([]));
    getSessions().then(setSessionsList).catch(() => {});
  }

  useEffect(() => {
    reload();
  }, []);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (docMode !== "none") setDocMode("none");
        else if (selectedSem) setSelectedSem(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [docMode, selectedSem]);

  if (!user) return <div className="p-8 text-slate-600">Loading Profile...</div>;
  const sp = user.student_profile_data;
  if (!sp) return <div className="p-8">This page is for Student / Alumni profiles.</div>;

  async function handleUcamConfirm() {
    if (!sp) return;
    await actOnAdmitCard(sp.student_id, "mark_ucam_registered");
    setStatusMsg("Marked as UCAM Registered. Awaiting Chairman Office / Departmental Register approval.");
    reload();
  }

  async function handleAlumniRequest() {
    if (!sp) return;
    await actOnAlumni(sp.student_id, "request");
    setStatusMsg("Alumni verification requested! Department Chairman will verify your completed credits.");
    reload();
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />

      <main className="max-w-5xl mx-auto p-6 space-y-6 print:hidden">
        {statusMsg && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {statusMsg}
          </div>
        )}

        {/* 1. Academic Summary Card */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap justify-between items-start gap-4">
            <div className="space-y-1 text-sm text-slate-800">
              <div><strong>Student Name :</strong> {user.full_name}</div>
              <div><strong>Student ID :</strong> {sp.student_id} &nbsp;|&nbsp; <strong>Batch :</strong> {sp.batch_label || "21st Batch"} &nbsp;|&nbsp; <strong>Session :</strong> {sp.session_name}</div>
              <div><strong>Program :</strong> {sp.program_name}</div>
              <div><strong>Residential Hall :</strong> {sp.hall_name} ({sp.is_residential ? "Residential" : "Non-Residential"})</div>
              <div className="pt-3 space-y-1">
                <div><strong>Total Attempted Credit :</strong> {sp.total_attempted_credit.toFixed(2)}</div>
                <div><strong>Total Earned Credit :</strong> {sp.total_earned_credit.toFixed(2)} / {sp.required_credits.toFixed(2)} required</div>
                <div><strong>Latest CGPA :</strong> {(sp.latest_cgpa ?? sp.latest_gpa).toFixed(2)}</div>
                <div><strong>Average CGPA :</strong> {(sp.average_cgpa ?? sp.cgpa).toFixed(2)}</div>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => setDocMode("idcard")}
                className="px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-sm font-semibold"
              >
                Download Temporary Student ID Card
              </button>
              {!sp.is_alumni && (
                <button
                  onClick={handleAlumniRequest}
                  disabled={!sp.is_eligible_for_alumni || sp.alumni_requested}
                  title={!sp.is_eligible_for_alumni ? `Complete ${sp.required_credits.toFixed(2)} credits to apply for Alumni` : ""}
                  className="px-4 py-2 rounded-lg border border-navy-800 text-navy-900 text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {!sp.is_eligible_for_alumni
                    ? `Alumni Locked (${sp.total_earned_credit.toFixed(2)} / ${sp.required_credits.toFixed(2)} Cr.)`
                    : sp.alumni_requested
                    ? "Alumni Request Pending Chairman"
                    : sp.alumni_rejected
                    ? "Reapply for Alumni Status"
                    : "Apply for Alumni Status"}
                </button>
              )}
              {sp.alumni_rejected && sp.alumni_rejection_comment && (
                <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 max-w-xs space-y-1.5">
                  <div><strong>Alumni Rejected:</strong> {sp.alumni_rejection_comment}</div>
                  <button
                    onClick={async () => {
                      await actOnAlumni(sp.student_id, "dismiss_rejection");
                      reload();
                    }}
                    className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold text-[10px]"
                  >
                    Confirm &amp; Dismiss
                  </button>
                </div>
              )}
              {sp.is_alumni && (
                <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold text-center">
                  Verified MBSTU Alumni
                </span>
              )}
            </div>
          </div>
        </section>

        {/* 2. Current Semester Admit Card (Locked until UCAM + Chairman/Register Approval) */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Current Semester Admit Card</h2>
              <p className="text-xs text-slate-600 mt-1">
                Step 1: Register on{" "}
                <a
                  href="http://ucam.mbstu.ac.bd/Security/Login.aspx"
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 underline font-medium"
                >
                  MBSTU UCAM Portal
                </a>
                . Step 2: Wait for <strong>Chairman Office or Departmental Register</strong> approval to unlock.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAdmitForm(!showAdmitForm)}
                className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
              >
                {showAdmitForm
                  ? "Close Info Form"
                  : sp.admit_card_rejected
                  ? "Reapply — Update Admit Card Info & Photo"
                  : "Upload Admit Card Info & Photo"}
              </button>
              {sp.admit_card_approved ? (
                <button
                  onClick={() => setDocMode("admit")}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                >
                  Download / Print Admit Card
                </button>
              ) : (
                <button
                  disabled
                  className="px-4 py-2 rounded-lg bg-slate-200 text-slate-500 text-sm font-semibold cursor-not-allowed"
                >
                  {sp.admit_card_rejected ? "Admit Card Rejected" : "Admit Card Locked"}
                </button>
              )}
            </div>
          </div>
          {sp.admit_card_rejected && sp.admit_card_rejection_comment && (
            <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 flex flex-wrap items-center justify-between gap-2">
              <div>
                <strong>Admit Card Application Rejected:</strong> {sp.admit_card_rejection_comment} — Please update your details/photo and click{" "}
                <strong>Reapply</strong> above.
              </div>
              <button
                onClick={async () => {
                  await actOnAdmitCard(sp.student_id, "dismiss_rejection");
                  reload();
                }}
                className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-[11px] whitespace-nowrap"
              >
                Confirm &amp; Dismiss
              </button>
            </div>
          )}
          {showAdmitForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await submitAdmitCardInfo(sp.student_id, {
                  ...admitForm,
                  photo_data: uploadedPhoto,
                });
                setStatusMsg(res.message);
                setShowAdmitForm(false);
                reload();
              }}
              className="mt-4 pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
            >
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Current Semester (Auto-Fills Regular Courses)</label>
                <select
                  value={admitForm.current_semester}
                  onChange={(e) => {
                    const sem = e.target.value;
                    setAdmitForm((prev) => ({ ...prev, current_semester: sem }));
                    loadSuggestions(sp.student_id, sem, admitForm.session_name);
                  }}
                  className="w-full border rounded px-2.5 py-1.5 bg-white font-semibold text-navy-900"
                >
                  <option value="1Y1S">1st Year 1st Semester (1Y1S)</option>
                  <option value="1Y2S">1st Year 2nd Semester (1Y2S)</option>
                  <option value="2Y1S">2nd Year 1st Semester (2Y1S)</option>
                  <option value="2Y2S">2nd Year 2nd Semester (2Y2S)</option>
                  <option value="3Y1S">3rd Year 1st Semester (3Y1S)</option>
                  <option value="3Y2S">3rd Year 2nd Semester (3Y2S)</option>
                  <option value="4Y1S">4th Year 1st Semester (4Y1S)</option>
                  <option value="4Y2S">4th Year 2nd Semester (4Y2S)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Academic Session</label>
                <select
                  value={admitForm.session_name}
                  onChange={(e) => {
                    const sess = e.target.value;
                    setAdmitForm((prev) => ({ ...prev, session_name: sess }));
                    loadSuggestions(sp.student_id, admitForm.current_semester, sess);
                  }}
                  className="w-full border rounded px-2.5 py-1.5 bg-white font-semibold text-navy-900"
                >
                  {sessionsList.length > 0 ? (
                    sessionsList.map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))
                  ) : (
                    <option value={admitForm.session_name}>{admitForm.session_name}</option>
                  )}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Father&apos;s Name</label>
                <input value={admitForm.father_name} onChange={(e) => setAdmitForm({ ...admitForm, father_name: e.target.value })} className="w-full border rounded px-2.5 py-1.5" required />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Passport Photo (shown on Admit Card)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setUploadedPhoto(String(reader.result || ""));
                    reader.readAsDataURL(file);
                  }}
                  className="w-full border rounded px-2 py-1 bg-white"
                />
              </div>

              {admitSuggestions && (
                <div className="md:col-span-2 p-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-navy-900">
                  <strong>Active Running Batches ({admitSuggestions.term_type}):</strong>{" "}
                  {admitSuggestions.running_batches.map((rb) => `${rb.semester_code} (${rb.batch_label} · ${rb.session})`).join(" | ")}
                </div>
              )}

              <div className="md:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">
                  Regular Course Codes <span className="text-emerald-700 font-normal">(Auto-filled from {admitForm.current_semester} MBSTU CSE Syllabus)</span>
                </label>
                <input
                  value={admitForm.regular_courses}
                  onChange={(e) => setAdmitForm({ ...admitForm, regular_courses: e.target.value })}
                  className="w-full border rounded px-2.5 py-1.5 bg-slate-50 font-mono"
                />
              </div>

              <div className="relative">
                <label className="font-semibold text-slate-700 block mb-1">
                  Backlog Course Codes <span className="text-slate-500 font-normal">(Click to view eligible Backlog F courses)</span>
                </label>
                <input
                  value={admitForm.backlog_courses}
                  onFocus={() => setShowBacklogSug(true)}
                  onChange={(e) => setAdmitForm({ ...admitForm, backlog_courses: e.target.value })}
                  placeholder="Click to see suggested Backlog courses..."
                  className="w-full border rounded px-2.5 py-1.5"
                />
                {showBacklogSug && admitSuggestions && (
                  <div className="mt-1.5 p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
                    <div className="flex justify-between items-center text-[11px] font-bold text-amber-900">
                      <span>Suggested Backlog Courses (Running Batch Exists)</span>
                      <button type="button" onClick={() => setShowBacklogSug(false)} className="text-slate-500 hover:text-black">Hide</button>
                    </div>
                    {admitSuggestions.suggested_backlog_courses.length === 0 ? (
                      <div className="text-[11px] text-slate-600">
                        No uncleared F courses with a running batch this term.
                        {admitSuggestions.cleared_backlog_courses.length > 0 && (
                          <span className="text-emerald-700 font-semibold">
                            {" "}Previously cleared: {admitSuggestions.cleared_backlog_courses.map((c) => c.code).join(", ")}.
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {admitSuggestions.suggested_backlog_courses.map((c) => {
                          const selected = admitForm.backlog_courses.toUpperCase().includes(c.code);
                          return (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => toggleCourseInCsv("backlog_courses", c.code)}
                              title={c.reason}
                              className={`px-2 py-1 rounded text-[11px] font-semibold border transition ${
                                selected ? "bg-amber-600 text-white border-amber-700" : "bg-white text-amber-900 border-amber-300 hover:bg-amber-100"
                              }`}
                            >
                              {selected ? "✓ " : "+ "}{c.code} ({c.semester_code}) &mdash; {c.title}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="relative">
                <label className="font-semibold text-slate-700 block mb-1">
                  Special Course Codes <span className="text-slate-500 font-normal">(Click to view non-running semester F courses)</span>
                </label>
                <input
                  value={admitForm.special_courses}
                  onFocus={() => setShowSpecialSug(true)}
                  onChange={(e) => setAdmitForm({ ...admitForm, special_courses: e.target.value })}
                  placeholder="Click to see suggested Special courses..."
                  className="w-full border rounded px-2.5 py-1.5"
                />
                {showSpecialSug && admitSuggestions && (
                  <div className="mt-1.5 p-2.5 rounded-lg bg-purple-50 border border-purple-200 space-y-1.5">
                    <div className="flex justify-between items-center text-[11px] font-bold text-purple-900">
                      <span>Suggested Special Courses (No Running Batch This Term)</span>
                      <button type="button" onClick={() => setShowSpecialSug(false)} className="text-slate-500 hover:text-black">Hide</button>
                    </div>
                    {admitSuggestions.suggested_special_courses.length === 0 ? (
                      <div className="text-[11px] text-slate-600">
                        No uncleared F courses requiring Special Course registration this term.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {admitSuggestions.suggested_special_courses.map((c) => {
                          const selected = admitForm.special_courses.toUpperCase().includes(c.code);
                          return (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => toggleCourseInCsv("special_courses", c.code)}
                              title={c.reason}
                              className={`px-2 py-1 rounded text-[11px] font-semibold border transition ${
                                selected ? "bg-purple-700 text-white border-purple-800" : "bg-white text-purple-900 border-purple-300 hover:bg-purple-100"
                              }`}
                            >
                              {selected ? "✓ " : "+ "}{c.code} ({c.semester_code}) &mdash; {c.title}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold">
                  Save Admit Card Info &amp; Photo (Confirm UCAM Registration)
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 3. Clickable Semester Results Table (Navy Header + Striped Rows — Regular / Backlog / Special) */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
            <div>
              <h2 className="text-lg font-bold text-navy-900">Semester Results Summary</h2>
              <p className="text-xs text-slate-500">
                Click any semester row to view courses, course teachers, grades, and generate your official MBSTU E-Marksheet.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-slate-300">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#0B1650] text-white">
                  <th className="py-3 px-4 text-left font-bold border-r border-white/20">Semester</th>
                  <th className="py-3 px-4 text-center font-bold border-r border-white/20">Credit</th>
                  <th className="py-3 px-4 text-center font-bold border-r border-white/20">GPA</th>
                  <th className="py-3 px-4 text-center font-bold border-r border-white/20">CGPA</th>
                  <th className="py-3 px-4 text-center font-bold">Exam Status</th>
                </tr>
              </thead>
              <tbody>
                {sp.semester_results.map((sem, idx) => {
                  const examStatus = sem.is_backlog
                    ? "Backlog"
                    : sem.exam_title.toLowerCase().includes("special")
                    ? "Special"
                    : "Regular";
                  const semDisplay = sem.semester_code.startsWith("1Y1S")
                    ? "1st Year 1st Semester"
                    : sem.semester_code.startsWith("1Y2S")
                    ? "1st Year 2nd Semester"
                    : sem.semester_code.startsWith("2Y1S")
                    ? "2nd Year 1st Semester"
                    : sem.semester_code.startsWith("2Y2S")
                    ? "2nd Year 2nd Semester"
                    : sem.semester_code;
                  return (
                    <tr
                      key={sem.id}
                      onClick={() => setSelectedSem(sem)}
                      className={`cursor-pointer transition hover:brightness-95 ${
                        idx % 2 === 1 ? "bg-[#C6DCEF]" : "bg-white"
                      }`}
                    >
                      <td className="py-3 px-4 font-bold text-[#0B1650] underline decoration-blue-400 underline-offset-2 border-r border-slate-200">
                        {semDisplay}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900 border-r border-slate-200">
                        {Number(sem.credits_taken).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900 border-r border-slate-200">
                        {Number(sem.gpa).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center font-bold text-slate-900 border-r border-slate-200">
                        {Number(sem.cgpa).toFixed(2)}
                      </td>
                      <td className="py-3 px-4 text-center font-bold">
                        <span
                          className={
                            examStatus === "Backlog"
                              ? "text-amber-800"
                              : examStatus === "Special"
                              ? "text-purple-800"
                              : "text-slate-900"
                          }
                        >
                          {examStatus}
                        </span>
                        {(examStatus === "Backlog" || examStatus === "Special") && sem.exam_session_name && (
                          <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                            With Session {sem.exam_session_name}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Semester Detail Popup Modal */}
      {selectedSem && docMode === "none" && (
        <div
          onClick={() => setSelectedSem(null)}
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 print:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl"
          >
            <div className="flex justify-between items-start gap-4">
              <div>
                <h3 className="text-lg font-bold text-navy-900">{selectedSem.exam_title}</h3>
                <p className="text-xs text-slate-500">
                  Sl. No: {selectedSem.serial_no} &bull; Held In: {selectedSem.held_in} &bull; GPA: {selectedSem.gpa} &bull; CGPA: {selectedSem.cgpa}
                </p>
              </div>
              <button onClick={() => setSelectedSem(null)} className="text-sm text-slate-500 hover:text-black">
                Close
              </button>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-navy-900 text-white">
                    <th className="p-2 text-left">Course</th>
                    <th className="p-2 text-left">Course Teacher</th>
                    <th className="p-2 text-center">Credit</th>
                    <th className="p-2 text-center">Grade</th>
                    <th className="p-2 text-center">Grade Point</th>
                    <th className="p-2 text-center">Course Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSem.course_grades.map((cg, idx) => (
                    <tr key={cg.id} className={idx % 2 === 1 ? "bg-sky-100/70" : "bg-white"}>
                      <td className="p-2 border-b"><strong>{cg.course_code}</strong> — {cg.course_title}</td>
                      <td className="p-2 border-b text-xs text-slate-700"><div>{cg.teacher_name}</div>{cg.teacher_department && (<span className={`inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded font-semibold ${cg.is_non_departmental ? "bg-amber-100 text-amber-800" : "bg-blue-50 text-blue-700"}`}>{cg.teacher_department}</span>)}</td>
                      <td className="p-2 border-b text-center">{cg.credit}</td>
                      <td className="p-2 border-b text-center font-bold">{cg.letter_grade}</td>
                      <td className="p-2 border-b text-center">{cg.grade_point}</td>
                      <td className="p-2 border-b text-center font-semibold">
                        <span className={cg.letter_grade === "F" ? "text-red-600" : "text-emerald-700"}>
                          {cg.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setDocMode("marksheet")}
                className="px-4 py-2 rounded-lg bg-navy-800 text-white text-sm font-semibold"
              >
                Generate Official MBSTU E-Marksheet (Print / PDF)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Official MBSTU E-Marksheet (Regular, Backlog & Special — Exact Official MBSTU Grade Sheet Layout) */}
      {docMode === "marksheet" && selectedSem && (() => {
        const isSpecialOrBacklog =
          selectedSem.is_backlog || selectedSem.exam_title.toLowerCase().includes("special");
        return (
        <div onClick={() => setDocMode("none")} className="fixed inset-0 bg-white z-50 overflow-y-auto p-6">
          <style>{`
            @media print {
              @page { size: A4 landscape; margin: 10mm; }
            }
          `}</style>
          <div onClick={(e) => e.stopPropagation()} className="max-w-5xl mx-auto border border-slate-400 p-8 bg-white text-slate-900 relative">
            <div className="flex justify-between mb-4 print:hidden">
              <button onClick={() => setDocMode("none")} className="px-3 py-1.5 rounded border text-sm">Back</button>
              <button onClick={() => window.print()} className="px-4 py-1.5 rounded bg-navy-800 text-white text-sm font-semibold">Print / Save as PDF</button>
            </div>

            <div className="flex justify-between items-start gap-4 text-xs">
              {/* Left: Sl. No. & Official Note Legend */}
              <div className="w-48 shrink-0">
                <div className="font-bold text-[11px]">Sl. No. {selectedSem.serial_no}</div>
                <div className="mt-2 text-[9.5px] text-slate-700 leading-relaxed">
                  <div className="font-semibold mb-0.5">Note:</div>
                  <div>LG = Letter Grade</div>
                  <div>GP = Grade Points</div>
                  <div>CO = Credit (s) Offered</div>
                  <div>CT = Credit (s) Taken</div>
                  <div>CE = Credit (s) Earned</div>
                  <div>TPS = Total Points Secured</div>
                  <div>GPA (Grade Points Average) = TPS/CE</div>
                  <div>CGPA = Cumulative Grade Points Average</div>
                </div>
              </div>

              {/* Center: Crest + University Header + Candidate Details */}
              <div className="text-center flex-1 px-2">
                <img src="/mbstu-logo.png" alt="MBSTU Logo" className="w-12 h-12 mx-auto mb-1 object-contain" />
                <div className="text-[15px] font-bold tracking-tight">
                  Mawlana Bhashani Science and Technology University, Tangail, Bangladesh
                </div>
                <div className="font-bold text-[13px] mt-1">Grade Sheet for</div>
                <div className="font-semibold text-[12px] mt-0.5">{selectedSem.exam_title}</div>
                <div className="text-[11px] mt-0.5">Held in: {selectedSem.held_in}</div>
                <div className="mt-1.5 text-[11.5px]">
                  <span className="font-semibold">Department:</span> {user.department_name || "Computer Science and Engineering"} ({user.department_code || "CSE"})
                </div>
                <div className="text-[11.5px]"><span className="font-semibold">Faculty:</span> Engineering</div>
                <div className="mt-1 text-[11.5px]">
                  <span className="font-semibold">Name of the Candidate:</span> {user.full_name}
                </div>
                <div className="text-[11.5px] font-semibold mt-0.5">
                  Student ID: {sp.student_id} &nbsp;&nbsp;&nbsp; Session: {sp.session_name}
                </div>
                {isSpecialOrBacklog && selectedSem.exam_session_name && (
                  <div className="text-[11px] font-semibold text-navy-900 mt-0.5">
                    Exam Taken With Session: {selectedSem.exam_session_name}
                  </div>
                )}
              </div>

              {/* Right: Official MBSTU Grading Scale Table */}
              <div className="w-52 shrink-0">
                <div className="text-[9px] text-center text-slate-700 mb-1 leading-tight">
                  Letter grades and corresponding grade points shall be determined as follows:
                </div>
                <table className="w-full text-[9px] border border-slate-600 border-collapse">
                  <thead>
                    <tr className="bg-slate-50">
                      <th className="border border-slate-600 px-1 py-0.5 text-left">Numerical Grade</th>
                      <th className="border border-slate-600 px-1 py-0.5 text-center">Grade Point</th>
                      <th className="border border-slate-600 px-1 py-0.5 text-center">Letter Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ["80% and above", "4.00", "A+"],
                      ["75% to less than 80%", "3.75", "A"],
                      ["70% to less than 75%", "3.50", "A-"],
                      ["65% to less than 70%", "3.25", "B+"],
                      ["60% to less than 65%", "3.00", "B"],
                      ["55% to less than 60%", "2.75", "B-"],
                      ["50% to less than 55%", "2.50", "C+"],
                      ["45% to less than 50%", "2.25", "C"],
                      ["40% to less than 45%", "2.00", "D"],
                      ["Less than 40%", "0.00", "F"],
                      ["Withdrawn", "-", "W"],
                    ].map(([m, g, l]) => (
                      <tr key={l}>
                        <td className="border border-slate-600 px-1 py-[1px]">{m}</td>
                        <td className="border border-slate-600 px-1 py-[1px] text-center">{g}</td>
                        <td className="border border-slate-600 px-1 py-[1px] text-center">{l}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Course Grade Table */}
            <table className="w-full mt-5 text-xs border-collapse border border-slate-800">
              <thead>
                <tr className="bg-slate-50">
                  <th className="border border-slate-800 p-1.5 w-28">Course Code</th>
                  <th className="border border-slate-800 p-1.5 text-left">Course Title</th>
                  <th className="border border-slate-800 p-1.5 w-28">Credit Hour(s)</th>
                  <th className="border border-slate-800 p-1.5 w-16">LG</th>
                  <th className="border border-slate-800 p-1.5 w-16">GP</th>
                  <th className="border border-slate-800 p-1.5 w-20">GPA</th>
                </tr>
              </thead>
              <tbody>
                {selectedSem.course_grades.map((cg, idx) => (
                  <tr key={cg.id}>
                    <td className="border border-slate-800 p-1.5 text-center font-medium">{cg.course_code}</td>
                    <td className="border border-slate-800 p-1.5">{cg.course_title}</td>
                    <td className="border border-slate-800 p-1.5 text-center">{Number(cg.credit).toFixed(2)}</td>
                    <td className="border border-slate-800 p-1.5 text-center font-semibold">{cg.letter_grade}</td>
                    <td className="border border-slate-800 p-1.5 text-center">{Number(cg.grade_point).toFixed(2)}</td>
                    {idx === 0 && (
                      <td rowSpan={selectedSem.course_grades.length} className="border border-slate-800 p-2 text-center font-bold text-sm">
                        {Number(selectedSem.gpa).toFixed(2)}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Official MBSTU Footer */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-4 gap-6 text-xs items-end">
              <div className="space-y-3">
                <div><strong>Date of Publication:</strong> {selectedSem.publication_date}</div>
                <div><strong>Date of Issue:</strong> {new Date().toLocaleDateString("en-GB").replaceAll("/", ".")}</div>
              </div>
              <div className="space-y-4">
                <div><strong>Prepared By:</strong> ................................</div>
                <div><strong>Compared By:</strong> ................................</div>
              </div>
              <div className="space-y-1">
                <div><strong>Credits (s) Taken :</strong> {Number(selectedSem.credits_taken).toFixed(2)}</div>
                <div><strong>Credits (s) Earned :</strong> {Number(selectedSem.credits_earned).toFixed(2)}</div>
                <div><strong>CGPA:</strong> {Number(selectedSem.cgpa).toFixed(2)}</div>
                <div><strong>Remarks:</strong> {isSpecialOrBacklog && selectedSem.exam_session_name ? `Cleared with ${selectedSem.exam_session_name}` : "-"}</div>
              </div>
              <div className="text-center">
                <div className="border-t border-slate-800 pt-1.5 px-2 font-semibold">Deputy Controller of Examinations</div>
                <div className="font-semibold">MBSTU</div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Printable MBSTU Admit Card — Exact Official Layout */}
      {docMode === "admit" && (() => {
        const regList = (sp.regular_courses || "").split(",").map((s) => s.trim()).filter(Boolean);
        const blList = (sp.backlog_courses || "").split(",").map((s) => s.trim()).filter(Boolean);
        const spList = (sp.special_courses || "").split(",").map((s) => s.trim()).filter(Boolean);
        const slot = (arr: string[], i: number) => arr[i] || "........................";
        return (
          <div onClick={() => setDocMode("none")} className="fixed inset-0 bg-white z-50 overflow-y-auto p-6">
            <div onClick={(e) => e.stopPropagation()} className="max-w-3xl mx-auto border border-slate-400 p-8 bg-white text-slate-900">
              <div className="flex justify-between mb-4 print:hidden">
                <button onClick={() => setDocMode("none")} className="px-3 py-1.5 rounded border text-sm">Back</button>
                <button onClick={() => window.print()} className="px-4 py-1.5 rounded bg-emerald-700 text-white text-sm font-semibold">
                  Print / Save Official Admit Card (PDF)
                </button>
              </div>

              {/* Header + Student Photo */}
              <div className="flex items-start justify-between gap-4">
                <img src="/mbstu-logo.png" alt="MBSTU Logo" className="w-16 h-16 object-contain shrink-0" />
                <div className="text-center flex-1">
                  <div className="text-lg font-extrabold tracking-tight">
                    Mawlana Bhashani Science and Technology University
                  </div>
                  <div className="text-sm mt-1">Santosh, Tangail.</div>
                  <div className="text-lg font-bold mt-2">Admit Card</div>
                  <div className="text-sm font-semibold mt-2">{sp.current_exam_title}</div>
                  {sp.current_exam_held_in && (
                    <div className="text-xs font-medium text-slate-700 mt-0.5">Held in: {sp.current_exam_held_in}</div>
                  )}
                </div>
                <div className="w-28 h-32 border border-slate-400 bg-slate-50 flex items-center justify-center text-xs text-slate-400 overflow-hidden shrink-0">
                  {uploadedPhoto ? (
                    <img src={uploadedPhoto} alt={user.full_name} className="w-full h-full object-cover" />
                  ) : (
                    "Passport Photo"
                  )}
                </div>
              </div>

              {/* Candidate Details */}
              <div className="mt-4 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <div>Student ID : <strong>{sp.student_id}</strong></div>
                  <div className="pr-16">Session : <strong>{sp.session_name}</strong></div>
                </div>
                <div>Name of the Applicant : <strong>{user.full_name}</strong></div>
                <div>Name of the Department : Department of {user.department_name || "Computer Science and Engineering"}</div>
                <div>Father&apos;s Name : {user.father_name || "N/A"}</div>
                <div>Starting Date of Examination : {sp.current_exam_start_date}</div>
                <div>Name of the Hall : {sp.hall_name}</div>
              </div>

              {/* Regular Course Code (3 columns: 1-4, 5-8, 9-13) */}
              <div className="mt-5 text-xs">
                <div className="font-bold mb-2">Regular Course Code</div>
                <div className="grid grid-cols-3 gap-x-6 gap-y-1.5">
                  <div className="space-y-1.5">
                    {[0, 1, 2, 3].map((i) => <div key={i}>{i + 1}. {slot(regList, i)}</div>)}
                  </div>
                  <div className="space-y-1.5">
                    {[4, 5, 6, 7].map((i) => <div key={i}>{i + 1}. {slot(regList, i)}</div>)}
                  </div>
                  <div className="space-y-1.5">
                    {[8, 9, 10, 11, 12].map((i) => <div key={i}>{i + 1}. {slot(regList, i)}</div>)}
                  </div>
                </div>
              </div>

              {/* Backlog Course Code (3 columns: 1-2, 3-4, 5-6) */}
              <div className="mt-5 text-xs">
                <div className="font-bold mb-2">Backlog Course Code</div>
                <div className="grid grid-cols-3 gap-x-6 gap-y-1.5">
                  <div className="space-y-1.5">
                    {[0, 1].map((i) => <div key={i}>{i + 1}. {slot(blList, i)}</div>)}
                  </div>
                  <div className="space-y-1.5">
                    {[2, 3].map((i) => <div key={i}>{i + 1}. {slot(blList, i)}</div>)}
                  </div>
                  <div className="space-y-1.5">
                    {[4, 5].map((i) => <div key={i}>{i + 1}. {slot(blList, i)}</div>)}
                  </div>
                </div>
              </div>

              {/* Special Course Code (3 columns: 1-2, 3-4, 5-6) */}
              <div className="mt-5 text-xs">
                <div className="font-bold mb-2">Special Course Code</div>
                <div className="grid grid-cols-3 gap-x-6 gap-y-1.5">
                  <div className="space-y-1.5">
                    {[0, 1].map((i) => <div key={i}>{i + 1}. {slot(spList, i)}</div>)}
                  </div>
                  <div className="space-y-1.5">
                    {[2, 3].map((i) => <div key={i}>{i + 1}. {slot(spList, i)}</div>)}
                  </div>
                  <div className="space-y-1.5">
                    {[4, 5].map((i) => <div key={i}>{i + 1}. {slot(spList, i)}</div>)}
                  </div>
                </div>
              </div>

              {/* Controller of Examinations Signature */}
              <div className="mt-10 flex justify-end text-xs">
                <div className="text-center border-t border-slate-700 pt-1 px-6 font-bold">
                  Controller of Examinations
                </div>
              </div>

              {/* Official MBSTU Examination Hall Rules (a - i) */}
              <div className="mt-6 text-[10.5px] leading-relaxed">
                <div className="font-semibold">Rules :</div>
                <div>Punishment will be given for the following reasons :</div>
                <ol className="list-[lower-alpha] pl-8 space-y-0.5 mt-1">
                  <li>Communication with other Examinees in the Examination Hall.</li>
                  <li>Smoking in the Examination Hall.</li>
                  <li>If any unauthorized paper is found in possession of the Examinee.</li>
                  <li>If any Examinee tries to copy from unauthorized paper or answer script of other Examinee.</li>
                  <li>Any misbehavior with the staff engaged in the Examination Hall.</li>
                  <li>Create any obstacles or to make noise in the Examination Hall or outside the nearest area of the Examination Hall.</li>
                  <li>Examinee is found with any book or unauthorized paper in the toilet or on the way to the toilet.</li>
                  <li>The illegal activities of examinees in the eye of the Examination Invigilator or Chief Supervisor.</li>
                  <li>Mobile Phone is found in possession of the examinee.</li>
                </ol>
                <div className="mt-3 font-medium">
                  If the examinee commits any of the above activities; the authority may give necessary punishment accordingly;
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Printable MBSTU Temporary Student ID Card (Front + Back) */}
      {docMode === "idcard" && (
        <div onClick={() => setDocMode("none")} className="fixed inset-0 bg-slate-100 z-50 overflow-y-auto p-6">
          <div onClick={(e) => e.stopPropagation()} className="max-w-2xl mx-auto space-y-6">
            <div className="flex flex-wrap justify-between items-center gap-2 print:hidden">
              <button onClick={() => setDocMode("none")} className="px-3 py-1.5 rounded bg-white border text-sm">Back</button>
              <div className="flex flex-wrap gap-2 items-center">
                <label className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = async () => {
                        const dataUrl = String(reader.result || "");
                        setUploadedPhoto(dataUrl);
                        await updateStudentIDCard({ mode: "photo_only", photo_data: dataUrl });
                        setStatusMsg("Photo saved to your Temporary ID Card & Admit Card!");
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
                <button
                  onClick={() => setShowCorrectForm(!showCorrectForm)}
                  className="px-3 py-1.5 rounded bg-amber-600 text-white text-xs font-semibold"
                >
                  Info Incorrect? Request Register Correction
                </button>
                <button onClick={() => window.print()} className="px-4 py-1.5 rounded bg-navy-800 text-white text-xs font-semibold">
                  Print / Save PDF
                </button>
              </div>
            </div>
            {sp.id_card_approved && (
              <div className="p-2.5 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-semibold text-center print:hidden">
                ID Card Information Verified &amp; Approved by Departmental Register
              </div>
            )}
            {showCorrectForm && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const normalizedBlood = normalizeBloodGroup(corrForm.blood_group);
                  const res = await updateStudentIDCard({
                    mode: "correction_request",
                    ...corrForm,
                    blood_group: normalizedBlood,
                    photo_data: uploadedPhoto,
                  });
                  setCorrForm((prev) => ({ ...prev, blood_group: normalizedBlood }));
                  setStatusMsg(res.message);
                  setShowCorrectForm(false);
                }}
                className="bg-white rounded-xl border border-amber-300 p-4 space-y-2.5 text-xs print:hidden"
              >
                <div className="font-bold text-navy-900">Submit Corrected Information to Departmental Register</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input value={corrForm.full_name} onChange={(e) => setCorrForm({ ...corrForm, full_name: e.target.value })} placeholder="Correct Full Name" className="border rounded px-2.5 py-1.5" />
                  <input value={corrForm.father_name} onChange={(e) => setCorrForm({ ...corrForm, father_name: e.target.value })} placeholder="Correct Father's Name" className="border rounded px-2.5 py-1.5" />
                  <input value={corrForm.nid_or_birth_id} onChange={(e) => setCorrForm({ ...corrForm, nid_or_birth_id: e.target.value })} placeholder="Correct NID / Birth ID" className="border rounded px-2.5 py-1.5" />
                  <input
                    value={corrForm.blood_group}
                    onChange={(e) => setCorrForm({ ...corrForm, blood_group: e.target.value })}
                    onBlur={() => setCorrForm((prev) => ({ ...prev, blood_group: normalizeBloodGroup(prev.blood_group) }))}
                    placeholder="Blood Group (A+, B-, AB+, O+, etc.)"
                    className="border rounded px-2.5 py-1.5"
                  />
                </div>
                <input value={corrForm.note} onChange={(e) => setCorrForm({ ...corrForm, note: e.target.value })} placeholder="Reason / note for Departmental Register" className="w-full border rounded px-2.5 py-1.5" />
                <button type="submit" className="px-4 py-1.5 rounded bg-emerald-700 text-white font-semibold">
                  Send to Departmental Register for Approval
                </button>
              </form>
            )}
            {/* Front & Back — Exact Same Standard CR80 ID Card Size (85.6mm x 54mm) */}
            <div className="flex flex-col md:flex-row print:flex-row items-center justify-center gap-6 pt-2">
              {/* Front Side */}
              <div className="id-card-face bg-white border-2 border-dashed border-slate-400 print:border-slate-500 rounded-xl p-3 shadow-md flex flex-col justify-between overflow-hidden">
                <div className="flex items-center gap-1.5">
                  <img src="/mbstu-logo.png" alt="MBSTU" className="w-8 h-8 object-contain shrink-0" />
                  <div className="flex-1"><div className="text-center text-red-700 font-extrabold text-[9px] leading-tight tracking-tight">
                    MAWLANA BHASHANI SCIENCE AND TECHNOLOGY UNIVERSITY
                  </div>
                  <div className="text-center mt-0.5">
                    <span className="px-2.5 py-0.5 bg-slate-200 text-slate-900 font-bold text-[8.5px] rounded">
                      TEMPORARY IDENTITY CARD
                    </span>
                  </div></div>
                </div>

                <div className="flex gap-2 items-center my-1">
                  <div className="text-red-700 font-extrabold text-[8px] [writing-mode:vertical-rl] rotate-180 tracking-widest shrink-0">
                    {sp.is_residential ? "RESIDENTIAL" : "NON-RESIDENTIAL"}
                  </div>
                  <div className="w-[21mm] h-[25mm] border-2 border-red-600 bg-slate-100 flex items-center justify-center text-[8px] text-slate-500 overflow-hidden shrink-0">
                    {uploadedPhoto ? (
                      <img src={uploadedPhoto} alt="Student" className="w-full h-full object-cover" />
                    ) : (
                      "Photo"
                    )}
                  </div>
                  <div className="text-[8.5px] leading-[1.32] text-slate-900 flex-1 min-w-0">
                    <div className="truncate"><strong>Name :</strong> {user.full_name}</div>
                    <div className="truncate"><strong>Father :</strong> {user.father_name || "N/A"}</div>
                    <div className="truncate"><strong>ID :</strong> {sp.student_id}</div>
                    <div className="truncate"><strong>Dept :</strong> {user.department_code || "CSE"}</div>
                    <div className="truncate"><strong>Program :</strong> Undergraduate</div>
                    <div className="truncate"><strong>Session :</strong> {sp.session_name}</div>
                    <div className="truncate"><strong>Valid Till :</strong> {sp.valid_till}</div>
                  </div>
                </div>

                <div className="flex justify-between text-[8px] font-bold text-slate-900 px-3 pt-1">
                  <div className="border-t border-black pt-0.5 px-3">STUDENT</div>
                  <div className="border-t border-black pt-0.5 px-3">PROVOST</div>
                </div>
              </div>

              {/* Back Side — Exact Same 85.6mm x 54mm Size */}
              <div className="id-card-face bg-red-600 text-white border-2 border-dashed border-red-800 rounded-xl p-3.5 shadow-md flex flex-col justify-between overflow-hidden">
                <div className="text-[9px] space-y-0.5 font-bold">
                  <div>NID/Birth ID : {user.nid_or_birth_id || "N/A"}</div>
                  <div>Blood Group : {normalizeBloodGroup(user.blood_group || "") || "N/A"}</div>
                </div>
                <ul className="list-disc pl-3.5 space-y-1 text-[8px] leading-[1.3]">
                  <li>This card is non-transferable.</li>
                  <li>
                    The cardholder is a {sp.is_residential ? "residential" : "non-residential"} student of {sp.hall_name}.
                  </li>
                  <li>
                    In case of lost, finder is requested to return to: {sp.hall_name}, MBSTU, Santosh, Tangail-1902, Bangladesh. Phone: {sp.hall_phone}. Web: www.mbstu.ac.bd
                  </li>
                </ul>
                <div className="text-center text-[8px] font-bold text-amber-200 tracking-wide">
                  This card is invalid, if tampered.
                </div>
              </div>
            </div>          </div>
        </div>
      )}
    </div>
  );
}