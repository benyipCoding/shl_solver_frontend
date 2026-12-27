"use client";
import React, { useCallback, useState, useRef, useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import {
  Image as ImageIcon,
  LogIn,
  LogOut,
  Coins,
  List,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useFetch } from "@/context/FetchContext";
import CreditLogModal from "./CreditLogModal";

const UserHeaderActions = ({
  simpleMode = true,
  creditLogClassName,
}: {
  simpleMode?: boolean;
  creditLogClassName?: string;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const { user, isLoading, logout, login } = useAuth();
  const userId = user?.id;
  const inCms = pathname === "/cms" || pathname.startsWith("/cms/");
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [balance, setBalance] = useState<{
    free_credits: number;
    paid_credits: number;
    total: number;
  } | null>(null);

  const [isCreditLogModalOpen, setIsCreditLogModalOpen] = useState(false);

  const profileRef = useRef<HTMLDivElement>(null);
  const { customFetch } = useFetch();

  const fetchBalance = useCallback(async () => {
    if (!user) return;
    try {
      const res = await customFetch("/api/user/balance");
      if (res.ok) {
        const data = await res.json();
        setBalance(data.data);
      }
    } catch (error) {
      console.error("Error fetching balance:", error);
    }
  }, [customFetch, user]);

  useEffect(() => {
    if (isProfileOpen && user) {
      void fetchBalance();
    }
  }, [fetchBalance, isProfileOpen, user]);

  useEffect(() => {
    // Roles can change without a new login. Inside the CMS, AuthGuard already
    // refreshes this same profile before it renders the header.
    if (isLoading || inCms) return;
    const controller = new AbortController();
    const { signal } = controller;
    const refreshProfile = async () => {
      try {
        const res = await customFetch("/api/user/me", { cache: "no-store", signal });
        if (res.status === 401) return;
        if (!res.ok) throw new Error(`获取用户信息失败: ${res.statusText}`);
        const { data } = await res.json();
        if (!signal.aborted && data?.id != null) login(data);
      } catch (error) {
        if (!signal.aborted) console.error("Error fetching user info:", error);
      }
    };
    void refreshProfile();
    return () => controller.abort();
  }, [customFetch, inCms, isLoading, login, userId]);

  // Close profile dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        profileRef.current &&
        !profileRef.current.contains(event.target as Node)
      ) {
        setIsProfileOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  // Generate a consistent color from string
  const getAvatarColor = (str: string) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
      "bg-red-500",
      "bg-orange-500",
      "bg-amber-500",
      "bg-green-500",
      "bg-emerald-500",
      "bg-teal-500",
      "bg-cyan-500",
      "bg-sky-500",
      "bg-blue-500",
      "bg-indigo-500",
      "bg-violet-500",
      "bg-purple-500",
      "bg-fuchsia-500",
      "bg-pink-500",
      "bg-rose-500",
    ];
    return colors[Math.abs(hash) % colors.length];
  };

  return (
    <div className="flex items-center w-auto justify-end space-x-2">
      {!simpleMode && (
        <div className="hidden md:flex items-center space-x-2 text-sm text-slate-600 border-l border-slate-200 pl-3">
          <span className="flex items-center text-xs text-slate-500">
            <ImageIcon className="w-3 h-3 mr-1" /> 多图支持
          </span>
        </div>
      )}

      {!user && (
        <button
          onClick={() => {
            const params = new URLSearchParams();
            if (pathname) {
              params.set("callbackUrl", pathname);
            }
            router.push(`/auth?${params.toString()}`);
          }}
          className="flex items-center justify-center px-4 py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs md:text-sm font-medium rounded-lg transition-colors ml-2 w-full md:w-auto"
        >
          <LogIn className="w-3.5 h-3.5 mr-1.5" /> 登 录
        </button>
      )}
      {user && (
        <div
          className="relative ml-4 w-full md:w-auto flex justify-end"
          ref={profileRef}
        >
          <button
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className={`w-8 h-8 md:w-9 md:h-9 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-sm ring-2 ring-white hover:shadow-md transition-all ${getAvatarColor(
              user.username || user.email || "User"
            )}`}
            title={user.username || user.email}
          >
            {(user.username || user.email || "U").charAt(0).toUpperCase()}
          </button>

          {/* Dropdown Menu */}
          {isProfileOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 w-48 origin-top-right animate-fadeIn rounded-xl border border-slate-100 bg-white py-1 shadow-lg">
              <div className="px-4 py-3 border-b border-slate-50">
                <p className="text-sm font-medium text-slate-900 truncate">
                  {user.username || "用户"}
                </p>
                <p className="text-xs text-slate-500 truncate">{user.email}</p>
              </div>

              <div className="px-3 py-2 border-b border-slate-50">
                <div className="w-full flex items-center text-sm text-slate-700 rounded-md p-2">
                  <Coins className="w-4 h-4 mr-2 text-yellow-500" />
                  <span className="flex-1 text-left">算力余额</span>
                  <span className="font-semibold text-slate-900">
                    {balance ? balance.total : "-"}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setIsProfileOpen(false);
                    setIsCreditLogModalOpen(true);
                  }}
                  className="w-full flex items-center text-sm text-slate-700 hover:bg-slate-50 transition-colors rounded-md p-2 mt-1"
                >
                  <List className="w-4 h-4 mr-2 text-slate-400" />
                  <span className="flex-1 text-left">算力明细</span>
                </button>
              </div>

              <div className="py-1">
                {(user.is_superuser || user.is_karat_admin) && (
                  <button
                    onClick={() => {
                      setIsProfileOpen(false);
                      router.push(user.is_superuser ? "/cms" : "/cms/karat");
                    }}
                    className="w-full text-left px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 flex items-center transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 mr-2 text-sky-500" />
                    {user.is_superuser ? "后台数据管理" : "Karat 洞察"}
                  </button>
                )}
                <button
                  onClick={() => {
                    logout();
                    setIsProfileOpen(false);
                  }}
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center transition-colors"
                >
                  <LogOut className="w-4 h-4 mr-2" />
                  退出登录
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Credit Logs Modal */}
      <CreditLogModal
        className={creditLogClassName}
        isOpen={isCreditLogModalOpen}
        onClose={() => setIsCreditLogModalOpen(false)}
      />
    </div>
  );
};

export default UserHeaderActions;
