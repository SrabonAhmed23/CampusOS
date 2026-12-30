"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import {
  addLibraryBook,
  aiLibraryPurchasePlan,
  AvailableExamForMarksheet,
  CampusUser,
  createLibraryRequest,
  getLibraryBooks,
  getLibraryRequests,
  getMe,
  getPhysicalMarksheetNotices,
  LibraryBookItem,
  LibraryBookRequestItem,
  markLibraryRequestAvailable,
  PhysicalMarksheetNoticeItem,
  postPhysicalMarksheetNotice,
  upvoteLibraryRequest,
} from "@/lib/api";

const SEMESTERS = ["ALL", "1Y1S", "1Y2S", "2Y1S", "2Y2S", "3Y1S", "3Y2S"];

export default function SeminarLibraryPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [activeTab, setActiveTab] = useState<"catalog" | "requests" | "marksheets">("catalog");

  // Catalog state
  const [books, setBooks] = useState<LibraryBookItem[]>([]);
  const [semFilter, setSemFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [showAddBook, setShowAddBook] = useState(false);
  const [newBook, setNewBook] = useState({
    title: "",
    author: "",
    edition: "",
    publisher: "",
    year: "",
    course_codes: "",
    semester_code: "3Y1S",
    total_copies: 4,
    shelf_location: "New Arrivals",
  });

  // Requests state
  const [reqTitle, setReqTitle] = useState("");
  const [requests, setRequests] = useState<LibraryBookRequestItem[]>([]);
  const [availModalReq, setAvailModalReq] = useState<LibraryBookRequestItem | null>(null);
  const [availNote, setAvailNote] = useState("Now available to borrow from CSE Seminar Library.");
  const [availCopies, setAvailCopies] = useState(4);
  const [availAuthor, setAvailAuthor] = useState("");
  const [availShelf, setAvailShelf] = useState("New Arrivals Shelf");
  const [aiPlan, setAiPlan] = useState<any>(null);
  const [aiLoading, setAiLoading] = useState(false);

  // Physical Marksheets state
  const [marksheetNotices, setMarksheetNotices] = useState<PhysicalMarksheetNoticeItem[]>([]);
  const [availableExams, setAvailableExams] = useState<AvailableExamForMarksheet[]>([]);
  const [msExamTitle, setMsExamTitle] = useState("");
  const [msSemester, setMsSemester] = useState("");
  const [msMessage, setMsMessage] = useState(
    "Original printed marksheets for the listed Student IDs (Regular & Backlog candidates) have arrived at the CSE Seminar Library. Please bring your Student ID Card to collect."
  );
  const [msIdsText, setMsIdsText] = useState("");
  const [expandedNoticeId, setExpandedNoticeId] = useState<number | null>(null);

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  function loadBooks(sem = semFilter, q = search) {
    getLibraryBooks(sem, q).then(setBooks).catch(() => {});
  }

  function loadAll() {
    getMe()
      .then((u) => {
        setUser(u);
        const curSem = u.student_profile_data?.current_semester;
        const effectiveSem = semFilter === "ALL" && curSem && SEMESTERS.includes(curSem) ? curSem : semFilter;
        if (effectiveSem !== semFilter) setSemFilter(effectiveSem);
        return Promise.all([
          getLibraryBooks(effectiveSem, search),
          getLibraryRequests(),
          getPhysicalMarksheetNotices(),
        ]);
      })
      .then(([bList, reqs, msRes]) => {
        setBooks(bList);
        setRequests(reqs);
        setMarksheetNotices(msRes.notices || []);
        setAvailableExams(msRes.available_exams || []);
      })
      .catch(() => router.push("/login"));
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!user) return <CampusLoader variant="bouncing-dots" fullScreen label="Loading CSE Seminar Library..." sublabel="Fetching book catalog & marksheet notices" />;

  const isLibrarian = ["LIBRARIAN", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);
  const canPostMarksheet = ["LIBRARIAN", "CHAIRMAN", "SUPER_ADMIN", "REGISTRAR"].includes(user.role);

  async function handleAddBook(e: React.FormEvent) {
    e.preventDefault();
    if (!newBook.title.trim()) return;
    setErr("");
    setMsg("");
    try {
      await addLibraryBook(newBook);
      setMsg(`Added "${newBook.title}" to CSE Seminar Library catalog!`);
      setNewBook({
        title: "",
        author: "",
        edition: "",
        publisher: "",
        year: "",
        course_codes: "",
        semester_code: "3Y1S",
        total_copies: 4,
        shelf_location: "New Arrivals",
      });
      setShowAddBook(false);
      loadBooks();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not add book");
    }
  }

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    if (!reqTitle.trim()) return;
    setErr("");
    setMsg("");
    try {
      await createLibraryRequest(reqTitle.trim());
      setReqTitle("");
      setMsg("Book request submitted and Seminar Librarian notified!");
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

  async function handleMarkAvailable(e: React.FormEvent) {
    e.preventDefault();
    if (!availModalReq) return;
    setErr("");
    setMsg("");
    try {
      const res = await markLibraryRequestAvailable(availModalReq.id, {
        available_note: availNote,
        copies: availCopies,
        author: availAuthor,
        shelf_location: availShelf,
      });
      setMsg(res.message);
      setAvailModalReq(null);
      setAvailAuthor("");
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Could not mark book available");
    }
  }

  async function handlePostMarksheet(e: React.FormEvent) {
    e.preventDefault();
    if (!msExamTitle.trim() || !msIdsText.trim()) {
      setErr("Select a published exam or enter Exam Title and at least one Student ID.");
      return;
    }
    setErr("");
    setMsg("");
    try {
      const created = await postPhysicalMarksheetNotice({
        exam_title: msExamTitle.trim(),
        semester_code: msSemester.trim(),
        message: msMessage.trim(),
        student_ids: msIdsText,
      });
      setMsg(
        `Physical marksheet notice posted for ${created.total_listed_ids} Student ID(s)! Immediately notified ${created.notified_registered_count ?? 0} registered student(s) (unregistered IDs will be notified automatically upon signup).`
      );
      setMsExamTitle("");
      setMsSemester("");
      setMsIdsText("");
      loadAll();
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Failed to post physical marksheet notice");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-6xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">CSE Department Seminar Library</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Official MBSTU CSE 1st&ndash;3rd Year Syllabus Textbook Inventory, Book Requests, and ID-Based Physical Marksheet Collection.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab("catalog")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === "catalog" ? "bg-navy-900 text-white" : "bg-white border text-slate-700 hover:bg-slate-100"
              }`}
            >
              Book Catalog ({books.length})
            </button>
            <button
              onClick={() => setActiveTab("requests")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
                activeTab === "requests" ? "bg-navy-900 text-white" : "bg-white border text-slate-700 hover:bg-slate-100"
              }`}
            >
              Book Requests ({requests.length})
            </button>
            <button
              onClick={() => setActiveTab("marksheets")}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                activeTab === "marksheets" ? "bg-emerald-700 text-white" : "bg-white border text-emerald-800 hover:bg-emerald-50"
              }`}
            >
              <span>Physical Marksheets</span>
              {marksheetNotices.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-900">
                  {marksheetNotices.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Highlight Banner for Students if a Physical Marksheet is Ready for THEIR ID */}
        {!canPostMarksheet && marksheetNotices.length > 0 && (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-wrap justify-between items-center gap-3">
            <div>
              <div className="font-bold text-emerald-950 text-sm">
                Your Original Physical Marksheet is Ready for Collection at CSE Seminar Library!
              </div>
              <div className="text-xs text-emerald-800 mt-0.5">
                {marksheetNotices.length} exam marksheet notice(s) match your Student ID ({user.student_profile_data?.student_id}).
              </div>
            </div>
            <button
              onClick={() => setActiveTab("marksheets")}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
            >
              View Collection Details &rarr;
            </button>
          </div>
        )}

        {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{msg}</div>}
        {err && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">{err}</div>}

        {/* TAB 1: LIVE BOOK INVENTORY (163 Official MBSTU CSE Syllabus Books) */}
        {activeTab === "catalog" && (
          <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div className="flex flex-wrap gap-1.5">
                {SEMESTERS.map((sem) => (
                  <button
                    key={sem}
                    onClick={() => {
                      setSemFilter(sem);
                      loadBooks(sem, search);
                    }}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition ${
                      semFilter === sem ? "bg-navy-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {sem === "ALL" ? "All Semesters" : sem}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    loadBooks(semFilter, e.target.value);
                  }}
                  placeholder="Search title, author, course (e.g. Tanenbaum, CSE3101)..."
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs w-72"
                />
                {isLibrarian && (
                  <button
                    onClick={() => setShowAddBook(!showAddBook)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                  >
                    {showAddBook ? "Cancel" : "+ Add Book"}
                  </button>
                )}
              </div>
            </div>

            {showAddBook && isLibrarian && (
              <form onSubmit={handleAddBook} className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs">
                <input
                  value={newBook.title}
                  onChange={(e) => setNewBook({ ...newBook, title: e.target.value })}
                  placeholder="Book Title *"
                  className="md:col-span-2 rounded border px-2.5 py-1.5 bg-white"
                  required
                />
                <input
                  value={newBook.author}
                  onChange={(e) => setNewBook({ ...newBook, author: e.target.value })}
                  placeholder="Author(s)"
                  className="rounded border px-2.5 py-1.5 bg-white"
                />
                <input
                  value={newBook.course_codes}
                  onChange={(e) => setNewBook({ ...newBook, course_codes: e.target.value })}
                  placeholder="Course Code (e.g. CSE3105)"
                  className="rounded border px-2.5 py-1.5 bg-white"
                />
                <input
                  value={newBook.edition}
                  onChange={(e) => setNewBook({ ...newBook, edition: e.target.value })}
                  placeholder="Edition (e.g. 9th)"
                  className="rounded border px-2.5 py-1.5 bg-white"
                />
                <input
                  value={newBook.publisher}
                  onChange={(e) => setNewBook({ ...newBook, publisher: e.target.value })}
                  placeholder="Publisher"
                  className="rounded border px-2.5 py-1.5 bg-white"
                />
                <select
                  value={newBook.semester_code}
                  onChange={(e) => setNewBook({ ...newBook, semester_code: e.target.value })}
                  className="rounded border px-2.5 py-1.5 bg-white"
                >
                  {SEMESTERS.filter((s) => s !== "ALL").map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={newBook.total_copies}
                  onChange={(e) => setNewBook({ ...newBook, total_copies: Number(e.target.value) })}
                  placeholder="Copies"
                  className="rounded border px-2.5 py-1.5 bg-white"
                />
                <div className="md:col-span-4 flex justify-end">
                  <button type="submit" className="px-4 py-1.5 rounded-lg bg-navy-900 text-white font-semibold">
                    Save to Seminar Library Catalog
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-navy-900 text-white">
                    <th className="p-2.5 text-left">Sem</th>
                    <th className="p-2.5 text-left">Course(s)</th>
                    <th className="p-2.5 text-left">Book Title</th>
                    <th className="p-2.5 text-left">Author</th>
                    <th className="p-2.5 text-left">Ed. / Publisher / Year</th>
                    <th className="p-2.5 text-center">Shelf</th>
                    <th className="p-2.5 text-center">Copies</th>
                  </tr>
                </thead>
                <tbody>
                  {books.map((b, i) => (
                    <tr key={b.id} className={i % 2 === 1 ? "bg-slate-50 border-b" : "bg-white border-b"}>
                      <td className="p-2.5 font-semibold text-xs text-slate-600 whitespace-nowrap">{b.semester_code}</td>
                      <td className="p-2.5 text-xs font-semibold text-blue-800 whitespace-nowrap">{b.course_codes || "—"}</td>
                      <td className="p-2.5 font-semibold text-navy-900">{b.title}</td>
                      <td className="p-2.5 text-xs text-slate-700">{b.author || "—"}</td>
                      <td className="p-2.5 text-xs text-slate-500">
                        {[b.edition, b.publisher, b.year].filter(Boolean).join(" • ") || "—"}
                      </td>
                      <td className="p-2.5 text-center text-xs text-slate-600 whitespace-nowrap">{b.shelf_location}</td>
                      <td className="p-2.5 text-center whitespace-nowrap">
                        <span
                          className={`text-xs px-2 py-0.5 rounded-full font-semibold ${
                            b.available_copies > 0 ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                          }`}
                        >
                          {b.available_copies} / {b.total_copies}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {books.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-xs text-slate-500">
                        No books matched your filter. Try clearing the search or request a new book in the Book Requests tab.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 2: BOOK REQUESTS & LIBRARIAN AVAILABILITY NOTIFICATION */}
        {activeTab === "requests" && (
          <section className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h2 className="font-bold text-navy-900">Request Unavailable / Never-Purchased Book</h2>
                <p className="text-xs text-slate-500">
                  Each ID can upvote once. When the Seminar Librarian marks a requested book as Available, every upvoter is notified automatically!
                </p>
              </div>
              {isLibrarian && (
                <button
                  disabled={aiLoading}
                  onClick={async () => {
                    setAiLoading(true);
                    setErr("");
                    try {
                      setAiPlan(await aiLibraryPurchasePlan());
                    } catch (e: unknown) {
                      setErr(e instanceof Error ? e.message : "AI Service unavailable");
                    } finally {
                      setAiLoading(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-800 text-xs font-semibold"
                >
                  {aiLoading ? "Analyzing Demand..." : "✨ Generate AI Purchase Plan"}
                </button>
              )}
            </div>

            {aiPlan && (
              <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2 text-xs">
                <div className="font-bold text-navy-900">{aiPlan.summary}</div>
                {aiPlan.recommendations.map((rec: any) => (
                  <div key={rec.rank} className="p-2.5 rounded bg-white border flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <strong>#{rec.rank} {rec.title}</strong> ({rec.votes} upvotes) &mdash; <span className="text-slate-600">{rec.justification}</span>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full font-bold ${rec.priority === "HIGH" ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-800"}`}>
                      {rec.priority} ({rec.recommended_copies} copies)
                    </span>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleRequest} className="flex gap-2">
              <input
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
                placeholder="Enter Book Title & Author..."
                className="flex-1 rounded-lg border px-3 py-2 text-sm"
                required
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-navy-800 text-white text-xs font-semibold">
                Request Book
              </button>
            </form>

            <div className="space-y-2.5 pt-2">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className={`p-3.5 rounded-lg border flex flex-wrap justify-between items-center gap-3 text-sm ${
                    r.status === "AVAILABLE" ? "bg-emerald-50/70 border-emerald-200" : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{r.title}</span>
                      {r.status === "AVAILABLE" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">
                          Available in Library
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Requested by {r.requested_by}
                      {r.available_note && <span className="text-emerald-800 font-semibold"> &bull; {r.available_note}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleUpvote(r.id)}
                      disabled={r.has_upvoted || r.status === "AVAILABLE"}
                      className={`px-3 py-1 rounded text-xs font-semibold transition ${
                        r.has_upvoted || r.status === "AVAILABLE"
                          ? "bg-emerald-100 text-emerald-800 cursor-not-allowed"
                          : "bg-blue-100 hover:bg-blue-200 text-blue-800"
                      }`}
                    >
                      {r.has_upvoted ? `Upvoted (${r.votes})` : `Upvote (${r.votes})`}
                    </button>
                    {isLibrarian && r.status !== "AVAILABLE" && (
                      <button
                        onClick={() => {
                          setAvailModalReq(r);
                          setAvailNote("Now available to borrow from CSE Seminar Library.");
                          setAvailCopies(4);
                          setAvailShelf("New Arrivals Shelf");
                        }}
                        className="px-3 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                      >
                        Mark Available &amp; Notify Upvoters
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 3: ID-BASED PHYSICAL MARKSHEET COLLECTION NOTICES */}
        {activeTab === "marksheets" && (
          <section className="space-y-5">
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-navy-900">
              <strong>E-Marksheet vs. Original Physical Marksheet:</strong> You can view and print your E-Marksheet immediately from{" "}
              <a href="/profile" className="underline font-semibold text-blue-700">My Profile</a> as soon as results are published. Official printed physical marksheets arrive later at the{" "}
              <strong>CSE Seminar Library</strong> and are notified strictly by <strong>Student ID</strong> (including cross-session Backlog candidates who sat for that exam).
            </div>

            {canPostMarksheet && (
              <form onSubmit={handlePostMarksheet} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
                <div>
                  <h2 className="font-bold text-navy-900 text-base">
                    Post Physical Marksheet Collection Notice (ID-Based)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Select a previously published exam to auto-load ALL Regular &amp; cross-session Backlog Student IDs from that exam, or paste/edit IDs manually. Only students whose exact ID is listed will be notified.
                  </p>
                </div>

                {availableExams.length > 0 && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <div className="text-xs font-bold text-slate-700">Quick-Load Student IDs from Published Exam Results:</div>
                    <div className="flex flex-wrap gap-2">
                      {availableExams.map((ex, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setMsExamTitle(ex.exam_title);
                            setMsSemester(ex.semester_code);
                            setMsIdsText(ex.student_ids.join(", "));
                          }}
                          className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-blue-300 text-navy-900 text-xs font-semibold transition"
                        >
                          {ex.semester_code} &mdash; {ex.exam_title} ({ex.count} IDs incl. Backlog)
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    value={msExamTitle}
                    onChange={(e) => setMsExamTitle(e.target.value)}
                    placeholder="Examination Title (e.g. 1st Year 2nd Semester Final Exam, 2024) *"
                    className="md:col-span-2 rounded-lg border px-3 py-2 text-sm"
                    required
                  />
                  <input
                    value={msSemester}
                    onChange={(e) => setMsSemester(e.target.value)}
                    placeholder="Semester Code (e.g. 1Y2S)"
                    className="rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Eligible Student IDs (Regular + Cross-Session Backlog IDs, comma or newline separated) *
                  </label>
                  <textarea
                    rows={3}
                    value={msIdsText}
                    onChange={(e) => setMsIdsText(e.target.value)}
                    placeholder="CE24001, CE24029, CE23034, CE22049..."
                    className="w-full rounded-lg border px-3 py-2 text-xs font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Collection Instructions</label>
                  <textarea
                    rows={2}
                    value={msMessage}
                    onChange={(e) => setMsMessage(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end">
                  <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold">
                    Publish Physical Marksheet Notice &amp; Notify Listed IDs
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-3">
              <h2 className="font-bold text-navy-900 text-base">
                {canPostMarksheet ? "Published Physical Marksheet Collection Notices" : "Physical Marksheets Ready for Your Student ID"}
              </h2>
              {marksheetNotices.length === 0 ? (
                <div className="bg-white rounded-xl border border-slate-200 p-6 text-center text-xs text-slate-500">
                  {canPostMarksheet
                    ? "No physical marksheet collection notices posted yet."
                    : "No physical marksheets are currently awaiting collection for your Student ID."}
                </div>
              ) : (
                marksheetNotices.map((n) => (
                  <div key={n.id} className="bg-white rounded-xl border border-emerald-200 p-5 shadow-sm space-y-2">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <div className="flex items-center gap-2">
                        {n.semester_code && (
                          <span className="px-2 py-0.5 rounded-full bg-navy-900 text-white text-[10px] font-bold">
                            {n.semester_code}
                          </span>
                        )}
                        <h3 className="font-bold text-navy-900 text-sm">{n.exam_title}</h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                        {canPostMarksheet ? `${n.total_listed_ids} Listed ID(s)` : "Ready for Your ID"}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700">{n.message}</p>
                    <div className="flex flex-wrap justify-between items-center text-[11px] text-slate-400 pt-1">
                      <span>Posted by {n.posted_by_name} &bull; {new Date(n.created_at).toLocaleDateString()}</span>
                      {canPostMarksheet && n.target_student_ids && n.target_student_ids.length > 0 && (
                        <button
                          onClick={() => setExpandedNoticeId(expandedNoticeId === n.id ? null : n.id)}
                          className="text-blue-700 hover:underline font-semibold"
                        >
                          {expandedNoticeId === n.id ? "Hide Listed IDs" : `View ${n.target_student_ids.length} Listed IDs`}
                        </button>
                      )}
                    </div>
                    {canPostMarksheet && expandedNoticeId === n.id && n.target_student_ids && (
                      <div className="mt-2 p-3 rounded-lg bg-slate-50 border flex flex-wrap gap-1.5">
                        {n.target_student_ids.map((sid) => (
                          <span key={sid} className="px-2 py-0.5 rounded bg-white border text-[11px] font-mono text-slate-700">
                            {sid}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* Librarian Modal: Mark Requested Book Available & Notify Upvoters */}
        {availModalReq && (
          <div
            onClick={() => setAvailModalReq(null)}
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          >
            <form
              onSubmit={handleMarkAvailable}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4"
            >
              <div>
                <h3 className="text-lg font-bold text-emerald-800">Mark Book Available &amp; Notify Upvoters</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Book: <strong>{availModalReq.title}</strong> ({availModalReq.votes} upvote(s))
                </p>
              </div>
              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Author (optional)</label>
                  <input
                    value={availAuthor}
                    onChange={(e) => setAvailAuthor(e.target.value)}
                    placeholder="e.g. Author Name"
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Copies Arrived</label>
                    <input
                      type="number"
                      min={1}
                      value={availCopies}
                      onChange={(e) => setAvailCopies(Number(e.target.value))}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Shelf Location</label>
                    <input
                      value={availShelf}
                      onChange={(e) => setAvailShelf(e.target.value)}
                      className="w-full rounded-lg border px-3 py-2"
                    />
                  </div>
                </div>
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Availability Notice Message</label>
                  <textarea
                    rows={2}
                    value={availNote}
                    onChange={(e) => setAvailNote(e.target.value)}
                    className="w-full rounded-lg border px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAvailModalReq(null)}
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold"
                >
                  Confirm Available &amp; Notify All Upvoters
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
