"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Lock,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
} from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("expired") || lower.includes("invalid")) {
    return "재설정 링크가 만료되었거나 이미 사용되었습니다. 로그인 화면에서 다시 요청해 주세요.";
  }
  if (lower.includes("same password") || lower.includes("different from the old")) {
    return "이전과 다른 새 비밀번호를 입력해 주세요.";
  }
  if (lower.includes("auth session missing")) {
    return "인증 세션이 유효하지 않습니다. 이메일의 최신 재설정 링크를 다시 클릭해 주세요.";
  }
  return message;
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      router.replace("/login");
      return;
    }

    const supabase = getSupabaseClient();
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (
        session &&
        (event === "PASSWORD_RECOVERY" ||
          event === "SIGNED_IN" ||
          event === "INITIAL_SESSION")
      ) {
        setHasSession(true);
        setLinkError(null);
      }
    });

    const init = async () => {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashStr = window.location.hash.replace(/^#/, "");
        const hashParams = new URLSearchParams(hashStr);

        // 1. Check for explicit error returned by Supabase in query or hash
        const errDesc =
          searchParams.get("error_description") ||
          hashParams.get("error_description") ||
          searchParams.get("error") ||
          hashParams.get("error");
        if (errDesc) {
          if (mounted) {
            setLinkError(translateAuthError(errDesc.replace(/\+/g, " ")));
            setReady(true);
          }
          return;
        }

        // 2. Check if Supabase client already established a session from URL
        const { data: initialData } = await supabase.auth.getSession();
        if (initialData.session) {
          if (mounted) {
            setHasSession(true);
            setReady(true);
          }
          return;
        }

        // 3. Handle implicit hash tokens (#access_token=...&refresh_token=...)
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");
        if (accessToken && refreshToken) {
          const { data, error: setErr } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (setErr) {
            if (mounted) setLinkError(translateAuthError(setErr.message));
          } else if (data.session && mounted) {
            setHasSession(true);
          }
          return;
        }

        // 4. Handle token_hash recovery link (?token_hash=...&type=recovery)
        const tokenHash = searchParams.get("token_hash");
        const type = searchParams.get("type");
        if (tokenHash && type === "recovery") {
          const { data, error: verifyErr } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: "recovery",
          });
          if (verifyErr) {
            if (mounted) setLinkError(translateAuthError(verifyErr.message));
          } else if (data.session && mounted) {
            setHasSession(true);
          }
          return;
        }

        // 5. Handle PKCE code (?code=...) only if session wasn't already created
        const code = searchParams.get("code");
        if (code) {
          const { data, error: exchErr } =
            await supabase.auth.exchangeCodeForSession(code);
          if (exchErr) {
            // Re-check session in case detectSessionInUrl exchanged it concurrently
            const { data: retryData } = await supabase.auth.getSession();
            if (retryData.session && mounted) {
              setHasSession(true);
            } else if (mounted) {
              setLinkError(translateAuthError(exchErr.message));
            }
          } else if (data.session && mounted) {
            setHasSession(true);
          }
          return;
        }

        // 6. Final check after brief tick for async URL detection
        await new Promise((r) => setTimeout(r, 300));
        const { data: finalData } = await supabase.auth.getSession();
        if (finalData.session && mounted) {
          setHasSession(true);
        } else if (mounted) {
          setLinkError(
            "유효한 비밀번호 재설정 링크가 아닙니다. 로그인 화면에서 재설정 메일을 다시 요청해 주세요."
          );
        }
      } catch (err) {
        if (mounted) {
          setLinkError(
            err instanceof Error
              ? translateAuthError(err.message)
              : "인증 링크 확인 중 오류가 발생했습니다."
          );
        }
      } finally {
        if (mounted) setReady(true);
      }
    };

    init();

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (newPassword.length < 6) {
      setError("새 비밀번호는 6자 이상 입력해 주세요.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const supabase = getSupabaseClient();
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateError) {
        setError(translateAuthError(updateError.message));
        return;
      }
      setDone(true);
      setTimeout(() => router.replace("/"), 1500);
    } catch (err) {
      setError(
        err instanceof Error
          ? translateAuthError(err.message)
          : "비밀번호를 재설정하지 못했습니다."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F7F8FA] px-4 py-10">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#111827] text-white shadow-sm">
            <Bookmark className="h-5 w-5 fill-current" />
          </span>
          <h1 className="text-xl font-bold tracking-tight text-[#111827]">
            비밀번호 재설정
          </h1>
          <p className="text-xs text-slate-500">
            SaveSave 계정의 새 비밀번호를 입력해 주세요.
          </p>
        </div>

        <div className="rounded-2xl border border-[#E4E7EC] bg-white p-6 shadow-[0_1px_3px_rgba(16,24,40,0.05)] space-y-4">
          {!ready ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
              인증 링크를 확인하는 중입니다...
            </div>
          ) : done ? (
            <div className="flex flex-col items-center text-center gap-2 py-4">
              <CheckCircle2 className="h-8 w-8 text-emerald-600" />
              <p className="text-sm font-semibold text-[#111827]">
                비밀번호가 변경되었습니다.
              </p>
              <p className="text-xs text-slate-500">
                잠시 후 보관함으로 이동합니다...
              </p>
            </div>
          ) : !hasSession ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-xs leading-relaxed text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  {linkError ||
                    "유효한 비밀번호 재설정 세션이 없습니다. 로그인 화면에서 다시 요청해 주세요."}
                </span>
              </div>
              <button
                type="button"
                onClick={() => router.replace("/login")}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#111827] py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                로그인 화면으로 돌아가기
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3.5">
              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  새 비밀번호
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="6자 이상 입력"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#111827] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  새 비밀번호 확인
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="한 번 더 입력"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-[#111827] placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                비밀번호 저장
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
