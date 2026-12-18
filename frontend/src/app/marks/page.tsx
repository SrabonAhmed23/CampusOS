"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import {
  CampusUser,
  CourseItem,
  CTMarkEntryItem,
  CTMarksSheetData,
  CTOverviewItem,
  getCourses,
  getCTMarksOverview,
  getCTMarksSheet,
  getMe,
  getSessions,
  saveCTMarksSheet,
  SessionItem,
} from "@/lib/api";

export default function MarksPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);

  const [selectedSession, setSelectedSession] = useState("2023-24");
  const [selectedCourse, setSelectedCourse] = useState("CSE2205");
  const [overview, setOverview] = useState<CTOverviewItem[]>([]);
  const [sheet, setSheet] = useState<CTMarksSheetData | null>(null);
  const [entries, setEntries] = useState<CTMarkEntryItem[]>([]);
  const [examinerName, setExaminerName] = useState("");
  const [examTitle, setExamTitle] = useState("2nd Year 2nd Semester B.Sc. (Engg.) Final Examination 2025");
  const [fullMarks, setFullMarks] = useState(40);
  const [manualRegisterMode, setManualRegisterMode] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([getMe(), getSessions(), getCourses(), getCTMarksOverview()])
      .then(([u, sList, cList, ov]) => {
        setUser(u);
        setSessions(sList);
        setCourses(cList);
        setOverview(ov.items || []);
        if ((u.role === "STUDENT" || u.role === "ALUMNI") && u.student_profile_data?.session_name) {
          setSelectedSession(u.student_profile_data.session_name);
        }
      })
      .catch(() => router.push("/login"));
  }, [router]);

  useEffect(() => {
    if (!user) return;
    setLoadingSheet(true);
    setMsg("");
    setErr("");
    getCTMarksSheet(selectedSession, selectedCourse)
      .then((data) => {
        setSheet(data);
        setEntries(data.entries);
        setExaminerName(data.examiner_name || user.full_name);
        setExamTitle(data.exam_title);
        setFullMarks(data.full_marks || 40);
        setManualRegisterMode(data.manual_register_forwarded);
      })
      .catch((e) => setErr(e.message || "Could not load CT Marks sheet"))
      .finally(() => setLoadingSheet(false));
  }, [user, selectedSession, selectedCourse]);

  if (!user) return <div className="p-8 text-slate-600">Loading CT Marks...</div>;

  const isTeacher = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const myStudentId = user.student_profile_data?.student_id || user.username;
  const sessionStartYr = parseInt(selectedSession.split("-")[0], 10);
  const isLegacySession = !Number.isNaN(sessionStartYr) && sessionStartYr < 2022;
  const ctPercent = isLegacySession ? 20 : 30;
  const totalPercent = isLegacySession ? 30 : 40;

  function updateEntry(index: number, field: "class_participation" | "ct_hw_assignment" | "remarks", rawVal: string) {
    setEntries((prev) => {
      const next = [...prev];
      const row = { ...next[index] };
      if (field === "remarks") {
        row.remarks = rawVal;
      } else {
        const parsed = rawVal === "" ? null : Math.round(Number(rawVal));
        const clamped = parsed === null || Number.isNaN(parsed)
          ? null
          : field === "class_participation"
          ? Math.max(0, Math.min(10, parsed))
          : Math.max(0, Math.min(ctPercent, parsed));
        row[field] = clamped;
        row.total_marks =
          row.class_participation === null && row.ct_hw_assignment === null
            ? null
            : Math.round((row.class_participation || 0) + (row.ct_hw_assignment || 0));
      }
      next[index] = row;
      return next;
    });
  }

  async function handleSave(action: "draft" | "publish") {
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const updated = await saveCTMarksSheet({
        session: selectedSession,
        course: selectedCourse,
        action,
        examiner_name: examinerName,
        exam_title: examTitle,
        full_marks: fullMarks,
        manual_register_forwarded: manualRegisterMode,
        entries: entries.map((e) => ({
          student_id: e.student_id,
          student_name: e.student_name,
          is_readmission: e.is_readmission,
          class_participation: e.class_participation,
          ct_hw_assignment: e.ct_hw_assignment,
          remarks: e.remarks || "",
        })),
      });
      setSheet(updated);
      setEntries(updated.entries);
      getCTMarksOverview().then((ov) => setOverview(ov.items || [])).catch(() => {});
      setMsg(
        action === "publish"
          ? "CT Marks published! All students in this session can now view them and you can export the official MBSTU PDF."
          : "Draft saved successfully (hidden from students until you click Publish)."
      );
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to save marks");
    } finally {
      setSaving(false);
    }
  }

  const formattedCourseCode = sheet
    ? sheet.course_code.replace(/^([A-Z]+)(\d+)$/, "$1 $2")
    : selectedCourse;

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <div className="print:hidden">
        <TopNav user={user} />
      </div>

      {/* SCREEN INTERACTIVE VIEW */}
      <main className="max-w-6xl mx-auto p-6 space-y-5 print:hidden">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">CT Marks &amp; Official PDF Publish Workflow</h1>
            <p className="text-xs text-slate-500 mt-1">
              Select a Session &amp; Course to load all students automatically. Marks stay in <strong>Draft</strong> until explicitly <strong>Published</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {sheet && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  sheet.status === "PUBLISHED" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                }`}
              >
                Status: {sheet.status}
              </span>
            )}
            {(isTeacher || sheet?.status === "PUBLISHED") && entries.length > 0 && (
              <button
                onClick={() => window.print()}
                className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
              >
                Print / Save Official PDF
              </button>
            )}
          </div>
        </div>

        {/* Published & Draft Overview (Teacher POV / Student Own-Session Published List) */}
        {overview.length > 0 && (
          <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2.5">
              {isTeacher
                ? "Published & Draft CT Sheets (Click any card to load)"
                : `Published CT Marks for Your Session (${selectedSession})`}
            </h2>
            <div className="flex flex-wrap gap-2.5">
              {overview.map((ov) => {
                const active = ov.course_code === selectedCourse && ov.session_name === selectedSession;
                return (
                  <button
                    key={ov.id}
                    onClick={() => {
                      setSelectedSession(ov.session_name);
                      setSelectedCourse(ov.course_code);
                    }}
                    className={`text-left px-3.5 py-2 rounded-lg border text-xs transition ${
                      active ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <span>{ov.course_code}</span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                          ov.status === "PUBLISHED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {ov.status}
                      </span>
                    </div>
                    <div className={`text-[11px] mt-0.5 ${active ? "text-blue-200" : "text-slate-500"}`}>
                      {isTeacher
                        ? `${ov.session_name} • ${ov.graded_count}/${ov.total_students} graded`
                        : `Your Total: ${ov.total_marks ?? "—"}/${ov.full_marks} (${ov.examiner_name})`}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Session & Course Loader */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Session / Batch</label>
            <select
              value={selectedSession}
              disabled={!isTeacher}
              onChange={(e) => setSelectedSession(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.batch_label ? `${s.batch_label} (${s.name})` : s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Course (Official MBSTU CSE Syllabus)</label>
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.code}>
                  [{c.semester_code}] {c.code} — {c.title} ({parseFloat(c.credit).toFixed(2)} Cr)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Full Marks</label>
            <input
              type="number"
              value={fullMarks}
              disabled={!isTeacher}
              onChange={(e) => setFullMarks(Number(e.target.value) || 40)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100"
            />
          </div>

          {isTeacher && (
            <>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Examination Title (on PDF)</label>
                <input
                  value={examTitle}
                  onChange={(e) => setExamTitle(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">Name of the Examiner (Course Teacher)</label>
                <input
                  value={examinerName}
                  onChange={(e) => setExaminerName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </>
          )}
        </section>

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {/* Student Table */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <div className="flex flex-wrap justify-between items-center gap-2 mb-3">
            <div>
              <h2 className="font-bold text-navy-900 text-sm">
                {formattedCourseCode} — {sheet?.course_title || ""} ({sheet?.course_credit || "2.00"} Credits)
              </h2>
              <p className="text-xs text-slate-500">
                Loaded <strong>{entries.length}</strong> students for {sheet?.batch_label || selectedSession} ({selectedSession})
              </p>
            </div>
            {isTeacher && (
              <span className="text-[11px] text-slate-500">
                Enter integer marks (0–10 Participation, 0–{ctPercent} CT/HW/Assignment). Total auto-calculates in round figures.
              </span>
            )}
          </div>

          {loadingSheet ? (
            <div className="p-8 text-center text-sm text-slate-500">Loading student roster...</div>
          ) : !isTeacher && sheet?.status !== "PUBLISHED" ? (
            <div className="p-8 text-center text-sm text-amber-800 bg-amber-50 rounded-lg border border-amber-200">
              CT marks for <strong>{formattedCourseCode} ({selectedSession})</strong> are currently in <strong>Draft</strong> and have not been published yet.
            </div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No student roster seeded yet for session <strong>{selectedSession}</strong>. Select <strong>21st Batch (2023-24)</strong> to load all 61 students.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#08134a] text-white text-xs">
                    <th className="p-2.5 text-left w-28">Student ID.</th>
                    <th className="p-2.5 text-left">Name of the Candidates</th>
                    <th className="p-2.5 text-center w-36">Class Participation (10%)</th>
                    <th className="p-2.5 text-center w-44">Class Test/Home Work/Assignment ({ctPercent}%)</th>
                    <th className="p-2.5 text-center w-24">Total ({totalPercent}%)</th>
                    <th className="p-2.5 text-left w-36">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((r, i) => {
                    const isMe = !isTeacher && r.student_id.toUpperCase() === myStudentId.toUpperCase();
                    return (
                      <tr
                        key={r.student_id}
                        className={`border-b ${isMe ? "bg-emerald-50 font-semibold" : i % 2 === 0 ? "bg-white" : "bg-slate-50/70"}`}
                      >
                        <td className="p-2 font-semibold text-navy-900 whitespace-nowrap">{r.student_id}</td>
                        <td className="p-2">
                          {r.student_name}
                          {r.is_readmission && <span className="text-slate-500 ml-1">(Re-Ad)</span>}
                        </td>
                        <td className="p-1.5 text-center">
                          {isTeacher ? (
                            <input
                              type="number"
                              min={0}
                              max={10}
                              step={1}
                              value={r.class_participation ?? ""}
                              onChange={(e) => updateEntry(i, "class_participation", e.target.value)}
                              className="w-20 border border-slate-300 rounded px-2 py-1 text-center text-sm"
                              placeholder="0-10"
                            />
                          ) : (
                            r.class_participation ?? "—"
                          )}
                        </td>
                        <td className="p-1.5 text-center">
                          {isTeacher ? (
                            <input
                              type="number"
                              min={0}
                              max={ctPercent}
                              step={1}
                              value={r.ct_hw_assignment ?? ""}
                              onChange={(e) => updateEntry(i, "ct_hw_assignment", e.target.value)}
                              className="w-24 border border-slate-300 rounded px-2 py-1 text-center text-sm"
                              placeholder={`0-${ctPercent}`}
                            />
                          ) : (
                            r.ct_hw_assignment ?? "—"
                          )}
                        </td>
                        <td className="p-2 text-center font-bold text-navy-900">
                          {r.total_marks ?? "—"}
                        </td>
                        <td className="p-1.5">
                          {isTeacher ? (
                            <input
                              value={r.remarks || ""}
                              onChange={(e) => updateEntry(i, "remarks", e.target.value)}
                              className="w-full border border-slate-300 rounded px-2 py-1 text-xs"
                              placeholder="Optional"
                            />
                          ) : (
                            r.remarks || ""
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {isTeacher && entries.length > 0 && (
            <div className="mt-5 flex flex-wrap justify-between items-center gap-3 pt-4 border-t">
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={manualRegisterMode}
                  onChange={(e) => setManualRegisterMode(e.target.checked)}
                />
                Manual Mode: Also forward notice draft to Departmental Register (CSEDeptRegister1)
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={saving}
                  onClick={() => handleSave("draft")}
                  className="px-4 py-2 rounded-lg border border-navy-800 text-navy-900 hover:bg-slate-100 text-xs font-semibold"
                >
                  {saving ? "Saving..." : "Save as Draft"}
                </button>
                <button
                  disabled={saving}
                  onClick={() => handleSave("publish")}
                  className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  {saving ? "Publishing..." : "Publish Marks & Notify Students"}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      {/* OFFICIAL PRINTABLE A4 MBSTU CT MARKS PDF */}
      <section className="hidden print:block bg-white text-black px-6 py-4 text-[10px] leading-tight">
        <style>{`
          @page { size: A4 portrait; margin: 8mm 10mm; }
        `}</style>
        <div className="relative flex items-center justify-center mb-2">
          <img src="/mbstu-logo.png" alt="MBSTU Crest" className="w-11 h-11 object-contain absolute left-0 top-0" />
          <div className="text-center">
            <div className="text-[12px] font-bold uppercase tracking-wide">
              MAWLANA BHASHANI SCIENCE AND TECHNOLOGY UNIVERSITY
            </div>
            <div className="text-[10px] font-semibold">Santosh, Tangail-1902</div>
            <div className="text-[10.5px] font-bold mt-0.5">{examTitle}</div>
            <div className="text-[10.5px] font-bold">
              Department of {sheet?.department_name || "Computer Science and Engineering"}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-x-6 text-[10px] font-bold mb-1.5 mt-2">
          <div>Course Code: {formattedCourseCode}</div>
          <div></div>
          <div>Course Title: {sheet?.course_title}</div>
          <div>Credit Hours: {sheet ? parseFloat(sheet.course_credit).toFixed(2) : "2.00"}</div>
          <div>Name of the Examiner: {examinerName}</div>
          <div>Full Marks: {fullMarks}</div>
        </div>

        <table className="w-full border-collapse border border-black text-[9px]">
          <thead>
            <tr className="font-bold text-center">
              <th className="border border-black px-1.5 py-1 w-[11%]">Student ID.</th>
              <th className="border border-black px-1.5 py-1 w-[34%]">Name of the Candidates</th>
              <th className="border border-black px-1 py-1 w-[14%]">Class Participation (10%)</th>
              <th className="border border-black px-1 py-1 w-[18%]">Class Test/Home Work/Assignment ({ctPercent}%)</th>
              <th className="border border-black px-1 py-1 w-[10%]">Total ({totalPercent}%)</th>
              <th className="border border-black px-1 py-1 w-[13%]">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((r) => (
              <tr key={r.student_id}>
                <td className="border border-black px-1.5 py-[1.5px] text-center">{r.student_id}</td>
                <td className="border border-black px-1.5 py-[1.5px]">
                  {r.student_name}
                  {r.is_readmission ? " (Re-Ad)" : ""}
                </td>
                <td className="border border-black px-1 py-[1.5px] text-center font-bold">
                  {r.class_participation ?? ""}
                </td>
                <td className="border border-black px-1 py-[1.5px] text-center font-bold">
                  {r.ct_hw_assignment ?? ""}
                </td>
                <td className="border border-black px-1 py-[1.5px] text-center font-bold">
                  {r.total_marks ?? ""}
                </td>
                <td className="border border-black px-1 py-[1.5px] text-center">{r.remarks || ""}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="text-[8.5px] italic mt-1">
          Note: All columns must be filled up and examiner should give total marks in round figure but not in fractions. *Means &ldquo;Failed Previously or Improvement.&rdquo;
        </p>

        <div className="grid grid-cols-2 gap-16 mt-7 text-[9.5px] font-bold">
          <div>
            <div className="border-t border-black pt-1 inline-block min-w-[200px]">
              Signature of the Examiner (Course teacher)
            </div>
            <div className="mt-4">Date:</div>
          </div>
          <div className="text-right">
            <div className="border-t border-black pt-1 inline-block min-w-[180px] text-center">
              Signature of the Chairman
            </div>
            <div className="mt-4 pr-20">Date:</div>
          </div>
        </div>
      </section>
    </div>
  );
}
