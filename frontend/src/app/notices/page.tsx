"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import { CampusUser, createNotice, DepartmentNoticeItem, getMe, getNotices } from "@/lib/api";

export default function NoticesPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [notices, setNotices] = useState<DepartmentNoticeItem[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [targetRole, setTargetRole] = useState("STUDENT");
  const [program, setProgram] = useState("BSc");
  const [attachmentName, setAttachmentName] = useState("");
  const [attachmentData, setAttachmentData] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function loadAll() {
    Promise.all([getMe(), getNotices()])
      .then(([u, list]) => {
        setUser(u);
        setNotices(list);
      })
      .catch(() => router.push("/login"));
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user) return <div className="p-8 text-slate-600">Loading Notice Board...</div>;

  const canPost = ["SUPER_ADMIN", "CHAIRMAN", "REGISTRAR", "TEACHER", "EXAM_CONTROLLER", "LIBRARIAN"].includes(user.role);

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

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !user) return;
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      await createNotice({
        title: title.trim(),
        body: body.trim(),
        target_role: targetRole,
        target_program: program,
        target_session: "2023-24",
        attachment_name: attachmentName,
        attachment_data: attachmentData,
      });
      setTitle("");
      setBody("");
      setAttachmentName("");
      setAttachmentData("");
      setMsg("Notice published!");
      loadAll();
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
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Targeted Department Notice Board</h1>
          <p className="text-xs text-slate-500 mt-1">
            Notices are strictly filtered by Role, Program (BSc/MSc), and Session, with downloadable attachments from Staff, Register &amp; Chairman.
          </p>
        </div>

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {canPost && (
          <form onSubmit={handlePost} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
            <h2 className="font-bold text-navy-900 text-sm">Publish New Targeted Notice</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Notice Title *" className="md:col-span-2 rounded-lg border px-3 py-2 text-sm" required />
              <div className="flex gap-2">
                <select value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="flex-1 rounded-lg border px-2 py-2 text-xs bg-white">
                  <option value="STUDENT">Students Only</option>
                  <option value="TEACHER">Teachers Only</option>
                  <option value="ALUMNI">Alumni Only</option>
                  <option value="ALL">Everyone</option>
                </select>
                <select value={program} onChange={(e) => setProgram(e.target.value)} className="rounded-lg border px-2 py-2 text-xs bg-white">
                  <option value="BSc">BSc</option>
                  <option value="MSc">MSc</option>
                  <option value="All">All</option>
                </select>
              </div>
            </div>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="Notice details..." rows={2} className="w-full rounded-lg border px-3 py-2 text-sm" />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="text-xs text-slate-600 flex items-center gap-2">
                <span className="font-semibold">Attachment (PDF / Image / Doc, optional):</span>
                <input
                  type="file"
                  accept=".pdf,image/*,.doc,.docx"
                  onChange={handleFileChange}
                  className="text-xs"
                />
                {attachmentName && <span className="text-emerald-700 font-semibold">{attachmentName}</span>}
              </label>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-lg bg-navy-800 text-white text-xs font-semibold">
                {saving ? "Publishing..." : "Publish Targeted Notice"}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-3">
          {notices.map((n) => (
            <div key={n.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h3 className="font-bold text-navy-900">{n.title}</h3>
                <div className="flex gap-2 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-semibold">Target: {n.target_role}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">{n.target_program}</span>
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
