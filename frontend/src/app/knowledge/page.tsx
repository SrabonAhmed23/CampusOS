"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import KnowledgeUploadStage from "@/components/KnowledgeUploadStage";
import {
  actOnKnowledgeResource,
  actOnZipBundle,
  CampusUser,
  CourseItem,
  createKnowledgeResource,
  getCourses,
  getKnowledgeOpenUrl,
  getKnowledgeResources,
  getMe,
  getPendingKnowledgeResources,
  getUploaderProfile,
  getZipBundles,
  getZipDownloadUrl,
  KnowledgeResourceItem,
  SeniorZipBundleItem,
  UploaderProfileData,
  uploadKnowledgeZipChunked,
  ZipFolderClassification,
} from "@/lib/api";

const SEMESTERS = ["ALL", "1Y1S", "1Y2S", "2Y1S", "2Y2S", "3Y1S", "3Y2S"];
const YEARS = [
  { label: "1st Year", prefixes: ["1Y1S", "1Y2S"] },
  { label: "2nd Year", prefixes: ["2Y1S", "2Y2S"] },
  { label: "3rd Year", prefixes: ["3Y1S", "3Y2S"] },
];
const TYPES = [
  "ALL",
  "PYQ",
  "Senior Note",
  "Lecture Slides",
  "CT Questions",
  "Reference Book",
  "Lab / Project",
  "Cover Template",
];

