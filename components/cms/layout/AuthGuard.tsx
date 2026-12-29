"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useFetch } from "@/context/FetchContext";
import { getAdminMe } from "@/components/cms/api";
import CmsDataProvider from "../CmsDataProvider";

type CmsAccess = {
  userId: number;
  isSuperuser: boolean;
  isKaratAdmin: boolean;
};
type AccessState =
  | { status: "checking" }
  | { status: "denied"; message: string }
  | ({ status: "granted" } & CmsAccess);

const CmsAccessContext = createContext<CmsAccess | null>(null);

export function useCmsAccess() {
  const access = useContext(CmsAccessContext);
  if (!access) throw new Error("CMS access must be verified by AuthGuard");
  return access;
}

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, login } = useAuth();
  const { customFetch } = useFetch();

  const [access, setAccess] = useState<AccessState>({ status: "checking" });
  const userId = user?.id;

  const redirectToAuth = useCallback(() => {
    // 避免普通账户登录后直接跳回 /cms 导致鉴权失败循环。
    const params = new URLSearchParams();
    params.set("callbackUrl", "/");
    router.replace(`/auth?${params.toString()}`);
  }, [router]);

  useEffect(() => {
    if (isLoading) return;

    if (!userId) {
      redirectToAuth();
      return;
    }

    let sequence = 0;

    const verifyAdmin = async () => {
      const check = ++sequence;
      try {
        const currentUser = await getAdminMe(customFetch);
        if (check !== sequence) return;

        // Local storage restores the header only. Access always comes from /user/me.
        if (!currentUser?.id) throw new Error("获取用户信息失败");
        login(currentUser);
        if (currentUser.is_superuser !== true && currentUser.is_karat_admin !== true) {
          setAccess({ status: "checking" });
          router.replace("/");
          return;
        }

        setAccess({
          status: "granted",
          userId: currentUser.id,
          isSuperuser: currentUser.is_superuser === true,
          isKaratAdmin: currentUser.is_karat_admin === true,
        });
      } catch (error: unknown) {
        if (check !== sequence) return;

        const message =
          error instanceof Error ? error.message : "无法校验管理员身份";
        setAccess({ status: "denied", message });
        if (
          message.includes("401") ||
          message.includes("Unauthorized") ||
          message.includes("获取用户信息失败")
        ) {
          redirectToAuth();
        }
      }
    };

    const onVisible = () => {
      if (!document.hidden) void verifyAdmin();
    };
    const onAccountChange = (event: StorageEvent) => {
      if (event.key !== "user_info" && event.key !== null) return;
      setAccess({ status: "checking" });
      void verifyAdmin();
    };
    void verifyAdmin();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("storage", onAccountChange);

    return () => {
      sequence += 1;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onAccountChange);
    };
  }, [customFetch, isLoading, login, router, userId, redirectToAuth]);

  // App Router preserves this layout across navigations. Guard each destination
  // before mounting its children or starting any of its data requests.
  const redirectToKarat =
    access.status === "granted" &&
    access.userId === userId &&
    !access.isSuperuser &&
    pathname !== "/cms/karat";
  useEffect(() => {
    if (redirectToKarat) router.replace("/cms/karat");
  }, [redirectToKarat, router]);

  if (
    isLoading ||
    redirectToKarat ||
    access.status === "checking" ||
    (access.status === "granted" && access.userId !== userId)
  ) {
    return (
      <div
        className="flex min-h-dvh items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950"
        role="status"
      >
        正在验证管理权限…
      </div>
    );
  }

  if (access.status === "denied") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400 mb-6">
            <AlertTriangle className="h-8 w-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mb-3">
            无权访问
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mb-8">
            {access.message}
          </p>
          <div className="flex justify-center gap-4">
            <button
              onClick={() => router.replace("/")}
              className="px-6 py-2.5 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 font-medium transition"
            >
              返回首页
            </button>
            <button
              onClick={redirectToAuth}
              className="px-6 py-2.5 rounded-xl bg-sky-500 text-white hover:bg-sky-600 dark:bg-sky-600 dark:hover:bg-sky-500 font-medium shadow-sm transition"
            >
              重新登录
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <CmsAccessContext.Provider value={access}>
      <CmsDataProvider key={`${access.userId}:${access.isSuperuser}`}>
        {children}
      </CmsDataProvider>
    </CmsAccessContext.Provider>
  );
}
