"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import TopNav from "@/components/TopNav";
import { CampusUser, getHallPortal, getMe } from "@/lib/api";

export default function HallPortalPage() {
  const router = useRouter();
  const [user, setUser] = useState<CampusUser | null>(null);
  const [hallName, setHallName] = useState("");
  const [students, setStudents] = useState<CampusUser[]>([]);

  useEffect(() => {
    getMe()
      .then((u) => {
        setUser(u);
        return getHallPortal();
      })
      .then((data) => {
        setHallName(data.hall_name);
        setStudents(data.students || []);
      })
      .catch(() => router.push("/dashboard"));
  }, [router]);

  if (!user) return <div className="p-8">Loading Hall Provost Portal...</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <TopNav user={user} />
      <main className="max-w-5xl mx-auto p-6 space-y-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-navy-900">Hall Provost Portal — {hallName}</h1>
          <p className="text-sm text-slate-600 mt-1">
            Total attached students: <strong>{students.length}</strong> (scoped strictly to your Hall).
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-navy-900 text-white">
                <th className="p-2 text-left">Student ID</th>
                <th className="p-2 text-left">Name</th>
                <th className="p-2">Session</th>
                <th className="p-2">Status</th>
                <th className="p-2">Blood Group</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id} className="border-b">
                  <td className="p-2 font-semibold">{s.student_profile_data?.student_id}</td>
                  <td className="p-2">{s.full_name}</td>
                  <td className="p-2 text-center">{s.student_profile_data?.session_name}</td>
                  <td className="p-2 text-center">
                    {s.student_profile_data?.is_residential ? "Residential" : "Non-Residential"}
                  </td>
                  <td className="p-2 text-center">{s.blood_group || "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}