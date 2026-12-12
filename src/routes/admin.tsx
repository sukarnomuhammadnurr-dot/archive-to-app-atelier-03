import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../integrations/supabase/client";
import {
  Users, Clock, CheckCircle, Star, LogOut, TrendingUp, Ticket, ShieldCheck,
  Activity, Calendar, ShieldAlert, MessageSquare, RefreshCw, ArrowUpRight,
  Camera, Quote, UserPlus, MailCheck, CreditCard, FileText, Headphones, X
} from "lucide-react";

export const Route = createFileRoute("/admin")({ component: Admin });

const TZ = "Asia/Jayapura";
const getTodayWIT = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

const SERVICE_META: Record<string, { label: string; bar: string; badge: string; icon: any }> = {
  daftar_npwp_karyawan: { label: "Pendaftaran NPWP Karyawan Baru", bar: "bg-blue-600", badge: "bg-blue-50 text-blue-600", icon: UserPlus },
  aktivasi_coretax: { label: "Aktivasi Coretax", bar: "bg-[#4A7C2F]", badge: "bg-[#4A7C2F]/10 text-[#326318]", icon: ShieldCheck },
  ubah_kontak_coretax: { label: "Ubah Kontak pada Coretax (NPWP)", bar: "bg-orange-600", badge: "bg-orange-50 text-orange-600", icon: MailCheck },
  kartu_digital: { label: "Permintaan Kartu Kartu Digital (BPJS & NPWP)", bar: "bg-indigo-600", badge: "bg-indigo-50 text-indigo-600", icon: CreditCard },
  surat_klaim: { label: "Pengajuan Surat Klaim", bar: "bg-rose-600", badge: "bg-rose-50 text-rose-600", icon: FileText },
  konsultasi_umum: { label: "Konsultasi Umum", bar: "bg-emerald-600", badge: "bg-emerald-50 text-emerald-600", icon: Headphones },
};

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const pts = useMemo(() => {
    if (data.length < 2) return "";
    const max = Math.max(...data, 1), min = Math.min(...data, 0);
    const w = 68, h = 24, step = w / (data.length - 1);
    return data.map((v, i) => `${i * step},${h - ((v - min) / (max - min || 1)) * h}`).join(" ");
  }, [data]);
  if (!pts) return null;
  return (
    <svg width="68" height="24" className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.8" />
    </svg>
  );
}

