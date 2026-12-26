"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import CampusLoader from "@/components/CampusLoader";
import { CampusUser, getHalls, getMe, HallItem } from "@/lib/api";

export default function HallsPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [halls, setHalls] = useState<HallItem[]>([]);

  useEffect(() => {
    getMe()
      .then((u) => {
        setUser(u);
        return getHalls();
      })
      .then(setHalls)
      .catch(() => router.push("/login"));
  }, [router]);

  if (!user) return <CampusLoader variant="gradient-ring" fullScreen label="Loading MBSTU Halls..." />;

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            MBSTU Residential Halls &amp; Meal Token System (7 Official Halls)
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Select your residential hall below to access its <strong>Hall Portal &amp; Meal Token System</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {halls.map((h) => (
            <div key={h.id} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-bold text-navy-900 text-base">{h.name}</h2>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 font-medium">
                    Hall &amp; Meal Token
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">MBSTU, Santosh, Tangail-1902 &bull; {h.phone}</p>
              </div>
              <div className="mt-4">
                {h.is_external_active && h.portal_url ? (
                  <a
                    href={h.portal_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block px-4 py-2 rounded-lg bg-navy-800 hover:bg-navy-900 text-white text-xs font-semibold"
                  >
                    Open Hall &amp; Meal Token Portal &rarr;
                  </a>
                ) : (
                  <span className="inline-block px-3 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-xs font-medium">
                    Hall &amp; Meal Token Portal Coming Soon
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}