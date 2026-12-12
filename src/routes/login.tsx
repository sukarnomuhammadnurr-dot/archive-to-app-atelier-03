import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  Mail, Lock, Eye, EyeOff, ArrowLeft, ArrowRight,
  Loader2, ShieldCheck, Ticket
} from "lucide-react";
import { useState } from "react";
import { supabase } from "../integrations/supabase/client";

type LoginSearch = { mode?: "admin" | "petugas" };

export const Route = createFileRoute("/login")({
  component: Login,
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    mode: search.mode === "admin" ? "admin" : search.mode === "petugas" ? "petugas" : undefined,
  }),
});

function Wave() {
  return (
    <svg viewBox="0 0 400 42" preserveAspectRatio="none" className="absolute bottom-[-1px] left-0 w-full h-10 block">
      <path fill="#ffffff" d="M0,22 C90,44 150,4 220,18 C290,32 340,8 400,22 L400,42 L0,42 Z" />
    </svg>
  );
}

function getRole(user: any): string {
  return String(
    user?.app_metadata?.role ??
    user?.user_metadata?.role ??
    user?.user_metadata?.peran ??
    ""
  ).toLowerCase();
}

function Login() {
  const navigate = useNavigate();
  const { mode } = useSearch({ from: "/login" });
  const isAdminMode = mode === "admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !password) return setError("Email dan password wajib diisi.");
    setLoading(true);

    const { data, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);

    if (signInError) {
      setError("Email atau password salah.");
      return;
    }

    const role = getRole(data?.user);
    const isAdmin = role === "admin";

    if (isAdminMode) {
      if (isAdmin) {
        navigate({ to: "/admin" });
      } else {
        await supabase.auth.signOut();
        setError("Akun ini tidak memiliki akses Admin. Silakan gunakan akun petugas atau minta administrator menaikkan role akun Anda.");
      }
    } else {
      navigate({ to: isAdmin ? "/admin" : "/petugas" });
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F8FAF0] flex items-center justify-center p-4 overflow-hidden">
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(18px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes floatSlow {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-6px); }
        }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          25% { transform: translateX(-4px); }
          75% { transform: translateX(4px); }
        }
      `}</style>

      {/* Ambient Background Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -left-24 w-72 h-72 rounded-full bg-[#4A7C2F]/10 animate-[floatSlow_6s_ease-in-out_infinite]" />
        <div className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-[#0266FF]/10 animate-[floatSlow_7s_ease-in-out_infinite]" />
      </div>

      <div className="relative w-full max-w-[420px]">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-slate-600 hover:text-[#326318] text-sm font-semibold mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Beranda
        </Link>

        <div className="animate-[fadeUp_.45s_cubic-bezier(0.16,1,0.3,1)] rounded-[32px] bg-white shadow-[0_24px_70px_-30px_rgba(20,40,30,.28)] border border-[#4A7C2F]/15 overflow-hidden">
          {/* Header dengan Logo IWIP */}
          <div className="relative bg-[#4A7C2F] px-7 pt-9 pb-15 text-center overflow-hidden">
            <div className="relative mx-auto mb-3 inline-flex items-center justify-center rounded-2xl bg-white px-4 py-2.5 shadow-md animate-[floatSlow_5s_ease-in-out_infinite]">
              <img src="/iwip-logo.png" alt="Logo IWIP" className="h-9 w-auto object-contain" />
            </div>
            <h1 className="relative text-2xl font-extrabold tracking-tight text-white">
              {isAdminMode ? "Login Admin" : "Login Petugas"}
            </h1>
            <p className="relative mt-1 text-[13px] text-white/80">
              {isAdminMode ? "Masuk ke dashboard administrator" : "Masuk untuk mengakses dashboard antrean"}
            </p>
            <Wave />
          </div>

          <div className="px-7 pt-2 pb-7">
            {/* Switcher Mode Pill */}
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F3F5EA] p-1 border border-slate-200/70 mb-5">
              <Link
                to="/login"
                search={{ mode: "petugas" }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-sm font-bold transition-all ${
                  !isAdminMode
                    ? "bg-white text-[#326318] shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Ticket className="w-4 h-4" /> Petugas
              </Link>
              <Link
                to="/login"
                search={{ mode: "admin" }}
                className={`flex items-center justify-center gap-1.5 rounded-xl py-2 px-3 text-sm font-bold transition-all ${
                  isAdminMode
                    ? "bg-white text-[#326318] shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <ShieldCheck className="w-4 h-4" /> Admin
              </Link>
            </div>

            <h2 className="text-[22px] leading-tight font-extrabold tracking-tight text-slate-800">
              Selamat datang kembali
              <br />
              <span className="italic text-[#326318]">Masuk ke akun Anda</span>
            </h2>
            <p className="mt-1.5 mb-5 text-[13px] text-slate-500">
              Masukkan email dan password untuk melanjutkan
            </p>

            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="mb-1.5 block px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Email
                </label>
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition-all focus-within:border-[#326318] focus-within:ring-2 focus-within:ring-[#326318]/20">
                  <Mail className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@iwip.co.id"
                    className="w-full bg-transparent outline-none text-[15px] text-slate-800 placeholder:text-slate-400"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block px-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Password
                </label>
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm transition-all focus-within:border-[#326318] focus-within:ring-2 focus-within:ring-[#326318]/20">
                  <Lock className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type={showPass ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full bg-transparent outline-none text-[15px] text-slate-800 placeholder:text-slate-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="text-slate-400 hover:text-[#326318] transition-colors"
                    aria-label={showPass ? "Sembunyikan password" : "Tampilkan password"}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <p className="animate-[shake_.3s_ease] text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-center font-medium">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="group relative w-full mt-1 rounded-2xl bg-[#4A7C2F] hover:bg-[#326318] px-5 py-4 text-white font-bold text-[15px] shadow-lg shadow-[#4A7C2F]/30 transition-all active:scale-[.98] disabled:opacity-60 disabled:active:scale-100 flex items-center justify-between"
              >
                <span className="flex items-center gap-2">
                  {loading ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" /> Memproses…
                    </>
                  ) : isAdminMode ? (
                    "Login Admin"
                  ) : (
                    "Login Petugas"
                  )}
                </span>
                {!loading && <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />}
              </button>
            </form>

            <div className="flex items-center gap-3 my-5">
              <div className="flex-1 h-px bg-slate-200" />
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Info</span>
              <div className="flex-1 h-px bg-slate-200" />
            </div>

            <p className="text-center text-[12px] text-slate-500">
              Belum punya akun? Hubungi administrator IWIP untuk dibuatkan akses.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
