import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  CheckCircle,
  Volume2,
  Clock,
  LogOut,
  Zap,
  Ticket,
  Search,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Megaphone,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "../integrations/supabase/client";

export const Route = createFileRoute("/petugas")({ component: Petugas });

type Status = "waiting" | "called" | "completed" | "skipped";
type QueueItem = {
  id: string;
  queue_number: string;
  customer_name: string;
  customer_id: string | null;
  contact: string | null;
  service_type: string;
  status: Status;
  loket?: string | null;
  created_at: string;
  called_at?: string | null;
  completed_at?: string | null;
};

const PAGE_SIZE = 5;
const TZ = "Asia/Jayapura";
const getTodayWIT = () => new Date().toLocaleDateString("en-CA", { timeZone: TZ });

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
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_, s) => {
      setSession(s);
      setLoading(false);
    });
    return () => {
      sub.subscription.unsubscribe();
    };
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

    if (error) {
      console.error("Fetch queues error:", error);
      return;
    }
    if (data) setQueues(data as QueueItem[]);
    setLoading(false);
  };

  useEffect(() => {
    if (!session) return;
    fetchQueues();
    const ch = supabase
      .channel("public:queues")
      .on("postgres_changes", { event: "*", schema: "public", table: "queues" }, fetchQueues)
      .subscribe();
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => {
      supabase.removeChannel(ch);
      clearInterval(t);
    };
  }, [session, filterStart, filterEnd]);

  const suaraPanggilan = (nomor: string, nama: string, lk: string = loket) => {
    if (!("speechSynthesis" in window)) return;
    const teks = `Nomor antrean ${nomor
      .replace("-", " ")
      .replace(/0/g, "nol ")}, atas nama ${nama}, silahkan pergi ke loket ${lk}.`;
    const s = new SpeechSynthesisUtterance(teks);
    s.lang = "id-ID";
    s.rate = 0.85;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(s);
  };

  const updateStatus = async (
    id: string,
    newStatus: Status,
    nomor: string,
    nama: string,
    lk: string = loket
  ) => {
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
    const total = withTime.reduce(
      (s, q) =>
        s +
        (new Date(q.completed_at!).getTime() - new Date(q.created_at).getTime()) /
          60000,
      0
    );
    return (total / withTime.length).toFixed(1);
  }, [completed]);

  const counts = {
    all: queues.length,
    waiting: waiting.length,
    completed: completed.length,
    skipped: skipped.length,
  };

  const visible = useMemo(() => {
    let list = filter === "all" ? queues : queues.filter((q) => q.status === filter);
    if (search.trim()) {
      const s = search.toLowerCase();
      list = list.filter(
        (q) =>
          q.customer_name?.toLowerCase().includes(s) ||
          q.queue_number?.toLowerCase().includes(s)
      );
    }
    return list;
  }, [queues, filter, search]);

  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const paged = visible.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const maskNik = (nik?: string | null) =>
    nik && nik.length >= 8
      ? `${nik.slice(0, 4)}${"*".repeat(nik.length - 8)}${nik.slice(-4)}`
      : nik || "—";

  const statusBadge = (q: QueueItem) => {
    const lk = q.loket || loket;
    if (q.status === "called") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#4A7C2F]/15 text-[#326318] border border-[#4A7C2F]/25 px-3 py-1 text-xs font-bold">
          Loket {lk}
        </span>
      );
    }
    if (q.status === "waiting") {
      return (
        <span className="inline-block rounded-full bg-amber-50 text-amber-700 px-3 py-1 text-xs font-bold">
          Menunggu
        </span>
      );
    }
    if (q.status === "completed") {
      return (
        <span className="inline-block rounded-full bg-emerald-50 text-[#326318] px-3 py-1 text-xs font-bold">
          Selesai
        </span>
      );
    }
    return (
      <span className="inline-block rounded-full bg-slate-100 text-slate-500 px-3 py-1 text-xs font-bold">
        Dilewat
      </span>
    );
  };

  const timeStr = now.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZone: TZ,
  });
  const dateStr = now.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: TZ,
  });
  const waitMin = current?.created_at
    ? Math.max(0, Math.round((now.getTime() - new Date(current.created_at).getTime()) / 60000))
    : null;
  const formatWaktu = (iso: string) =>
    new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: TZ,
    });

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF0]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#4A7C2F] flex items-center justify-center animate-pulse">
            <Ticket className="w-6 h-6 text-white" />
          </div>
          <p className="text-sm font-semibold text-slate-500">Memuat dashboard…</p>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAF0] p-4">
        <div className="text-center p-8 bg-white rounded-3xl shadow-xl border border-slate-200 max-w-sm w-full">
          <div className="w-16 h-16 bg-[#4A7C2F]/10 text-[#326318] rounded-2xl flex items-center justify-center mx-auto mb-4">
            <LogOut className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Akses Ditolak</h2>
          <p className="text-sm text-slate-500 mt-2 mb-6">
            Silakan login terlebih dahulu.
          </p>
          <Link
            to="/login"
            search={{ mode: "petugas" }}
            className="inline-flex items-center justify-center gap-2 w-full bg-[#4A7C2F] hover:bg-[#326318] text-white px-6 py-3.5 rounded-xl font-bold transition"
          >
            Login Petugas
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen bg-[#F8FAF0] text-slate-900 font-sans pb-16 overflow-x-hidden">
      {/* ===== HEADER FULL-WIDTH ===== */}
      <header className="relative bg-[#4A7C2F] px-6 lg:px-10 pt-7 pb-20 overflow-hidden">
        <div className="relative w-full flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-5 min-w-0">
            <div className="inline-flex items-center justify-center rounded-xl bg-white px-4 py-2.5 shadow-md shrink-0">
              <img src="/iwip.png" alt="Logo IWIP" className="h-9 w-auto object-contain" />
            </div>

            <div className="h-10 w-px bg-white/20 hidden sm:block" />

            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
                  Dashboard Petugas Loket
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#326318] shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-[#326318] animate-pulse" />
                  LIVE
                </span>
              </div>
              <p className="text-xs text-white/80 mt-1 truncate">
                Loket {loket} • {session.user?.email || "Petugas"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-xs text-white/80 capitalize">{dateStr}</p>
              <p className="font-mono text-sm font-bold text-white tabular-nums mt-0.5">
                {timeStr} WIT
              </p>
            </div>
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
        {/* 1. UNIFIED KPI STRIP */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-slate-200/70">
            <div className="p-5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Total Tiket
                </p>
                <Ticket className="w-4 h-4 text-slate-400" />
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {queues.length}
                </span>
                <span className="text-xs text-slate-500">peserta</span>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-1.5 bg-[#4A7C2F]/5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#326318]">
                  Aktif Dipanggil
                </p>
                <Megaphone className="w-4 h-4 text-[#326318]" />
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-3xl font-extrabold text-[#326318] tabular-nums">
                  {current?.queue_number || "—"}
                </span>
                <span className="text-xs font-semibold text-[#326318]">
                  Loket {loket}
                </span>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Sisa Menunggu
                </p>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {waiting.length}
                </span>
                <span className="text-xs text-slate-500">antrean</span>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Telah Selesai
                </p>
                <CheckCircle className="w-4 h-4 text-[#326318]" />
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {completed.length}
                </span>
                <span className="text-xs font-semibold text-[#326318]">selesai</span>
              </div>
            </div>

            <div className="p-5 flex flex-col gap-1.5 col-span-2 md:col-span-1">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Rerata Layanan
                </p>
                <Zap className="w-4 h-4 text-blue-600" />
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <span className="text-3xl font-extrabold text-slate-900 tabular-nums">
                  {avgMin}
                </span>
                <span className="text-xs text-slate-500">menit</span>
              </div>
            </div>
          </div>
        </section>

        {/* 2. ACTIVE CALL SPOTLIGHT BANNER */}
        <section className="rounded-2xl bg-[#4A7C2F] shadow-xl p-7 text-white">
          {current ? (
            <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
              <div className="rounded-xl bg-[#326318] border border-white/25 px-8 py-5 text-center shrink-0">
                <p className="text-xs uppercase tracking-wider text-white/80">
                  Nomor Antrean
                </p>
                <p className="text-4xl md:text-5xl font-extrabold text-white tabular-nums mt-1">
                  {current.queue_number}
                </p>
                <p className="text-xs text-white/80 mt-1">Loket {loket}</p>
              </div>

              <div className="flex-1 min-w-0 text-center lg:text-left flex flex-col gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#326318] shadow-sm">
                    Sedang Dipanggil
                  </span>
                </div>
                <h2 className="text-2xl md:text-3xl font-extrabold text-white truncate">
                  {current.customer_name}
                </h2>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 text-sm">
                  <span className="rounded-md bg-[#326318] border border-white/25 px-3 py-1 font-medium text-white">
                    {current.service_type}
                  </span>
                  <span className="inline-flex items-center gap-1 text-white/85">
                    <Clock className="w-4 h-4" />
                    Waktu tunggu {waitMin ?? 0} menit
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto justify-center">
                <button
                  onClick={() => suaraPanggilan(current.queue_number, current.customer_name)}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-white hover:bg-slate-50 text-[#326318] px-5 py-3 text-sm font-bold shadow-sm transition active:scale-[0.98]"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>Panggil Ulang</span>
                </button>
                <button
                  onClick={() =>
                    updateStatus(current.id, "completed", current.queue_number, current.customer_name)
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#326318] hover:bg-[#274e12] border border-white/35 text-white px-5 py-3 text-sm font-bold shadow-sm transition active:scale-[0.98]"
                >
                  <CheckCircle className="w-4 h-4" />
                  <span>Selesai</span>
                </button>
                <button
                  onClick={() =>
                    updateStatus(current.id, "skipped", current.queue_number, current.customer_name)
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#326318] hover:bg-[#274e12] border border-white/25 text-white px-4 py-3 text-sm font-bold transition active:scale-[0.98]"
                >
                  <SkipForward className="w-4 h-4" />
                  <span>Lewati</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-[#326318] border border-white/25 flex items-center justify-center mb-3">
                <Volume2 className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-xl font-extrabold text-white">
                Belum ada antrean dipanggil
              </h2>
              <p className="text-sm text-white/80 mt-1 mb-4">
                Mulai panggil antrean berikutnya untuk hari ini.
              </p>
              <button
                onClick={callNext}
                disabled={!waiting.length}
                className="inline-flex items-center gap-2 rounded-lg bg-white hover:bg-slate-50 disabled:opacity-40 text-[#326318] px-6 py-3 text-sm font-bold shadow-sm transition"
              >
                <Volume2 className="w-4 h-4" />
                <span>Panggil Berikutnya ({waiting[0]?.queue_number || "—"})</span>
              </button>
            </div>
          )}
        </section>

        {/* 3. FULL-WIDTH QUEUE LIST */}
        <section className="rounded-2xl bg-white border border-slate-200/80 shadow-sm p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Daftar Antrean Hari Ini
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>Kelola panggilan dan status peserta loket</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ["all", "Semua"],
                  ["waiting", "Menunggu"],
                  ["completed", "Selesai"],
                  ["skipped", "Dilewat"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  onClick={() => {
                    setFilter(k);
                    setPage(0);
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    filter === k
                      ? "bg-[#4A7C2F] text-white shadow-sm"
                      : "bg-slate-100 text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {label} ({counts[k]})
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[240px] flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 focus-within:border-[#4A7C2F] focus-within:ring-2 focus-within:ring-[#4A7C2F]/20">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(0);
                }}
                placeholder="Cari nama peserta atau nomor tiket..."
                className="w-full border-0 bg-transparent p-0 text-sm text-slate-900 placeholder:text-slate-400 focus:ring-0 focus:outline-none"
              />
            </div>

            <button
              onClick={callNext}
              disabled={!waiting.length}
              className="inline-flex items-center gap-2 rounded-lg bg-[#4A7C2F] hover:bg-[#326318] disabled:opacity-40 text-white px-5 py-3 text-sm font-bold shadow-sm transition active:scale-[0.98]"
            >
              <Volume2 className="w-4 h-4" />
              <span>Panggil Berikutnya ({waiting[0]?.queue_number || "—"})</span>
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-left border-collapse">
              <thead className="bg-slate-50 text-slate-500 text-[11px] uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3 font-bold">No. Tiket</th>
                  <th className="px-4 py-3 font-bold">Peserta</th>
                  <th className="px-4 py-3 font-bold">Layanan</th>
                  <th className="px-4 py-3 font-bold">Waktu</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 text-sm">
                {paged.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-slate-400">
                      Tidak ada data antrean
                    </td>
                  </tr>
                ) : (
                  paged.map((q) => (
                    <tr key={q.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono font-bold text-[#326318] tabular-nums">
                        {q.queue_number}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-bold text-slate-900">{q.customer_name}</p>
                        <p className="text-xs text-slate-500">ID: {maskNik(q.customer_id)}</p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-800">{q.service_type}</td>
                      <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs text-slate-500 tabular-nums">
                        {q.created_at ? `${formatWaktu(q.created_at)} WIT` : "—"}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">{statusBadge(q)}</td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {q.status === "called" && (
                          <button
                            onClick={() => suaraPanggilan(q.queue_number, q.customer_name)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#326318]/40 text-[#326318] hover:bg-[#4A7C2F]/10 px-3 py-1.5 text-xs font-bold transition"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Panggil Ulang</span>
                          </button>
                        )}
                        {(q.status === "waiting" || q.status === "skipped") && (
                          <button
                            onClick={() =>
                              updateStatus(q.id, "called", q.queue_number, q.customer_name)
                            }
                            className="inline-flex items-center gap-1.5 rounded-md bg-[#4A7C2F] hover:bg-[#326318] text-white px-3 py-1.5 text-xs font-bold transition"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Panggil</span>
                          </button>
                        )}
                        {q.status === "completed" && (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500">
            <span>
              Menampilkan {visible.length === 0 ? 0 : safePage * PAGE_SIZE + 1}–
              {Math.min((safePage + 1) * PAGE_SIZE, visible.length)} dari {visible.length} antrean
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={safePage >= totalPages - 1}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <span>Selanjutnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