function Admin() {
  const navigate = useNavigate();
  const today = getTodayWIT();
  const [session, setSession] = useState<any>(null);
  const [checking, setChecking] = useState(true);
  const [filterStart, setFilterStart] = useState(today);
  const [filterEnd, setFilterEnd] = useState(today);
  const [stats, setStats] = useState({ total: 0, waiting: 0, called: 0, completed: 0, avgRating: 0 });
  const [services, setServices] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [feedbacks, setFeedbacks] = useState<any[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [range, setRange] = useState<"today" | "7" | "30">("today");
  const [selectedQueue, setSelectedQueue] = useState<any>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const [hero, setHero] = useState<string | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);
  const heroRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setChecking(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_, s) => { setSession(s); setChecking(false); });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const role = String(
    session?.user?.app_metadata?.role ??
    session?.user?.user_metadata?.role ??
    ""
  ).toLowerCase();

  const fetchData = async () => {
    const startOfDay = `${filterStart}T00:00:00+09:00`;
    const endOfDay = `${filterEnd}T23:59:59+09:00`;
    const { count: total } = await supabase.from("queues").select("id", { count: "exact", head: true }).gte("created_at", startOfDay).lte("created_at", endOfDay);
    const { count: waiting } = await supabase.from("queues").select("id", { count: "exact", head: true }).eq("status", "waiting").gte("created_at", startOfDay).lte("created_at", endOfDay);
    const { count: called } = await supabase.from("queues").select("id", { count: "exact", head: true }).eq("status", "called").gte("created_at", startOfDay).lte("created_at", endOfDay);
    const { count: completed } = await supabase.from("queues").select("id", { count: "exact", head: true }).eq("status", "completed").gte("created_at", startOfDay).lte("created_at", endOfDay);
    const { data: fbs } = await supabase.from("feedbacks").select("*").gte("created_at", startOfDay).lte("created_at", endOfDay).order("created_at", { ascending: false });
    setFeedbacks(fbs || []);
    const avg = fbs?.length ? fbs.reduce((a: number, c: any) => a + c.rating, 0) / fbs.length : 0;
    const { data: svcData } = await supabase.from("queues").select("service_type").gte("created_at", startOfDay).lte("created_at", endOfDay);
    const svcCount: Record<string, number> = {};
    svcData?.forEach((q: any) => { svcCount[q.service_type] = (svcCount[q.service_type] || 0) + 1; });
    const maxVal = Math.max(...Object.values(svcCount), 1);
    setServices(Object.entries(svcCount).map(([name, count]) => ({ name, count, pct: (count / maxVal) * 100 })));
    const { data: hist } = await supabase
      .from("queues")
      .select("*, feedbacks(rating, comment)")
      .gte("created_at", startOfDay)
      .lte("created_at", endOfDay)
      .order("created_at", { ascending: false })
      .limit(30);
    setHistory(hist || []);
    setStats({ total: total || 0, waiting: waiting || 0, called: called || 0, completed: completed || 0, avgRating: Number(avg.toFixed(1)) });
  };

  useEffect(() => {
    if (role !== "admin") return;
    fetchData();
    const iv = setInterval(fetchData, 3000);
    const ch = supabase.channel("admin-stats")
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, fetchData)
      .on("postgres_changes", { event: "*", schema: "public", table: "feedbacks" }, fetchData)
      .subscribe();
    return () => { clearInterval(iv); supabase.removeChannel(ch); };
  }, [role, filterStart, filterEnd]);

  useEffect(() => {
    setAvatar(localStorage.getItem("admin_avatar"));
    setHero(localStorage.getItem("admin_hero"));
  }, []);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>, key: "admin_avatar" | "admin_hero", setter: (v: string) => void) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => { const d = String(r.result); setter(d); localStorage.setItem(key, d); };
    r.readAsDataURL(f);
  };

  const applyRange = (r: "today" | "7" | "30") => {
    setRange(r);
    if (r === "today") { setFilterStart(today); setFilterEnd(today); }
    else {
      const d = new Date();
      d.setDate(d.getDate() - (r === "7" ? 6 : 29));
      setFilterStart(d.toLocaleDateString("en-CA", { timeZone: TZ }));
      setFilterEnd(today);
    }
  };

  const formatDateTime = (iso?: string | null) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleString("id-ID", {
      day: "2-digit", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", timeZone: TZ,
    }) + " WIT";
  };

  const getDuration = (item: any) => {
    if (!item?.completed_at || !item?.created_at) return null;
    const diff = (new Date(item.completed_at).getTime() - new Date(item.created_at).getTime()) / 60000;
    if (diff < 1) return `${Math.round(diff * 60)} detik`;
    const m = Math.floor(diff);
    const s = Math.round((diff - m) * 60);
    return s > 0 ? `${m} mnt ${s} dtk` : `${m} menit`;
  };

  const maskNik = (nik?: string | null) =>
    nik && nik.length >= 8 ? `${nik.slice(0, 4)}${"*".repeat(nik.length - 8)}${nik.slice(-4)}` : (nik || "—");

  const namaAdmin = session?.user?.user_metadata?.full_name || (session?.user?.email || "Admin").split("@")[0];
  const sparkData = services.map((s: any) => s.count);
  const tableData = showAll ? history : history.slice(0, 6);

  if (checking) return (
    <div className="min-h-screen bg-[#F8FAF0] grid place-items-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#4A7C2F] grid place-items-center animate-pulse">
          <ShieldCheck className="w-6 h-6 text-white" />
        </div>
        <p className="text-sm font-semibold text-slate-500">Memverifikasi akses…</p>
      </div>
    </div>
  );

  if (!session) return (
    <div className="min-h-screen bg-[#F8FAF0] grid place-items-center p-4">
      <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-[#4A7C2F]/15 max-w-sm w-full">
        <ShieldAlert className="w-10 h-10 text-[#326318] mx-auto mb-3" />
        <h2 className="text-xl font-extrabold text-slate-800">Login Diperlukan</h2>
        <Link to="/login" search={{ mode: "admin" }} className="mt-5 block bg-[#4A7C2F] hover:bg-[#326318] text-white py-3 rounded-2xl font-bold transition">
          Login Admin
        </Link>
      </div>
    </div>
  );

  if (role !== "admin") return (
    <div className="min-h-screen bg-[#F8FAF0] grid place-items-center p-4">
      <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-rose-100 max-w-sm w-full">
        <ShieldAlert className="w-10 h-10 text-rose-500 mx-auto mb-3" />
        <h2 className="text-xl font-extrabold text-slate-800">Akses Ditolak</h2>
        <button
          onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/login", search: { mode: "admin" } }); }}
          className="mt-5 w-full bg-[#4A7C2F] hover:bg-[#326318] text-white py-3 rounded-2xl font-bold transition"
        >
          Ganti Akun
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#F8FAF0] pb-16 overflow-x-hidden">
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      {/* Header Eksekutif IWIP */}
      <header className="relative bg-[#4A7C2F] px-6 md:px-10 pt-7 pb-20 overflow-hidden">
        {hero && <img src={hero} alt="" className="absolute inset-0 w-full h-full object-cover opacity-20" />}
        <div className="relative max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <div className="inline-flex items-center justify-center rounded-2xl bg-white px-3.5 py-2 shadow-md shrink-0">
              <img src="/iwip-logo.png" alt="Logo IWIP" className="h-8 w-auto object-contain" />
            </div>
            <div className="h-9 w-px bg-white/20 hidden sm:block" />
            <button
              onClick={() => avatarRef.current?.click()}
              className="relative w-12 h-12 rounded-full bg-white/15 ring-2 ring-white/35 grid place-items-center overflow-hidden shrink-0 group"
            >
              {avatar ? <img src={avatar} alt="avatar" className="w-full h-full object-cover" /> : <Users className="w-6 h-6 text-white" />}
              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 grid place-items-center transition">
                <Camera className="w-4 h-4 text-white" />
              </span>
            </button>
            <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e, "admin_avatar", setAvatar)} />
            <div className="min-w-0">
              <p className="text-white/80 text-xs font-medium">Selamat Datang, {namaAdmin}</p>
              <h1 className="text-xl md:text-2xl font-extrabold text-white tracking-tight truncate">
                Dashboard Antri Pintar IWIP
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => heroRef.current?.click()}
              className="flex items-center gap-1.5 text-xs font-semibold text-white bg-[#326318] hover:bg-[#274d12] border border-white/25 px-3.5 py-2.5 rounded-xl transition"
            >
              <Camera className="w-4 h-4" /> Ganti Latar
            </button>
            <input ref={heroRef} type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e, "admin_hero", setHero)} />
            <button
              onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/" }); }}
              className="flex items-center gap-1.5 text-sm font-bold text-[#326318] bg-white hover:bg-slate-50 px-4 py-2.5 rounded-xl shadow-sm transition"
            >
              <LogOut className="w-4 h-4" /> Keluar
            </button>
          </div>
        </div>

        <svg viewBox="0 0 1440 60" preserveAspectRatio="none" className="absolute bottom-[-1px] left-0 w-full h-12 block text-[#F8FAF0]">
          <path fill="currentColor" d="M0,30 C360,60 720,0 1080,30 C1260,45 1380,20 1440,30 L1440,60 L0,60 Z" />
        </svg>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-4 md:px-10 -mt-8 space-y-6">
        {/* 5 KPI Cards */}
        <section className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 animate-[fadeUp_.4s_ease]">
          <Kpi icon={<Users className="w-5 h-5" />} ring="bg-[#4A7C2F]/15 text-[#326318]" label="Total Periode" value={stats.total} sub={`${stats.total ? Math.round((stats.completed / stats.total) * 100) : 0}% tuntas`} spark={sparkData} color="#326318" />
          <Kpi icon={<Calendar className="w-5 h-5" />} ring="bg-amber-100 text-amber-700" label="Menunggu" value={stats.waiting} sub="antrean" spark={sparkData} color="#d97706" />
          <Kpi icon={<Activity className="w-5 h-5" />} ring="bg-blue-100 text-blue-700" label="Diproses" value={stats.called} sub="aktif" spark={sparkData} color="#2563eb" />
          <Kpi icon={<CheckCircle className="w-5 h-5" />} ring="bg-emerald-100 text-emerald-700" label="Selesai" value={stats.completed} sub="layanan" spark={sparkData} color="#059669" />
          <Kpi icon={<Star className="w-5 h-5" />} ring="bg-[#4A7C2F] text-white" label="Penilaian Rata-Rata" value={`${stats.avgRating} / 5`} sub="rating" spark={feedbacks.map((f: any) => f.rating)} color="#326318" highlight />
        </section>

        {/* Filter Periode */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 animate-[fadeUp_.45s_ease]">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Dari Tanggal</span>
                <input
                  type="date"
                  value={filterStart}
                  onChange={(e) => { const v = e.target.value; setFilterStart(v); if (v > filterEnd) setFilterEnd(v); }}
                  max={today}
                  className="bg-[#F3F5EA] border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-[#326318] focus:ring-2 focus:ring-[#326318]/20"
                />
              </label>
              <span className="hidden sm:flex items-center pb-2.5 text-slate-400 font-bold">→</span>
              <label className="block">
                <span className="block text-[11px] font-bold uppercase text-slate-500 mb-1">Sampai Tanggal</span>
                <input
                  type="date"
                  value={filterEnd}
                  onChange={(e) => { const v = e.target.value; setFilterEnd(v); if (v < filterStart) setFilterStart(v); }}
                  max={today}
                  className="bg-[#F3F5EA] border border-slate-200 rounded-xl px-4 py-2.5 text-sm font-bold text-slate-700 outline-none focus:border-[#326318] focus:ring-2 focus:ring-[#326318]/20"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-[#F3F5EA] p-1 border border-slate-200/70">
                {(["today", "7", "30"] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => applyRange(r)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      range === r ? "bg-white text-[#326318] shadow-sm" : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {r === "today" ? "Hari Ini" : r === "7" ? "7 Hari" : "30 Hari"}
                  </button>
                ))}
              </div>
              <button
                onClick={fetchData}
                className="flex items-center justify-center gap-2 bg-[#4A7C2F] hover:bg-[#326318] text-white px-5 py-2.5 rounded-xl font-bold text-sm shadow-sm transition active:scale-95"
              >
                <RefreshCw className="w-4 h-4" /> Refresh Data
              </button>
            </div>
          </div>
        </section>

        {/* Grid 12 Kolom: Aktivitas Layanan + Riwayat */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-[#4A7C2F]/15 text-[#326318] grid place-items-center">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-slate-800">Aktivitas per Layanan</h2>
                <p className="text-xs text-slate-400">Distribusi layanan loket IWIP</p>
              </div>
            </div>

            <div className="space-y-4">
              {services.length === 0 ? (
                <Empty icon={<Ticket className="w-5 h-5" />} text="Belum ada data di periode ini" />
              ) : (
                services.map((s: any, i: number) => {
                  const meta = SERVICE_META[s.name];
                  const IconComp = meta?.icon || Ticket;
                  return (
                    <div key={s.name}>
                      <div className="flex items-center justify-between text-sm mb-1.5 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-7 h-7 rounded-lg grid place-items-center shrink-0 ${meta?.badge || "bg-slate-100 text-slate-600"}`}>
                            <IconComp className="w-3.5 h-3.5" />
                          </span>
                          <span className="font-bold text-slate-700 truncate">{meta?.label || s.name.replace(/_/g, " ")}</span>
                        </div>
                        <span className="text-slate-600 tabular-nums font-bold shrink-0">{s.count}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                        <div className={`h-2.5 rounded-full ${meta?.bar || ["bg-[#4A7C2F]", "bg-blue-600", "bg-orange-600"][i % 3]} transition-all duration-700`} style={{ width: `${s.pct}%` }} />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#4A7C2F]/15 text-[#326318] grid place-items-center">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-extrabold text-slate-800">Riwayat Antrean</h2>
                  <p className="text-xs text-slate-400">{history.length} antrean • Klik baris untuk lihat detail &amp; komentar</p>
                </div>
              </div>
              <button onClick={() => setShowAll((v) => !v)} className="text-xs font-bold text-[#326318] hover:underline flex items-center gap-1">
                {showAll ? "Sembunyikan" : "Lihat Semua"} <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-sm">
                <thead className="bg-[#F3F5EA] text-slate-600 text-[11px] uppercase tracking-wider">
                  <tr>
                    <th className="text-left px-4 py-3 font-bold">Tiket</th>
                    <th className="text-left px-4 py-3 font-bold">Peserta &amp; Layanan</th>
                    <th className="text-left px-4 py-3 font-bold">Status</th>
                    <th className="text-right px-4 py-3 font-bold">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {tableData.length === 0 ? (
                    <tr><td colSpan={4} className="px-4 py-10 text-center text-slate-400">Belum ada riwayat.</td></tr>
                  ) : (
                    tableData.map((h: any) => (
                      <tr
                        key={h.id}
                        onClick={() => setSelectedQueue(h)}
                        className="hover:bg-[#F8FAF0] cursor-pointer transition"
                      >
                        <td className="px-4 py-3 font-mono font-bold text-[#326318]">{h.queue_number}</td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-slate-800 truncate max-w-[200px]">{h.customer_name}</p>
                          <p className="text-xs text-slate-500 truncate max-w-[220px]">{SERVICE_META[h.service_type]?.label || h.service_type}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            h.status === "completed" ? "bg-emerald-100 text-emerald-700" :
                            h.status === "called" ? "bg-blue-100 text-blue-700" :
                            h.status === "skipped" ? "bg-slate-100 text-slate-500" : "bg-amber-100 text-amber-700"
                          }`}>
                            {h.status === "completed" ? "Selesai" : h.status === "called" ? "Diproses" : h.status === "skipped" ? "Dilewat" : "Menunggu"}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right"><Stars value={h.feedbacks?.[0]?.rating} /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* Umpan Balik */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#4A7C2F]/15 text-[#326318] grid place-items-center">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-slate-800">Umpan Balik &amp; Komentar Peserta</h2>
                <p className="text-xs text-slate-400">Penilaian realtime dari peserta layanan</p>
              </div>
            </div>
            {feedbacks.length > 0 && (
              <div className="flex gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`w-4 h-4 ${n <= Math.round(stats.avgRating) ? "fill-amber-400 text-amber-400" : "text-slate-200"}`} />
                ))}
              </div>
            )}
          </div>

          {feedbacks.length === 0 ? (
            <Empty icon={<MessageSquare className="w-5 h-5" />} text="Belum ada umpan balik di periode ini" />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[420px] overflow-y-auto pr-1">
              {feedbacks.map((fb: any) => (
                <div key={fb.id} className="relative p-4 rounded-xl bg-[#F3F5EA]/70 border border-slate-200/70">
                  <Quote className="absolute right-4 top-4 w-7 h-7 text-[#4A7C2F]/15" />
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-slate-800 text-sm">Antrean {fb.queue_number}</span>
                    <span className="text-xs text-slate-400">• {new Date(fb.created_at).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  </div>
                  <div className="flex gap-0.5 mb-2">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star key={n} className={`w-4 h-4 ${n <= fb.rating ? "fill-amber-400 text-amber-400" : "text-slate-200"}`} />
                    ))}
                  </div>
                  {fb.comment && <p className="text-sm text-slate-700 italic">"{fb.comment}"</p>}
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Modal Detail Antrean & Komentar */}
      {selectedQueue && (
        <div
          onClick={() => setSelectedQueue(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-[fadeUp_.25s_ease]"
          >
            <div className="bg-[#4A7C2F] px-6 py-5 flex items-center justify-between text-white">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">Detail Antrean</p>
                <h3 className="text-2xl font-black">{selectedQueue.queue_number}</h3>
              </div>
              <button
                onClick={() => setSelectedQueue(null)}
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition"
                aria-label="Tutup detail"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3 bg-[#F8FAF0] p-4 rounded-2xl border border-slate-100">
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400">Peserta</p>
                  <p className="font-bold text-slate-800 mt-0.5">{selectedQueue.customer_name}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400">Status</p>
                  <p className="font-bold text-[#326318] mt-0.5 capitalize">{selectedQueue.status}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400">NIK / ID</p>
                  <p className="font-mono text-slate-700 mt-0.5">{maskNik(selectedQueue.customer_id)}</p>
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400">Kontak</p>
                  <p className="font-mono text-slate-700 mt-0.5">{selectedQueue.contact || "—"}</p>
                </div>
              </div>

              <div className="bg-[#F8FAF0] p-4 rounded-2xl border border-slate-100 space-y-2">
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-400">Layanan</p>
                  <p className="font-bold text-slate-800 mt-0.5">
                    {SERVICE_META[selectedQueue.service_type]?.label || selectedQueue.service_type}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 text-xs text-slate-500">
                  <span>Diambil: {formatDateTime(selectedQueue.created_at)}</span>
                  {getDuration(selectedQueue) && (
                    <span className="font-bold text-[#326318]">Durasi: {getDuration(selectedQueue)}</span>
                  )}
                </div>
              </div>

              <div className="bg-[#F8FAF0] p-4 rounded-2xl border border-slate-100 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase text-slate-400">Penilaian &amp; Komentar</p>
                  <span className="font-bold text-[#326318]">
                    {selectedQueue.feedbacks?.[0]?.rating ? `${selectedQueue.feedbacks[0].rating} / 5` : "Belum dinilai"}
                  </span>
                </div>
                <p className="text-slate-700 italic">
                  {selectedQueue.feedbacks?.[0]?.comment
                    ? `"${selectedQueue.feedbacks[0].comment}"`
                    : "Belum ada komentar dari peserta."}
                </p>
              </div>

              <button
                onClick={() => setSelectedQueue(null)}
                className="w-full rounded-2xl bg-[#4A7C2F] hover:bg-[#326318] text-white font-bold py-3 transition"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Kpi({ icon, ring, label, value, sub, spark, color, highlight }: any) {
  return (
    <div className={`bg-white p-5 rounded-2xl border shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${highlight ? "border-[#4A7C2F]/40 ring-1 ring-[#4A7C2F]/15" : "border-slate-200/80"}`}>
      <div className={`w-10 h-10 rounded-xl grid place-items-center mb-3 ${ring}`}>{icon}</div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">{label}</p>
      <div className="flex items-end justify-between gap-2 mt-1">
        <div>
          <p className="font-black text-slate-800 text-2xl tabular-nums leading-none">{value}</p>
          <p className="text-[11px] text-[#326318] font-semibold mt-1 flex items-center gap-0.5">
            <ArrowUpRight className="w-3 h-3" />{sub}
          </p>
        </div>
        <Sparkline data={spark} color={color} />
      </div>
    </div>
  );
}

function Stars({ value }: { value?: number }) {
  if (!value) return <span className="text-xs text-slate-300">—</span>;
  return (
    <div className="flex gap-0.5 justify-end">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`w-4 h-4 ${n <= value ? "fill-amber-400 text-amber-400" : "text-slate-200"}`} />
      ))}
    </div>
  );
}

function Empty({ icon, text }: any) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-slate-400">
      <div className="w-11 h-11 rounded-xl bg-slate-100 grid place-items-center">{icon}</div>
      <p className="text-sm">{text}</p>
    </div>
  );
}
