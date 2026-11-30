"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Package,
  BookOpen,
  FileCheck,
  FileClock,
  Plus,
  ArrowRight,
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import StatusBadge from "@/components/admin/StatusBadge";
import { useProductsStore } from "@/lib/useProducts";
import { usePostsStore } from "@/lib/usePosts";
import { formatPrice } from "@/lib/formatPrice";
import { toast } from "@/components/ui/Toast";

export default function AdminDashboardPage() {
  const { products } = useProductsStore();
  const { posts } = usePostsStore();

  // State cho tính năng n8n "Ra bài ngay"
  const [isN8nLoading, setIsN8nLoading] = React.useState(false);
  const [countdown, setCountdown] = React.useState(45);
  const [progress, setProgress] = React.useState(0);
  const [cooldownSeconds, setCooldownSeconds] = React.useState(0);
  const [n8nResult, setN8nResult] = React.useState<{
    type: "success" | "error";
    text: string;
    postUrl?: string;
  } | null>(null);

  // Kiểm tra cooldown từ localStorage khi tải trang
  React.useEffect(() => {
    const until = Number(localStorage.getItem("dp_n8n_cooldown_until") || 0);
    const remaining = Math.ceil((until - Date.now()) / 1000);
    if (remaining > 0) {
      setCooldownSeconds(remaining);
    }
  }, []);

  // Đếm ngược cooldown 2 phút
  React.useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((prev) => {
        if (prev <= 1) {
          localStorage.removeItem("dp_n8n_cooldown_until");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  // Xử lý khi bấm nút "Ra bài ngay"
  const handleTriggerN8n = async () => {
    if (isN8nLoading || cooldownSeconds > 0) return;

    setIsN8nLoading(true);
    setCountdown(45);
    setProgress(5);
    setN8nResult(null);

    const startTime = Date.now();
    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remain = Math.max(0, 45 - elapsed);
      setCountdown(remain);
      const prog = Math.min(remain > 0 ? Math.round((elapsed / 45) * 87) + 5 : 95, 95);
      setProgress(prog);
    }, 1000);

    try {
      const res = await fetch("/api/admin/trigger-n8n", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });

      clearInterval(interval);
      setProgress(100);

      const data = await res.json();

      if (!res.ok || !data.success) {
        const errorMsg = data.error || "Không thể kích hoạt quy trình tự động n8n.";
        setN8nResult({ type: "error", text: errorMsg });
        toast.error("Lỗi ra bài tự động", errorMsg);
      } else {
        const postUrl = data.postUrl || data.data?.url || data.data?.postUrl || "";
        const title = data.postTitle || data.data?.title || "Bài viết mới";
        setN8nResult({
          type: "success",
          text: `Đã đăng bài thành công: "${title}"`,
          postUrl,
        });
        toast.success("Đã đăng bài", postUrl ? "Nhấn xem bài viết vừa tạo." : undefined);

        // Khóa nút 2 phút (120 giây)
        const until = Date.now() + 120 * 1000;
        localStorage.setItem("dp_n8n_cooldown_until", String(until));
        setCooldownSeconds(120);
      }
    } catch (err: any) {
      clearInterval(interval);
      setProgress(100);
      const errorMsg = err.message || "Lỗi kết nối tới máy chủ.";
      setN8nResult({ type: "error", text: errorMsg });
      toast.error("Lỗi ra bài tự động", errorMsg);
    } finally {
      setIsN8nLoading(false);
    }
  };

  const totalProducts = products.length;
  const publishedProducts = products.filter((p) => p.status === "published").length;
  const draftProducts = products.filter((p) => p.status === "draft").length;
  const totalPosts = posts.length;

  const stats = [
    {
      label: "Tổng tác phẩm",
      value: totalProducts,
      icon: Package,
      color: "bg-blue-50 text-blue-700 border-blue-200",
    },
    {
      label: "Đang phát hành",
      value: publishedProducts,
      icon: FileCheck,
      color: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    {
      label: "Bản nháp",
      value: draftProducts,
      icon: FileClock,
      color: "bg-amber-50 text-amber-700 border-amber-200",
    },
    {
      label: "Blog cẩm nang",
      value: totalPosts,
      icon: BookOpen,
      color: "bg-purple-50 text-purple-700 border-purple-200",
    },
  ];

  const recentProducts = products.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Top Welcome & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl md:text-3xl font-bold text-primary">
            Tổng Quan Quản Trị
          </h1>
          <p className="text-xs md:text-sm text-text-muted mt-1">
            Hệ thống quản lý nội dung đồ gỗ mỹ nghệ và phong thủy Đông Phong.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* Nút "Ra bài ngay" tự động qua n8n */}
          <button
            type="button"
            onClick={handleTriggerN8n}
            disabled={isN8nLoading || cooldownSeconds > 0}
            className="inline-flex items-center gap-1.5 bg-[#C5A059] hover:bg-[#b08e48] disabled:bg-[#C5A059]/50 disabled:cursor-not-allowed text-[#1F1610] px-3.5 py-2 rounded-btn text-xs font-bold shadow-sm transition-all border border-[#B38F46]"
            title={
              cooldownSeconds > 0
                ? `Vui lòng đợi ${cooldownSeconds}s để tiếp tục ra bài`
                : "Kích hoạt n8n tự động viết bài blog mới"
            }
          >
            {isN8nLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-[#1F1610]" />
            ) : (
              <Sparkles className="w-4 h-4 text-[#1F1610]" />
            )}
            <span>
              {isN8nLoading
                ? "Đang ra bài..."
                : cooldownSeconds > 0
                ? `Đã đăng (${Math.floor(cooldownSeconds / 60)}:${(cooldownSeconds % 60).toString().padStart(2, "0")})`
                : "Ra bài ngay"}
            </span>
          </button>

          <Link
            href="/admin/san-pham/them"
            className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white px-3.5 py-2 rounded-btn text-xs font-bold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm sản phẩm</span>
          </Link>

          <Link
            href="/admin/bai-viet/them"
            className="inline-flex items-center gap-1.5 bg-surface border border-border hover:border-primary text-text px-3.5 py-2 rounded-btn text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm bài viết</span>
          </Link>
        </div>
      </div>

      {/* Thanh tiến trình & Thông báo kết quả n8n */}
      {isN8nLoading && (
        <div className="bg-[#FAF6F0] border border-[#C5A059]/40 rounded-card p-4 space-y-2.5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs text-[#3D2314]">
            <span className="flex items-center gap-2 font-medium">
              <Loader2 className="w-4 h-4 animate-spin text-[#C5A059]" />
              <span>n8n đang tự động nghiên cứu sản phẩm và soạn thảo bài viết...</span>
            </span>
            <span className="font-bold text-[#8B5A2B]">
              {countdown > 0 ? `Ước tính còn khoảng ${countdown} giây` : "Sắp xong, vui lòng chờ thêm"}
            </span>
          </div>
          <div className="w-full bg-[#EADCC8] h-2.5 rounded-full overflow-hidden">
            <div
              className="bg-[#C5A059] h-full transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {n8nResult && n8nResult.type === "success" && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-card p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>{n8nResult.text}</span>
          </div>
          {n8nResult.postUrl && (
            <a
              href={n8nResult.postUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-bold text-emerald-700 hover:text-emerald-900 underline"
            >
              <span>Xem bài viết vừa tạo</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
        </div>
      )}

      {n8nResult && n8nResult.type === "error" && (
        <div className="bg-red-50 border border-red-200 text-red-900 rounded-card p-3.5 text-xs flex items-center gap-2 shadow-xs">
          <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
          <span className="font-medium">Lỗi khi ra bài: {n8nResult.text}</span>
        </div>
      )}

      {/* 4 Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((st, i) => {
          const Icon = st.icon;
          return (
            <div
              key={i}
              className="p-5 rounded-card bg-surface border border-border shadow-xs flex items-center justify-between"
            >
              <div>
                <span className="text-xs text-text-muted font-medium block mb-1">
                  {st.label}
                </span>
                <span className="font-serif text-2xl md:text-3xl font-bold text-text">
                  {st.value}
                </span>
              </div>
              <div className={`w-10 h-10 rounded-full flex items-center justify-center border ${st.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Products Table */}
      <div className="bg-surface rounded-card border border-border shadow-xs p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-border">
          <h2 className="font-serif text-base font-bold text-text">
            Sản Phẩm Gần Đây
          </h2>
          <Link
            href="/admin/san-pham"
            className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
          >
            <span>Xem tất cả ({totalProducts})</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs font-semibold text-text-muted uppercase border-b border-border">
                <th className="py-3 px-2">Ảnh</th>
                <th className="py-3 px-3">Tác phẩm</th>
                <th className="py-3 px-3">Loại gỗ</th>
                <th className="py-3 px-3">Đơn giá</th>
                <th className="py-3 px-3">Trạng thái</th>
                <th className="py-3 px-2 text-right">Hành động</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {recentProducts.map((p) => {
                const firstPrice = p.sizes[0]?.price;
                return (
                  <tr key={p.id} className="hover:bg-bg/50">
                    <td className="py-2.5 px-2">
                      <div className="relative w-10 h-10 rounded overflow-hidden bg-bg border border-border">
                        <Image
                          src={p.images[0] || "/images/placeholder.jpg"}
                          alt={p.name}
                          fill
                          className="object-cover"
                        />
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono text-[10px] text-secondary font-bold block">
                        {p.code}
                      </span>
                      <span className="font-medium text-text text-xs line-clamp-1">
                        {p.name}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-xs text-text-muted">
                      {p.woodType}
                    </td>
                    <td className="py-2.5 px-3 text-xs font-semibold text-primary">
                      {formatPrice(firstPrice)}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      <Link
                        href={`/admin/san-pham/${p.id}`}
                        className="text-xs text-primary hover:underline font-semibold"
                      >
                        Sửa
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
