"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import {
  CampusUser,
  createLibraryRequest,
  getLibraryRequests,
  getMe,
  LibraryBookRequestItem,
  upvoteLibraryRequest,
} from "@/lib/api";

export default function SeminarLibraryPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [reqTitle, setReqTitle] = useState("");
  const [requests, setRequests] = useState<LibraryBookRequestItem[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function loadAll() {
    Promise.all([getMe(), getLibraryRequests()])
      .then(([u, reqs]) => {
        setUser(u);
        setRequests(reqs);
      })
      .catch(() => router.push("/login"));
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user) return <div className="p-8 text-slate-600">Loading CSE Seminar Library...</div>;

  const books = [
    { title: "Introduction to Algorithms (CLRS)", author: "Cormen et al.", total: 8, available: 3 },
    { title: "Applying UML and Patterns", author: "Craig Larman", total: 5, available: 0 },
    { title: "Operating System Concepts", author: "Silberschatz", total: 6, available: 4 },
  ];

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    setErr("");
    setMsg("");
    try {
      await createLibraryRequest(reqTitle.trim());
      setReqTitle("");
      setMsg("Book request submitted and Librarian notified!");
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not submit request");
    }
  }

  async function handleUpvote(reqId: number) {
    setErr("");
    setMsg("");
    try {
      const updated = await upvoteLibraryRequest(reqId);
      setRequests((prev) =>
        prev.map((r) => (r.id === reqId ? { ...r, votes: updated.votes, has_upvoted: true } : r))
      );
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "You can only upvote once per ID.");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <h1 className="text-2xl font-bold text-navy-900">CSE Department Seminar Library</h1>

        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h2 className="font-bold text-navy-900 mb-3">Live Book Inventory</h2>
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-navy-900 text-white">
                <th className="p-2 text-left">Book Title</th>
                <th className="p-2 text-left">Author</th>
                <th className="p-2">Total</th>
                <th className="p-2">Available</th>
                <th className="p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {books.map((b, i) => (
                <tr key={i} className="border-b">
                  <td className="p-2 font-semibold">{b.title}</td>
                  <td className="p-2">{b.author}</td>
                  <td className="p-2 text-center">{b.total}</td>
                  <td className="p-2 text-center font-bold">{b.available}</td>
                  <td className="p-2 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${b.available > 0 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"}`}>
                      {b.available > 0 ? "Available" : "Issued Out"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3">
          <h2 className="font-bold text-navy-900">Request Unavailable / Never-Purchased Book (Notifies Librarian)</h2>
          {msg && <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
          {err && <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}
          <form onSubmit={handleRequest} className="flex gap-2">
            <input value={reqTitle} onChange={(e) => setReqTitle(e.target.value)} placeholder="Enter Book Title & Author..." className="flex-1 rounded-lg border px-3 py-2 text-sm" required />
            <button type="submit" className="px-4 py-2 rounded-lg bg-navy-800 text-white text-xs font-semibold">Request Book</button>
          </form>
          <div className="space-y-2 pt-2">
            {requests.map((r) => (
              <div key={r.id} className="p-3 rounded-lg bg-slate-50 border flex justify-between items-center text-sm">
                <div>
                  <div className="font-medium text-slate-900">{r.title}</div>
                  <div className="text-[11px] text-slate-500">Requested by {r.requested_by}</div>
                </div>
                <button
                  onClick={() => handleUpvote(r.id)}
                  disabled={r.has_upvoted}
                  className={`px-3 py-1 rounded text-xs font-semibold transition ${
                    r.has_upvoted
                      ? "bg-emerald-100 text-emerald-800 cursor-not-allowed"
                      : "bg-blue-100 hover:bg-blue-200 text-blue-800"
                  }`}
                >
                  {r.has_upvoted ? `Upvoted (${r.votes})` : `Upvote (${r.votes})`}
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
