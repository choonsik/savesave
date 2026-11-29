"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("로그인 세션을 확인하는 중입니다...");

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      router.replace("/login");
      return;
    }

    const supabase = getSupabaseClient();
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");

    const finish = async () => {
      try {
        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setMessage("인증 처리에 실패했습니다. 로그인 화면으로 이동합니다.");
            setTimeout(() => router.replace("/login"), 1200);
            return;
          }
        } else {
          // Handle implicit hash token flow if present
          await supabase.auth.getSession();
        }
        router.replace("/");
      } catch {
        router.replace("/login");
      }
    };

    finish();
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#F7F8FA] gap-3 text-slate-600">
      <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
      <p className="text-xs font-medium">{message}</p>
    </div>
  );
}
