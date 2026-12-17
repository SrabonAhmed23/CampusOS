"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import TopNav from "@/components/TopNav";
import { CampusUser, CourseItem, getCourses, getMe } from "@/lib/api";

interface Material {
  id: number;
  courseCode: string;
  courseLabel: string;
  title: string;
  type: "Slide" | "Assignment";
  teacher: string;
  date: string;
}

const INITIAL_MATERIALS: Material[] = [
  {
    id: 1,
    courseCode: "CSE2205",
    courseLabel: "CSE2205 — Object Oriented Analysis and Design",
    title: "Lecture 04 — UML Class & Sequence Diagrams.pdf",
    type: "Slide",
    teacher: "Shisir Mia",
    date: "Today",
  },
  {
    id: 2,
    courseCode: "CSE2201",
    courseLabel: "CSE2201 — Algorithm Design & Analysis",
    title: "Assignment 02 — Dijkstra & Bellman-Ford",
    type: "Assignment",
    teacher: "Professor Dr. Md. Sazzad Hossain",
    date: "Due in 3 days",
  },
  {
    id: 3,
    courseCode: "CSE2203",
    courseLabel: "CSE2203 — Database Management Systems",
    title: "Lecture 06 — Normalization (1NF to BCNF).pdf",
    type: "Slide",
    teacher: "Professor Dr. Mostofa Kamal Nasir",
    date: "Yesterday",
  },
  {
    id: 4,
    courseCode: "CSE1109",
    courseLabel: "CSE1109 — Chemistry",
    title: "Backlog Revision Sheet — Chemical Bonding & Electrochemistry.pdf",
    type: "Slide",
    teacher: "Professor Dr. Mohammad Idrish Ali",
    date: "Backlog Stream",
  },
];

function parseCourseCodes(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
}

