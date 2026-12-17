"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import { actOnAdmitCard, actOnAlumni, CampusUser, CTOverviewItem, getCTMarksOverview, getMe, SemesterResult, submitAdmitCardInfo, updateStudentIDCard } from "@/lib/api";

export default function StudentProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [selectedSem, setSelectedSem] = useState<SemesterResult | null>(null);
  const [docMode, setDocMode] = useState<"none" | "marksheet" | "admit" | "idcard">("none");
  const [statusMsg, setStatusMsg] = useState("");
  const [showCorrectForm, setShowCorrectForm] = useState(false);
  const [showAdmitForm, setShowAdmitForm] = useState(false);
  const [admitForm, setAdmitForm] = useState({ father_name: "", regular_courses: "", backlog_courses: "", special_courses: "" });
  const [corrForm, setCorrForm] = useState({ full_name: "", father_name: "", nid_or_birth_id: "", blood_group: "", note: "" });
  const [uploadedPhoto, setUploadedPhoto] = useState("");
  const [publishedCTs, setPublishedCTs] = useState<CTOverviewItem[]>([]);
  const [ctSemester, setCtSemester] = useState<string>("3Y1S");

  function reload() {
    getMe()
      .then((u) => { setUser(u); setUploadedPhoto(u.photo_data || ""); setCorrForm({ full_name: u.full_name, father_name: u.father_name || "", nid_or_birth_id: u.nid_or_birth_id || "", blood_group: u.blood_group || "", note: "" }); setAdmitForm({ father_name: u.father_name || "", regular_courses: u.student_profile_data?.regular_courses || "", backlog_courses: u.student_profile_data?.backlog_courses || "", special_courses: u.student_profile_data?.special_courses || "" }); })
      .catch(() => router.push("/login"));
    getCTMarksOverview()
      .then((res) => setPublishedCTs(res.items || []))
      .catch(() => setPublishedCTs([]));
  }

  useEffect(() => {
    reload();
  }, []);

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
                <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 max-w-xs">
                  <strong>Alumni Rejected:</strong> {sp.alumni_rejection_comment}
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
            <div className="mt-3 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <strong>Admit Card Application Rejected:</strong> {sp.admit_card_rejection_comment} — Please update your details/photo and click{" "}
              <strong>Reapply</strong> above.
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
              <div className="md:col-span-2">
                <label className="font-semibold text-slate-700 block mb-1">Regular Course Codes (comma separated, up to 13)</label>
                <input value={admitForm.regular_courses} onChange={(e) => setAdmitForm({ ...admitForm, regular_courses: e.target.value })} placeholder="CSE2201,CSE2202,CSE2203..." className="w-full border rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Backlog Course Codes (comma separated, optional)</label>
                <input value={admitForm.backlog_courses} onChange={(e) => setAdmitForm({ ...admitForm, backlog_courses: e.target.value })} placeholder="e.g. CSE1109" className="w-full border rounded px-2.5 py-1.5" />
              </div>
              <div>
                <label className="font-semibold text-slate-700 block mb-1">Special Course Codes (comma separated, optional)</label>
                <input value={admitForm.special_courses} onChange={(e) => setAdmitForm({ ...admitForm, special_courses: e.target.value })} placeholder="Optional" className="w-full border rounded px-2.5 py-1.5" />
              </div>
              <div className="md:col-span-2 flex justify-end">
                <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white font-semibold">
                  Save Admit Card Info &amp; Photo (Confirm UCAM Registration)
                </button>
              </div>
            </form>
          )}
        </section>

        {/* 2.5 Published CT Marks (My Session Only — Default: Current Semester 3Y1S) */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-3">
            <div>
              <h2 className="text-lg font-bold text-navy-900">
                Published CT Marks ({sp.batch_label || sp.session_name} &bull; {sp.session_name})
              </h2>
              <p className="text-xs text-slate-500">
                Showing <strong>{ctSemester === "ALL" ? "All Semesters" : ctSemester === "3Y1S" ? "Current Semester (3Y1S)" : ctSemester}</strong> published CT marks. Switch semester to view previous CT marks.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={ctSemester}
                onChange={(e) => setCtSemester(e.target.value)}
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
              <a
                href="/marks"
                className="px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
              >
                View Full Class Sheet &amp; PDF
              </a>
            </div>
          </div>
          {(() => {
            const filteredCTs = ctSemester === "ALL"
              ? publishedCTs
              : publishedCTs.filter((ct) => ct.semester_code === ctSemester);
            if (filteredCTs.length === 0) {
              return (
                <p className="text-xs text-slate-500">
                  No CT marks published yet for <strong>{ctSemester === "ALL" ? "your session" : ctSemester}</strong>.
                </p>
              );
            }
            return (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#0B1650] text-white">
                      <th className="p-2.5 text-left">Sem</th>
                      <th className="p-2.5 text-left">Course</th>
                      <th className="p-2.5 text-left">Examiner</th>
                      <th className="p-2.5 text-center">Participation (10%)</th>
                      <th className="p-2.5 text-center">CT / HW / Assign. (30%)</th>
                      <th className="p-2.5 text-center">Total (40%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCTs.map((ct) => (
                      <tr key={ct.id} className="border-b bg-white">
                        <td className="p-2.5 text-xs font-semibold text-slate-500">{ct.semester_code}</td>
                        <td className="p-2.5 font-semibold text-navy-900">
                          {ct.course_code} — {ct.course_title}
                        </td>
                        <td className="p-2.5 text-slate-700">{ct.examiner_name}</td>
                        <td className="p-2.5 text-center font-semibold">{ct.class_participation ?? "—"}</td>
                        <td className="p-2.5 text-center font-semibold">{ct.ct_hw_assignment ?? "—"}</td>
                        <td className="p-2.5 text-center font-bold text-emerald-700">
                          {ct.total_marks ?? "—"} / {ct.full_marks}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })()}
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
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50 print:hidden">
          <div className="bg-white rounded-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-xl">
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

      {/* Printable Official MBSTU E-Marksheet (Regular & Backlog) */}
      {docMode === "marksheet" && selectedSem && (
        <div className="fixed inset-0 bg-white z-50 overflow-y-auto p-6">
          <div className="max-w-4xl mx-auto border border-slate-400 p-8 bg-white">
            <div className="flex justify-between mb-4 print:hidden">
              <button onClick={() => setDocMode("none")} className="px-3 py-1.5 rounded border text-sm">Back</button>
              <button onClick={() => window.print()} className="px-4 py-1.5 rounded bg-navy-800 text-white text-sm font-semibold">Print / Save as PDF</button>
            </div>
            <div className="flex justify-between items-start text-xs">
              <div>
                <div className="font-bold">Sl. No. {selectedSem.serial_no}</div>
                <div className="mt-2 text-[10px] text-slate-600 leading-tight">
                  LG = Letter Grade | GP = Grade Point<br />
                  GPA = TPS / CE | CGPA = Cumulative GPA
                </div>
              </div>
              <div className="text-center flex-1 px-4">
                <img src="/mbstu-logo.png" alt="MBSTU Logo" className="w-12 h-12 mx-auto mb-1 object-contain" /><div className="text-base font-bold">Mawlana Bhashani Science and Technology University, Tangail, Bangladesh</div>
                <div className="font-semibold mt-1">Grade sheet for</div>
                <div className="font-medium">{selectedSem.exam_title}</div>
                <div>Held In: {selectedSem.held_in}</div>
                <div className="mt-1">Department: {user.department_name || "Computer Science and Engineering (CSE)"}</div>
                <div>Faculty: Engineering</div>
                <div className="mt-1 font-semibold">Name of the Candidate: {user.full_name}</div>
                <div className="font-semibold">Student ID: {sp.student_id} &nbsp;&nbsp; Session: {sp.session_name}</div>
              </div>
              <table className="text-[9px] border border-slate-500 border-collapse">
                <thead><tr><th className="border px-1">Marks</th><th className="border px-1">GP</th><th className="border px-1">LG</th></tr></thead>
                <tbody>
                  {[["80%+", "4.00", "A+"], ["75-79%", "3.75", "A"], ["70-74%", "3.50", "A-"], ["65-69%", "3.25", "B+"], ["60-64%", "3.00", "B"], ["55-59%", "2.75", "B-"], ["50-54%", "2.50", "C+"], ["45-49%", "2.25", "C"], ["40-44%", "2.00", "D"], ["<40%", "0.00", "F"]].map(([m, g, l]) => (
                    <tr key={l}><td className="border px-1">{m}</td><td className="border px-1 text-center">{g}</td><td className="border px-1 text-center">{l}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>

            <table className="w-full mt-5 text-xs border-collapse border border-slate-700">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-700 p-1.5">Course Code</th>
                  <th className="border border-slate-700 p-1.5 text-left">Course Title</th>
                  <th className="border border-slate-700 p-1.5">Credit Hour(s)</th>
                  <th className="border border-slate-700 p-1.5">LG</th>
                  <th className="border border-slate-700 p-1.5">GP</th>
                  <th className="border border-slate-700 p-1.5">GPA</th>
                </tr>
              </thead>
              <tbody>
                {selectedSem.course_grades.map((cg, idx) => (
                  <tr key={cg.id}>
                    <td className="border border-slate-700 p-1.5 text-center">{cg.course_code}</td>
                    <td className="border border-slate-700 p-1.5">{cg.course_title}</td>
                    <td className="border border-slate-700 p-1.5 text-center">{cg.credit}</td>
                    <td className="border border-slate-700 p-1.5 text-center font-semibold">{cg.letter_grade}</td>
                    <td className="border border-slate-700 p-1.5 text-center">{cg.grade_point}</td>
                    {idx === 0 && (
                      <td rowSpan={selectedSem.course_grades.length} className="border border-slate-700 p-2 text-center font-bold text-sm">
                        {selectedSem.gpa}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="mt-6 flex justify-between text-xs items-end">
              <div>
                <div>Date of Publication: {selectedSem.publication_date}</div>
                <div className="mt-1">Date of Issue: {new Date().toLocaleDateString("en-GB").replaceAll("/", ".")}</div>
              </div>
              <div>
                <div>Credits Taken: <strong>{selectedSem.credits_taken}</strong></div>
                <div>Credits Earned: <strong>{selectedSem.credits_earned}</strong></div>
                <div>CGPA: <strong>{selectedSem.cgpa}</strong></div>
              </div>
              <div className="text-center">
                <div className="border-t border-slate-700 pt-1 px-4 font-semibold">Deputy Controller of Examinations</div>
                <div>MBSTU</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable MBSTU Admit Card — Exact Official Layout */}
      {docMode === "admit" && (() => {
        const regList = (sp.regular_courses || "").split(",").map((s) => s.trim()).filter(Boolean);
        const blList = (sp.backlog_courses || "").split(",").map((s) => s.trim()).filter(Boolean);
        const spList = (sp.special_courses || "").split(",").map((s) => s.trim()).filter(Boolean);
        const slot = (arr: string[], i: number) => arr[i] || "........................";
        return (
          <div className="fixed inset-0 bg-white z-50 overflow-y-auto p-6">
            <div className="max-w-3xl mx-auto border border-slate-400 p-8 bg-white text-slate-900">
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
        <div className="fixed inset-0 bg-slate-100 z-50 overflow-y-auto p-6">
          <div className="max-w-2xl mx-auto space-y-6">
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
                  const res = await updateStudentIDCard({ mode: "correction_request", ...corrForm, photo_data: uploadedPhoto });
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
                  <input value={corrForm.blood_group} onChange={(e) => setCorrForm({ ...corrForm, blood_group: e.target.value })} placeholder="Correct Blood Group" className="border rounded px-2.5 py-1.5" />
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
                  <div>Blood Group : {user.blood_group || "N/A"}</div>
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