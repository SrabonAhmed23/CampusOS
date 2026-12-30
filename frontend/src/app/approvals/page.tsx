"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  actOnAdmitCard,
  actOnAlumni,
  actOnChangeRequest,
  actOnIDCorrection,
  IDCardCorrectionItem,
  actOnRegistration,
  AuditLogItem,
  CampusUser,
  ChairmanChangeReq,
  createRoleAccount,
  DepartmentItem,
  getApprovals,
  getDepartments,
  getMe,
  getSessions,
  SessionItem,
  setSessionExamSchedule,
  submitChairmanChange,
} from "@/lib/api";

export default function ApprovalsPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [pending, setPending] = useState<CampusUser[]>([]);
  const [students, setStudents] = useState<CampusUser[]>([]);
  const [changeReqs, setChangeReqs] = useState<ChairmanChangeReq[]>([]);
  const [adminLogs, setAdminLogs] = useState<AuditLogItem[]>([]);
  const [idCorrections, setIdCorrections] = useState<IDCardCorrectionItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [rejectModal, setRejectModal] = useState<{
    type: "admit" | "alumni";
    studentId: string;
    studentName: string;
  } | null>(null);
  const [rejectComment, setRejectComment] = useState("");

  // Filters
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [sessionFilter, setSessionFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("id");

  // Chairman Session Credit Change form (requires Batch Exam Controller Pre-Approval)
  const [creditSession, setCreditSession] = useState("2023-24");
  const [newCredits, setNewCredits] = useState("160");

  // Chairman / Exam Controller Fixed Admit Card Settings per Session
  const [examDateSession, setExamDateSession] = useState("2023-24");
  const [examSemCode, setExamSemCode] = useState("3Y1S");
  const [examTitleInput, setExamTitleInput] = useState("3rd Year 1st Semester B.Sc. (Engg.) Final Examination, 2026");
  const [examHeldInInput, setExamHeldInInput] = useState("January - February 2027");
  const [examStartDateInput, setExamStartDateInput] = useState("31-01-2027");
  const [studentExamDates, setStudentExamDates] = useState<Record<string, string>>({});

  function loadSessionPreset(sessName: string, sessList: SessionItem[]) {
    const found = sessList.find((s) => s.name === sessName);
    if (!found) return;
    if (found.current_semester_code) setExamSemCode(found.current_semester_code);
    if (found.exam_title) setExamTitleInput(found.exam_title);
    if (found.exam_held_in) setExamHeldInInput(found.exam_held_in);
    if (found.exam_start_date) setExamStartDateInput(found.exam_start_date);
  }

  // Staff creation form
  const [newAcc, setNewAcc] = useState({
    role: "TEACHER",
    username: "",
    full_name: "",
    email: "",
    password: "",
    department_code: "CSE",
  });

  function loadData(overrideFilters?: { department?: string; session?: string; search?: string; sort?: string }) {
    const f = overrideFilters || { department: deptFilter, session: sessionFilter, search, sort: sortBy };
    Promise.all([getMe(), getApprovals(f), getDepartments(), getSessions()])
      .then(([u, data, depts, sess]) => {
        setUser(u);
        setPending(data.pending_registrations || []);
        setStudents(data.students_admin_list || []);
        setChangeReqs(data.chairman_change_requests || []);
        setAdminLogs(data.weekly_admin_audit_logs || []);
        setIdCorrections(data.id_correction_requests || []);
        setDepartments(depts);
        setSessions(sess);
        if (u.role === "SUPER_ADMIN") setNewAcc((p) => ({ ...p, role: "CHAIRMAN" }));
      })
      .catch(() => router.push("/dashboard"));
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleFilterSubmit(e: React.FormEvent) {
    e.preventDefault();
    loadData({ department: deptFilter, session: sessionFilter, search, sort: sortBy });
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const res = await createRoleAccount(newAcc);
      setMsg(`Created ${res.user.role_display}: ${res.user.username}`);
      setNewAcc((p) => ({ ...p, username: "", full_name: "", email: "", password: "" }));
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handleProposeCredits(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      const res = await submitChairmanChange(creditSession, Number(newCredits));
      setMsg(res.message);
      loadData();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
  }

  async function handlePreApprove(id: number, action: "approve" | "reject") {
    setErr("");
    try {
      await actOnChangeRequest(id, action);
      setMsg(`Change request ${action}d by Batch Exam Controller.`);
      loadData();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed");
    }
  }

  if (!user) return <CampusLoader variant="gradient-ring" fullScreen label="Loading Governance Center..." sublabel="Checking pending approvals & schedules" />;

  const isAdmin = user.role === "SUPER_ADMIN";
  const isChairman = user.role === "CHAIRMAN";
  const isExamCtrl = user.role === "EXAM_CONTROLLER";

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-6xl mx-auto p-6 space-y-8">
        <div className="flex flex-wrap justify-between items-center gap-2">
          <h1 className="text-2xl font-bold text-navy-900">
            {isAdmin
              ? "System Admin Governance & Approvals (All Departments)"
              : isChairman
              ? `Department Chairman Panel — ${user.department_code}`
              : isExamCtrl
              ? `Batch Exam Controller Pre-Approval Panel — ${user.department_code}`
              : `Departmental Register Approvals — ${user.department_code}`}
          </h1>
        </div>

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">{err}</div>}

        {/* Filter & Search Bar (Admin chooses Department + Session + Search/Sort by ID) */}
        {!isExamCtrl && (
          <form onSubmit={handleFilterSubmit} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 md:grid-cols-5 gap-3">
            {isAdmin && (
              <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="rounded-lg border px-3 py-2 text-sm bg-white">
                <option value="ALL">All Departments</option>
                {departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
              </select>
            )}
            <select value={sessionFilter} onChange={(e) => setSessionFilter(e.target.value)} className="rounded-lg border px-3 py-2 text-sm bg-white">
              <option value="ALL">All Sessions</option>
              {sessions.map((s) => <option key={s.id} value={s.name}>Session: {s.name}</option>)}
            </select>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ID, Name, Email..."
              className="rounded-lg border px-3 py-2 text-sm"
            />
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="rounded-lg border px-3 py-2 text-sm bg-white">
              <option value="id">Sort by ID (Asc)</option>
              <option value="newest">Sort by Newest</option>
              <option value="status">Sort by Status</option>
            </select>
            <button type="submit" className="rounded-lg bg-navy-800 text-white text-sm font-semibold py-2">
              Filter / Search
            </button>
          </form>
        )}

        {/* Batch Exam Controller Pre-Approval Queue (for Chairman's Changes) */}
        {(isExamCtrl || isChairman || isAdmin) && (
          <section className="bg-white rounded-xl border border-amber-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">
              Chairman Change Requests (Requires Batch Exam Controller Pre-Approval)
            </h2>
            {(isChairman || isAdmin) && (
              <form onSubmit={handleProposeCredits} className="mt-3 flex flex-wrap gap-3 items-center bg-slate-50 p-3 rounded-lg border">
                <span className="text-xs font-semibold text-slate-700">Set Session Required Credits:</span>
                <select value={creditSession} onChange={(e) => setCreditSession(e.target.value)} className="rounded border px-2 py-1.5 text-sm bg-white">
                  {sessions.map((s) => <option key={s.id} value={s.name}>{s.name} (Current: {s.required_credits} Cr.)</option>)}
                </select>
                <input
                  type="number"
                  step="0.5"
                  value={newCredits}
                  onChange={(e) => setNewCredits(e.target.value)}
                  className="w-28 rounded border px-2 py-1.5 text-sm"
                  placeholder="Credits"
                />
                <button type="submit" className="px-3 py-1.5 rounded bg-navy-800 text-white text-xs font-semibold">
                  Submit for Exam Controller Pre-Approval
                </button>
              </form>
            )}
            <div className="mt-4 space-y-2">
              {changeReqs.length === 0 ? (
                <p className="text-sm text-slate-500">No change requests yet.</p>
              ) : (
                changeReqs.map((cr) => (
                  <div key={cr.id} className="p-3 rounded-lg border flex flex-wrap justify-between items-center gap-2 text-sm">
                    <div>
                      <div className="font-semibold text-navy-900">{cr.summary}</div>
                      <div className="text-xs text-slate-500">
                        By {cr.requested_by_name} ({cr.department_code}) &bull; Status: <strong>{cr.status}</strong>
                        {cr.reviewed_by_name ? ` (Reviewed by ${cr.reviewed_by_name})` : ""}
                      </div>
                    </div>
                    {cr.status === "PENDING" && (isExamCtrl || isAdmin) && (
                      <div className="flex gap-2">
                        <button onClick={() => handlePreApprove(cr.id, "approve")} className="px-3 py-1 rounded bg-emerald-700 text-white text-xs font-semibold">
                          Pre-Approve &amp; Apply
                        </button>
                        <button onClick={() => handlePreApprove(cr.id, "reject")} className="px-3 py-1 rounded bg-red-600 text-white text-xs font-semibold">
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* Pending Student & Alumni Registrations */}
        {!isExamCtrl && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">Pending Student &amp; Alumni Registrations ({pending.length})</h2>
            {pending.length === 0 ? (
              <p className="text-sm text-slate-500 mt-2">No matching pending registrations.</p>
            ) : (
              <div className="mt-4 space-y-3">
                {pending.map((u) => (
                  <div key={u.id} className="p-4 rounded-lg border flex flex-wrap justify-between items-center gap-3">
                    <div className="text-sm">
                      <div className="font-bold text-navy-900">{u.full_name} ({u.username})</div>
                      <div className="text-xs text-slate-600">
                        {u.department_code} &bull; {u.email} &bull; Email Verified: <strong>{u.email_verified ? "Yes" : "No"}</strong> &bull; Status: <strong>{u.approval_status}</strong>
                        {u.student_profile_data && <> &bull; Session: {u.student_profile_data.session_name}</>}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => actOnRegistration(u.id, "approve").then(() => { setMsg("Approved!"); loadData(); })} className="px-3 py-1.5 rounded bg-emerald-700 text-white text-xs font-semibold">
                        Approve
                      </button>
                      {user.role !== "REGISTRAR" && (
                        <button onClick={() => actOnRegistration(u.id, "forward_to_register").then(() => { setMsg("Forwarded to Register."); loadData(); })} className="px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold">
                          Forward to Register
                        </button>
                      )}
                      <button onClick={() => actOnRegistration(u.id, "reject").then(() => { setMsg("Rejected."); loadData(); })} className="px-3 py-1.5 rounded bg-red-600 text-white text-xs font-semibold">
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Student ID Card Correction Requests (Departmental Register) */}
        {!isExamCtrl && idCorrections.length > 0 && (
          <section className="bg-white rounded-xl border border-blue-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">
              Student ID Card Corrections &amp; Approvals ({idCorrections.filter((r) => r.status === "PENDING").length} Pending)
            </h2>
            <div className="mt-3 space-y-3">
              {idCorrections.map((req) => (
                <div key={req.id} className="p-4 rounded-lg border flex flex-wrap justify-between items-center gap-3 text-sm">
                  <div className="flex items-center gap-3">
                    {req.proposed_photo_data && (
                      <img src={req.proposed_photo_data} alt={req.student_id} className="w-12 h-14 object-cover rounded border" />
                    )}
                    <div>
                      <div className="font-bold text-navy-900">{req.student_id} — {req.current_full_name}</div>
                      <div className="text-xs text-slate-600">
                        Proposed: Name={req.proposed_full_name || "(same)"} | Father={req.proposed_father_name || "(same)"} | NID={req.proposed_nid_or_birth_id || "(same)"} | Blood={req.proposed_blood_group || "(same)"}
                      </div>
                      <div className="text-xs text-slate-500">Status: <strong>{req.status}</strong> {req.note ? `• Note: ${req.note}` : ""}</div>
                    </div>
                  </div>
                  {req.status === "PENDING" && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => actOnIDCorrection(req.id, "approve").then(() => { setMsg("Student ID card approved & profile updated!"); loadData(); })}
                        className="px-3 py-1.5 rounded bg-emerald-700 text-white text-xs font-semibold"
                      >
                        Approve &amp; Update Profile
                      </button>
                      <button
                        onClick={() => actOnIDCorrection(req.id, "reject").then(() => { setMsg("Correction rejected."); loadData(); })}
                        className="px-3 py-1.5 rounded bg-red-600 text-white text-xs font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Admit Card Fixed Exam Schedule Settings (Chairman / Batch Exam Controller) */}
        {(isChairman || isExamCtrl || isAdmin || user.role === "REGISTRAR") && (
          <section className="bg-white rounded-xl border border-indigo-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">
              Admit Card — Fixed Examination Schedule (Chairman / Exam Controller)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Set the official <strong>Exam Title</strong>, <strong>Exam Held In</strong>, and <strong>Starting Date of Examination</strong> per batch.
              Batches 19th–22nd follow <strong>Jan–Feb &amp; Aug–Sep</strong>; 23rd Batch &amp; onwards follow <strong>Dec &amp; June</strong> (6-month cycle).
              Admit Card approval requests automatically appear 7 days before the exam starts.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErr("");
                setMsg("");
                try {
                  const res = await setSessionExamSchedule({
                    session_name: examDateSession,
                    current_semester_code: examSemCode,
                    exam_title: examTitleInput.trim(),
                    exam_held_in: examHeldInInput.trim(),
                    exam_start_date: examStartDateInput.trim(),
                  });
                  setMsg(res.message || "Fixed Admit Card Examination Schedule updated!");
                  loadData();
                } catch (ex: unknown) {
                  setErr(ex instanceof Error ? ex.message : "Failed to save exam schedule");
                }
              }}
              className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-lg border"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Academic Session / Batch</label>
                <select
                  value={examDateSession}
                  onChange={(e) => {
                    const sn = e.target.value;
                    setExamDateSession(sn);
                    loadSessionPreset(sn, sessions);
                  }}
                  className="w-full rounded border px-2.5 py-1.5 text-sm bg-white"
                >
                  {sessions.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.batch_label ? `${s.batch_label} (${s.name})` : s.name}
                      {s.current_semester_code ? ` — ${s.current_semester_code}` : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Running Semester</label>
                <select
                  value={examSemCode}
                  onChange={(e) => setExamSemCode(e.target.value)}
                  className="w-full rounded border px-2.5 py-1.5 text-sm bg-white"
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
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Starting Date of Examination</label>
                <input
                  type="text"
                  value={examStartDateInput}
                  onChange={(e) => setExamStartDateInput(e.target.value)}
                  placeholder="DD-MM-YYYY (e.g. 31-01-2027)"
                  className="w-full rounded border px-2.5 py-1.5 text-sm bg-white"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Exam Held In</label>
                <input
                  type="text"
                  value={examHeldInInput}
                  onChange={(e) => setExamHeldInInput(e.target.value)}
                  placeholder="e.g. January - February 2027 or December 2026"
                  className="w-full rounded border px-2.5 py-1.5 text-sm bg-white"
                  required
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Official Examination Title (on Admit Card)</label>
                <input
                  type="text"
                  value={examTitleInput}
                  onChange={(e) => setExamTitleInput(e.target.value)}
                  placeholder="e.g. 3rd Year 1st Semester B.Sc. (Engg.) Final Examination, 2026"
                  className="w-full rounded border px-2.5 py-1.5 text-sm bg-white"
                  required
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3 flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                >
                  Save Fixed Admit Card Schedule for Session
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Admit Card Unlock & Alumni Credit Verification */}
        {!isExamCtrl && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">
              Admit Card Unlock &amp; Alumni Credit Verification ({students.length})
            </h2>
            {students.length === 0 ? (
              <p className="text-sm text-slate-500 mt-2">
                No Admit Card or Alumni applications submitted yet. Students appear here only after they apply.
              </p>
            ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="bg-navy-900 text-white">
                    <th className="p-2 text-left">Student</th>
                    <th className="p-2">Dept</th>
                    <th className="p-2">Session</th>
                    <th className="p-2">Earned / Req. Cr.</th>
                    <th className="p-2">Exam Start Date</th>
                    <th className="p-2">Admit Card</th>
                    <th className="p-2">Alumni Check</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((st) => {
                    const sp = st.student_profile_data;
                    if (!sp) return null;
                    const rowExamDate = studentExamDates[sp.student_id] ?? sp.current_exam_start_date ?? "";
                    return (
                      <tr key={st.id} className="border-b">
                        <td className="p-2"><strong>{sp.student_id}</strong> — {st.full_name}</td>
                        <td className="p-2 text-center">{st.department_code}</td>
                        <td className="p-2 text-center">{sp.session_name}</td>
                        <td className="p-2 text-center">{sp.total_earned_credit.toFixed(2)} / {sp.required_credits.toFixed(2)}</td>
                        <td className="p-2 text-center">
                          <input
                            type="text"
                            value={rowExamDate}
                            onChange={(e) =>
                              setStudentExamDates((prev) => ({ ...prev, [sp.student_id]: e.target.value }))
                            }
                            placeholder="DD-MM-YYYY"
                            className="w-28 rounded border border-slate-300 px-2 py-1 text-xs text-center"
                          />
                        </td>
                        <td className="p-2 text-center">
                          {sp.admit_card_approved ? (
                            <button onClick={() => actOnAdmitCard(sp.student_id, "lock").then(() => loadData())} className="px-2.5 py-1 rounded bg-amber-600 text-white text-xs">
                              Approved (Lock)
                            </button>
                          ) : sp.ucam_registered ? (
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                onClick={() =>
                                  actOnAdmitCard(sp.student_id, "approve", "", rowExamDate)
                                    .then(() => { setMsg("Admit Card approved with Examination Starting Date!"); loadData(); })
                                    .catch((e) => setErr(e.message))
                                }
                                className="px-2.5 py-1 rounded bg-emerald-700 text-white text-xs"
                              >
                                Approve Admit
                              </button>
                              <button
                                onClick={() => {
                                  setRejectComment(sp.admit_card_rejection_comment || "");
                                  setRejectModal({ type: "admit", studentId: sp.student_id, studentName: st.full_name });
                                }}
                                className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Not Applied</span>
                          )}
                          {sp.admit_card_rejected && (
                            <div className="text-[11px] text-red-700 mt-1">
                              Rejected: {sp.admit_card_rejection_comment}
                            </div>
                          )}
                        </td>
                        <td className="p-2 text-center">
                          {sp.is_alumni ? (
                            <span className="text-emerald-700 font-semibold text-xs">Verified Alumni</span>
                          ) : sp.alumni_requested ? (
                            <div className="flex flex-wrap items-center justify-center gap-1.5">
                              <button
                                onClick={() => actOnAlumni(sp.student_id, "approve").then(() => { setMsg("Alumni verified!"); loadData(); }).catch((e) => setErr(e.message))}
                                className="px-2.5 py-1 rounded bg-navy-800 text-white text-xs"
                              >
                                Verify Alumni
                              </button>
                              <button
                                onClick={() => {
                                  setRejectComment(sp.alumni_rejection_comment || "");
                                  setRejectModal({ type: "alumni", studentId: sp.student_id, studentName: st.full_name });
                                }}
                                className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white text-xs"
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Not Applied</span>
                          )}
                          {sp.alumni_rejected && (
                            <div className="text-[11px] text-red-700 mt-1">
                              Rejected: {sp.alumni_rejection_comment}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
          </section>
        )}

        {/* Create Role Accounts (Admin -> Chairman/Provost; Chairman -> Dept Roles) */}
        {(isAdmin || isChairman) && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">
              {isAdmin ? "Create Chairman, Hall Provost & Departmental Accounts" : "Create Departmental Faculty & Staff Accounts"}
            </h2>
            <form onSubmit={handleCreateStaff} className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
              <select value={newAcc.role} onChange={(e) => setNewAcc({ ...newAcc, role: e.target.value })} className="rounded-lg border px-3 py-2 text-sm bg-white">
                {isAdmin && <option value="CHAIRMAN">Department Chairman</option>}
                {isAdmin && <option value="HALL_PROVOST">Hall Provost</option>}
                <option value="TEACHER">Teacher</option>
                <option value="EXAM_CONTROLLER">Batch Exam Controller (Teacher)</option>
                <option value="LIBRARIAN">Seminar Librarian</option>
                <option value="REGISTRAR">Departmental Register</option>
              </select>
              {isAdmin && (
                <select value={newAcc.department_code} onChange={(e) => setNewAcc({ ...newAcc, department_code: e.target.value })} className="rounded-lg border px-3 py-2 text-sm bg-white">
                  {departments.map((d) => <option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
                </select>
              )}
              <input placeholder="Full Name *" value={newAcc.full_name} onChange={(e) => setNewAcc({ ...newAcc, full_name: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" required />
              <input placeholder="Username *" value={newAcc.username} onChange={(e) => setNewAcc({ ...newAcc, username: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" required />
              <input type="email" placeholder="Email" value={newAcc.email} onChange={(e) => setNewAcc({ ...newAcc, email: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" />
              <input type="password" placeholder="Password *" value={newAcc.password} onChange={(e) => setNewAcc({ ...newAcc, password: e.target.value })} className="rounded-lg border px-3 py-2 text-sm" required />
              <button type="submit" className="md:col-span-3 py-2 rounded-lg bg-navy-800 text-white text-sm font-semibold">
                Create Account
              </button>
            </form>
          </section>
        )}

        {/* Weekly Admin Activity Log (Sent to Department Chairman for Recheck) */}
        {(isChairman || isAdmin) && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900">
              Weekly System Admin Audit Log (For Chairman Recheck — Last 7 Days)
            </h2>
            <div className="mt-3 space-y-2 text-xs">
              {adminLogs.length === 0 ? (
                <p className="text-slate-500">No System Admin actions recorded in the last 7 days.</p>
              ) : (
                adminLogs.map((log) => (
                  <div key={log.id} className="p-2.5 rounded bg-slate-50 border flex justify-between">
                    <span><strong>{log.action}</strong> on <code>{log.target}</code> by {log.actor_name}</span>
                    <span className="text-slate-400">{new Date(log.created_at).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* Reject & Advise Comment Modal */}
        {rejectModal && (
          <div
            onClick={() => { setRejectModal(null); setRejectComment(""); }}
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4"
            >
              <div>
                <h3 className="text-lg font-bold text-red-700">
                  Reject {rejectModal.type === "admit" ? "Admit Card" : "Alumni Verification"}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Student: <strong>{rejectModal.studentId} — {rejectModal.studentName}</strong>
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Advisory Comment (Required — shown to student so they can fix &amp; reapply) *
                </label>
                <textarea
                  rows={3}
                  value={rejectComment}
                  onChange={(e) => setRejectComment(e.target.value)}
                  placeholder={
                    rejectModal.type === "admit"
                      ? "Explain what needs to be corrected (e.g., upload clearer passport photo or verify UCAM courses)..."
                      : "Explain why Alumni verification was rejected (e.g., missing required credits or clearance)..."
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => { setRejectModal(null); setRejectComment(""); }}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  onClick={async () => {
                    if (!rejectComment.trim()) {
                      setErr("Please enter an advisory comment before rejecting.");
                      return;
                    }
                    setErr("");
                    try {
                      if (rejectModal.type === "admit") {
                        await actOnAdmitCard(rejectModal.studentId, "reject", rejectComment.trim());
                        setMsg(`Admit Card rejected for ${rejectModal.studentId}. Student can review your comment and reapply.`);
                      } else {
                        await actOnAlumni(rejectModal.studentId, "reject", rejectComment.trim());
                        setMsg(`Alumni verification rejected for ${rejectModal.studentId}. Student can review your comment and reapply.`);
                      }
                      setRejectModal(null);
                      setRejectComment("");
                      loadData();
                    } catch (e: unknown) {
                      setErr(e instanceof Error ? e.message : "Rejection failed");
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
                >
                  Confirm Rejection
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}