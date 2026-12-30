"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  Building2,
  Bus,
  CalendarClock,
  ClipboardCheck,
  ExternalLink,
  FolderKanban,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Library,
  LogOut,
  Megaphone,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import CampusOSLogo from "@/components/CampusOSLogo";
import { ThemeSwitcher } from "@/components/ThemeProvider";
import { CampusUser, clearTokens, getNotifications, markNotificationsRead, NotificationItem, setCurrentSemester } from "@/lib/api";

const STUDENT_SEMESTERS = [
  { code: "1Y1S", label: "1st Year 1st Semester" },
  { code: "1Y2S", label: "1st Year 2nd Semester" },
  { code: "2Y1S", label: "2nd Year 1st Semester" },
  { code: "2Y2S", label: "2nd Year 2nd Semester" },
  { code: "3Y1S", label: "3rd Year 1st Semester" },
  { code: "3Y2S", label: "3rd Year 2nd Semester" },
  { code: "4Y1S", label: "4th Year 1st Semester" },
  { code: "4Y2S", label: "4th Year 2nd Semester" },
];

export default function TopNav({ user }: { user: CampusUser }) {
  const router = useRouter();
  const pathname = usePathname() || "";
  const [unread, setUnread] = useState(0);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [openNotif, setOpenNotif] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");
  const [revealOpen, setRevealOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const isStudent = user.role === "STUDENT" && Boolean(user.student_profile_data);
  const currentSem = user.student_profile_data?.current_semester || "";
  const [semModalOpen, setSemModalOpen] = useState(isStudent && !currentSem);
  const [savingSem, setSavingSem] = useState(false);

  async function handleSelectSemester(code: string) {
    setSavingSem(true);
    try {
      await setCurrentSemester(code);
      setSemModalOpen(false);
      window.location.reload();
    } finally {
      setSavingSem(false);
    }
  }

  const canApprove = ["SUPER_ADMIN", "CHAIRMAN", "REGISTRAR", "EXAM_CONTROLLER"].includes(user.role);
  const isHallProvost = ["HALL_PROVOST", "SUPER_ADMIN"].includes(user.role);
  const canConsult = ["STUDENT", "ALUMNI", "TEACHER", "EXAM_CONTROLLER", "CHAIRMAN", "SUPER_ADMIN"].includes(user.role);

  function refreshNotifications() {
    getNotifications()
      .then((res) => {
        setUnread(res.unread_count || 0);
        setNotifs(res.items || []);
      })
      .catch(() => {});
  }

  useEffect(() => {
    refreshNotifications();
    const timer = setInterval(refreshNotifications, 15000);
    return () => clearInterval(timer);
  }, [user.id]);

  useEffect(() => {
    setMounted(true);
    return () => {
      document.documentElement.classList.remove("campus-reveal-open");
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("campus-reveal-open", revealOpen);
    return () => {
      if (revealOpen) document.documentElement.classList.remove("campus-reveal-open");
    };
  }, [revealOpen]);

  useEffect(() => {
    setRevealOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) {
        setRevealOpen(false);
      }
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setRevealOpen(false);
        setCmdOpen((v) => !v);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
        setOpenNotif(false);
        setRevealOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const cmdLinks = [
    { label: "Dashboard / My Profile", href: "/dashboard" },
    { label: "AI Hub (Copilot, Tutor, PDF Analyzer, CGPA)", href: "/ai-hub" },
    { label: "Targeted Notice Board", href: "/notices" },
    { label: "Smart Classroom", href: "/classroom" },
    { label: "CT Marks & Official PDF", href: "/marks" },
    { label: "Central Knowledge Hub (PYQs, Notes & ZIPs)", href: "/knowledge" },
    { label: "MBSTU CSE Syllabus (65 Courses)", href: "/courses" },
    { label: "CSE Seminar Library", href: "/library" },
    ...(canConsult ? [{ label: "Teacher Consultation Hours", href: "/consultations" }] : []),
    { label: "CSE Faculty & Chairman Directory", href: "/faculty" },
    { label: "Residential Halls (7 Halls)", href: "/halls" },
    ...(canApprove ? [{ label: "Approvals & Governance Panel", href: "/approvals" }] : []),
    ...(isHallProvost ? [{ label: "Hall Provost Portal", href: "/hall-portal" }] : []),
  ].filter((c) => c.label.toLowerCase().includes(cmdQuery.toLowerCase()));

  async function handleMarkAllRead() {
    await markNotificationsRead();
    setUnread(0);
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
  }

  const navItems: {
    label: string;
    href: string;
    icon: typeof LayoutDashboard;
    accent?: "ai" | "approve" | "hall";
  }[] = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "AI Hub", href: "/ai-hub", icon: Sparkles, accent: "ai" },
    { label: "Notices", href: "/notices", icon: Megaphone },
    { label: "Classroom", href: "/classroom", icon: GraduationCap },
    { label: "CT Marks", href: "/marks", icon: ClipboardCheck },
    { label: "Knowledge Hub", href: "/knowledge", icon: FolderKanban },
    { label: "Syllabus", href: "/courses", icon: BookOpen },
    { label: "Seminar Library", href: "/library", icon: Library },
    ...(canConsult ? [{ label: "Consultations", href: "/consultations", icon: CalendarClock }] : []),
    { label: "CSE Faculty", href: "/faculty", icon: Users },
    { label: "Halls", href: "/halls", icon: Building2 },
    ...(canApprove
      ? [{ label: user.role === "EXAM_CONTROLLER" ? "Exam Controller" : "Approvals", href: "/approvals", icon: ShieldCheck, accent: "approve" as const }]
      : []),
    ...(isHallProvost ? [{ label: "Hall Provost", href: "/hall-portal", icon: KeyRound, accent: "hall" as const }] : []),
  ];

  function isActiveRoute(href: string): boolean {
    if (href === "/dashboard") {
      return pathname === "/dashboard" || pathname === "/profile";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const initials = (user.full_name || user.username || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <header className="sticky top-0 z-40 bg-[#08090B] text-[#F9F9F9] border-b border-white/10 shadow-md print:hidden">
      {/* Top Tier: Reveal Menu Trigger (<1024px) + Brand + Search / Notifications / Profile / Logout */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setOpenNotif(false);
              setRevealOpen((v) => !v);
            }}
            aria-label={revealOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={revealOpen}
            className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] border border-white/10 text-white transition shrink-0"
          >
            {revealOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <Link href="/dashboard" className="flex items-center gap-2.5 shrink-0 group">
            <CampusOSLogo size={28} />
            <span className="font-bold text-base sm:text-lg tracking-tight text-[#F9F9F9] group-hover:text-[#FFC900] transition">
              CampusOS
            </span>
            <span className="px-1.5 py-0.5 rounded-md bg-[#FFC900]/15 border border-[#FFC900]/30 text-[10px] font-bold tracking-wider text-[#FFC900] uppercase">
              MBSTU
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5 text-xs relative">
          {/* Ctrl+K Quick Search Trigger */}
          <button
            onClick={() => setCmdOpen(true)}
            title="Quick Command Palette (Ctrl+K)"
            className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-slate-200 transition"
          >
            <Search className="w-3.5 h-3.5 text-blue-300" />
            <span className="text-[11px] text-slate-300">Quick jump...</span>
            <kbd className="px-1.5 py-0.5 rounded bg-slate-950/50 border border-white/10 text-[10px] font-mono text-slate-300">
              Ctrl+K
            </kbd>
          </button>

          {/* Light / Dark / System Theme Switcher */}
          <div className="hidden sm:block">
            <ThemeSwitcher />
          </div>

          {/* Targeted Notification Bell */}
          <div className="relative">
            <button
              onClick={() => {
                const next = !openNotif;
                setOpenNotif(next);
                if (next) refreshNotifications();
              }}
              title="Targeted Notifications"
              className="relative p-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/10 text-slate-100 transition"
            >
              <Bell className="w-4 h-4" />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 text-[10px] font-bold rounded-full bg-rose-500 text-white flex items-center justify-center shadow ring-2 ring-[#0b1854]">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </button>
            {openNotif && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setOpenNotif(false)} />
                <div className="absolute right-0 mt-2 w-80 bg-white text-slate-800 rounded-xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b flex items-center justify-between">
                    <span className="font-bold text-navy-900 text-xs">Targeted Notifications</span>
                    {unread > 0 && (
                      <button onClick={handleMarkAllRead} className="text-[11px] text-blue-700 hover:underline font-semibold">
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y">
                    {notifs.length === 0 ? (
                      <div className="p-4 text-center text-xs text-slate-500">No notifications yet.</div>
                    ) : (
                      notifs.map((n) => (
                        <button
                          key={n.id}
                          onClick={async () => {
                            if (!n.is_read) {
                              await markNotificationsRead(n.id);
                              setUnread((u) => Math.max(0, u - 1));
                              setNotifs((prev) => prev.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)));
                            }
                            setOpenNotif(false);
                            router.push(n.link || "/dashboard");
                          }}
                          className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 transition ${!n.is_read ? "bg-blue-50/60" : ""}`}
                        >
                          <div className="font-semibold text-navy-900 text-xs flex justify-between gap-2">
                            <span>{n.title}</span>
                            {!n.is_read && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1" />}
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Student Current Semester Quick Switcher Pill */}
          {isStudent && currentSem && (
            <button
              type="button"
              onClick={() => setSemModalOpen(true)}
              title="Change your Current Semester"
              className="px-2.5 py-1 rounded-full bg-[#FFC900]/15 hover:bg-[#FFC900]/25 border border-[#FFC900]/35 text-[#FFC900] text-[11px] font-bold transition"
            >
              {currentSem}
            </button>
          )}

          {/* User Role Pill */}
          <div className="hidden md:flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white/[0.07] border border-white/10">
            <span className="w-6 h-6 rounded-full bg-[#FFC900] text-[#08090B] font-extrabold text-[10px] flex items-center justify-center">
              {initials}
            </span>
            <span className="text-[11px] font-medium text-[#F9F9F9] whitespace-nowrap">
              {user.department_code || "CSE"} <span className="text-[#FFC900]/70 mx-0.5">&bull;</span> {user.role_display}
            </span>
          </div>

          {/* Logout */}
          <button
            onClick={() => { clearTokens(); router.push("/login"); }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-rose-500/20 border border-white/10 hover:border-rose-400/30 text-slate-100 hover:text-rose-200 transition font-medium"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>

      {/* Bottom Tier: Clean Navigation Tabs with Active Indicator (Desktop >= 1024px) */}
      <div className="hidden lg:block border-t border-white/[0.08] bg-[#0D0F14]">
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto text-xs sm:text-[13px]">
          {navItems.map((item) => {
            const active = isActiveRoute(item.href);
            if (item.accent === "ai") {
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`relative shrink-0 inline-flex items-center gap-1.5 px-3 py-2.5 font-medium transition border-b-2 ${
                    active
                      ? "border-[#FFC900] text-[#FFC900] bg-[#FFC900]/10 font-semibold"
                      : "border-transparent text-[#FFC900]/85 hover:text-[#FFC900] hover:bg-white/[0.05]"
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            }
            const accentClass =
              item.accent === "approve"
                ? active
                  ? "border-emerald-400 text-emerald-300 bg-emerald-400/10 font-semibold"
                  : "border-transparent text-emerald-300/85 hover:text-emerald-200 hover:bg-white/[0.05]"
                : item.accent === "hall"
                ? active
                  ? "border-amber-400 text-amber-300 bg-amber-400/10 font-semibold"
                  : "border-transparent text-amber-300/85 hover:text-amber-200 hover:bg-white/[0.05]"
                : active
                ? "border-[#FFC900] text-[#F9F9F9] bg-white/[0.07] font-semibold"
                : "border-transparent text-slate-300 hover:text-[#F9F9F9] hover:bg-white/[0.05]";
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 px-3 py-2.5 transition border-b-2 ${accentClass}`}
              >
                {item.label}
              </Link>
            );
          })}
          <a
            href="https://transport.mbstu.ac.bd/MBSTU-Wheels/SignIn"
            target="_blank"
            rel="noreferrer"
            className="shrink-0 inline-flex items-center gap-1 px-3 py-2.5 border-b-2 border-transparent text-slate-300 hover:text-white hover:bg-white/[0.06] transition"
          >
            <span>Transport</span>
            <ExternalLink className="w-3 h-3 opacity-60" />
          </a>
        </nav>
      </div>

      {/* Ctrl+K Quick Command Palette Modal */}
      {cmdOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center pt-20 p-4" onClick={() => setCmdOpen(false)}>
          <div className="bg-white text-slate-800 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200" onClick={(e) => e.stopPropagation()}>
            <div className="p-3 border-b flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 ml-1" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to any CampusOS module or AI tool..."
                className="flex-1 text-sm outline-none px-1 py-1"
              />
              <button onClick={() => setCmdOpen(false)} className="text-[11px] text-slate-400 px-2 py-0.5 rounded border border-slate-200">
                ESC
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y">
              {cmdLinks.map((c) => (
                <button
                  key={c.href}
                  onClick={() => { setCmdOpen(false); setCmdQuery(""); router.push(c.href); }}
                  className="w-full text-left px-4 py-2.5 text-sm hover:bg-blue-50 font-medium text-navy-900 flex justify-between"
                >
                  <span>{c.label}</span>
                  <span className="text-xs text-slate-400">{c.href}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* First-Login Student Current Semester Selector Modal */}
      {semModalOpen && isStudent && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => { if (currentSem) setSemModalOpen(false); }}
        >
          <div
            className="bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                Student Setup
              </span>
              <h2 className="text-xl font-bold text-navy-900 mt-2">Select Your Current Semester</h2>
              <p className="text-xs text-slate-600 mt-1">
                Classroom, CT Marks, Knowledge Hub, Syllabus, Seminar Library, and Priority Consultations will automatically adapt to your current semester.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {STUDENT_SEMESTERS.map((s) => {
                const active = currentSem === s.code;
                return (
                  <button
                    key={s.code}
                    type="button"
                    disabled={savingSem}
                    onClick={() => handleSelectSemester(s.code)}
                    className={`text-left p-3 rounded-xl border transition ${
                      active
                        ? "border-navy-900 bg-navy-900 text-white"
                        : "border-slate-200 bg-slate-50 hover:border-indigo-500 hover:bg-indigo-50/60 text-slate-800"
                    }`}
                  >
                    <div className="font-bold text-sm">{s.code}</div>
                    <div className={`text-[11px] mt-0.5 ${active ? "text-blue-200" : "text-slate-500"}`}>{s.label}</div>
                  </button>
                );
              })}
            </div>
            {currentSem && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setSemModalOpen(false)}
                  className="text-xs text-slate-500 hover:text-navy-900 font-semibold"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {/* #3 Reveal Side Navigation Backdrop (Phones & Narrow / Dual-Tab Split Screens < 1024px) */}
      {mounted &&
        createPortal(
          <>
            <aside
              aria-hidden={!revealOpen}
              className={`lg:hidden fixed inset-0 z-10 bg-[#08090B] text-[#F9F9F9] transition-opacity duration-300 print:hidden ${
                revealOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
              }`}
            >
              <div
                className={`h-full w-[252px] max-w-[74vw] flex flex-col justify-between px-4 py-5 transition-transform duration-300 ease-out ${
                  revealOpen ? "translate-x-0" : "-translate-x-5"
                }`}
              >
                {/* Brand & User Header */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between px-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/20 to-blue-500/20 border border-cyan-300/25 flex items-center justify-center shadow-inner">
                        <CampusOSLogo size={22} />
                      </div>
                      <div>
                        <div className="font-bold text-sm tracking-tight text-white leading-tight">CampusOS</div>
                        <div className="text-[10px] text-blue-200/75 font-medium">MBSTU • {user.department_code || "CSE"}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRevealOpen(false)}
                      aria-label="Close navigation menu"
                      className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-slate-300 hover:text-white transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Compact User Card */}
                  <div className="px-2.5 py-2.5 rounded-xl bg-white/[0.06] border border-white/10 flex items-center gap-2.5">
                    <span className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-400 to-blue-500 text-slate-950 font-bold text-xs flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">{user.full_name || user.username}</div>
                      <div className="text-[10px] text-blue-200/80 flex items-center gap-1.5 truncate">
                        <span>{user.role_display}</span>
                        {isStudent && currentSem && (
                          <button
                            type="button"
                            onClick={() => {
                              setRevealOpen(false);
                              setSemModalOpen(true);
                            }}
                            className="px-1.5 py-0.5 rounded bg-cyan-400/20 text-cyan-200 font-bold text-[9px] border border-cyan-400/30"
                          >
                            {currentSem}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Vertical Navigation Links */}
                <nav className="flex-1 overflow-y-auto my-3 pr-1 space-y-1">
                  {navItems.map((item) => {
                    const active = isActiveRoute(item.href);
                    const Icon = item.icon;
                    const activeClasses =
                      item.accent === "ai"
                        ? "bg-gradient-to-r from-cyan-400/25 to-blue-500/20 text-cyan-100 border border-cyan-300/30 shadow-sm"
                        : item.accent === "approve"
                        ? "bg-gradient-to-r from-emerald-400/25 to-teal-500/20 text-emerald-100 border border-emerald-300/30 shadow-sm"
                        : item.accent === "hall"
                        ? "bg-gradient-to-r from-amber-400/25 to-orange-500/20 text-amber-100 border border-amber-300/30 shadow-sm"
                        : "bg-gradient-to-r from-sky-400/20 to-blue-500/15 text-white border border-sky-300/25 shadow-sm";
                    const idleClasses =
                      item.accent === "ai"
                        ? "text-cyan-300 hover:bg-white/[0.06] hover:text-cyan-200 border border-transparent"
                        : item.accent === "approve"
                        ? "text-emerald-300 hover:bg-white/[0.06] hover:text-emerald-200 border border-transparent"
                        : item.accent === "hall"
                        ? "text-amber-300 hover:bg-white/[0.06] hover:text-amber-200 border border-transparent"
                        : "text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent";
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setRevealOpen(false)}
                        className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition ${
                          active ? activeClasses : idleClasses
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? "opacity-100" : "opacity-75"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}

                  <a
                    href="https://transport.mbstu.ac.bd/MBSTU-Wheels/SignIn"
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setRevealOpen(false)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-[13px] font-medium text-slate-300 hover:bg-white/[0.06] hover:text-white border border-transparent transition"
                  >
                    <span className="flex items-center gap-3">
                      <Bus className="w-4 h-4 opacity-75 shrink-0" />
                      <span>Transport</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-55" />
                  </a>
                </nav>

                {/* Bottom Actions */}
                <div className="pt-3 border-t border-white/10 space-y-2">
                  <ThemeSwitcher compact />
                  <button
                    type="button"
                    onClick={() => {
                      setRevealOpen(false);
                      setCmdOpen(true);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs text-slate-200 transition"
                  >
                    <span className="flex items-center gap-2.5">
                      <Search className="w-3.5 h-3.5 text-[#FFC900]" />
                      <span>Quick Jump</span>
                    </span>
                    <kbd className="px-1.5 py-0.5 rounded bg-black/50 border border-white/10 text-[10px] font-mono text-slate-300">
                      Ctrl+K
                    </kbd>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRevealOpen(false);
                      clearTokens();
                      router.push("/login");
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/15 hover:text-rose-200 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            </aside>

            {/* Click-to-Close Shield over the Stepped-Back Page */}
            {revealOpen && (
              <button
                type="button"
                aria-label="Return to page"
                onClick={() => setRevealOpen(false)}
                className="lg:hidden fixed top-0 right-0 bottom-0 left-[256px] max-[390px]:left-[236px] z-30 bg-transparent cursor-pointer focus:outline-none print:hidden"
              />
            )}
          </>,
          document.body
        )}
    </header>
  );
}
