"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import {
  actOnConsultationBooking,
  addConsultationSlot,
  bookConsultationSlot,
  CampusUser,
  ConsultationBookingItem,
  ConsultationSlotItem,
  getConsultations,
  getMe,
} from "@/lib/api";

export default function ConsultationsPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [slots, setSlots] = useState<ConsultationSlotItem[]>([]);
  const [bookings, setBookings] = useState<ConsultationBookingItem[]>([]);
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

  if (!user && !err) return <div className="p-8 text-slate-600">Loading Consultation Hours...</div>;

  const isStudentOrAlumni = user ? ["STUDENT", "ALUMNI"].includes(user.role) : false;
  const isTeacher = user ? ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN"].includes(user.role) : false;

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

        {/* STUDENT / ALUMNI POV: Available Teacher Slots -> Book Slot */}
        {isStudentOrAlumni && (
          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {slots.map((s) => (
              <div key={s.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div>
                  <h3 className="font-bold text-navy-900 text-sm">{s.teacher_name}</h3>
                  <p className="text-xs text-slate-600 mt-1">{s.day_of_week} &bull; {s.time_range}</p>
                  <p className="text-xs text-slate-500">Room: {s.room}</p>
                </div>
                <div className="flex gap-2">
                  <input
                    value={topicBySlot[s.id] || ""}
                    onChange={(e) => setTopicBySlot({ ...topicBySlot, [s.id]: e.target.value })}
                    placeholder="Short query topic (optional)"
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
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

        {/* TEACHER POV: Add Own Slot */}
        {isTeacher && (
          <form onSubmit={handleAddSlot} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3">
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
                          : b.status === "REJECTED"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {b.status}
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
