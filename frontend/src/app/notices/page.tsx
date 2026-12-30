"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  aiDraftNotice,
  CampusUser,
  createNotice,
  deleteNotice,
  DepartmentNoticeItem,
  getMe,
  getNotices,
  getSessions,
  getWeeklyNoticePdfUrl,
  SessionItem,
  triggerWeeklyNoticeReport,
  updateNotice,
} from "@/lib/api";

export default function NoticesPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [notices, setNotices] = useState<DepartmentNoticeItem[]>([]);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetRole, setTargetRole] = useState("STUDENT");
  const [program, setProgram] = useState("BSc");
  const [targetSession, setTargetSession] = useState("All");
  const [isPinned, setIsPinned] = useState(false);
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentData, setAttachmentData] = useState("");
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function loadAll(q?: string) {
    Promise.all([getMe(), getNotices(q ?? search), getSessions()])
      .then(([u, list, sList]) => {
        setUser(u);
        setNotices(list);
        setSessions(sList);
      })
      .catch(() => router.push("/login"));
  }

  useEffect(() => {
    loadAll("");
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("downloadWeeklyPdf") === "1") {
        window.open(getWeeklyNoticePdfUrl(), "_blank", "noopener,noreferrer");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user) return <CampusLoader variant="pulse-rings" fullScreen label="Loading Notice Board..." sublabel="Fetching targeted department announcements" />;

  const canPost = ["SUPER_ADMIN", "CHAIRMAN", "REGISTRAR", "TEACHER", "EXAM_CONTROLLER", "LIBRARIAN"].includes(user.role);
  const canDelete = ["SUPER_ADMIN", "CHAIRMAN", "REGISTRAR"].includes(user.role);
  const isRegistrar = ["REGISTRAR", "SUPER_ADMIN"].includes(user.role);
  const canAccessWeeklyPdf = ["CHAIRMAN", "REGISTRAR", "SUPER_ADMIN"].includes(user.role);

  async function handleTogglePin(n: DepartmentNoticeItem) {
    setErr("");
    setMsg("");
    try {
      const updated = await updateNotice(n.id, { is_pinned: !n.is_pinned });
      setMsg(
        updated.is_pinned
          ? `Pinned "${updated.title}" to top (saved to Audit Log).`
          : `Unpinned "${updated.title}" (saved to Audit Log).`
      );
      loadAll(search);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to update pin status");
    }
  }

  function handleAttachToExisting(noticeId: number, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setErr("");
      setMsg("");
      try {
        await updateNotice(noticeId, {
          attachment_name: file.name,
          attachment_data: String(reader.result || ""),
        });
        setMsg(`Attachment "${file.name}" added to notice and saved to Audit Log.`);
        loadAll(search);
      } catch (errObj: unknown) {
        setErr(errObj instanceof Error ? errObj.message : "Failed to attach file");
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSendWeeklyReport() {
    setErr("");
    setMsg("");
    try {
      const res = await triggerWeeklyNoticeReport();
      setMsg(`Weekly Audit Log PDF notification sent to ${res.notified_chairmen} Chairman account(s)!`);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to notify Chairman");
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) {
      setAttachmentName("");
      setAttachmentData("");
      return;
    }
    setAttachmentName(file.name);
    const reader = new FileReader();
    reader.onload = () => setAttachmentData(String(reader.result || ""));
    reader.readAsDataURL(file);
  }

  async function handleAiPolish() {
    const raw = (body || title).trim();
    if (!raw) {
      setErr("Type a short rough draft in Title or Details first, then click AI Polish.");
      return;
    }
    setAiLoading(true);
    setErr("");
    try {
      const res = await aiDraftNotice(raw, user!.role);
      setTitle(res.suggested_title);
      setBody(res.polished_body);
      setTargetRole(res.recommended_target_role);
      setProgram(res.recommended_program);
      setTargetSession(res.recommended_session);
      setMsg("AI polished your notice and auto-selected the recommended target audience!");
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "AI Service unavailable");
    } finally {
      setAiLoading(false);
    }
  }

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !user) return;
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const created = await createNotice({
        title: title.trim(),
        body: body.trim(),
        target_role: targetRole,
        target_program: program,
        target_session: targetSession,
        attachment_name: attachmentName,
        attachment_data: attachmentData,
        is_pinned: isPinned,
      });
      setTitle("");
      setBody("");
      setAttachmentName("");
      setAttachmentData("");
      setIsPinned(false);
      const count = created.notified_count ?? 0;
      const summary = created.target_summary || `${targetRole} · ${program} · ${targetSession}`;
      setMsg(`Notice published! Notified ${count} targeted recipient(s) (${summary}).`);
      loadAll(search);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to publish notice");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">Targeted Department Notice Board</h1>
            <p className="text-xs text-slate-500 mt-1">
              Notices are strictly filtered by Role, Program (BSc/MSc), and Session, with downloadable attachments &amp; targeted notifications.
            </p>
          </div>
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              loadAll(e.target.value);
            }}
            placeholder="Search notices..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white w-60"
          />
        </div>

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {canPost && (
          <form onSubmit={handlePost} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <h2 className="font-bold text-navy-900 text-sm">Publish New Targeted Notice</h2>
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleAiPolish}
                className="px-3 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold"
              >
                {aiLoading ? "Polishing..." : "✨ AI Polish & Auto-Target"}
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notice Title *" className="md:col-span-2 rounded-lg border px-3 py-2 text-sm" required />
              <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="rounded-lg border px-2 py-2 text-xs bg-white">
                <option value="STUDENT">Students Only</option>
                <option value="TEACHER">Teachers Only</option>
                <option value="ALUMNI">Alumni Only</option>
                <option value="ALL">Everyone</option>
              </select>
              <div className="flex gap-2">
                <select value={program} onChange={(e) => setProgram(e.target.value)} className="flex-1 rounded-lg border px-2 py-2 text-xs bg-white">
                  <option value="BSc">BSc</option>
                  <option value="MSc">MSc</option>
                  <option value="All">All</option>
                </select>
                <select value={targetSession} onChange={(e) => setTargetSession(e.target.value)} className="flex-1 rounded-lg border px-2 py-2 text-xs bg-white">
                  <option value="All">All Sessions</option>
                  {sessions.map((s) => (
                    <option key={s.id} value={s.name}>{s.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Notice details..." rows={2} className="w-full rounded-lg border px-3 py-2 text-sm" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <label className="text-xs text-slate-600 flex items-center gap-2">
                  <span className="font-semibold">Attachment (optional):</span>
                  <input type="file" accept=".pdf,image/*,.doc,.docx" onChange={handleFileChange} className="text-xs" />
                  {attachmentName && <span className="text-emerald-700 font-semibold">{attachmentName}</span>}
                </label>
                {isRegistrar ? (
                  <label className="text-xs text-slate-700 flex items-center gap-1.5 font-semibold">
                    <input type="checkbox" checked={isPinned} onChange={(e) => setIsPinned(e.target.checked)} />
                    Pin to Top (Registrar Control)
                  </label>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Pin / Unpin is managed by Departmental Register
                  </span>
                )}
              </div>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-navy-800 text-white text-xs font-semibold">
                {saving ? "Publishing..." : "Publish Targeted Notice"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {notices.map((n) => (
            <div key={n.id} className={`bg-white rounded-xl border p-5 shadow-sm ${n.is_pinned ? "border-blue-400 ring-1 ring-blue-100" : "border-slate-200"}`}>
              <div className="flex flex-wrap justify-between items-center gap-2">
                <div className="flex items-center gap-2">
                  {n.is_pinned && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">Pinned</span>}
                  <h3 className="font-bold text-navy-900">{n.title}</h3>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">Target: {n.target_role}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">{n.target_program}</span>
                  {n.target_session && n.target_session !== "All" && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">{n.target_session}</span>
                  )}
                  {isRegistrar && (
                    <button
                      type="button"
                      onClick={() => handleTogglePin(n)}
                      className={`px-2 py-0.5 rounded font-semibold transition ${
                        n.is_pinned
                          ? "bg-amber-100 hover:bg-amber-200 text-amber-900"
                          : "bg-slate-100 hover:bg-amber-100 text-slate-700"
                      }`}
                    >
                      {n.is_pinned ? "Unpin" : "Pin"}
                    </button>
                  )}
                  {canPost && (
                    <label className="cursor-pointer px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold transition">
                      {n.attachment_data ? "Replace File" : "+ Attach"}
                      <input
                        type="file"
                        accept=".pdf,image/*,.doc,.docx"
                        onChange={(e) => handleAttachToExisting(n.id, e)}
                        className="hidden"
                      />
                    </label>
                  )}
                  {canDelete && (
                    <button
                      onClick={async () => {
                        await deleteNotice(n.id);
                        loadAll(search);
                      }}
                      className="px-2 py-0.5 rounded bg-red-50 hover:bg-red-100 text-red-700 font-semibold"
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
              {n.body && <p className="text-sm text-slate-700 mt-2">{n.body}</p>}
              {n.attachment_data && (
                <div className="mt-3 p-2.5 rounded-lg bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-navy-900">
                    Attachment: {n.attachment_name || "Notice_Document"}
                  </span>
                  <a
                    href={n.attachment_data}
                    download={n.attachment_name || "notice_attachment"}
                    className="px-3 py-1 rounded bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
                  >
                    Download Attachment &darr;
                  </a>
                </div>
              )}
              <div className="text-xs text-slate-400 mt-3">
                Posted by {n.posted_by_name} &bull; {new Date(n.created_at).toLocaleDateString()}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
