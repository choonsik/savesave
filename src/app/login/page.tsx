"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, Loader2, Mail, Lock, AlertCircle, CheckCircle2, ArrowLeft } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

const supabaseConfigured = isSupabaseConfigured();
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup" | "reset">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseConfigured || loading) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const supabase = getSupabaseClient();
      const callbackUrl = `${window.location.origin}${basePath}/auth/callback/`;
      const resetUrl = `${window.location.origin}${basePath}/reset-password/`;
      if (mode === "reset") {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: resetUrl }
        );
        if (resetError) {
          const msg = resetError.message.toLowerCase();
          if (msg.includes("rate limit")) {
            setError(
              "Supabase 무료 이메일 발송 한도(시간당 2회)를 초과했습니다. 잠시 후 다시 시도해 주세요."
            );
          } else {
            setError(resetError.message);
          }
          return;
        }
        setNotice(
          "비밀번호 재설정 메일을 보냈습니다. 메일함(스팸함 포함)의 링크를 클릭해 새 비밀번호를 설정해 주세요."
        );
      } else if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.replace("/");
      } else {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: callbackUrl,
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        if (data.session) {
          router.replace("/");
        } else {
          setNotice(
            "인증 메일을 보냈습니다. 이메일의 확인 링크를 클릭한 뒤 로그인해 주세요."
          );
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "로그인 처리 중 오류가 발생했습니다."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        {/* Brand */}
        <div className="flex flex-col items-center text-center space-y-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#111827] text-white shadow-sm">
            <Bookmark className="h-5 w-5 fill-current" />
          </span>
          <h1 className="text-xl font-bold tracking-tight text-[#111827]">
            SaveSave
          </h1>
          <p className="text-xs text-slate-500">
            Threads, X, 웹 링크를 모아두는 개인 아카이브
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.05)] space-y-5">
          {!supabaseConfigured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
              <div className="font-semibold flex items-center gap-1.5">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                Supabase 환경변수 설정이 필요합니다
              </div>
              <p className="leading-relaxed text-amber-800">
                <code className="rounded bg-amber-100 px-1 py-0.5">.env</code> 파일에{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_URL</code>과{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>를
                입력한 뒤 개발 서버를 재시작해 주세요.
              </p>
            </div>
          )}

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
                setNotice(null);
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mode === "signin"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              로그인
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("signup");
                setError(null);
                setNotice(null);
              }}
              className={`rounded-md py-1.5 text-xs font-semibold transition-colors ${
                mode === "signup"
                  ? "bg-white text-[#111827] shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              회원가입
            </button>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                이메일
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#111827] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            {mode !== "reset" && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-slate-600">
                    비밀번호
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("reset");
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-[11px] text-blue-600 hover:underline"
                    >
                      비밀번호를 잊으셨나요?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="6자 이상 입력"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#111827] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={!supabaseConfigured || loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === "signin"
                ? "이메일로 로그인"
                : mode === "signup"
                  ? "계정 만들기"
                  : "재설정 메일 보내기"}
            </button>

            {mode === "reset" && (
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setNotice(null);
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-800"
              >
                로그인으로 돌아가기
              </button>
            )}
          </form>
        </div>

        <div className="text-center">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            공개 아카이브 둘러보기
          </Link>
        </div>
      </div>
    </div>
  );
}
