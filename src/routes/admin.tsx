import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "../integrations/supabase/client";
import {
  Users,
  Clock,
  CheckCircle,
  Star,
  LogOut,
  TrendingUp,
  Ticket,
  ShieldCheck,
  Activity,
  Calendar,
  ShieldAlert,
  MessageSquare,
  RefreshCw,
  ArrowUpRight,
  Camera,
  X,
  Phone,
  IdCard,
  Layers,
} from "lucide-react";

export const Route = createFileRoute("/admin")({ component: Admin });

const TZ = "Asia/Jayapura";
const getTodayWIT = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

const IWIP_SERVICES = [
  "Pendaftaran NPWP Karyawan Baru",
  "Aktivasi Coretax",
  "Ubah Kontak pada Coretax (NPWP)",
  "Permintaan Kartu Kartu Digital (BPJS & NPWP)",
  "Pengajuan Surat Klaim",
  "Konsultasi Umum",
];

function Admin() {
  const navigate = useNavigate();
  const today = getTodayWIT();
  const [session, setSession] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [filterStart, setFilterStart] = useState(today);
  const [filterEnd, setFilterEnd] = useState(today);
  const [stats, setStats] = useState({
    total: 0,
    waiting: 0,
    called: 0,
    completed: 0,
    avgRating: 0,
  });
  const [services, setServices] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [range, setRange] = useState<"today" | "7" | "30">("7");
  const [avatar, setAvatar] = useState<string | null>(null);
  const [hero, setHero] = useState<string | null>(null);
  const [selectedQueue, setSelectedQueue] = useState<any | null>(null);

  // ===== SESSION GUARD =====
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setChecking(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_, s) => {
      setSession(s);
      setChecking(false);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const role = String(
    session?.user?.app_metadata?.role ??
      session?.user?.user_metadata?.role ??
      ""
  ).toLowerCase();

  // ===== FETCH DATA =====
  const fetchData = async () => {
    const startOfDay = `${filterStart}T00:00:00+09:00`;
    const endOfDay = `${filterEnd}T23:59:59+09:00`;

    const [{ count: total }, { count: waiting }, { count: called }, { count: completed }] =
      await Promise.all([
        supabase
          .from("queues")
          .select("id", { count: "exact", head: true })
          .gte("created_at", startOfDay)
          .lte("created_at", endOfDay),
        supabase
          .from("queues")
          .select("id", { count: "exact", head: true })
          .eq("status", "waiting")
          .gte("created_at", startOfDay)
          .lte("created_at", endOfDay),
        supabase
          .from("queues")
          .select("id", { count: "exact", head: true })
          .eq("status", "called")
          .gte("created_at", startOfDay)
          .lte("created_at", endOfDay),
        supabase
          .from("queues")
          .select("id", { count: "exact", head: true })
          .eq("status", "completed")
          .gte("created_at", startOfDay)
          .lte("created_at", endOfDay),
      ]);

    const { data: fbs } = await supabase
      .from("feedbacks")
      .select("*")
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay)
      .order("created_at", { ascending: false });
    setFeedbacks(fbs || []);

    const avg = fbs?.length
      ? fbs.reduce((a: number, c: any) => a + c.rating, 0) / fbs.length
      : 0;

    const { data: svcData } = await supabase
      .from("queues")
      .select("service_type")
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay);

    const svcCount: Record<string, number> = {};
    IWIP_SERVICES.forEach((s) => {
      svcCount[s] = 0;
    });
    svcData?.forEach((q: any) => {
      const key = q.service_type || "Konsultasi Umum";
      svcCount[key] = (svcCount[key] || 0) + 1;
    });
    const maxVal = Math.max(...Object.values(svcCount), 1);
    setServices(
      Object.entries(svcCount).map(([name, count]) => ({
        name,
        count,
        pct: (count / maxVal) * 100,
      }))
    );

    const { data: hist } = await supabase
      .from("queues")
      .select("*, feedbacks(rating, comment, created_at)")
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay)
      .order("created_at", { ascending: false })
      .limit(50);

    setHistory(hist || []);
    setStats({
      total: total || 0,
      waiting: waiting || 0,
      called: called || 0,
      completed: completed || 0,
      avgRating: Number(avg.toFixed(1)),
    });
  };

  // ===== REALTIME + POLLING =====
  useEffect(() => {
    if (role !== "admin") return;
    fetchData();
    const iv = setInterval(fetchData, 3000);
    const ch = supabase
      .channel("admin-stats")
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, fetchData)
      .on("postgres_changes", { event: "*", schema: "public", table: "feedbacks" }, fetchData)
      .subscribe();
    return () => {
      clearInterval(iv);
      supabase.removeChannel(ch);
    };
  }, [role, filterStart, filterEnd]);

  useEffect(() => {
    setAvatar(localStorage.getItem("admin_avatar"));
    setHero(localStorage.getItem("admin_hero"));
  }, []);

  const onFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    key: "admin_avatar" | "admin_hero",
    setter: (v: string) => void
  ) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const d = String(r.result);
      setter(d);
      localStorage.setItem(key, d);
    };
    r.readAsDataURL(f);
  };

  const applyRange = (r: "today" | "7" | "30") => {
    setRange(r);
    if (r === "today") {
      setFilterStart(today);
      setFilterEnd(today);
    } else {
      const d = new Date();
      d.setDate(d.getDate() - (r === "7" ? 6 : 29));
      setFilterStart(d.toLocaleDateString("en-CA", { timeZone: TZ }));
      setFilterEnd(today);
    }
  };

  const formatWaktu = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleTimeString("id-ID", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: TZ,
        }) + " WIT"
      : "—";

  const formatTanggal = (iso?: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: TZ,
        })
      : "—";

  const maskNik = (nik?: string | null) =>
    nik && nik.length >= 8
      ? `${nik.slice(0, 4)}${"*".repeat(nik.length - 8)}${nik.slice(-4)}`
      : nik || "—";

  const namaAdmin =
    session?.user?.user_metadata?.full_name ||
    (session?.user?.email || "Administrator").split("@")[0];
  const tableData = showAll ? history : history.slice(0, 8);
  const tuntasPct = stats.total ? Math.round((stats.completed / stats.total) * 100) : 0;

  // ===== GUARD VIEWS =====
  if (checking) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#F8FAF0]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#4A7C2F] grid place-items-center animate-pulse">
            <ShieldCheck className="w-6 h-6 text-white" />
          </div>
          <p className="text-sm font-semibold text-slate-600">Memverifikasi akses…</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#F8FAF0] p-4">
        <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-slate-200 max-w-sm w-full">
          <ShieldAlert className="w-10 h-10 text-[#4A7C2F] mx-auto mb-3" />
          <h2 className="text-xl font-extrabold text-slate-900">Login Diperlukan</h2>
          <Link
            to="/login"
            search={{ mode: "admin" }}
            className="mt-5 block bg-[#4A7C2F] hover:bg-[#326318] text-white py-3 rounded-xl font-bold transition"
          >
            Login Admin
          </Link>
        </div>
      </div>
    );
  }

  if (role !== "admin") {
    return (
      <div className="min-h-screen grid place-items-center bg-[#F8FAF0] p-4">
        <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-slate-200 max-w-sm w-full">
          <ShieldAlert className="w-10 h-10 text-rose-600 mx-auto mb-3" />
          <h2 className="text-xl font-extrabold text-slate-900">Akses Ditolak</h2>
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              navigate({ to: "/login", search: { mode: "admin" } });
            }}
            className="mt-5 w-full bg-[#4A7C2F] hover:bg-[#326318] text-white py-3 rounded-xl font-bold transition"
          >
            Ganti Akun
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAF0] text-slate-900 font-sans pb-16 overflow-x-hidden">
      {/* ===== HEADER FULL-WIDTH ===== */}
      <header className="relative bg-[#4A7C2F] px-6 lg:px-10 pt-7 pb-20 overflow-hidden">
        {hero && (
          <img
            src={hero}
            alt=""
            className="absolute inset-0 w-full h-full object-cover opacity-20"
          />
        )}
        <div className="relative w-full flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <div className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2.5 shadow-md shrink-0">
              <img
                src="/iwip-logo.png"
                alt="Logo IWIP"
                className="h-9 w-auto object-contain"
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.dataset.triedFallback) {
                    img.dataset.triedFallback = "1";
                    img.src = "/iwip.png";
                  } else {
                    img.style.display = "none";
                    const span = img.nextElementSibling as HTMLElement | null;
                    if (span) span.style.display = "inline-flex";
                  }
                }}
              />
              <span className="hidden items-center font-extrabold text-[#326318] tracking-tight text-lg">
                IWIP
              </span>
            </div>

            <div className="h-10 w-px bg-white/20 hidden sm:block" />

            <div className="flex items-center gap-3.5 min-w-0">
              <label className="relative w-12 h-12 rounded-full bg-[#326318] border-2 border-white/40 grid place-items-center overflow-hidden shrink-0 cursor-pointer group">
                {avatar ? (
                  <img src={avatar} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  <ShieldCheck className="w-6 h-6 text-white" />
                )}
                <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 grid place-items-center transition">
                  <Camera className="w-4 h-4 text-white" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => onFile(e, "admin_avatar", setAvatar)}
                />
              </label>

              <div className="min-w-0">
                <p className="text-white/85 text-xs font-medium">
                  Selamat Datang, {namaAdmin}
                </p>
                <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight truncate">
                  Dashboard Antri Pintar IWIP
                </h1>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-lg bg-[#326318] hover:bg-[#2a5414] border border-white/30 text-white px-4 py-2.5 text-sm font-semibold cursor-pointer transition">
              <Camera className="w-4 h-4" />
              <span>Ganti Latar</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onFile(e, "admin_hero", setHero)}
              />
            </label>

            <button
              onClick={async () => {
                await supabase.auth.signOut();
                navigate({ to: "/" });
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-slate-50 text-[#326318] px-4 py-2.5 text-sm font-bold shadow-sm transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>

        <svg
          viewBox="0 0 1440 60"
          preserveAspectRatio="none"
          className="absolute bottom-[-1px] left-0 w-full h-12 block"
        >
          <path
            fill="#F8FAF0"
            d="M0,30 C360,60 720,0 1080,30 C1260,45 1380,20 1440,30 L1440,60 L0,60 Z"
          />
        </svg>
      </header>

      {/* ===== MAIN FULL-WIDTH CONTENT ===== */}
      <main className="relative z-10 w-full px-6 lg:px-10 -mt-8 flex flex-col gap-6">
        {/* 1. UNIFIED KPI STRIP + INTEGRATED FILTER BAR */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-200/70">
            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Periode
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    {stats.total}
                  </span>
                  <span className="text-xs font-semibold text-[#326318]">
                    {tuntasPct}% tuntas
                  </span>
                </div>
              </div>
              <span className="w-10 h-10 rounded-full bg-[#4A7C2F]/10 text-[#326318] grid place-items-center shrink-0">
                <Users className="w-5 h-5" />
              </span>
            </div>

            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Menunggu
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    {stats.waiting}
                  </span>
                  <span className="text-xs text-slate-500">antrean</span>
                </div>
              </div>
              <span className="w-10 h-10 rounded-full bg-amber-50 text-amber-700 grid place-items-center shrink-0">
                <Clock className="w-5 h-5" />
              </span>
            </div>

            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Diproses
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    {stats.called}
                  </span>
                  <span className="text-xs font-semibold text-blue-700">aktif</span>
                </div>
              </div>
              <span className="w-10 h-10 rounded-full bg-blue-50 text-blue-700 grid place-items-center shrink-0">
                <Activity className="w-5 h-5" />
              </span>
            </div>

            <div className="p-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Selesai
                </p>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                    {stats.completed}
                  </span>
                  <span className="text-xs font-semibold text-[#326318]">layanan</span>
                </div>
              </div>
              <span className="w-10 h-10 rounded-full bg-emerald-50 text-[#326318] grid place-items-center shrink-0">
                <CheckCircle className="w-5 h-5" />
              </span>
            </div>

            <div className="p-5 flex items-center justify-between gap-3 col-span-2 md:col-span-1 bg-[#4A7C2F]/5">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#326318]">
                  Rating Rata-Rata
                </p>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-3xl font-extrabold text-[#326318] tabular-nums">
                    {stats.avgRating}
                  </span>
                  <span className="text-xs text-slate-500">/ 5.0</span>
                </div>
              </div>
              <span className="w-10 h-10 rounded-full bg-[#326318] text-white grid place-items-center shrink-0">
                <Star className="w-5 h-5" />
              </span>
            </div>
          </div>

          {/* Integrated Date Filter Toolbar */}
          <div className="border-t border-slate-200/70 bg-slate-50/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-[#326318] text-xs font-bold uppercase tracking-wider">
                <Calendar className="w-4 h-4" />
                <span>Periode:</span>
              </div>
              <input
                type="date"
                value={filterStart}
                max={today}
                onChange={(e) => {
                  const v = e.target.value;
                  setFilterStart(v);
                  if (v > filterEnd) setFilterEnd(v);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 outline-none focus:border-[#4A7C2F] focus:ring-2 focus:ring-[#4A7C2F]/20"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
                value={filterEnd}
                max={today}
                onChange={(e) => {
                  const v = e.target.value;
                  setFilterEnd(v);
                  if (v < filterStart) setFilterStart(v);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 outline-none focus:border-[#4A7C2F] focus:ring-2 focus:ring-[#4A7C2F]/20"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold">
                {(
                  [
                    ["today", "Hari Ini"],
                    ["7", "7 Hari"],
                    ["30", "30 Hari"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => applyRange(k)}
                    className={`px-3 py-1.5 rounded-md transition ${
                      range === k
                        ? "bg-[#4A7C2F]/15 text-[#326318] font-bold"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={fetchData}
                className="inline-flex items-center gap-2 rounded-lg bg-[#4A7C2F] hover:bg-[#326318] text-white px-4 py-2 text-sm font-bold shadow-sm transition active:scale-[0.98]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Refresh Data</span>
              </button>
            </div>
          </div>
        </section>

        {/* 2. TWO-COLUMN FULL-WIDTH WORKSPACE */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
          {/* Left Panel (4 cols): Aktivitas per Layanan + Komentar Terbaru */}
          <section className="xl:col-span-4 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-6 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-5">
                <span className="w-10 h-10 rounded-xl bg-[#4A7C2F]/10 text-[#326318] grid place-items-center shrink-0">
                  <TrendingUp className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Aktivitas per Layanan
                  </h2>
                  <p className="text-xs text-slate-500">
                    Distribusi 6 layanan loket IWIP
                  </p>
                </div>
              </div>

              <div className="space-y-3.5">
                {services.length === 0 ? (
                  <p className="text-sm text-slate-400 py-6 text-center">
                    Belum ada data di periode ini
                  </p>
                ) : (
                  services.map((s: any, i: number) => (
                    <div key={s.name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-semibold text-slate-800 truncate">
                          {s.name}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-500 tabular-nums shrink-0">
                          {s.count}
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${
                            ["bg-[#4A7C2F]", "bg-blue-600", "bg-amber-600"][i % 3]
                          }`}
                          style={{ width: `${s.pct}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Komentar Terbaru Preview */}
            <div className="pt-5 border-t border-slate-200/70">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5">
                  <MessageSquare className="w-4 h-4 text-[#326318]" />
                  <span>Komentar Terbaru</span>
                </h3>
                <span className="text-xs font-mono font-bold text-[#326318]">
                  {stats.avgRating} / 5
                </span>
              </div>

              {feedbacks.length === 0 ? (
                <div className="rounded-xl bg-slate-50 border border-slate-200/60 p-4 text-xs text-slate-500 text-center">
                  Belum ada komentar peserta pada periode ini.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                  {feedbacks.slice(0, 3).map((fb: any) => (
                    <div
                      key={fb.id}
                      className="rounded-xl bg-[#F8FAF0] border border-slate-200/70 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-xs font-bold text-slate-800">
                          Tiket {fb.queue_number || "—"}
                        </span>
                        <span className="text-xs font-mono font-bold text-[#326318]">
                          ★ {fb.rating}.0
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 italic line-clamp-2">
                        "{fb.comment || "Tanpa komentar tertulis."}"
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Right Panel (8 cols): Clickable Riwayat Antrean */}
          <section className="xl:col-span-8 rounded-2xl bg-white border border-slate-200/80 shadow-sm p-6 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#4A7C2F]/10 text-[#326318] grid place-items-center shrink-0">
                  <Ticket className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Riwayat Antrean
                  </h2>
                  <p className="text-xs text-slate-500">
                    {history.length} antrean tercatat • Klik baris untuk lihat detail & komentar
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowAll((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#326318] hover:underline"
              >
                <span>{showAll ? "Tampilkan Ringkas" : "Lihat Semua"}</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80 flex-1">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-bold">Tiket</th>
                    <th className="px-4 py-3 font-bold">Peserta</th>
                    <th className="px-4 py-3 font-bold">Layanan</th>
                    <th className="px-4 py-3 font-bold">Waktu</th>
                    <th className="px-4 py-3 font-bold">Status</th>
                    <th className="px-4 py-3 font-bold text-right">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 text-sm">
                  {tableData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                        Belum ada riwayat antrean pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    tableData.map((h: any) => {
                      const fb = h.feedbacks?.[0];
                      return (
                        <tr
                          key={h.id}
                          onClick={() => setSelectedQueue(h)}
                          className="cursor-pointer hover:bg-[#4A7C2F]/[0.04] transition-colors"
                        >
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono font-bold text-[#326318] tabular-nums">
                            {h.queue_number}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <p className="font-bold text-slate-900">{h.customer_name}</p>
                          </td>
                          <td className="px-4 py-3.5 text-slate-600">
                            {h.service_type}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-500 tabular-nums">
                            {formatWaktu(h.created_at)}
                          </td>
                          <td className="px-4 py-3.5 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${
                                h.status === "completed"
                                  ? "bg-emerald-50 text-[#326318]"
                                  : h.status === "called"
                                  ? "bg-blue-50 text-blue-700"
                                  : h.status === "skipped"
                                  ? "bg-slate-100 text-slate-500"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {h.status === "completed"
                                ? "Selesai"
                                : h.status === "called"
                                ? "Diproses"
                                : h.status === "skipped"
                                ? "Dilewat"
                                : "Menunggu"}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono font-bold text-slate-800 tabular-nums">
                            {fb?.rating ? `${fb.rating}.0` : "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>

      {/* ===== MODAL DETAIL ANTREAN & KOMENTAR ===== */}
      {selectedQueue && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedQueue(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#4A7C2F] px-6 py-4 flex items-center justify-between text-white">
              <div>
                <p className="text-xs text-white/80">Detail Antrean</p>
                <h3 className="text-xl font-extrabold">
                  Tiket {selectedQueue.queue_number} — {selectedQueue.customer_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQueue(null)}
                className="w-9 h-9 rounded-lg bg-[#326318] hover:bg-[#274e12] grid place-items-center transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <IdCard className="w-3.5 h-3.5" /> ID / NIK
                  </p>
                  <p className="font-mono font-semibold text-slate-800 mt-1">
                    {maskNik(selectedQueue.customer_id)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5" /> Kontak
                  </p>
                  <p className="font-mono font-semibold text-slate-800 mt-1">
                    {selectedQueue.contact || "—"}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-400 flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> Layanan
                  </p>
                  <p className="font-bold text-slate-800 mt-1">
                    {selectedQueue.service_type}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-400">
                    Tanggal & Waktu
                  </p>
                  <p className="font-mono text-xs font-semibold text-slate-800 mt-1">
                    {formatTanggal(selectedQueue.created_at)} • {formatWaktu(selectedQueue.created_at)}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-400">
                    Loket
                  </p>
                  <p className="font-semibold text-slate-800 mt-1">
                    Loket {selectedQueue.loket || "1"}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-[#F8FAF0] border border-[#4A7C2F]/25 p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold uppercase text-[#326318]">
                    Penilaian & Komentar Peserta
                  </span>
                  {selectedQueue.feedbacks?.[0]?.rating ? (
                    <span className="font-mono text-sm font-bold text-[#326318]">
                      ★ {selectedQueue.feedbacks[0].rating}.0 / 5.0
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Belum ada rating</span>
                  )}
                </div>
                <p className="text-sm text-slate-700 italic">
                  {selectedQueue.feedbacks?.[0]?.comment
                    ? `"${selectedQueue.feedbacks[0].comment}"`
                    : "Peserta belum meninggalkan komentar tertulis."}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
