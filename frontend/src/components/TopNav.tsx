"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CampusOSLogo from "@/components/CampusOSLogo";
import { CampusUser, clearTokens } from "@/lib/api";

export default function TopNav({ user }: { user: CampusUser }) {
  const router = useRouter();
  const canApprove = ["SUPER_ADMIN", "CHAIRMAN", "REGISTRAR", "EXAM_CONTROLLER"].includes(user.role);
  const isHallProvost = ["HALL_PROVOST", "SUPER_ADMIN"].includes(user.role);
  const canConsult = ["STUDENT", "ALUMNI", "TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);

  return (
    <header className="bg-navy-900 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-3 print:hidden">
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/dashboard" className="font-bold text-lg tracking-tight flex items-center gap-2"><CampusOSLogo size={28} />
          CampusOS <span className="text-blue-300 text-xs font-normal">MBSTU</span>
        </Link>
        <nav className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <Link href="/dashboard" className="hover:text-blue-300">Dashboard</Link>
          <Link href="/notices" className="hover:text-blue-300">Notices</Link>
          <Link href="/classroom" className="hover:text-blue-300">Classroom</Link>
          <Link href="/marks" className="hover:text-blue-300">CT Marks</Link>
          <Link href="/knowledge" className="hover:text-blue-300">Knowledge Hub</Link>
          <Link href="/courses" className="hover:text-blue-300">Syllabus</Link>
          <Link href="/library" className="hover:text-blue-300">Seminar Library</Link>
          {canConsult && (
            <Link href="/consultations" className="hover:text-blue-300">Consultations</Link>
          )}
          <Link href="/faculty" className="hover:text-blue-300">CSE Faculty</Link>
          <Link href="/halls" className="hover:text-blue-300">Halls</Link>
          <a href="https://transport.mbstu.ac.bd/MBSTU-Wheels/SignIn" target="_blank" rel="noreferrer" className="hover:text-blue-300">
            Transport
          </a>
          {canApprove && (
            <Link href="/approvals" className="text-emerald-300 font-semibold hover:text-emerald-200">
              {user.role === "EXAM_CONTROLLER" ? "Exam Controller" : "Approvals"}
            </Link>
          )}
          {isHallProvost && (
            <Link href="/hall-portal" className="text-amber-300 font-semibold hover:text-amber-200">
              Hall Provost
            </Link>
          )}
        </nav>
      </div>
      <div className="flex items-center gap-3 text-xs">
        <span className="px-2.5 py-0.5 rounded-full bg-white/15">
          {user.department_code || "CSE"} &bull; {user.role_display}
        </span>
        <button
          onClick={() => { clearTokens(); router.push("/login"); }}
          className="px-3 py-1 rounded bg-white/10 hover:bg-white/20"
        >
          Logout
        </button>
      </div>
    </header>
  );
}