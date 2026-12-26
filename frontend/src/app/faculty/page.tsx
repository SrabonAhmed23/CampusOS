"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import { CampusUser, FacultyItem, getFaculty, getMe } from "@/lib/api";

export default function FacultyPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [faculty, setFaculty] = useState<FacultyItem[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    getMe()
      .then((u) => {
        setUser(u);
        return getFaculty("CSE");
      })
      .then(setFaculty)
      .catch(() => router.push("/login"));
  }, [router]);

  if (!user) return <CampusLoader variant="square-morph" fullScreen label="Loading Faculty Directory..." />;

  const filtered = faculty.filter(
    (f) =>
      f.full_name.toLowerCase().includes(search.toLowerCase()) ||
      f.designation.toLowerCase().includes(search.toLowerCase()) ||
      (f.email || "").toLowerCase().includes(search.toLowerCase())
  );
  const chairman = filtered.find((f) => f.is_chairman);
  const others = filtered.filter((f) => !f.is_chairman);

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-navy-900">MBSTU CSE Faculty &amp; Chairman Directory</h1>
            <p className="text-xs text-slate-500 mt-1">
              Official roster sourced from{" "}
              <a href="https://cse.mbstu.ac.bd/" target="_blank" rel="noreferrer" className="text-blue-600 underline">
                cse.mbstu.ac.bd
              </a>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://mbstu.ac.bd/"
              target="_blank"
              rel="noreferrer"
              className="px-3.5 py-2 rounded-lg border border-navy-800 text-navy-900 hover:bg-navy-900 hover:text-white text-xs font-semibold transition"
            >
              All MBSTU Departments (mbstu.ac.bd) &rarr;
            </a>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, designation, email..."
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white w-64"
            />
          </div>
        </div>

        {chairman && (
          <section className="bg-gradient-to-r from-navy-900 to-navy-800 text-white rounded-xl p-6 shadow-md flex items-center gap-5">
            <img
              src={chairman.photo_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(chairman.full_name)}&background=1e3a8a&color=fff`}
              alt={chairman.full_name}
              className="w-20 h-20 rounded-full object-cover border-2 border-white/40"
            />
            <div>
              <span className="text-xs uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/15 font-semibold">
                Department Chairman
              </span>
              <h2 className="text-xl font-bold mt-1">{chairman.full_name}</h2>
              <p className="text-sm text-blue-200">{chairman.designation} &bull; {chairman.email}</p>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {others.map((f) => (
            <div key={f.id} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center gap-3.5">
              <img
                src={f.photo_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(f.full_name)}&background=0B1650&color=fff`}
                alt={f.full_name}
                className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-bold text-navy-900 text-sm truncate">{f.full_name}</h3>
                  {f.on_leave && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold">On Leave</span>
                  )}
                </div>
                <p className="text-xs text-slate-600">{f.designation}</p>
                <p className="text-[11px] text-blue-700 truncate">{f.email}</p>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}