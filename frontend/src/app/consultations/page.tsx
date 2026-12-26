"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  actOnConsultationBooking,
  addConsultationSlot,
  bookConsultationSlot,
  cancelConsultationSlot,
  CampusUser,
  ConsultationBookingItem,
  ConsultationSlotItem,
  deleteConsultationSlot,
  getConsultations,
  getMe,
  ProjectAllocationItem,
} from "@/lib/api";

export default function ConsultationsPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [slots, setSlots] = useState<ConsultationSlotItem[]>([]);
  const [bookings, setBookings] = useState<ConsultationBookingItem[]>([]);
  const [myProjects, setMyProjects] = useState<ProjectAllocationItem[]>([]);
  const [supervisedProjects, setSupervisedProjects] = useState<ProjectAllocationItem[]>([]);
  const [projectSessionFilter, setProjectSessionFilter] = useState("ALL");
  const [topicBySlot, setTopicBySlot] = useState<Record<number, string>>({});
  const [newSlot, setNewSlot] = useState({ day_of_week: "Thursday", time_range: "2:00 PM - 3:00 PM", room: "Room 338" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function loadAll() {
    Promise.all([getMe(), getConsultations()])
      .then(([u, data]) => {
        setUser(u);
        setSlots(data.slots || []);
        setBookings(data.bookings || []);
        setMyProjects(data.my_project_allocations || []);
        setSupervisedProjects(data.supervised_projects || []);
      })
      .catch((e) => {
        if (e.message?.includes("only available")) {
          setErr(e.message);
        } else {
          router.push("/login");
        }
      });
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user && !err) return <CampusLoader variant="orbit" fullScreen label="Loading Consultation Hours..." sublabel="Matching project supervisors & course teachers" />;

  const isStudentOrAlumni = user ? ["STUDENT", "ALUMNI"].includes(user.role) : false;
  const isTeacher = user ? ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN"].includes(user.role) : false;
  const mySlots = isTeacher ? slots.filter((s) => s.is_active !== false) : [];
  const cancellationNotices = isStudentOrAlumni ? bookings.filter((b) => b.status === "CANCELLED") : [];

  async function handleBook(slotId: number) {
    setErr("");
    setMsg("");
    try {
      await bookConsultationSlot(slotId, topicBySlot[slotId] || "");
      setTopicBySlot({ ...topicBySlot, [slotId]: "" });
      setMsg("Consultation slot requested! Waiting for teacher approval.");
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not book slot");
    }
  }

  async function handleAddSlot(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    try {
      await addConsultationSlot(newSlot.day_of_week, newSlot.time_range, newSlot.room);
      setMsg("Consultation slot added!");
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not add slot");
    }
  }

  async function handleCancelSlot(slot: ConsultationSlotItem) {
    const booked = slot.active_bookings || [];
    const warning = booked.length
      ? `Cancel this consultation slot? ${booked.length === 1 ? "The student who booked it" : `${booked.length} students who booked it`} will be notified that you canceled it.`
      : "Cancel this consultation slot? No one has booked it.";
    if (!window.confirm(warning)) return;
    setErr("");
    setMsg("");
    try {
      const res = await cancelConsultationSlot(slot.id);
      setMsg(
        res.notified_count > 0
          ? `Consultation slot canceled. ${res.notified_count === 1 ? "The student has" : `${res.notified_count} students have`} been notified.`
          : "Consultation slot canceled."
      );
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not cancel slot");
    }
  }

  async function handleReview(bookingId: number, action: "approve" | "reject" | "cancel") {
    setErr("");
    setMsg("");
    try {
      await actOnConsultationBooking(bookingId, action);
      setMsg(
        action === "approve"
          ? "Consultation booking approved!"
          : action === "cancel"
          ? "Consultation request cancelled."
          : "Consultation booking rejected."
      );
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Action failed");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {user && <TopNav user={user} />}
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Teacher Consultation Hours</h1>
          <p className="text-xs text-slate-500 mt-1">
            Between Students / Alumni and Teachers &mdash; Student books a slot, Teacher approves.
          </p>
        </div>

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {isStudentOrAlumni && cancellationNotices.length > 0 && (
          <section className="bg-amber-50 border border-amber-300 rounded-xl p-5 space-y-2">
            <h2 className="text-sm font-bold text-amber-950">Notifications</h2>
            {cancellationNotices.map((b) => (
              <p key={b.id} className="text-xs text-amber-950">
                <strong>{b.teacher_name}</strong> has canceled the Consultation Slot ({b.day_of_week} &bull; {b.time_range} &bull; {b.room}).
              </p>
            ))}
          </section>
        )}

        {/* STUDENT / ALUMNI POV: Available Teacher Slots (Priority: Project Supervisor & Current Semester Teachers) */}
        {isStudentOrAlumni && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {slots.map((s) => (
              <div
                key={s.id}
                className={`rounded-xl border p-5 shadow-sm space-y-3 ${
                  s.is_my_project_supervisor
                    ? "bg-amber-50/50 border-amber-300 ring-1 ring-amber-200"
                    : s.is_my_course_teacher
                    ? "bg-blue-50/30 border-blue-200"
                    : "bg-white border-slate-200"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-bold text-navy-900 text-sm">{s.teacher_name}</h3>
                    {s.is_my_project_supervisor && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-200 text-amber-950 font-bold">
                        Your Project Supervisor
                      </span>
                    )}
                    {s.is_my_course_teacher && s.linked_courses && s.linked_courses.length > 0 && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 font-semibold">
                        Your Course: {s.linked_courses.join(", ")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{s.day_of_week} &bull; {s.time_range}</p>
                  <p className="text-xs text-slate-500">Room: {s.room}</p>
                </div>
                <div className="flex gap-2">
                  <input
                    value={topicBySlot[s.id] || ""}
                    onChange={(e) => setTopicBySlot({ ...topicBySlot, [s.id]: e.target.value })}
                    placeholder={
                      s.is_my_project_supervisor
                        ? "e.g. CSE3116 Project progress discussion"
                        : "Short query topic (optional)"
                    }
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                  <button
                    onClick={() => handleBook(s.id)}
                    className="px-4 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Book Slot
                  </button>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* TEACHER POV: My Supervised Project Students (Sortable/Filterable by Session & Semester: 2Y1S, 3Y1S, etc.) */}
        {isTeacher && supervisedProjects.length > 0 && (() => {
          const sessionOptions = Array.from(
            new Set(supervisedProjects.map((p) => `${p.session_name}|${p.semester_code}|${p.course_code}`))
          );
          const filteredProjects =
            projectSessionFilter === "ALL"
              ? supervisedProjects
              : supervisedProjects.filter(
                  (p) => `${p.session_name}|${p.semester_code}|${p.course_code}` === projectSessionFilter
                );
          return (
            <section className="bg-white rounded-xl border border-indigo-200 p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    My Project Supervision Students ({filteredProjects.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Students allocated under your supervision (Software Development Project-I / II &amp; Industrial Tour). Sort by Session / Semester:
                  </p>
                </div>
                <select
                  value={projectSessionFilter}
                  onChange={(e) => setProjectSessionFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900"
                >
                  <option value="ALL">All Sessions ({supervisedProjects.length})</option>
                  {sessionOptions.map((opt) => {
                    const [sess, sem, code] = opt.split("|");
                    return (
                      <option key={opt} value={opt}>
                        {sem} &bull; Session {sess} ({code})
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {filteredProjects.map((p) => (
                  <div key={p.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-navy-900">{p.student_id}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-semibold">
                        {p.semester_code} &bull; {p.course_code}
                      </span>
                    </div>
                    <div className="font-medium text-slate-800 mt-1">{p.student_name}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {p.batch_label || p.session_name} ({p.session_name})
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })()}

        {/* TEACHER POV: Add & Manage Own Slots */}
        {isTeacher && (
          <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <form onSubmit={handleAddSlot} className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                value={newSlot.day_of_week}
                onChange={(e) => setNewSlot({ ...newSlot, day_of_week: e.target.value })}
                placeholder="Day (e.g. Sunday)"
                className="rounded-lg border px-3 py-2 text-sm"
                required
              />
              <input
                value={newSlot.time_range}
                onChange={(e) => setNewSlot({ ...newSlot, time_range: e.target.value })}
                placeholder="Time (e.g. 2:00 PM - 3:30 PM)"
                className="rounded-lg border px-3 py-2 text-sm"
                required
              />
              <input
                value={newSlot.room}
                onChange={(e) => setNewSlot({ ...newSlot, room: e.target.value })}
                placeholder="Room (e.g. Room 338)"
                className="rounded-lg border px-3 py-2 text-sm"
                required
              />
              <button type="submit" className="rounded-lg bg-navy-800 text-white text-sm font-semibold">
                + Add Consultation Slot
              </button>
            </form>
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                My Added Consultation Slots
              </h3>
              {slots.filter((s) => s.teacher === user?.id || s.teacher_name.toLowerCase() === user?.full_name.toLowerCase()).length === 0 ? (
                <p className="text-xs text-slate-500">You have not added any consultation slots yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {slots
                    .filter((s) => s.teacher === user?.id || s.teacher_name.toLowerCase() === user?.full_name.toLowerCase())
                    .map((s) => {
                      const count = s.bookings_count || 0;
                      return (
                        <div key={s.id} className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs flex flex-wrap justify-between items-center gap-2">
                          <div>
                            <div className="font-bold text-navy-900">{s.day_of_week} &bull; {s.time_range}</div>
                            <div className="text-slate-500">
                              Room: {s.room} &bull;{" "}
                              <span className={count > 0 ? "text-amber-700 font-semibold" : "text-emerald-700 font-semibold"}>
                                {count > 0 ? `${count} student(s) booked` : "No bookings yet"}
                              </span>
                            </div>
                          </div>
                          <button
                            onClick={async () => {
                              const res = await deleteConsultationSlot(s.id);
                              setMsg(res.message || "Consultation slot cancelled.");
                              loadAll();
                            }}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold"
                          >
                            {count > 0 ? "Cancel Slot & Notify" : "Cancel Slot"}
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          </section>
        )}

        {isTeacher && (
          <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <h2 className="text-lg font-bold text-navy-900 mb-1">My Consultation Slots</h2>
            <p className="text-xs text-slate-500 mb-3">
              Cancel an open slot anytime. If a student has booked it, canceling still removes the slot and notifies that student.
            </p>
            {mySlots.length === 0 ? (
              <p className="text-xs text-slate-500">You have not added any consultation slots yet.</p>
            ) : (
              <div className="space-y-2.5">
                {mySlots.map((s) => {
                  const booked = s.active_bookings || [];
                  return (
                    <div key={s.id} className="p-3.5 rounded-lg border flex flex-wrap justify-between items-center gap-3 text-xs">
                      <div>
                        <div className="font-bold text-navy-900 text-sm">
                          {s.day_of_week} &bull; {s.time_range}
                        </div>
                        <div className="text-slate-600 mt-0.5">Room: {s.room}</div>
                        {booked.length === 0 ? (
                          <div className="text-slate-500 mt-1">No one has booked this slot.</div>
                        ) : (
                          <div className="mt-1 space-y-0.5">
                            {booked.map((bk) => (
                              <div key={bk.id} className="text-amber-800">
                                Booked by {bk.requester_name}
                                {bk.requester_username ? ` (${bk.requester_username})` : ""} &bull; {bk.status}
                                {bk.topic ? ` • Topic: "${bk.topic}"` : ""}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => handleCancelSlot(s)}
                        className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
                      >
                        Cancel Slot
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* BOOKINGS LIST (Student's requests OR Teacher's approval queue) */}
        <section className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <h2 className="text-lg font-bold text-navy-900 mb-3">
            {isStudentOrAlumni ? "My Consultation Requests" : "Student / Alumni Slot Requests"}
          </h2>
          {bookings.length === 0 ? (
            <p className="text-xs text-slate-500">No consultation requests yet.</p>
          ) : (
            <div className="space-y-2.5">
              {bookings.map((b) => (
                <div key={b.id} className="p-3.5 rounded-lg border flex flex-wrap justify-between items-center gap-3 text-xs">
                  <div>
                    <div className="font-bold text-navy-900 text-sm">
                      {isStudentOrAlumni ? b.teacher_name : `${b.requester_name} (${b.requester_username} • ${b.requester_role})`}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      {b.day_of_week} &bull; {b.time_range} &bull; {b.room}
                      {b.topic ? ` • Topic: "${b.topic}"` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full font-bold text-[11px] ${
                        b.status === "APPROVED"
                          ? "bg-emerald-100 text-emerald-800"
                          : b.status === "REJECTED" || b.status === "CANCELLED"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {b.status === "CANCELLED" ? "CANCELED" : b.status}
                    </span>
                    {isStudentOrAlumni && b.status === "PENDING" && (
                      <button
                        onClick={() => handleReview(b.id, "cancel")}
                        className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
                      >
                        Cancel Request
                      </button>
                    )}
                    {(isTeacher || user?.role === "SUPER_ADMIN") && b.status === "PENDING" && (
                      <>
                        <button
                          onClick={() => handleReview(b.id, "approve")}
                          className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleReview(b.id, "reject")}
                          className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
