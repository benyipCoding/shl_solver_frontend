"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";

import { useFetch } from "@/context/FetchContext";
import { KaratSessionDetail } from "@/interfaces/karat";
import KaratStudioWorkspace from "@/components/karat/KaratStudioWorkspace";

export default function KaratSessionPage() {
  const params = useParams<{ uid: string }>();
  const router = useRouter();
  const { customFetch } = useFetch();

  const [session, setSession] = useState<KaratSessionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = params?.uid;
    if (!uid) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await customFetch(`/api/karat/sessions/${uid}`, {}, true);
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || "无法加载 Karat 模拟考场");
          setLoading(false);
          return;
        }
        if (data.phase === "COMPLETED" || data.phase === "EVALUATING") {
          router.replace(`/karat/report/${uid}`);
          return;
        }
        setSession(data);
      } catch {
        if (!cancelled) setError("网络错误，请稍后重试");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [customFetch, params?.uid, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-400" />
        <span>正在进入 Karat Studio 考场...</span>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-200 flex flex-col items-center justify-center p-6 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-rose-400" />
        <p className="text-base font-medium">{error || "未找到该模拟场次"}</p>
        <Link
          href="/karat"
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
        >
          返回 Karat 备考大厅
        </Link>
      </div>
    );
  }

  return <KaratStudioWorkspace initialSession={session} />;
}
