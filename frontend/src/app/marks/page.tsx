"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  CampusUser,
  CourseItem,
  CTMarkEntryItem,
  CTMarksSheetData,
  CTOverviewItem,
  deleteCTMarksSheet,
  formatCTTimestamp,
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

  const [selectedSession, setSelectedSession] = useState("");
  const [selectedCourse, setSelectedCourse] = useState("");
  const [studentSemester, setStudentSemester] = useState("3Y1S");
  const [modalSession, setModalSession] = useState("2023-24");
  const [modalCourse, setModalCourse] = useState("CSE2205");
  const [linkedTeacherHint, setLinkedTeacherHint] = useState("");
  const [overview, setOverview] = useState<CTOverviewItem[]>([]);

  // Modal state for viewing / editing any CT Marks sheet
  const [modalOpen, setModalOpen] = useState(false);
  const [modalEditMode, setModalEditMode] = useState(false);
  const [canManageActive, setCanManageActive] = useState(false);

  const [sheet, setSheet] = useState<CTMarksSheetData | null>(null);
  const [entries, setEntries] = useState<CTMarkEntryItem[]>([]);
  const [examinerName, setExaminerName] = useState("");
  const [examTitle, setExamTitle] = useState("2nd Year 2nd Semester B.Sc. (Engg.) Final Examination 2025");
  const [fullMarks, setFullMarks] = useState(40);
  const [manualRegisterMode, setManualRegisterMode] = useState(true);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([getMe(), getSessions(), getCourses(), getCTMarksOverview()])
      .then(([u, sList, cList, ov]) => {
        setUser(u);
        setSessions(sList);
        setCourses(cList);
        setOverview(ov.items || []);

        // Deep-link support from Classroom -> Schedule & Tools -> CT Marks (?course=...&session=...&semester=...&teacher=...)
        if (typeof window !== "undefined") {
          const qs = new URLSearchParams(window.location.search);
          const qCourse = (qs.get("course") || "").trim().toUpperCase();
          const qSession = (qs.get("session") || "").trim();
          const qSem = (qs.get("semester") || "").trim().toUpperCase();
          const qTeacher = (qs.get("teacher") || "").trim();
          const curSem = u.student_profile_data?.current_semester;
          if (qSem) setStudentSemester(qSem);
          else if (curSem) setStudentSemester(curSem);
          if (qTeacher) setLinkedTeacherHint(qTeacher);
          if (qCourse) {
            const targetSession = qSession || u.student_profile_data?.session_name || "2023-24";
            const userIsTeacher = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(u.role);
            if (userIsTeacher) {
              setSelectedSession(targetSession);
              setSelectedCourse(qCourse);
            }
            setModalSession(targetSession);
            setModalCourse(qCourse);
            setModalOpen(true);
            setModalEditMode(false);
            setCanManageActive(userIsTeacher);
            setLoadingSheet(true);
            getCTMarksSheet(targetSession, qCourse)
              .then((data) => {
                setSheet(data);
                setEntries(data.entries);
                setExaminerName(data.examiner_name || qTeacher || u.full_name);
                setExamTitle(data.exam_title);
                setFullMarks(data.full_marks || 40);
                setManualRegisterMode(data.manual_register_forwarded);
              })
              .catch((e) => setErr(e instanceof Error ? e.message : "Could not load CT Marks sheet"))
              .finally(() => setLoadingSheet(false));
          }
        }
      })
      .catch(() => router.push("/login"));
  }, [router]);

  // Close modal with Esc key
  useEffect(() => {
    if (!modalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  if (!user) return <CampusLoader variant="equalizer" fullScreen label="Loading CT Marks..." sublabel="Fetching published assessment sheets" />;

  const isTeacher = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const myStudentId = user.student_profile_data?.student_id || user.username;
  const activeSession = sheet?.session_name || modalSession;
  const sessionStartYr = parseInt(activeSession.split("-")[0], 10);
  const isLegacySession = !Number.isNaN(sessionStartYr) && sessionStartYr < 2022;
  const ctPercent = isLegacySession ? 20 : 30;
  const totalPercent = isLegacySession ? 30 : 40;

  // Filter overview by selectedSession / selectedCourse (Teachers) or studentSemester (Students), always keeping "My Course" above everything
  const filteredOverview = overview
    .filter((ov) => {
      if (isTeacher) {
        if (selectedSession && ov.session_name !== selectedSession) return false;
        if (selectedCourse && ov.course_code !== selectedCourse) return false;
        return true;
      }
      if (studentSemester !== "ALL" && ov.semester_code !== studentSemester) return false;
      return true;
    })
    .sort((a, b) => {
      const aMine = a.is_my_course ? 1 : 0;
      const bMine = b.is_my_course ? 1 : 0;
      if (aMine !== bMine) return bMine - aMine;
      return `${a.semester_code}-${a.course_code}`.localeCompare(`${b.semester_code}-${b.course_code}`);
    });

  async function openSheetModal(
    sessionName: string,
    courseCode: string,
    options?: { editMode?: boolean; canManage?: boolean }
  ) {
    if (!sessionName || !courseCode) {
      setErr("Please select both a Session and a Course to open or enter marks.");
      return;
    }
    setModalSession(sessionName);
    setModalCourse(courseCode);
    setModalOpen(true);
    setModalEditMode(Boolean(options?.editMode));
    setCanManageActive(options?.canManage ?? isTeacher);
    setLoadingSheet(true);
    setMsg("");
    setErr("");
    try {
      const data = await getCTMarksSheet(sessionName, courseCode);
      setSheet(data);
      setEntries(data.entries);
      setExaminerName(data.examiner_name || user!.full_name);
      setExamTitle(data.exam_title);
      setFullMarks(data.full_marks || 40);
      setManualRegisterMode(data.manual_register_forwarded);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not load CT Marks sheet");
    } finally {
      setLoadingSheet(false);
    }
  }

  function updateEntry(index: number, field: "class_participation" | "ct_hw_assignment" | "remarks", rawVal: string) {
    setEntries((prev) => {
      const next = [...prev];
      const row = { ...next[index] };
      if (field === "remarks") {
        row.remarks = rawVal;
      } else {
        const parsed = rawVal === "" ? null : Math.round(Number(rawVal) * 100) / 100;
        const clamped =
          parsed === null || Number.isNaN(parsed)
            ? null
            : field === "class_participation"
            ? Math.max(0, Math.min(10, parsed))
            : Math.max(0, Math.min(ctPercent, parsed));
        row[field] = clamped;
        row.total_marks =
          row.class_participation === null && row.ct_hw_assignment === null
            ? null
            : Math.round(((row.class_participation || 0) + (row.ct_hw_assignment || 0)) * 100) / 100;
      }
      next[index] = row;
      return next;
    });
  }

  async function handleDeleteSheet(sheetId: number, courseCode: string, sessionName: string) {
    if (!window.confirm(`Delete CT Marks sheet for ${courseCode} (${sessionName})? This will remove all student entries for this sheet.`)) {
      return;
    }
    setDeletingId(sheetId);
    setMsg("");
    setErr("");
    try {
      await deleteCTMarksSheet(sheetId);
      const ov = await getCTMarksOverview();
      setOverview(ov.items || []);
      if (sheet?.id === sheetId) {
        setModalOpen(false);
        setSheet(null);
      }
      setMsg(`Deleted CT Marks sheet for ${courseCode} (${sessionName}).`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to delete CT marks sheet");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleSave(action: "draft" | "publish") {
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const updated = await saveCTMarksSheet({
        session: activeSession,
        course: sheet?.course_code || modalCourse,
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
          ? updated.was_edited_after_publish
            ? `CT Marks updated! Updated timestamp recorded (${formatCTTimestamp(updated.updated_at)}).`
            : `CT Marks published (${formatCTTimestamp(updated.published_at)})! All students in this session can now view them.`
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
    : modalCourse;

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
              Click any CT Marks card below to open it in a pop-up view, or select a Session &amp; Course to create/edit a sheet.
            </p>
          </div>
        </div>

        {msg && !modalOpen && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            {msg}
          </div>
        )}
        {err && !modalOpen && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
            {err}
          </div>
        )}

        {/* Filter / Create CT Marks Sheet Bar (Teachers) */}
        {isTeacher && (
          <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-end gap-3">
            <div className="w-full sm:w-52">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Academic Session / Batch</label>
              <select
                value={selectedSession}
                onChange={(e) => { setSelectedSession(e.target.value); setErr(""); }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
              >
                <option value="">Select Session</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.batch_label ? `${s.batch_label} (${s.name})` : s.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[240px]">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Course (Official MBSTU CSE Syllabus)</label>
              <select
                value={selectedCourse}
                onChange={(e) => { setSelectedCourse(e.target.value); setErr(""); }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white"
              >
                <option value="">Select Course</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.code}>
                    [{c.semester_code}] {c.code} — {c.title} ({parseFloat(c.credit).toFixed(2)} Cr)
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              {(selectedSession || selectedCourse) && (
                <button
                  type="button"
                  onClick={() => { setSelectedSession(""); setSelectedCourse(""); setErr(""); }}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs sm:text-sm font-semibold"
                >
                  Reset
                </button>
              )}
              <button
                type="button"
                disabled={!selectedSession || !selectedCourse}
                onClick={() => openSheetModal(selectedSession, selectedCourse, { editMode: true, canManage: true })}
                className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold"
              >
                Open / Enter Marks
              </button>
            </div>
          </section>
        )}

        {/* Published & Draft Overview Cards */}
        <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
            <div>
              <h2 className="text-sm font-bold text-navy-900">
                {isTeacher
                  ? `Published & Draft CT Sheets (${filteredOverview.length}${selectedSession || selectedCourse ? ` of ${overview.length}` : ""})`
                  : `Published CT Marks (${user.student_profile_data?.batch_label || user.student_profile_data?.session_name || "My Session"}${user.student_profile_data?.session_name ? ` • ${user.student_profile_data.session_name}` : ""})`}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {isTeacher
                  ? "Your assigned courses appear first. Click any card to view or click Edit to update marks."
                  : `Showing ${studentSemester === "ALL" ? "All Semesters" : studentSemester === "3Y1S" ? "Current Semester (3Y1S)" : studentSemester} published CT marks. Click any course card to view full class sheet & PDF.`}
              </p>
            </div>
            {!isTeacher && (
              <select
                value={studentSemester}
                onChange={(e) => setStudentSemester(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold bg-white text-navy-900"
              >
                <option value="3Y1S">Current Semester (3Y1S)</option>
                <option value="2Y2S">2nd Year 2nd Sem (2Y2S)</option>
                <option value="2Y1S">2nd Year 1st Sem (2Y1S)</option>
                <option value="1Y2S">1st Year 2nd Sem (1Y2S)</option>
                <option value="1Y1S">1st Year 1st Sem (1Y1S)</option>
                <option value="3Y2S">3rd Year 2nd Sem (3Y2S)</option>
                <option value="ALL">All Semesters</option>
              </select>
            )}
          </div>
          {filteredOverview.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {isTeacher && (selectedSession || selectedCourse) ? (
                `No CT marks sheets found matching ${[selectedSession && `Session ${selectedSession}`, selectedCourse && `Course ${selectedCourse}`].filter(Boolean).join(" & ")}.`
              ) : !isTeacher ? (
                <>
                  No CT marks published yet for <strong>{studentSemester === "ALL" ? "your session" : studentSemester}</strong>.
                  {overview.length > 0 && (
                    <span className="ml-1 text-navy-800 font-medium">
                      ({overview.length} published sheet{overview.length === 1 ? "" : "s"} available in{" "}
                      {Array.from(new Set(overview.map((c) => c.semester_code))).sort().join(", ")} &mdash; switch semester above.)
                    </span>
                  )}
                </>
              ) : (
                "No CT marks sheets available yet."
              )}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredOverview.map((ov) => (
                <div
                  key={ov.id}
                  onClick={() =>
                    openSheetModal(ov.session_name, ov.course_code, {
                      editMode: false,
                      canManage: Boolean(isTeacher && ov.can_manage),
                    })
                  }
                  className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50 hover:border-navy-700 hover:bg-white hover:shadow-md p-3.5 text-xs transition flex flex-col justify-between gap-2.5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 font-bold text-navy-900">
                      <span className="text-sm">{ov.course_code}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-200 text-slate-700">
                        {ov.semester_code}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                          ov.status === "PUBLISHED"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {ov.status}
                      </span>
                      {isTeacher && ov.is_my_course && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800">
                          My Course
                        </span>
                      )}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 truncate mt-1">
                      {ov.course_title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {isTeacher
                        ? `${ov.session_name} • ${ov.graded_count}/${ov.total_students} graded • ${ov.examiner_name}`
                        : `Your Total: ${ov.total_marks ?? "—"}/${ov.full_marks} • ${ov.examiner_name}`}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
                    <div className="space-y-0.5">
                      {ov.published_at ? (
                        <div>Published: {formatCTTimestamp(ov.published_at)}</div>
                      ) : (
                        <div>Draft saved: {formatCTTimestamp(ov.updated_at)}</div>
                      )}
                      {ov.was_edited_after_publish && ov.updated_at && (
                        <div className="font-semibold text-amber-700">
                          Updated: {formatCTTimestamp(ov.updated_at)}
                        </div>
                      )}
                    </div>
                    {isTeacher && ov.can_manage && (
                      <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() =>
                            openSheetModal(ov.session_name, ov.course_code, {
                              editMode: true,
                              canManage: true,
                            })
                          }
                          className="px-2.5 py-1 rounded-md bg-navy-900 hover:bg-navy-800 text-white font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === ov.id}
                          onClick={() => handleDeleteSheet(ov.id, ov.course_code, ov.session_name)}
                          className="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold disabled:opacity-50"
                        >
                          {deletingId === ov.id ? "..." : "Delete"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* POP-UP MODAL FOR VIEWING / EDITING CT MARKS */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 print:hidden"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b bg-slate-50 flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-navy-900">
                    {formattedCourseCode} — {sheet?.course_title || "Loading..."} ({sheet?.course_credit || "3.00"} Credits)
                  </h2>
                  {sheet && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        sheet.status === "PUBLISHED" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {sheet.status}
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {sheet?.batch_label || activeSession} ({activeSession}) &bull; {entries.length} students &bull; Examiner: <strong>{examinerName || sheet?.examiner_name}</strong>
                </p>
                {sheet && (sheet.published_at || sheet.updated_at) && (
                  <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                    {sheet.published_at && (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-medium">
                        Published: {formatCTTimestamp(sheet.published_at)}
                      </span>
                    )}
                    {sheet.was_edited_after_publish && sheet.updated_at && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                        Updated: {formatCTTimestamp(sheet.updated_at)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isTeacher && canManageActive && !modalEditMode && (
                  <button
                    type="button"
                    onClick={() => setModalEditMode(true)}
                    className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Edit Marks
                  </button>
                )}
                {(isTeacher || sheet?.status === "PUBLISHED") && entries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                  >
                    Print / Save Official PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {msg && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                  {msg}
                </div>
              )}
              {err && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                  {err}
                </div>
              )}

              {/* Editable Sheet Metadata (when in Edit mode) */}
              {modalEditMode && isTeacher && canManageActive && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Examination Title (on PDF)</label>
                    <input
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Name of Examiner</label>
                    <input
                      value={examinerName}
                      onChange={(e) => setExaminerName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Full Marks</label>
                    <input
                      type="number"
                      value={fullMarks}
                      onChange={(e) => setFullMarks(Number(e.target.value) || 40)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              {loadingSheet ? (
                <CampusLoader variant="equalizer" label="Loading CT marks sheet..." />
              ) : !isTeacher && sheet?.status !== "PUBLISHED" ? (
                <div className="p-6 rounded-xl bg-amber-50/80 border border-amber-200 space-y-4">
                  <div className="text-center space-y-1">
                    <div className="inline-block px-3 py-1 rounded-full bg-amber-200/70 text-amber-900 text-xs font-bold">
                      Not Published Yet
                    </div>
                    <h3 className="text-base font-bold text-slate-900 mt-2">
                      No CT marks have been posted yet by {examinerName || linkedTeacherHint || "the Course Teacher"}
                    </h3>
                    <p className="text-xs text-slate-600">
                      Once the teacher publishes the CT marks for this course, your marks and the full class sheet will appear here automatically.
                    </p>
                  </div>
                  <div className="max-w-lg mx-auto bg-white rounded-xl border border-amber-200/80 p-4 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-slate-400 font-semibold uppercase text-[10px]">Course Code</div>
                      <div className="font-bold text-navy-900 mt-0.5">{formattedCourseCode}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold uppercase text-[10px]">Credit Hours</div>
                      <div className="font-bold text-navy-900 mt-0.5">{sheet?.course_credit || "3.00"} Credits</div>
                    </div>
                    <div className="col-span-2">
                      <div className="text-slate-400 font-semibold uppercase text-[10px]">Course Title</div>
                      <div className="font-bold text-navy-900 mt-0.5">{sheet?.course_title || "MBSTU CSE Course"}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold uppercase text-[10px]">Course Teacher</div>
                      <div className="font-semibold text-slate-800 mt-0.5">{examinerName || linkedTeacherHint || "Assigned Faculty"}</div>
                    </div>
                    <div>
                      <div className="text-slate-400 font-semibold uppercase text-[10px]">Semester &amp; Session</div>
                      <div className="font-semibold text-slate-800 mt-0.5">
                        {sheet?.semester_code || studentSemester} &bull; {activeSession}
                      </div>
                    </div>
                  </div>
                </div>
              ) : entries.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No student roster seeded yet for session <strong>{activeSession}</strong>.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full text-xs sm:text-sm border-collapse">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-[#08134a] text-white text-xs">
                        <th className="p-2.5 text-left w-28">Student ID.</th>
                        <th className="p-2.5 text-left">Name of the Candidates</th>
                        <th className="p-2.5 text-center w-36">Class Participation (10%)</th>
                        <th className="p-2.5 text-center w-44">Class Test/Home Work/Assignment ({ctPercent}%)</th>
                        <th className="p-2.5 text-center w-24">Total ({totalPercent}%)</th>
                        <th className="p-2.5 text-left w-40">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((r, i) => {
                        const isMe = !isTeacher && r.student_id.toUpperCase() === myStudentId.toUpperCase();
                        return (
                          <tr
                            key={r.student_id}
                            className={`border-b ${
                              isMe
                                ? "bg-emerald-100 border-y-2 border-y-emerald-500 border-l-4 border-l-emerald-600 font-bold text-emerald-950"
                                : i % 2 === 0
                                ? "bg-white"
                                : "bg-slate-50/70"
                            }`}
                          >
                            <td className={`p-2 font-semibold whitespace-nowrap ${isMe ? "text-emerald-900 font-extrabold" : "text-navy-900"}`}>{r.student_id}</td>
                            <td className="p-2">
                              {r.student_name}
                              {isMe && (
                                <span className="ml-2 inline-block px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold align-middle">
                                  You
                                </span>
                              )}
                              {r.is_readmission && <span className="text-slate-500 ml-1">(Re-Ad)</span>}
                            </td>
                            <td className="p-1.5 text-center">
                              {modalEditMode && isTeacher && canManageActive ? (
                                <input
                                  type="number"
                                  min={0}
                                  max={10}
                                  step={0.5}
                                  value={r.class_participation ?? ""}
                                  onChange={(e) => updateEntry(i, "class_participation", e.target.value)}
                                  className="w-20 border border-slate-300 rounded px-2 py-1 text-center text-sm bg-white"
                                  placeholder="0-10"
                                />
                              ) : (
                                r.class_participation ?? "—"
                              )}
                            </td>
                            <td className="p-1.5 text-center">
                              {modalEditMode && isTeacher && canManageActive ? (
                                <input
                                  type="number"
                                  min={0}
                                  max={ctPercent}
                                  step={0.5}
                                  value={r.ct_hw_assignment ?? ""}
                                  onChange={(e) => updateEntry(i, "ct_hw_assignment", e.target.value)}
                                  className="w-24 border border-slate-300 rounded px-2 py-1 text-center text-sm bg-white"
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
                              {modalEditMode && isTeacher && canManageActive ? (
                                <input
                                  value={r.remarks || ""}
                                  onChange={(e) => updateEntry(i, "remarks", e.target.value)}
                                  className="w-full border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                                  placeholder="Optional"
                                />
                              ) : (
                                <span className="text-xs text-slate-600">{r.remarks || ""}</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer (Edit Actions) */}
            {modalEditMode && isTeacher && canManageActive && entries.length > 0 && (
              <div className="px-5 py-3.5 border-t bg-slate-50 flex flex-wrap justify-between items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={manualRegisterMode}
                    onChange={(e) => setManualRegisterMode(e.target.checked)}
                  />
                  Manual Mode: Forward notice draft to Departmental Register
                </label>
                <div className="flex flex-wrap gap-2">
                  {sheet?.id && (
                    <button
                      type="button"
                      disabled={saving || deletingId === sheet.id}
                      onClick={() => handleDeleteSheet(sheet.id, sheet.course_code, sheet.session_name)}
                      className="px-3.5 py-2 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold"
                    >
                      {deletingId === sheet.id ? "Deleting..." : "Delete Sheet"}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave("draft")}
                    className="px-3.5 py-2 rounded-lg border border-navy-800 text-navy-900 hover:bg-slate-100 text-xs font-semibold"
                  >
                    {saving ? "Saving..." : "Save as Draft"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSave("publish")}
                    className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    {saving
                      ? "Saving..."
                      : sheet?.status === "PUBLISHED"
                      ? "Update Published Marks"
                      : "Publish Marks & Notify Students"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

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