export default function ClassroomPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [materials, setMaterials] = useState<Material[]>(INITIAL_MATERIALS);
  const [streamTab, setStreamTab] = useState<"regular" | "backlog">("regular");
  const [selectedCode, setSelectedCode] = useState<string>("ALL");

  // Teacher post form
  const [postCourse, setPostCourse] = useState("CSE2205");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<"Slide" | "Assignment">("Slide");

  useEffect(() => {
    Promise.all([getMe(), getCourses()])
      .then(([u, cList]) => {
        setUser(u);
        setCourses(cList);
      })
      .catch(() => router.push("/login"));
  }, [router]);

  if (!user) return <div className="p-8 text-slate-600">Loading Smart Classroom...</div>;

  const isTeacher = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const sp = user.student_profile_data;
  const ucamVerified = isTeacher || Boolean(sp?.ucam_registered);

  const regularCodes = parseCourseCodes(sp?.regular_courses);
  const backlogCodes = parseCourseCodes(sp?.backlog_courses);

  const courseMap = new Map(courses.map((c) => [c.code.toUpperCase(), c]));
  const activeTabCodes = streamTab === "regular" ? regularCodes : backlogCodes;

  // Filter materials by student's UCAM-enrolled courses (or all for Teachers)
  const visibleMaterials = materials.filter((m) => {
    const code = m.courseCode.toUpperCase();
    if (!isTeacher) {
      if (!activeTabCodes.includes(code)) return false;
    }
    if (selectedCode !== "ALL" && code !== selectedCode) return false;
    return true;
  });

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !user) return;
    const cObj = courseMap.get(postCourse.toUpperCase());
    setMaterials([
      {
        id: Date.now(),
        courseCode: postCourse.toUpperCase(),
        courseLabel: cObj ? `${cObj.code} — ${cObj.title}` : postCourse,
        title: title.trim(),
        type,
        teacher: user.full_name,
        date: "Just now",
      },
      ...materials,
    ]);
    setTitle("");
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Smart Classroom</h1>
            <p className="text-xs text-slate-500 mt-1">
              Course streams separated by Current Semester &amp; Enrolled Backlog Courses, verified via UCAM Registration.
            </p>
          </div>
          {!isTeacher && sp && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                ucamVerified ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
              }`}
            >
              {ucamVerified
                ? `UCAM Enrollment Verified (${sp.session_name})`
                : "UCAM Registration Not Verified"}
            </span>
          )}
        </div>

        {/* UCAM Verification Gate for Students */}
        {!ucamVerified ? (
          <section className="bg-amber-50 border border-amber-300 rounded-xl p-6 space-y-3">
            <h2 className="text-lg font-bold text-amber-950">UCAM Registration Verification Required</h2>
            <p className="text-sm text-amber-900">
              Your Smart Classroom course streams are locked until your current semester &amp; backlog course enrollment is verified through{" "}
              <a
                href="http://ucam.mbstu.ac.bd/Security/Login.aspx"
                target="_blank"
                rel="noreferrer"
                className="underline font-semibold"
              >
                MBSTU UCAM Portal
              </a>
              .
            </p>
            <Link
              href="/profile"
              className="inline-block px-4 py-2 rounded-lg bg-navy-900 text-white text-xs font-semibold"
            >
              Confirm UCAM Registration on My Profile &rarr;
            </Link>
          </section>
        ) : (
          <>
            {/* Teacher Upload Form */}
            {isTeacher && (
              <form onSubmit={handleAdd} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3">
                <select value={postCourse} onChange={(e) => setPostCourse(e.target.value)} className="rounded-lg border px-3 py-2 text-sm bg-white">
                  {courses.map((c) => (
                    <option key={c.id} value={c.code}>
                      [{c.semester_code}] {c.code} — {c.title}
                    </option>
                  ))}
                </select>
                <select value={type} onChange={(e) => setType(e.target.value as "Slide" | "Assignment")} className="rounded-lg border px-3 py-2 text-sm bg-white">
                  <option value="Slide">Upload Lecture Slide</option>
                  <option value="Assignment">Post Assignment</option>
                </select>
                <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Slide / Assignment Title *" className="rounded-lg border px-3 py-2 text-sm" required />
                <button type="submit" className="rounded-lg bg-navy-800 text-white text-sm font-semibold">Post to Classroom</button>
              </form>
            )}

            {/* Student Tabs: Current Semester vs Enrolled Backlog Courses */}
            {!isTeacher && sp && (
              <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => { setStreamTab("regular"); setSelectedCode("ALL"); }}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                      streamTab === "regular" ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    Current Semester Courses ({regularCodes.length})
                  </button>
                  <button
                    onClick={() => { setStreamTab("backlog"); setSelectedCode("ALL"); }}
                    className={`px-4 py-2 rounded-lg text-xs font-bold transition ${
                      streamTab === "backlog" ? "bg-amber-700 text-white" : "bg-amber-50 text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    Enrolled Backlog Courses ({backlogCodes.length})
                  </button>
                </div>

                {activeTabCodes.length === 0 ? (
                  <p className="text-xs text-slate-500 py-1">
                    {streamTab === "backlog"
                      ? "No backlog courses enrolled in UCAM for this semester. (You can update enrolled courses under Upload Admit Card Info on your Profile.)"
                      : "No current semester courses listed in UCAM."}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => setSelectedCode("ALL")}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                        selectedCode === "ALL" ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      All ({activeTabCodes.length})
                    </button>
                    {activeTabCodes.map((code) => {
                      const cObj = courseMap.get(code);
                      return (
                        <button
                          key={code}
                          onClick={() => setSelectedCode(code)}
                          title={cObj?.title || code}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition ${
                            selectedCode === code ? "bg-blue-700 text-white" : "bg-blue-50 text-blue-800 hover:bg-blue-100"
                          }`}
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Course Materials Stream */}
            <div className="space-y-3">
              {visibleMaterials.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  No slides or assignments posted yet for {selectedCode === "ALL" ? (streamTab === "regular" ? "your current semester courses" : "your enrolled backlog courses") : selectedCode}.
                </div>
              ) : (
                visibleMaterials.map((m) => (
                  <div key={m.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap justify-between items-center gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${m.type === "Slide" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"}`}>
                          {m.type}
                        </span>
                        <span className="text-xs font-semibold text-slate-600">{m.courseLabel}</span>
                        {backlogCodes.includes(m.courseCode.toUpperCase()) && !isTeacher && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Backlog</span>
                        )}
                      </div>
                      <h3 className="font-bold text-navy-900 mt-1">{m.title}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">By {m.teacher} &bull; {m.date}</p>
                    </div>
                    <button className="px-3 py-1.5 rounded-lg border border-navy-800 text-navy-900 text-xs font-semibold">
                      {m.type === "Slide" ? "Open Slide" : isTeacher ? "View Turn-ins (42/60)" : "Submit Work"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
