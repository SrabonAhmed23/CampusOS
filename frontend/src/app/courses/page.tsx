"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import { CampusUser, CourseItem, getCourses, getMe } from "@/lib/api";

const SEMESTERS = [
  { code: "ALL", label: "All Semester" },
  { code: "1Y1S", label: "1st Year 1st Sem (1Y1S)" },
  { code: "1Y2S", label: "1st Year 2nd Sem (1Y2S)" },
  { code: "2Y1S", label: "2nd Year 1st Sem (2Y1S)" },
  { code: "2Y2S", label: "2nd Year 2nd Sem (2Y2S)" },
  { code: "3Y1S", label: "3rd Year 1st Sem (3Y1S)" },
  { code: "3Y2S", label: "3rd Year 2nd Sem (3Y2S)" },
];

export default function CoursesSyllabusPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [semester, setSemester] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getMe()
      .then((u) => {
        setUser(u);
        const curSem = u.student_profile_data?.current_semester;
        if (curSem && SEMESTERS.some((s) => s.code === curSem)) {
          setSemester(curSem);
        }
      })
      .catch(() => router.push("/login"));
  }, [router]);

  useEffect(() => {
    setLoading(true);
    getCourses({
      semester: semester === "ALL" ? undefined : semester,
      q: search.trim() || undefined,
    })
      .then(setCourses)
      .finally(() => setLoading(false));
  }, [semester, search]);

  if (!user) return <CampusLoader variant="square-morph" fullScreen label="Loading MBSTU CSE Syllabus..." sublabel="Loading official OBE curriculum" />;

  const totalCredits = courses.reduce((sum, c) => sum + parseFloat(c.credit || "0"), 0);
  const studentSession = user.student_profile_data?.session_name || "";
  const sessionStartYear = studentSession ? parseInt(studentSession.split("-")[0], 10) : 2023;
  const isLegacyTheoryScale = Boolean(studentSession) && !Number.isNaN(sessionStartYear) && sessionStartYear < 2022;

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">MBSTU CSE Official Syllabus &amp; Course Catalog</h1>
            <p className="text-xs text-slate-500 mt-1">
              B.Sc. (Engg.) in Computer Science and Engineering &bull; Official Course Codes, Credits, Hours &amp; Prerequisites
            </p>
          </div>
          <div className="bg-navy-900 text-white px-4 py-2 rounded-lg text-xs font-semibold">
            Showing {courses.length} Courses &bull; {totalCredits.toFixed(2)} Credits
          </div>
        </div>

        {/* Semester Filter Tabs & Search */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap gap-2">
            {SEMESTERS.map((s) => (
              <button
                key={s.code}
                onClick={() => setSemester(s.code)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  semester === s.code
                    ? "bg-navy-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by course code or title (e.g. CSE2205, Operating Systems, Chemistry)..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {/* Course Table */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          {loading ? (
            <CampusLoader variant="square-morph" label="Loading courses..." />
          ) : courses.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">No courses match your filter.</div>
          ) : (
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#08134a] text-white text-xs">
                  <th className="p-3 text-left">Sem</th>
                  <th className="p-3 text-left">Code</th>
                  <th className="p-3 text-left">Course Title</th>
                  <th className="p-3">Type</th>
                  <th className="p-3">Credit</th>
                  <th className="p-3">Hours (Th / Lab)</th>
                  <th className="p-3 text-left">Prerequisite</th>
                  <th className="p-3 text-left">Offering Department</th>
                </tr>
              </thead>
              <tbody>
                {courses.map((c, idx) => (
                  <tr key={c.id} className={idx % 2 === 0 ? "bg-white border-b" : "bg-sky-50/50 border-b"}>
                    <td className="p-3 font-semibold text-xs text-slate-600">{c.semester_code}</td>
                    <td className="p-3 font-bold text-navy-900 whitespace-nowrap">{c.code}</td>
                    <td className="p-3 font-medium text-slate-800">{c.title}</td>
                    <td className="p-3 text-center">
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full font-semibold ${
                          c.course_type === "Theory"
                            ? "bg-blue-100 text-blue-800"
                            : c.course_type === "Lab"
                            ? "bg-emerald-100 text-emerald-800"
                            : c.course_type === "Project"
                            ? "bg-purple-100 text-purple-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {c.course_type}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold">{parseFloat(c.credit).toFixed(2)}</td>
                    <td className="p-3 text-center text-xs text-slate-600">
                      {parseFloat(c.theory_hours).toFixed(1)} / {parseFloat(c.lab_hours).toFixed(1)}
                    </td>
                    <td className="p-3 text-xs text-slate-600">{c.prerequisite || "—"}</td>
                    <td className="p-3 text-xs text-slate-700">{c.offering_department}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Assessment Weightage Reference (Session-Aware) */}
        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700">
          <div>
            <h3 className="font-bold text-navy-900 mb-1">
              Theory Course Assessment {studentSession ? `(${studentSession} Session)` : ""}
            </h3>
            {studentSession ? (
              isLegacyTheoryScale ? (
                <p>Class Participation: <strong>10%</strong> &bull; Class Tests (Best 3 of 4 / 2 of 3): <strong>20%</strong> &bull; Final Exam: <strong>70%</strong></p>
              ) : (
                <p>Class Participation: <strong>10%</strong> &bull; Class Tests / HW / Assignment: <strong>30%</strong> &bull; Final Exam: <strong>60%</strong></p>
              )
            ) : (
              <div className="space-y-1">
                <p><strong>2022-23 Onward:</strong> Participation <strong>10%</strong> &bull; CT / HW / Assignment <strong>30%</strong> &bull; Final Exam <strong>60%</strong></p>
                <p className="text-slate-500"><strong>Before 2022-23:</strong> Participation <strong>10%</strong> &bull; Class Tests <strong>20%</strong> &bull; Final Exam <strong>70%</strong></p>
              </div>
            )}
          </div>
          <div>
            <h3 className="font-bold text-navy-900 mb-1">Lab / Sessional Course Assessment</h3>
            <p>Participation: <strong>10%</strong> &bull; Class Tests: <strong>20%</strong> &bull; Lab Report: <strong>20%</strong> &bull; Final Sessional: <strong>40%</strong> &bull; Viva-Voce: <strong>10%</strong></p>
          </div>
        </section>
      </main>
    </div>
  );
}
