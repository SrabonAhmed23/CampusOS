"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileText,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  addClassroomComment,
  CampusUser,
  ClassroomCardItem,
  ClassroomDetailResponse,
  createClassroomPost,
  deleteClassroomPost,
  formatCTTimestamp,
  getClassroomDetail,
  getClassrooms,
  getMe,
  publishTeacherAllotment,
  submitClassroomAssignment,
} from "@/lib/api";

const THEME_GRADIENTS: Record<string, string> = {
  navy: "from-[#07113b] to-[#1e3a8a]",
  indigo: "from-[#1e1b4b] to-[#4338ca]",
  emerald: "from-[#064e3b] to-[#047857]",
  teal: "from-[#134e4a] to-[#0f766e]",
  violet: "from-[#3b0764] to-[#6d28d9]",
  slate: "from-[#0f172a] to-[#334155]",
};

function initialsOf(name: string): string {
  return (name || "T")
    .split(" ")
    .filter((w) => w && !["professor", "prof.", "dr.", "md."].includes(w.toLowerCase()))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "T";
}

export default function ClassroomPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [currentRooms, setCurrentRooms] = useState<ClassroomCardItem[]>([]);
  const [backlogRooms, setBacklogRooms] = useState<ClassroomCardItem[]>([]);
  const [listTab, setListTab] = useState<"current" | "backlog">("current");
  const [loadingList, setLoadingList] = useState(true);
  const [publishingAllotment, setPublishingAllotment] = useState(false);

  // Active Classroom Workspace
  const [activeDetail, setActiveDetail] = useState<ClassroomDetailResponse | null>(null);
  const [roomTab, setRoomTab] = useState<"stream" | "classwork" | "people" | "extras">("stream");
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Teacher Post Composer
  const [showComposer, setShowComposer] = useState(false);
  const [postType, setPostType] = useState<"ANNOUNCEMENT" | "SLIDE" | "ASSIGNMENT" | "MATERIAL" | "LAB">("SLIDE");
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postUrl, setPostUrl] = useState("");
  const [postFileName, setPostFileName] = useState("");
  const [postDue, setPostDue] = useState("");
  const [postPoints, setPostPoints] = useState(10);
  const [posting, setPosting] = useState(false);

  // Comments & Submissions
  const [commentInputs, setCommentInputs] = useState<Record<number, string>>({});
  const [submittingPostId, setSubmittingPostId] = useState<number | null>(null);
  const [subText, setSubText] = useState("");
  const [subUrl, setSubUrl] = useState("");
  const [gradeInputs, setGradeInputs] = useState<Record<number, { grade: string; feedback: string }>>({});

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function loadClassroomsList() {
    setLoadingList(true);
    getClassrooms()
      .then((res) => {
        setCurrentRooms(res.current_classrooms || []);
        setBacklogRooms(res.backlog_classrooms || []);
      })
      .finally(() => setLoadingList(false));
  }

  useEffect(() => {
    getMe()
      .then((u) => {
        setUser(u);
        loadClassroomsList();
      })
      .catch(() => router.push("/login"));
  }, [router]);

  async function openClassroom(id: number) {
    setLoadingDetail(true);
    setMsg("");
    setErr("");
    try {
      const data = await getClassroomDetail(id);
      setActiveDetail(data);
      setRoomTab("stream");
      setShowComposer(false);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not open classroom");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function refreshActiveRoom() {
    if (!activeDetail) return;
    const data = await getClassroomDetail(activeDetail.classroom.id);
    setActiveDetail(data);
  }

  async function handlePublishAllotment() {
    setPublishingAllotment(true);
    setMsg("");
    setErr("");
    try {
      const res = await publishTeacherAllotment();
      setMsg(res.message || "Teacher allotment published and classrooms created!");
      loadClassroomsList();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to publish teacher allotment");
    } finally {
      setPublishingAllotment(false);
    }
  }

  async function handleCreatePost(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDetail || !postTitle.trim()) return;
    setPosting(true);
    setMsg("");
    setErr("");
    try {
      await createClassroomPost(activeDetail.classroom.id, {
        post_type: postType,
        title: postTitle.trim(),
        body: postBody.trim(),
        attachment_url: postUrl.trim(),
        attachment_name: postFileName.trim() || (postUrl.trim() ? "Attached Resource" : ""),
        due_date: postType === "ASSIGNMENT" ? postDue.trim() : "",
        points: postType === "ASSIGNMENT" ? postPoints : 10,
      });
      setPostTitle("");
      setPostBody("");
      setPostUrl("");
      setPostFileName("");
      setPostDue("");
      setShowComposer(false);
      setMsg("Posted to classroom stream & notified enrolled students!");
      await refreshActiveRoom();
      loadClassroomsList();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Failed to post");
    } finally {
      setPosting(false);
    }
  }

  async function handleAddComment(postId: number) {
    const text = (commentInputs[postId] || "").trim();
    if (!text) return;
    try {
      await addClassroomComment(postId, text);
      setCommentInputs((p) => ({ ...p, [postId]: "" }));
      await refreshActiveRoom();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Could not post comment");
    }
  }

  async function handleTurnIn(postId: number) {
    try {
      await submitClassroomAssignment(postId, {
        action: "submit",
        submission_text: subText.trim(),
        attachment_url: subUrl.trim(),
        attachment_name: subUrl.trim() ? "Student Submission Link" : "",
      });
      setSubmittingPostId(null);
      setSubText("");
      setSubUrl("");
      setMsg("Assignment turned in successfully!");
      await refreshActiveRoom();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Could not submit assignment");
    }
  }

  async function handleGradeSubmission(postId: number, submissionId: number) {
    const entry = gradeInputs[submissionId];
    if (!entry?.grade) return;
    try {
      await submitClassroomAssignment(postId, {
        action: "grade",
        submission_id: submissionId,
        grade: entry.grade,
        feedback: entry.feedback || "",
      });
      setMsg("Submission graded & student notified!");
      await refreshActiveRoom();
    } catch (ex: unknown) {
      setErr(ex instanceof Error ? ex.message : "Failed to grade");
    }
  }

  if (!user) return <CampusLoader variant="dot-grid" fullScreen label="Loading Smart Classroom..." sublabel="Syncing course streams & classwork" />;

  const isTeacher = ["TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const canPublishAllotment = ["CHAIRMAN", "SUPER_ADMIN", "REGISTRAR"].includes(user.role);
  const displayedRooms = listTab === "current" ? currentRooms : backlogRooms;

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />

      <main className="max-w-6xl mx-auto p-6 space-y-5">
        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {/* ===================== INSIDE A CLASSROOM (GOOGLE CLASSROOM WORKSPACE) ===================== */}
        {activeDetail ? (
          <div className="space-y-5">
            {/* Themed Classroom Banner */}
            <div
              className={`rounded-2xl bg-gradient-to-r ${
                THEME_GRADIENTS[activeDetail.classroom.theme_color] || THEME_GRADIENTS.navy
              } text-white p-6 shadow-lg relative overflow-hidden`}
            >
              <button
                type="button"
                onClick={() => { setActiveDetail(null); setMsg(""); setErr(""); }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold mb-4 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                All Classrooms
              </button>
              <div className="flex flex-wrap justify-between items-end gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200 font-semibold">
                    <span className="px-2 py-0.5 rounded bg-white/15 text-white">{activeDetail.classroom.semester_code}</span>
                    <span>{activeDetail.classroom.batch_label} ({activeDetail.classroom.session_name})</span>
                    <span>&bull;</span>
                    <span>Class Code: <strong className="font-mono text-white">{activeDetail.classroom.join_code}</strong></span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold mt-2">
                    {activeDetail.classroom.course_code} — {activeDetail.classroom.course_title}
                  </h1>
                  <p className="text-sm text-blue-100 mt-1">
                    Instructor: <strong>{activeDetail.classroom.teacher_name}</strong>
                    {activeDetail.classroom.schedule_summary && (
                      <> &bull; {activeDetail.classroom.schedule_summary}</>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/marks?course=${encodeURIComponent(activeDetail.classroom.course_code)}&session=${encodeURIComponent(activeDetail.classroom.session_name)}&semester=${encodeURIComponent(activeDetail.classroom.semester_code)}&teacher=${encodeURIComponent(activeDetail.classroom.teacher_name)}`}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
                  >
                    CT Marks
                  </Link>
                  <Link
                    href={`/knowledge?semester=${encodeURIComponent(activeDetail.classroom.semester_code)}&course=${encodeURIComponent(activeDetail.classroom.course_code)}`}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold"
                  >
                    PYQs &amp; Notes
                  </Link>
                  <Link
                    href={`/ai-hub?tab=tutor&course=${encodeURIComponent(activeDetail.classroom.course_code)}&title=${encodeURIComponent(activeDetail.classroom.course_title)}`}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-cyan-400 text-slate-950 text-xs font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    AI Study Tutor
                  </Link>
                </div>
              </div>
            </div>

            {/* Google Classroom 4-Tab Bar */}
            <div className="bg-white rounded-xl border border-slate-200 px-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
              <div className="flex items-center gap-1 overflow-x-auto text-xs sm:text-sm">
                {[
                  { id: "stream", label: "Stream", icon: MessageSquare },
                  { id: "classwork", label: `Classwork (${activeDetail.posts.filter((p) => p.post_type !== "ANNOUNCEMENT").length})`, icon: ClipboardList },
                  { id: "people", label: `People (${activeDetail.people.student_count + 1})`, icon: Users },
                  { id: "extras", label: "Schedule & Tools", icon: BookOpen },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = roomTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setRoomTab(t.id as typeof roomTab)}
                      className={`inline-flex items-center gap-1.5 px-4 py-3 font-semibold border-b-2 transition whitespace-nowrap ${
                        active
                          ? "border-navy-900 text-navy-900"
                          : "border-transparent text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {t.label}
                    </button>
                  );
                })}
              </div>
              {activeDetail.classroom.can_manage && (
                <button
                  type="button"
                  onClick={() => { setRoomTab("stream"); setShowComposer((v) => !v); }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold my-2"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showComposer ? "Close Composer" : "Create Post / Assignment"}
                </button>
              )}
            </div>

            {/* Teacher Post Composer */}
            {showComposer && activeDetail.classroom.can_manage && (
              <form onSubmit={handleCreatePost} className="bg-white rounded-xl border border-indigo-200 p-5 shadow-sm space-y-3">
                <div className="flex flex-wrap gap-2">
                  {(["ANNOUNCEMENT", "SLIDE", "ASSIGNMENT", "LAB", "MATERIAL"] as const).map((pt) => (
                    <button
                      key={pt}
                      type="button"
                      onClick={() => setPostType(pt)}
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        postType === pt ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {pt === "SLIDE" ? "Lecture Slide" : pt === "LAB" ? "Lab Sheet" : pt.charAt(0) + pt.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
                <input
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Title (e.g. Lecture 05 — CPU Scheduling Slides or Assignment 01)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
                <textarea
                  value={postBody}
                  onChange={(e) => setPostBody(e.target.value)}
                  rows={3}
                  placeholder="Instructions, lecture summary, or announcement details..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="Resource / Drive / PDF link (optional)"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    type="file"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setPostFileName(f.name);
                      const reader = new FileReader();
                      reader.onload = () => setPostUrl(String(reader.result || ""));
                      reader.readAsDataURL(f);
                    }}
                    className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                  />
                  {postType === "ASSIGNMENT" && (
                    <div className="flex gap-2">
                      <input
                        value={postDue}
                        onChange={(e) => setPostDue(e.target.value)}
                        placeholder="Due Date (e.g. 30 Dec 2026)"
                        className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                      <input
                        type="number"
                        value={postPoints}
                        onChange={(e) => setPostPoints(Number(e.target.value) || 10)}
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                        placeholder="Pts"
                      />
                    </div>
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={posting}
                    className="px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                  >
                    {posting ? "Posting..." : "Post & Notify Students"}
                  </button>
                </div>
              </form>
            )}

            {/* TAB 1 & TAB 2: STREAM / CLASSWORK */}
            {(roomTab === "stream" || roomTab === "classwork") && (
              <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
                {/* Left Sidebar (Google Classroom Upcoming & Class Info) */}
                <aside className="space-y-4">
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Class Code</div>
                    <div className="text-xl font-mono font-extrabold text-navy-900 mt-1">
                      {activeDetail.classroom.join_code}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-2">
                      {activeDetail.classroom.schedule_summary || "Schedule synced with CSE routine"}
                    </div>
                  </div>
                  <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Upcoming Assignments</div>
                    {activeDetail.posts.filter((p) => p.post_type === "ASSIGNMENT").length === 0 ? (
                      <p className="text-xs text-slate-500 mt-2">Woohoo, no assignments due soon!</p>
                    ) : (
                      <ul className="mt-2 space-y-2 text-xs">
                        {activeDetail.posts
                          .filter((p) => p.post_type === "ASSIGNMENT")
                          .slice(0, 4)
                          .map((a) => (
                            <li key={a.id} className="border-l-2 border-indigo-500 pl-2">
                              <div className="font-semibold text-navy-900">{a.title}</div>
                              <div className="text-[11px] text-slate-500">
                                {a.due_date ? `Due: ${a.due_date}` : "No due date"} &bull; {a.points} pts
                              </div>
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                </aside>

                {/* Main Posts Feed */}
                <div className="lg:col-span-3 space-y-4">
                  {(() => {
                    const feed =
                      roomTab === "classwork"
                        ? activeDetail.posts.filter((p) => p.post_type !== "ANNOUNCEMENT")
                        : activeDetail.posts;
                    if (feed.length === 0) {
                      return (
                        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                          {roomTab === "classwork"
                            ? "No lecture slides, lab sheets, or assignments posted yet."
                            : "No announcements in this classroom yet."}
                        </div>
                      );
                    }
                    return feed.map((post) => (
                      <article key={post.id} className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className={`w-9 h-9 rounded-full flex items-center justify-center text-white text-xs font-bold shrink-0 ${
                                post.post_type === "ASSIGNMENT"
                                  ? "bg-amber-600"
                                  : post.post_type === "SLIDE"
                                  ? "bg-blue-700"
                                  : "bg-navy-900"
                              }`}>
                                {post.post_type === "ASSIGNMENT" ? <ClipboardList className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-navy-900 text-sm">{post.title}</span>
                                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                                    {post.post_type_label}
                                  </span>
                                  {post.post_type === "ASSIGNMENT" && post.due_date && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">
                                      Due: {post.due_date} ({post.points} pts)
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {post.author_name} &bull; {formatCTTimestamp(post.created_at)}
                                </div>
                              </div>
                            </div>
                            {activeDetail.classroom.can_manage && (
                              <button
                                type="button"
                                onClick={() => deleteClassroomPost(activeDetail.classroom.id, post.id).then(refreshActiveRoom)}
                                className="text-slate-400 hover:text-red-600 p-1"
                                title="Delete post"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          {post.body && (
                            <p className="text-sm text-slate-700 mt-3 whitespace-pre-wrap leading-relaxed">{post.body}</p>
                          )}

                          {post.attachment_url && (
                            <a
                              href={post.attachment_url}
                              target="_blank"
                              rel="noreferrer"
                              download={post.attachment_url.startsWith("data:") ? post.attachment_name || "attachment" : undefined}
                              className="mt-3 inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-blue-50 text-xs font-semibold text-navy-900"
                            >
                              <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                              {post.attachment_name || "Open Attached Resource"}
                            </a>
                          )}

                          {/* Assignment Turn-In (Students) */}
                          {post.post_type === "ASSIGNMENT" && !isTeacher && (
                            <div className="mt-4 pt-3 border-t border-slate-100">
                              {post.my_submission ? (
                                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs flex flex-wrap justify-between items-center gap-2">
                                  <div>
                                    <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Turned In
                                    </span>
                                    {post.my_submission.grade && (
                                      <span className="ml-2 px-2 py-0.5 rounded bg-emerald-700 text-white font-bold">
                                        Grade: {post.my_submission.grade}/{post.points}
                                      </span>
                                    )}
                                    {post.my_submission.feedback && (
                                      <div className="text-slate-700 mt-1">Feedback: {post.my_submission.feedback}</div>
                                    )}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSubmittingPostId(post.id);
                                      setSubText(post.my_submission?.submission_text || "");
                                      setSubUrl(post.my_submission?.attachment_url || "");
                                    }}
                                    className="text-blue-700 font-semibold hover:underline"
                                  >
                                    Resubmit
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setSubmittingPostId(submittingPostId === post.id ? null : post.id)}
                                  className="px-3.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                                >
                                  + Turn In Assignment
                                </button>
                              )}

                              {submittingPostId === post.id && (
                                <div className="mt-3 p-3 rounded-lg bg-slate-50 border space-y-2">
                                  <textarea
                                    value={subText}
                                    onChange={(e) => setSubText(e.target.value)}
                                    rows={2}
                                    placeholder="Write your answer or notes..."
                                    className="w-full rounded border px-2.5 py-1.5 text-xs bg-white"
                                  />
                                  <input
                                    value={subUrl}
                                    onChange={(e) => setSubUrl(e.target.value)}
                                    placeholder="Submission Drive / GitHub / PDF link"
                                    className="w-full rounded border px-2.5 py-1.5 text-xs bg-white"
                                  />
                                  <div className="flex justify-end gap-2">
                                    <button type="button" onClick={() => setSubmittingPostId(null)} className="px-3 py-1 text-xs text-slate-600">
                                      Cancel
                                    </button>
                                    <button type="button" onClick={() => handleTurnIn(post.id)} className="px-3.5 py-1 rounded bg-emerald-700 text-white text-xs font-semibold">
                                      Submit Work
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Assignment Submissions & Grading (Teachers) */}
                          {post.post_type === "ASSIGNMENT" && activeDetail.classroom.can_manage && (
                            <div className="mt-4 pt-3 border-t border-slate-100">
                              <div className="text-xs font-bold text-navy-900 mb-2">
                                Student Submissions ({post.submissions_count})
                              </div>
                              {post.submissions.length === 0 ? (
                                <p className="text-xs text-slate-500">No students have turned in this assignment yet.</p>
                              ) : (
                                <div className="space-y-2">
                                  {post.submissions.map((sub) => (
                                    <div key={sub.id} className="p-2.5 rounded-lg bg-slate-50 border flex flex-wrap justify-between items-center gap-2 text-xs">
                                      <div>
                                        <span className="font-bold text-navy-900">{sub.student_id_code}</span> — {sub.student_name}
                                        {sub.submission_text && <div className="text-slate-600 mt-0.5">{sub.submission_text}</div>}
                                        {sub.attachment_url && (
                                          <a href={sub.attachment_url} target="_blank" rel="noreferrer" className="text-blue-700 underline">
                                            Open Submission Link
                                          </a>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5">
                                        <input
                                          value={gradeInputs[sub.id]?.grade ?? sub.grade}
                                          onChange={(e) =>
                                            setGradeInputs((p) => ({
                                              ...p,
                                              [sub.id]: { grade: e.target.value, feedback: p[sub.id]?.feedback ?? sub.feedback },
                                            }))
                                          }
                                          placeholder={`/${post.points}`}
                                          className="w-16 rounded border px-2 py-1 text-xs bg-white text-center"
                                        />
                                        <input
                                          value={gradeInputs[sub.id]?.feedback ?? sub.feedback}
                                          onChange={(e) =>
                                            setGradeInputs((p) => ({
                                              ...p,
                                              [sub.id]: { grade: p[sub.id]?.grade ?? sub.grade, feedback: e.target.value },
                                            }))
                                          }
                                          placeholder="Feedback"
                                          className="w-36 rounded border px-2 py-1 text-xs bg-white"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => handleGradeSubmission(post.id, sub.id)}
                                          className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold"
                                        >
                                          Grade
                                        </button>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Class Comments Strip */}
                        <div className="bg-slate-50/80 border-t border-slate-100 px-5 py-3 space-y-2">
                          {post.comments.map((cm) => (
                            <div key={cm.id} className="text-xs flex items-start gap-2">
                              <span className="font-bold text-navy-900 whitespace-nowrap">{cm.author_name}:</span>
                              <span className="text-slate-700 flex-1">{cm.body}</span>
                            </div>
                          ))}
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              value={commentInputs[post.id] || ""}
                              onChange={(e) => setCommentInputs((p) => ({ ...p, [post.id]: e.target.value }))}
                              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleAddComment(post.id); } }}
                              placeholder="Add a class comment..."
                              className="flex-1 rounded-full border border-slate-300 bg-white px-3.5 py-1.5 text-xs focus:outline-none focus:border-navy-800"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddComment(post.id)}
                              className="p-1.5 rounded-full bg-navy-900 text-white hover:bg-navy-800"
                              title="Send comment"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </article>
                    ));
                  })()}
                </div>
              </div>
            )}

            {/* TAB 3: PEOPLE */}
            {roomTab === "people" && (
              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-xs space-y-6">
                <div>
                  <h3 className="text-base font-bold text-navy-900 border-b pb-2">Course Teacher</h3>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-navy-900 text-white font-bold text-sm flex items-center justify-center">
                        {initialsOf(activeDetail.people.teacher.name)}
                      </div>
                      <div>
                        <div className="font-bold text-navy-900 text-sm">{activeDetail.people.teacher.name}</div>
                        <div className="text-xs text-slate-500">{activeDetail.people.teacher.email || "MBSTU CSE Faculty"}</div>
                      </div>
                    </div>
                    <Link href="/consultations" className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold">
                      Book Consultation Slot &rarr;
                    </Link>
                  </div>
                </div>

                <div>
                  <div className="flex justify-between items-center border-b pb-2">
                    <h3 className="text-base font-bold text-navy-900">Enrolled Students</h3>
                    <span className="text-xs font-semibold text-slate-500">{activeDetail.people.student_count} students</span>
                  </div>
                  {activeDetail.people.students.length === 0 ? (
                    <p className="text-xs text-slate-500 mt-3">Roster synced for {activeDetail.classroom.session_name}.</p>
                  ) : (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {activeDetail.people.students.map((st) => (
                        <div key={st.student_id} className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-100 text-xs flex items-center gap-2">
                          <span className="font-bold text-navy-900">{st.student_id}</span>
                          <span className="text-slate-700 truncate">{st.full_name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: CAMPUSOS EXTRAS */}
            {roomTab === "extras" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs space-y-2">
                  <div className="flex items-center gap-2 font-bold text-navy-900 text-sm">
                    <Calendar className="w-4 h-4 text-blue-600" />
                    Official Weekly Class Schedule
                  </div>
                  <p className="text-xs text-slate-600">
                    {activeDetail.classroom.schedule_summary || "Synced from official MBSTU CSE Routine (26/09/2026)."}
                  </p>
                </div>
                <Link
                  href={`/marks?course=${encodeURIComponent(activeDetail.classroom.course_code)}&session=${encodeURIComponent(activeDetail.classroom.session_name)}&semester=${encodeURIComponent(activeDetail.classroom.semester_code)}&teacher=${encodeURIComponent(activeDetail.classroom.teacher_name)}`}
                  className="bg-white rounded-xl border border-slate-200 hover:border-navy-700 p-5 shadow-xs space-y-1 transition"
                >
                  <div className="font-bold text-navy-900 text-sm">CT Marks &amp; Official PDF &rarr;</div>
                  <p className="text-xs text-slate-600">View published Class Test &amp; Participation marks for {activeDetail.classroom.course_code}.</p>
                </Link>
                <Link
                  href={`/knowledge?semester=${encodeURIComponent(activeDetail.classroom.semester_code)}&course=${encodeURIComponent(activeDetail.classroom.course_code)}`}
                  className="bg-white rounded-xl border border-slate-200 hover:border-navy-700 p-5 shadow-xs space-y-1 transition"
                >
                  <div className="font-bold text-navy-900 text-sm">Knowledge Hub (PYQs &amp; Senior Notes) &rarr;</div>
                  <p className="text-xs text-slate-600">Browse all PYQs, senior notes, slides &amp; CT questions for {activeDetail.classroom.semester_code} &bull; {activeDetail.classroom.course_code}.</p>
                </Link>
                <Link
                  href={`/ai-hub?tab=tutor&course=${encodeURIComponent(activeDetail.classroom.course_code)}&title=${encodeURIComponent(activeDetail.classroom.course_title)}`}
                  className="bg-white rounded-xl border border-cyan-200 hover:border-cyan-500 p-5 shadow-xs space-y-1 transition"
                >
                  <div className="font-bold text-navy-900 text-sm">AI Study Tutor &amp; PDF Analyzer &rarr;</div>
                  <p className="text-xs text-slate-600">Generate revision plans, practice questions, and summaries for {activeDetail.classroom.course_title}.</p>
                </Link>
              </div>
            )}
          </div>
        ) : (
          /* ===================== GOOGLE CLASSROOM COURSE CARDS GRID ===================== */
          <>
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h1 className="text-2xl font-bold text-navy-900">Smart Classroom</h1>
                <p className="text-xs text-slate-500 mt-1">
                  Auto-created from official MBSTU CSE Class Routine &amp; Teacher Allotment. Click any course card to open Stream, Classwork, Assignments &amp; People.
                </p>
              </div>
            </div>

            {!isTeacher && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setListTab("current")}
                  className={`px-4 py-2 rounded-lg text-xs font-bold ${
                    listTab === "current" ? "bg-navy-900 text-white" : "bg-white border text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  Current Semester Courses ({currentRooms.length})
                </button>
                <button
                  type="button"
                  onClick={() => setListTab("backlog")}
                  className={`px-4 py-2 rounded-lg text-xs font-bold ${
                    listTab === "backlog" ? "bg-amber-600 text-white" : "bg-white border text-amber-800 hover:bg-amber-50"
                  }`}
                >
                  Enrolled Backlog Courses ({backlogRooms.length})
                </button>
              </div>
            )}

            {loadingList || loadingDetail ? (
              <div className="bg-white rounded-xl border">
                <CampusLoader variant="dot-grid" label="Loading classrooms..." />
              </div>
            ) : displayedRooms.length === 0 ? (
              <div className="bg-white rounded-xl border p-10 text-center text-sm text-slate-500">
                No classrooms found in this tab yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {displayedRooms.map((room) => (
                  <div
                    key={room.id}
                    onClick={() => openClassroom(room.id)}
                    className="cursor-pointer bg-white rounded-2xl border border-slate-200 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition overflow-hidden flex flex-col justify-between group"
                  >
                    {/* Google Classroom Colored Header Banner */}
                    <div
                      className={`bg-gradient-to-r ${
                        THEME_GRADIENTS[room.theme_color] || THEME_GRADIENTS.navy
                      } text-white p-4 relative h-28 flex flex-col justify-between`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-semibold text-blue-200">
                            {room.semester_code} &bull; {room.batch_label} ({room.session_name})
                          </div>
                          <h2 className="font-bold text-base leading-snug line-clamp-1 group-hover:underline mt-0.5">
                            {room.course_code} — {room.course_title}
                          </h2>
                        </div>
                        {room.is_my_class && (
                          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-bold shrink-0">
                            My Class
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-blue-100 truncate pr-14">{room.teacher_name}</div>

                      {/* Signature Overlapping Teacher Avatar Circle */}
                      <div className="w-12 h-12 rounded-full bg-white text-navy-900 font-extrabold text-sm flex items-center justify-center shadow-md border-2 border-white absolute -bottom-6 right-4">
                        {initialsOf(room.teacher_name)}
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-4 pt-7 text-xs text-slate-600 space-y-2 flex-1">
                      <div className="text-[11px] text-slate-500 line-clamp-2">
                        {room.schedule_summary || "Official MBSTU CSE Course Classroom"}
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="px-4 py-2.5 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between text-[11px] text-slate-500">
                      <span>Code: <strong className="font-mono text-navy-900">{room.join_code}</strong></span>
                      <span>{room.posts_count} post{room.posts_count === 1 ? "" : "s"} &bull; {room.assignments_count} assignment{room.assignments_count === 1 ? "" : "s"}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
