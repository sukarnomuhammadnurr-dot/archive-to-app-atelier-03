import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  CheckCircle, Volume2, Clock, Activity, LogOut, Zap, Ticket,
  Search, ChevronsRight, ChevronLeft, ChevronRight, Calendar
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../integrations/supabase/client";

export const Route = createFileRoute("/petugas")({ component: Petugas });

type Status = "waiting" | "called" | "completed" | "skipped";
type QueueItem = {
  id: string; queue_number: string; customer_name: string; customer_id: string | null;
  contact: string | null; service_type: string; status: Status; loket?: string | null;
  created_at: string; called_at?: string | null; completed_at?: string | null;
};

const PAGE_SIZE = 5;
const TZ = "Asia/Jayapura";
const getTodayWIT = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

const SERVICE_LABELS: Record<string, string> = {
  daftar_npwp_karyawan: "Pendaftaran NPWP Karyawan Baru",
  aktivasi_coretax: "Aktivasi Coretax",
  ubah_kontak_coretax: "Ubah Kontak pada Coretax (NPWP)",
  kartu_digital: "Permintaan Kartu Kartu Digital (BPJS & NPWP)",
  surat_klaim: "Pengajuan Surat Klaim",
  konsultasi_umum: "Konsultasi Umum",
};

function Petugas() {
  const navigate = useNavigate();
  const loket = "1";
  const today = getTodayWIT();
  const [session, setSession] = useState<any>(null);
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(new Date());
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [filterStart] = useState(today);
  const [filterEnd] = useState(today);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_, s) => { setSession(s); setLoading(false); });
    return () => { sub.subscription.unsubscribe(); };
  }, []);

  const fetchQueues = async () => {
    if (!session) return;
    const startWIT = `${filterStart}T00:00:00+09:00`;
    const endWIT = `${filterEnd}T23:59:59+09:00`;

    const { data, error } = await supabase
      .from("queues")
      .select("*")
      .gte("created_at", startWIT)
      .lte("created_at", endWIT)
      .order("created_at", { ascending: true });

    if (error) { console.error("Fetch queues error:", error); return; }
    if (data) setQueues(data as QueueItem[]);
    setLoading(false);
  };

  useEffect(() => {
    if (!session) return;
    fetchQueues();
    const ch = supabase.channel("public:queues").on("postgres_changes", { event: "*", schema: "public", table: "queues" }, fetchQueues).subscribe();
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [session, filterStart, filterEnd]);

  const suaraPanggilan = (nomor: string, nama: string, lk: string = loket) => {
    if (!("speechSynthesis" in window)) return;
    const teks = `Nomor antrean ${nomor.replace("-", " ").replace(/0/g, "nol ")}, atas nama ${nama}, silahkan pergi ke loket ${lk}.`;
    const s = new SpeechSynthesisUtterance(teks);
    s.lang = "id-ID";
    s.rate = 0.85;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(s);
  };

  const updateStatus = async (id: string, newStatus: Status, nomor: string, nama: string, lk: string = loket) => {
    const patch: any = { status: newStatus, loket: lk };
    if (newStatus === "completed") patch.completed_at = new Date().toISOString();
    if (newStatus === "called") patch.called_at = new Date().toISOString();
    const { error } = await supabase.from("queues").update(patch).eq("id", id);
    if (!error) {
      if (newStatus === "called") suaraPanggilan(nomor, nama, lk);
      fetchQueues();
    }
  };

  const callNext = () => {
    const next = queues.find((q) => q.status === "waiting");
    if (next) updateStatus(next.id, "called", next.queue_number, next.customer_name);
  };

  const waiting = queues.filter((q) => q.status === "waiting");
  const current = queues.find((q) => q.status === "called");
  const completed = queues.filter((q) => q.status === "completed");
  const skipped = queues.filter((q) => q.status === "skipped");

  const avgMin = useMemo(() => {
    const withTime = completed.filter((q) => q.completed_at && q.created_at);
    if (!withTime.length) return "0";
    const total = withTime.reduce((s, q) => s + (new Date(q.completed_at!).getTime() - new Date(q.created_at).getTime()) / 60000, 0);
    return (total / withTime.length).toFixed(1);
  }, [completed]);

  const counts = { all: queues.length, waiting: waiting.length, completed: completed.length, skipped: skipped.length };
  const visible = useMemo(() => {
    let list = filter === "all" ? queues : queues.filter((q) => q.status === filter);
    if (search.trim()) {
      const s = search.toLowerCase();
      list = list.filter((q) => q.customer_name?.toLowerCase().includes(s) || q.queue_number?.toLowerCase().includes(s));
    }
    return list;
  }, [queues, filter, search]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paged = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);
  const maskNik = (nik?: string | null) => (nik && nik.length >= 8 ? `${nik.slice(0, 4)}${"*".repeat(nik.length - 8)}${nik.slice(-4)}` : "—");
  const formatWaktu = (iso: string) => new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

  const statusBadge = (q: QueueItem) => {
    const lk = q.loket || loket;
    if (q.status === "called")
      return <span className="inline-flex items-center gap-1.5 bg-[#4A7C2F] text-white px-3 py-1 rounded-full text-xs font-bold"><span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />Loket {lk}</span>;
    if (q.status === "waiting")
      return <span className="bg-amber-100 text-amber-800 px-3 py-1 rounded-full text-xs font-bold">Menunggu</span>;
    if (q.status === "completed")
      return <span className="bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full text-xs font-bold">Selesai</span>;
    return <span className="bg-slate-100 text-slate-500 px-3 py-1 rounded-full text-xs font-bold">Dilewat</span>;
  };

  const timeStr = now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: TZ });
  const dateStr = now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: TZ });
  const waitMin = current?.created_at ? Math.max(0, Math.round((now.getTime() - new Date(current.created_at).getTime()) / 60000)) : null;

  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAF0]">
      <div className="flex flex-col items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-[#4A7C2F] flex items-center justify-center animate-pulse">
          <Ticket className="w-6 h-6 text-white" />
        </div>
        <p className="text-sm font-semibold text-slate-500">Memuat dashboard…</p>
      </div>
    </div>
  );

  if (!session) return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAF0] p-4">
      <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-[#4A7C2F]/15 max-w-sm w-full">
        <div className="w-16 h-16 bg-[#4A7C2F]/10 text-[#326318] rounded-2xl flex items-center justify-center mx-auto mb-4">
          <LogOut className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-800">Akses Ditolak</h2>
        <p className="text-sm text-slate-500 mt-2 mb-6">Silakan login terlebih dahulu.</p>
        <Link to="/login" search={{ mode: "petugas" }} className="inline-flex items-center justify-center gap-2 w-full bg-[#4A7C2F] hover:bg-[#326318] text-white px-6 py-3.5 rounded-2xl font-bold transition">
          Login Petugas
        </Link>
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#F8FAF0] pb-16 overflow-x-hidden">
      {/* Header Eksekutif IWIP */}
      <header className="relative bg-[#4A7C2F] px-6 md:px-10 pt-7 pb-20 overflow-hidden">
        <div className="relative max-w-7xl mx-auto flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-4 min-w-0">
            <div className="inline-flex items-center justify-center rounded-2xl bg-white px-3.5 py-2 shadow-md shrink-0">
              <img src="/iwip-logo.png" alt="Logo IWIP" className="h-8 w-auto object-contain" />
            </div>
            <div className="h-9 w-px bg-white/20 hidden sm:block" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">Dashboard Petugas Loket</h1>
                <span className="inline-flex items-center gap-1.5 bg-[#326318] border border-white/25 text-white text-[11px] font-bold px-2.5 py-1 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-lime-300 animate-pulse" /> LIVE
                </span>
              </div>
              <p className="text-xs text-white/80 mt-0.5 truncate">Loket {loket} • {session.user?.email || "Petugas"}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs text-white/75 capitalize leading-none">{dateStr}</p>
              <p className="text-sm font-mono font-bold text-white tabular-nums mt-1">{timeStr} WIT</p>
            </div>
            <button
              onClick={async () => { await supabase.auth.signOut(); navigate({ to: "/" }); }}
              className="flex items-center gap-2 text-sm font-bold text-[#326318] bg-white hover:bg-slate-50 px-4 py-2.5 rounded-xl transition active:scale-95 shadow-sm"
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
        <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <Stat icon={<Ticket className="w-5 h-5" />} tint="slate" label="Total Tiket" value={queues.length} unit="peserta" />
          <Stat icon={<Activity className="w-5 h-5" />} tint="brand" label="Aktif Dipanggil" value={current?.queue_number || "—"} big highlight />
          <Stat icon={<Clock className="w-5 h-5" />} tint="amber" label="Sisa Menunggu" value={waiting.length} unit="antrean" />
          <Stat icon={<CheckCircle className="w-5 h-5" />} tint="emerald" label="Telah Selesai" value={completed.length} unit="selesai" />
          <Stat icon={<Zap className="w-5 h-5" />} tint="blue" label="Rerata Layanan" value={`${avgMin}`} unit="menit" />
        </section>

        {/* Active Call Spotlight */}
        <section className="rounded-3xl bg-[#4A7C2F] shadow-xl p-6 md:p-7 text-white">
          {current ? (
            <div className="flex flex-col lg:flex-row items-center gap-6">
              <div className="bg-[#326318] border border-white/25 rounded-2xl px-8 py-5 text-center shrink-0">
                <p className="text-[11px] font-bold tracking-widest text-white/75 uppercase">Nomor Antrean</p>
                <p className="text-5xl font-black text-white tracking-tight mt-1 tabular-nums">{current.queue_number}</p>
                <p className="text-xs text-white/75 font-semibold mt-1">Loket {loket}</p>
              </div>
              <div className="min-w-0 flex-1 text-center lg:text-left">
                <span className="inline-flex items-center gap-1.5 bg-[#326318] border border-white/25 text-white text-[11px] font-bold px-3 py-1 rounded-full mb-2">
                  Sedang Dipanggil
                </span>
                <h2 className="text-2xl md:text-3xl font-extrabold text-white truncate">{current.customer_name}</h2>
                <div className="flex items-center justify-center lg:justify-start gap-3 mt-2 flex-wrap text-xs text-white/80">
                  <span className="bg-[#326318] border border-white/20 rounded-lg px-3 py-1 font-semibold text-white">
                    {SERVICE_LABELS[current.service_type] || current.service_type}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Tunggu {waitMin ?? 0} mnt
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto justify-center">
                <button
                  onClick={() => suaraPanggilan(current.queue_number, current.customer_name)}
                  className="flex items-center justify-center gap-2 bg-white text-[#326318] hover:bg-slate-50 px-5 py-3 rounded-xl font-bold transition active:scale-95 text-sm shadow-sm"
                >
                  <Volume2 className="w-4 h-4" /> Panggil Ulang
                </button>
                <button
                  onClick={() => updateStatus(current.id, "completed", current.queue_number, current.customer_name)}
                  className="flex items-center justify-center gap-2 bg-[#326318] border border-white/30 text-white hover:bg-[#274d12] px-5 py-3 rounded-xl font-bold transition active:scale-95 text-sm shadow-sm"
                >
                  <CheckCircle className="w-4 h-4" /> Selesai
                </button>
                <button
                  onClick={() => updateStatus(current.id, "skipped", current.queue_number, current.customer_name)}
                  className="flex items-center justify-center gap-1.5 bg-[#326318] border border-white/25 hover:bg-[#274d12] text-white px-4 py-3 rounded-xl font-bold text-sm transition active:scale-95"
                >
                  <ChevronsRight className="w-4 h-4" /> Lewati
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-[#326318] border border-white/20 flex items-center justify-center mb-3">
                <Volume2 className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-extrabold text-white">Belum ada antrean dipanggil</h2>
              <p className="text-sm text-white/75 mt-1 mb-5">Mulai panggil antrean pertama untuk hari ini.</p>
              <button
                onClick={callNext}
                disabled={!waiting.length}
                className="flex items-center gap-2 bg-white text-[#326318] hover:bg-slate-50 disabled:opacity-40 px-6 py-3 rounded-xl font-bold text-sm transition active:scale-95 shadow-sm"
              >
                <Volume2 className="w-4 h-4" /> Panggil Berikutnya ({waiting[0]?.queue_number || "—"})
              </button>
            </div>
          )}
        </section>

        {/* Daftar Antrean */}
        <section className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="text-lg font-extrabold text-slate-800 tracking-tight">Daftar Antrean Hari Ini</h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Kelola panggilan dan status peserta loket
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {([["all", "Semua"], ["waiting", "Menunggu"], ["completed", "Selesai"], ["skipped", "Dilewat"]] as const).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => { setFilter(k); setPage(0); }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                    filter === k ? "bg-[#4A7C2F] text-white shadow-sm" : "bg-[#F3F5EA] text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label} ({counts[k]})
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mb-5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(0); }}
                placeholder="Cari nama peserta atau nomor tiket..."
                className="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 bg-[#F3F5EA] focus:bg-white focus:ring-2 focus:ring-[#326318]/20 focus:border-[#326318] outline-none transition"
              />
            </div>
            <button
              onClick={callNext}
              disabled={!waiting.length}
              className="flex items-center justify-center gap-2 bg-[#4A7C2F] hover:bg-[#326318] disabled:opacity-40 text-white px-5 py-2.5 rounded-xl font-bold text-sm transition active:scale-95 shadow-sm"
            >
              <Volume2 className="w-4 h-4" /> Panggil Berikutnya
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-sm">
              <thead className="bg-[#F3F5EA] text-slate-600 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="text-left px-4 py-3 font-bold">No. Tiket</th>
                  <th className="text-left px-4 py-3 font-bold">Peserta</th>
                  <th className="text-left px-4 py-3 font-bold">Layanan</th>
                  <th className="text-left px-4 py-3 font-bold">Waktu</th>
                  <th className="text-left px-4 py-3 font-bold">Status</th>
                  <th className="text-right px-4 py-3 font-bold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paged.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-sm font-semibold text-slate-400">Tidak ada data antrean</td></tr>
                ) : (
                  paged.map((q) => (
                    <tr key={q.id} className="hover:bg-[#F8FAF0] transition">
                      <td className="px-4 py-3.5 font-mono font-bold text-[#326318]">{q.queue_number}</td>
                      <td className="px-4 py-3.5">
                        <p className="font-bold text-slate-800">{q.customer_name}</p>
                        <p className="text-xs text-slate-400">ID: {maskNik(q.customer_id)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 font-medium">{SERVICE_LABELS[q.service_type] || q.service_type}</td>
                      <td className="px-4 py-3.5 font-mono text-slate-500 text-xs tabular-nums">{q.created_at ? formatWaktu(q.created_at) : "—"} WIT</td>
                      <td className="px-4 py-3.5">{statusBadge(q)}</td>
                      <td className="px-4 py-3.5 text-right">
                        {q.status === "called" && (
                          <button
                            onClick={() => suaraPanggilan(q.queue_number, q.customer_name)}
                            className="inline-flex items-center gap-1.5 text-[#326318] hover:bg-[#4A7C2F]/10 font-bold text-xs border border-[#4A7C2F]/30 rounded-lg px-3 py-1.5 transition"
                          >
                            <Volume2 className="w-3.5 h-3.5" /> Panggil Ulang
                          </button>
                        )}
                        {(q.status === "waiting" || q.status === "skipped") && (
                          <button
                            onClick={() => updateStatus(q.id, "called", q.queue_number, q.customer_name)}
                            className="inline-flex items-center gap-1.5 bg-[#4A7C2F] hover:bg-[#326318] text-white font-bold text-xs rounded-lg px-3 py-1.5 transition active:scale-95"
                          >
                            <Volume2 className="w-3.5 h-3.5" /> Panggil
                          </button>
                        )}
                        {q.status === "completed" && <span className="text-xs text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4 text-xs text-slate-500">
            <span>Menampilkan {visible.length === 0 ? 0 : safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, visible.length)} dari {visible.length} antrean</span>
            <div className="flex gap-2">
              <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={safePage === 0} className="flex items-center gap-1 border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40 transition">
                <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
              </button>
              <button onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))} disabled={safePage >= totalPages - 1} className="flex items-center gap-1 border border-slate-200 rounded-lg px-3 py-1.5 hover:bg-slate-50 disabled:opacity-40 transition">
                Selanjutnya <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function Stat({ icon, tint, label, value, unit, big, highlight }: { icon: React.ReactNode; tint: string; label: string; value: string | number; unit?: string; big?: boolean; highlight?: boolean }) {
  const map: Record<string, string> = {
    slate: "bg-slate-100 text-slate-600",
    brand: "bg-[#4A7C2F]/15 text-[#326318]",
    blue: "bg-blue-50 text-blue-600",
    amber: "bg-amber-50 text-amber-700",
    emerald: "bg-emerald-50 text-emerald-700",
  };
  return (
    <div className={`bg-white p-5 rounded-2xl border shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${highlight ? "border-[#4A7C2F]/40 ring-1 ring-[#4A7C2F]/15" : "border-slate-200/80"}`}>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-3 ${map[tint] || map["slate"]}`}>{icon}</div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">{label}</p>
      <p className={`font-black text-slate-800 leading-tight mt-1 ${big ? "text-2xl text-[#326318]" : "text-2xl"} tabular-nums`}>
        {value} {unit && !big && <span className="text-xs font-semibold text-slate-400 ml-0.5">{unit}</span>}
      </p>
    </div>
  );
}