function formatBytes(bytes: number): string {
  if (!bytes) return "0 MB";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function KnowledgeHubPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [items, setItems] = useState<KnowledgeResourceItem[]>([]);
  const [pendingItems, setPendingItems] = useState<KnowledgeResourceItem[]>([]);
  const [zipBundles, setZipBundles] = useState<SeniorZipBundleItem[]>([]);
  const [semester, setSemester] = useState("ALL");
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [rtype, setRtype] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const [showAdd, setShowAdd] = useState(false);
  const [uploadMode, setUploadMode] = useState<"single" | "zip">("single");
  const [selectedYear, setSelectedYear] = useState("2nd Year");
  const [newCourse, setNewCourse] = useState("CSE2205");
  const [newType, setNewType] = useState("Senior Note");
  const [newTitle, setNewTitle] = useState("");
  const [newTeacher, setNewTeacher] = useState("");
  const [newUrl, setNewUrl] = useState("");

  // 2-3GB ZIP upload state
  const [zipTitle, setZipTitle] = useState("");
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [zipProgress, setZipProgress] = useState(0);
  const [zipCompleted, setZipCompleted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Uploader Profile Modal
  const [uploaderModal, setUploaderModal] = useState<UploaderProfileData | null>(null);

  useEffect(() => {
    // Deep-link support from Classroom -> Knowledge Hub (?semester=3Y1S&course=CSE3103)
    let hasQuerySem = false;
    if (typeof window !== "undefined") {
      const qs = new URLSearchParams(window.location.search);
      const qSem = (qs.get("semester") || "").trim().toUpperCase();
      const qCourse = (qs.get("course") || "").trim().toUpperCase();
      if (qSem && SEMESTERS.includes(qSem)) {
        setSemester(qSem);
        hasQuerySem = true;
      }
      if (qCourse) {
        setCourseFilter(qCourse);
      }
    }
    Promise.all([getMe(), getCourses()])
      .then(([u, cList]) => {
        setUser(u);
        setCourses(cList);
        const curSem = u.student_profile_data?.current_semester;
        if (!hasQuerySem && curSem && SEMESTERS.includes(curSem)) {
          setSemester(curSem);
        }
      })
      .catch(() => router.push("/login"));
  }, [router]);

  function loadResources() {
    setLoading(true);
    Promise.all([
      getKnowledgeResources({ semester, type: rtype, q: search.trim() || undefined }),
      getPendingKnowledgeResources(),
      getZipBundles(),
    ])
      .then(([pub, pend, zips]) => {
        setItems(pub);
        setPendingItems(pend);
        setZipBundles(zips);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (!user) return;
    loadResources();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, semester, rtype, search]);

  // Filter courses by selected Semester for the filter dropdown
  const semesterCourses = semester === "ALL" ? courses : courses.filter((c) => c.semester_code === semester);
  const visibleItems = courseFilter === "ALL"
    ? items
    : items.filter((it) => (it.course_code || "").toUpperCase() === courseFilter.toUpperCase());

  // Filter courses by selected Year for the upload dropdown
  const activeYearObj = YEARS.find((y) => y.label === selectedYear) || YEARS[1];
  const yearCourses = courses.filter((c) => activeYearObj.prefixes.includes(c.semester_code));

  useEffect(() => {
    if (yearCourses.length > 0 && !yearCourses.some((c) => c.code === newCourse)) {
      setNewCourse(yearCourses[0].code);
    }
  }, [selectedYear, courses]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleAddResource(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !user) return;
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const matched = courses.find((c) => c.code === newCourse);
      const created = await createKnowledgeResource({
        course_code: newCourse,
        semester_code: matched?.semester_code || activeYearObj.prefixes[0],
        title: newTitle.trim(),
        resource_type: newType,
        teacher_name: newTeacher.trim() || "CSE Faculty",
        contributor: user.full_name,
        batch_label: user.student_profile_data?.batch_label || "21st Batch (2023-24)",
        external_url: newUrl.trim(),
      });
      setNewTitle("");
      setNewTeacher("");
      setNewUrl("");
      setShowAdd(false);
      setMsg(
        created.is_verified
          ? "Resource published to the Central Knowledge Hub!"
          : "Contribution submitted! Waiting for Seminar Librarian approval before it is published."
      );
      loadResources();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to submit resource");
    } finally {
      setSaving(false);
    }
  }

  async function handleZipUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!zipFile || !zipTitle.trim()) return;
    setSaving(true);
    setZipCompleted(false);
    setMsg("");
    setErr("");
    setZipProgress(4);
    try {
      const res = await uploadKnowledgeZipChunked(zipFile, zipTitle.trim(), selectedYear, setZipProgress);
      setZipProgress(100);
      setZipCompleted(true);
      setZipTitle("");
      setMsg(res.message || "AI has classified your ZIP folders! Please verify below before sending to the Librarian.");
      loadResources();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "ZIP upload failed");
      setZipProgress(0);
    } finally {
      setSaving(false);
    }
  }

  async function openUploaderDetails(userId: number | null) {
    if (!userId) return;
    try {
      const data = await getUploaderProfile(userId);
      setUploaderModal(data);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not load uploader details");
    }
  }

  function updateBundleFolder(bundleId: number, folderIdx: number, field: keyof ZipFolderClassification, value: string) {
    setZipBundles((prev) =>
      prev.map((b) => {
        if (b.id !== bundleId) return b;
        const nextCls = [...b.ai_classification];
        const row = { ...nextCls[folderIdx], [field]: value };
        if (field === "course_code") {
          const matched = courses.find((c) => c.code === value);
          if (matched) row.semester_code = matched.semester_code;
        }
        nextCls[folderIdx] = row;
        return { ...b, ai_classification: nextCls };
      })
    );
  }

  if (!user) return <CampusLoader variant="pulse-rings" fullScreen label="Loading Central Knowledge Hub..." sublabel="Preparing senior notes, PYQs & ZIP bundles" />;
  const isLibrarianApprover = ["LIBRARIAN", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);

  const awaitingUploaderBundles = zipBundles.filter(
    (b) => b.status === "AWAITING_UPLOADER" && (b.uploader_id === user.id || user.role === "SUPER_ADMIN")
  );
  const pendingLibrarianBundles = zipBundles.filter(
    (b) => b.status === "PENDING_LIBRARIAN" && (isLibrarianApprover || b.uploader_id === user.id)
  );
  const publishedBundles = zipBundles.filter((b) => b.status === "PUBLISHED");

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Central Knowledge Hub (PYQs, Senior Notes &amp; Slides)</h1>
            <p className="text-xs text-slate-500 mt-1">
              Organized by Year &rarr; Course &rarr; Teacher (&ldquo;Who Taught What&rdquo;). Supports 2–3GB Senior ZIP Bundles with AI Folder Classification.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-navy-900 text-white text-xs font-semibold">
              {items.length} Resources
            </span>
            <button
              onClick={() => setShowAdd(!showAdd)}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              {showAdd ? "Close Form" : "+ Contribute Note / Senior ZIP"}
            </button>
          </div>
        </div>

        {/* Post-Result Contribution Prompt for Students / Alumni */}
        {user.student_profile_data?.semester_results?.some((s) => !s.is_backlog) && (
          <section className="bg-gradient-to-r from-blue-50 to-emerald-50 rounded-xl border border-blue-200 p-4 shadow-sm flex flex-wrap justify-between items-center gap-3">
            <div>
              <div className="text-sm font-bold text-navy-900">
                📚 Your{" "}
                {Array.from(
                  new Set(
                    user.student_profile_data.semester_results
                      .filter((s) => !s.is_backlog)
                      .map((s) => s.semester_code)
                  )
                ).join(", ")}{" "}
                Result(s) Are Published — Help Your Juniors!
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Share your completed semester notes, previous year questions (PYQs), lecture slides, or a full ZIP bundle to the Central Knowledge Hub.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap"
            >
              Upload Notes / PYQs / ZIP &rarr;
            </button>
          </section>
        )}

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {/* CONTRIBUTE FORM (Single Resource OR 2-3GB ZIP Bundle) */}
        {showAdd && (
          <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setUploadMode("single")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    uploadMode === "single" ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Single Note / PYQ
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode("zip")}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold ${
                    uploadMode === "zip" ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Upload Senior ZIP Bundle (Up to 3GB + AI Auto-Sort)
                </button>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">Select Year:</span>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold bg-white text-navy-900"
                >
                  {YEARS.map((y) => (
                    <option key={y.label} value={y.label}>{y.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {uploadMode === "single" ? (
              <form onSubmit={handleAddResource} className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select value={newCourse} onChange={(e) => setNewCourse(e.target.value)} className="rounded-lg border px-3 py-2 text-sm bg-white">
                  {yearCourses.map((c) => (
                    <option key={c.id} value={c.code}>
                      [{c.semester_code}] {c.code} — {c.title}
                    </option>
                  ))}
                </select>
                <select value={newType} onChange={(e) => setNewType(e.target.value)} className="rounded-lg border px-3 py-2 text-sm bg-white">
                  {TYPES.filter((t) => t !== "ALL").map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Resource Title (e.g. 2025 Final PYQ Solution) *"
                  className="rounded-lg border px-3 py-2 text-sm"
                  required
                />
                <input
                  value={newTeacher}
                  onChange={(e) => setNewTeacher(e.target.value)}
                  placeholder="Course Teacher (Who Taught What)"
                  className="rounded-lg border px-3 py-2 text-sm"
                />
                <input
                  value={newUrl}
                  onChange={(e) => setNewUrl(e.target.value)}
                  placeholder="Optional Drive / PDF Link (https://...)"
                  className="rounded-lg border px-3 py-2 text-sm"
                />
                <button type="submit" disabled={saving} className="rounded-lg bg-navy-800 text-white text-sm font-semibold">
                  {saving ? "Submitting..." : isLibrarianApprover ? "Publish to Knowledge Hub" : "Submit for Librarian Approval"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleZipUpload} className="space-y-4">
                <p className="text-xs text-slate-600">
                  Put your files into clearly named course folders (e.g. <code>CSE2205 OOAD/</code>, <code>DBMS PYQ/</code>, <code>OS Slides/</code>) inside a <strong>.zip</strong> file (up to 3GB).
                  AI will auto-sort each folder into its course section, notify you to verify it, and then send it to the Seminar Librarian for final approval.
                </p>
                {!zipCompleted && (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      value={zipTitle}
                      onChange={(e) => setZipTitle(e.target.value)}
                      placeholder="Bundle Title (e.g. 2nd Year Complete Archive by Hadi Vai) *"
                      className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                      required
                    />
                    <button
                      type="submit"
                      disabled={saving || !zipFile || !zipTitle.trim()}
                      className="px-5 py-2.5 rounded-xl bg-navy-900 hover:opacity-95 disabled:opacity-50 text-white text-sm font-semibold transition shrink-0"
                    >
                      {saving ? `Uploading (${zipProgress}%)...` : "Upload ZIP & Run AI Classifier"}
                    </button>
                  </div>
                )}
                <KnowledgeUploadStage
                  file={zipFile}
                  onFileSelect={(f) => {
                    setZipFile(f);
                    setZipCompleted(false);
                    setZipProgress(0);
                    if (f && !zipTitle.trim()) {
                      setZipTitle(f.name.replace(/\.zip$/i, ""));
                    }
                  }}
                  uploading={saving}
                  progress={zipProgress}
                  completed={zipCompleted}
                  onResetComplete={() => {
                    setZipFile(null);
                    setZipTitle("");
                    setZipProgress(0);
                    setZipCompleted(false);
                  }}
                  onDone={() => {
                    setZipFile(null);
                    setZipProgress(0);
                    setZipCompleted(false);
                    setShowAdd(false);
                  }}
                />
              </form>
            )}
          </section>
        )}

        {/* STAGE 1: AI ZIP CLASSIFICATION — AWAITING UPLOADER VERIFICATION */}
        {awaitingUploaderBundles.map((b) => (
          <section key={b.id} className="bg-blue-50 rounded-xl border border-blue-300 p-5 space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h2 className="text-sm font-bold text-navy-900">
                  AI Classified Your ZIP: &ldquo;{b.title}&rdquo; ({formatBytes(b.file_size_bytes)})
                </h2>
                <p className="text-xs text-blue-900 mt-0.5">
                  AI sorted {b.ai_classification.length} folder(s). Because AI can make mistakes, please verify or adjust the course/type below, then confirm to send to the Seminar Librarian.
                </p>
              </div>
              <button
                onClick={async () => {
                  const res = await actOnZipBundle(b.id, "confirm_by_uploader", b.ai_classification);
                  setMsg(res.message);
                  loadResources();
                }}
                className="px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold"
              >
                Confirm Classification &amp; Send to Librarian &rarr;
              </button>
            </div>
            <div className="overflow-x-auto bg-white rounded-lg border border-blue-200">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-navy-900 text-white">
                    <th className="p-2 text-left">ZIP Folder</th>
                    <th className="p-2 text-center">Files</th>
                    <th className="p-2 text-left">AI Assigned Course</th>
                    <th className="p-2 text-left">AI Assigned Section</th>
                    <th className="p-2 text-center">AI Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {b.ai_classification.map((row, idx) => (
                    <tr key={idx} className="border-b">
                      <td className="p-2 font-semibold">{row.folder_path}</td>
                      <td className="p-2 text-center">{row.file_count}</td>
                      <td className="p-2">
                        <select
                          value={row.course_code}
                          onChange={(e) => updateBundleFolder(b.id, idx, "course_code", e.target.value)}
                          className="rounded border px-2 py-1 text-xs bg-white"
                        >
                          <option value="CSE">General CSE</option>
                          {courses.map((c) => (
                            <option key={c.id} value={c.code}>[{c.semester_code}] {c.code} — {c.title}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2">
                        <select
                          value={row.resource_type}
                          onChange={(e) => updateBundleFolder(b.id, idx, "resource_type", e.target.value)}
                          className="rounded border px-2 py-1 text-xs bg-white"
                        >
                          {TYPES.filter((t) => t !== "ALL").map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${row.confidence === "High" ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                          {row.confidence}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}

        {/* STAGE 2: PENDING LIBRARIAN APPROVAL (Single Items + Confirmed ZIP Bundles) */}
        {(pendingItems.length > 0 || pendingLibrarianBundles.length > 0) && (
          <section className="bg-amber-50 rounded-xl border border-amber-300 p-5 space-y-3">
            <h2 className="text-sm font-bold text-amber-950">
              {isLibrarianApprover
                ? `Pending Contributions Awaiting Librarian Approval (${pendingItems.length + pendingLibrarianBundles.length})`
                : `Your Confirmed Submissions Awaiting Librarian Approval (${pendingItems.length + pendingLibrarianBundles.length})`}
            </h2>
            <div className="space-y-2">
              {pendingLibrarianBundles.map((b) => (
                <div key={`zb-${b.id}`} className="bg-white rounded-lg border border-amber-200 p-3 flex flex-wrap justify-between items-center gap-3 text-xs">
                  <div>
                    <div className="font-bold text-navy-900">
                      [ZIP Bundle &bull; {b.year_label}] {b.title} ({formatBytes(b.file_size_bytes)}, {b.ai_classification.length} folders)
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Uploaded by{" "}
                      <button onClick={() => openUploaderDetails(b.uploader_id)} className="text-blue-700 underline font-semibold">
                        {b.uploader_name}
                      </button>{" "}
                      &bull; Uploader Confirmed AI Classification
                    </div>
                  </div>
                  {isLibrarianApprover ? (
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const res = await actOnZipBundle(b.id, "approve_by_librarian");
                          setMsg(res.message);
                          loadResources();
                        }}
                        className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                      >
                        Approve &amp; Publish ZIP
                      </button>
                      <button
                        onClick={async () => {
                          await actOnZipBundle(b.id, "reject");
                          setMsg(`Rejected ZIP bundle "${b.title}".`);
                          loadResources();
                        }}
                        className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">Pending Librarian Approval</span>
                  )}
                </div>
              ))}

              {pendingItems.map((p) => (
                <div key={p.id} className="bg-white rounded-lg border border-amber-200 p-3 flex flex-wrap justify-between items-center gap-3 text-xs">
                  <div>
                    <div className="font-bold text-navy-900">
                      [{p.semester_code} &bull; {p.course_code} &bull; {p.resource_type}] {p.title}
                    </div>
                    <div className="text-slate-600 mt-0.5">
                      Submitted by <strong>{p.contributor}</strong> &bull; Teacher: {p.teacher_name || "CSE Faculty"}
                    </div>
                  </div>
                  {isLibrarianApprover ? (
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await actOnKnowledgeResource(p.id, "approve");
                          setMsg(`Approved & published "${p.title}"!`);
                          loadResources();
                        }}
                        className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white font-semibold"
                      >
                        Approve &amp; Publish
                      </button>
                      <button
                        onClick={async () => {
                          await actOnKnowledgeResource(p.id, "reject");
                          setMsg(`Rejected "${p.title}".`);
                          loadResources();
                        }}
                        className="px-3 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-semibold"
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">
                      Pending Librarian Approval
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PUBLISHED SENIOR ZIP BUNDLES (1-Click Full ZIP Download) */}
        {publishedBundles.length > 0 && (
          <section className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-navy-900">Complete Senior ZIP Bundles (Download Everything in One ZIP)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {publishedBundles.map((b) => (
                <div key={b.id} className="p-4 rounded-xl bg-emerald-50/50 border border-emerald-200 flex flex-wrap justify-between items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">Verified</span>
                      <button
                        onClick={() => openUploaderDetails(b.uploader_id)}
                        className="text-xs font-semibold text-blue-700 hover:underline"
                      >
                        {b.uploader_name}
                      </button>
                      <span className="text-[11px] text-slate-500">&bull; {b.year_label}</span>
                    </div>
                    <h3 className="font-bold text-navy-900 text-sm mt-1">{b.title}</h3>
                    <p className="text-[11px] text-slate-500">{b.file_name} &bull; {formatBytes(b.file_size_bytes)} &bull; {b.ai_classification.length} sections</p>
                  </div>
                  <a
                    href={getZipDownloadUrl(b.id)}
                    className="px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                  >
                    Download Whole ZIP &darr;
                  </a>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filters */}
        <section className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap gap-2">
            {SEMESTERS.map((s) => (
              <button
                key={s}
                onClick={() => { setSemester(s); setCourseFilter("ALL"); }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  semester === s ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {s === "ALL" ? "All Semesters" : s}
              </button>
            ))}
          </div>
          {semester !== "ALL" && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-semibold text-slate-600">Course ({semester}):</label>
              <select
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                className="flex-1 min-w-[240px] max-w-md rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:text-sm font-medium text-navy-900"
              >
                <option value="ALL">All {semester} Courses</option>
                {semesterCourses.map((c) => (
                  <option key={c.id} value={c.code}>
                    {c.code} — {c.title}
                  </option>
                ))}
              </select>
              {courseFilter !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setCourseFilter("ALL")}
                  className="text-xs text-slate-500 hover:text-navy-900 underline"
                >
                  Clear course
                </button>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {TYPES.map((t) => (
              <button
                key={t}
                onClick={() => setRtype(t)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  rtype === t ? "bg-blue-700 text-white" : "bg-blue-50 text-blue-800 hover:bg-blue-100"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by course code, topic, teacher (e.g. Nasir Sir, Sazzad Sir, Shisir Sir, Mahfuz Sir), or senior (Hadi Vai, Sajib Vai, Taha Vai)..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </section>

        {/* Cards Grid */}
        {loading ? (
          <div className="bg-white rounded-xl border">
            <CampusLoader variant="indeterminate-bar" label="Loading archive..." />
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border">No resources match your filters.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleItems.map((it) => (
              <div key={it.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between gap-3">
                <div>
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <span className="text-xs font-bold text-blue-700">
                      {it.semester_code} &bull; {it.course_code} &bull; {it.resource_type}
                    </span>
                    {it.is_verified && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold whitespace-nowrap">
                          Verified
                        </span>
                        {it.uploader_id ? (
                          <button
                            onClick={() => openUploaderDetails(it.uploader_id)}
                            className="text-[11px] font-semibold text-blue-700 hover:underline whitespace-nowrap"
                          >
                            {it.uploader_name}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500 whitespace-nowrap">{it.uploader_name}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <h3 className="font-bold text-navy-900 mt-2 text-sm leading-snug">{it.title}</h3>
                  {it.teacher_name && (
                    <p className="text-xs text-slate-600 mt-1.5">
                      Taught by: <strong>{it.teacher_name}</strong>
                    </p>
                  )}
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Contributor: {it.contributor} &bull; {it.batch_label}
                  </p>
                </div>

                <div className="pt-2 border-t flex flex-wrap items-center justify-between gap-2">
                  {it.has_local_file ? (
                    <a
                      href={getKnowledgeOpenUrl(it.id)}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                    >
                      Open / Download File &rarr;
                    </a>
                  ) : it.external_url ? (
                    <a
                      href={it.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                    >
                      Open External Link &rarr;
                    </a>
                  ) : it.zip_bundle_id ? (
                    <a
                      href={getZipDownloadUrl(it.zip_bundle_id)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                    >
                      Download Full ZIP &darr;
                    </a>
                  ) : (
                    <span className="text-[11px] text-slate-400">Indexed Archive Entry</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* UPLOADER PROFILE MODAL */}
        {uploaderModal && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setUploaderModal(null)}>
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-4">
                <img
                  src={
                    uploaderModal.photo_data ||
                    `https://ui-avatars.com/api/?name=${encodeURIComponent(uploaderModal.full_name)}&background=0B1650&color=fff&size=128`
                  }
                  alt={uploaderModal.full_name}
                  className="w-16 h-16 rounded-full object-cover border-2 border-navy-900"
                />
                <div>
                  <h3 className="text-lg font-bold text-navy-900">{uploaderModal.full_name}</h3>
                  <p className="text-xs text-slate-600">
                    {uploaderModal.role_display} &bull; {uploaderModal.student_id}
                  </p>
                  {uploaderModal.batch_label && (
                    <span className="inline-block mt-1 text-[11px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">
                      {uploaderModal.batch_label} ({uploaderModal.session_name})
                    </span>
                  )}
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-1.5 text-xs text-slate-700">
                <div><strong>Department:</strong> {uploaderModal.department_name}</div>
                <div><strong>Session:</strong> {uploaderModal.session_name}</div>
                <div><strong>Email:</strong> {uploaderModal.email || "N/A"}</div>
                <div><strong>Phone:</strong> {uploaderModal.phone}</div>
                <div>
                  <strong>Verified Contributions:</strong> {uploaderModal.verified_contributions} Resource(s), {uploaderModal.verified_zip_bundles} ZIP Bundle(s)
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={() => setUploaderModal(null)}
                  className="px-4 py-1.5 rounded-lg bg-navy-900 text-white text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
