"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  Sparkles,
  Star,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
} from "lucide-react";
import StatusBadge from "@/components/admin/StatusBadge";
import { usePostsStore } from "@/lib/usePosts";
import { formatDate } from "@/lib/utils";
import { toast } from "@/components/ui/Toast";

export default function AdminPostsPage() {
  const { posts, deletePost, toggleFeatured, loadPosts } = usePostsStore();
  const [isCurating, setIsCurating] = useState(false);
  const [curateMessage, setCurateMessage] = useState<string | null>(null);

  // State cho tính năng n8n "Ra bài ngay"
  const [isN8nLoading, setIsN8nLoading] = useState(false);
  const [countdown, setCountdown] = useState(45);
  const [progress, setProgress] = useState(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [n8nResult, setN8nResult] = useState<{
    type: "success" | "error";
    text: string;
    postUrl?: string;
  } | null>(null);

  React.useEffect(() => {
    loadPosts();
  }, [loadPosts]);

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

  // Xử lý khi bấm nút "Ra bài ngay" (kích hoạt n8n)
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

        // Làm mới danh sách bài viết ngay để hiển thị bài mới trong bảng
        await loadPosts();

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

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  const handleTriggerAiNews = async () => {
    if (isCurating) return;
    setIsCurating(true);
    setCurateMessage("Đang cào bài báo thật và biên soạn chuyên sâu...");
    try {
      const res = await fetch("/api/admin/ai-news/trigger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maxArticles: 1, autoPublish: true }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setCurateMessage(`✅ Xuất bản thành công ${data.publishedCount} bài viết mới với ảnh Cloudinary!`);
        await loadPosts();
      } else {
        setCurateMessage(`⚠️ ${data.error || data.message || "Không có tin mới phù hợp"}`);
      }
    } catch (err: any) {
      setCurateMessage(`❌ Lỗi kết nối: ${err.message}`);
    } finally {
      setIsCurating(false);
      setTimeout(() => setCurateMessage(null), 8000);
    }
  };

  const filtered = useMemo(() => {
    return posts.filter((p) => {
      if (selectedCategory && p.category !== selectedCategory) return false;
      if (search.trim()) {
        const q = search.toLowerCase().trim();
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, selectedCategory, search]);

  const handleDelete = async (id: string, title: string) => {
    if (confirm(`Bạn có chắc chắn muốn xóa bài viết "${title}"?`)) {
      const ok = await deletePost(id);
      if (ok) {
        toast.success(`Đã xóa bài viết "${title}" khỏi Supabase`);
      } else {
        toast.error("Xóa bài viết thất bại", "Vui lòng thử lại hoặc kiểm tra kết nối Supabase.");
      }
    }
  };

  const handleToggleFeatured = (id: string, title: string, currentFeatured?: boolean) => {
    toggleFeatured(id);
    toast.info(
      currentFeatured ? `Đã bỏ ghim nổi bật "${title}"` : `★ Đã ghim "${title}" lên trang chủ!`,
      "Đã đồng bộ vào data/posts.json"
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl md:text-3xl font-bold text-primary">
            Quản Lý Bài Viết Và Cẩm Nang
          </h1>
          <p className="text-xs text-text-muted mt-1">
            Tổng số: {posts.length} bài viết kiến thức gỗ quý.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Nút "Ra bài ngay" tự động qua n8n */}
          <button
            type="button"
            onClick={handleTriggerN8n}
            disabled={isN8nLoading || cooldownSeconds > 0}
            className="inline-flex items-center gap-1.5 bg-[#C5A059] hover:bg-[#b08e48] disabled:bg-[#C5A059]/50 disabled:cursor-not-allowed text-[#1F1610] px-3.5 py-2.5 rounded-btn text-xs font-bold shadow-sm transition-all border border-[#B38F46]"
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

          <button
            type="button"
            onClick={handleTriggerAiNews}
            disabled={isCurating}
            className="inline-flex items-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white px-3.5 py-2.5 rounded-btn text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
            title="Tự động cào tin bài báo mới nhất và biên soạn 800-1200 từ"
          >
            <Sparkles className={`w-4 h-4 ${isCurating ? "animate-spin" : ""}`} />
            <span>{isCurating ? "Đang cào và biên soạn..." : "Cào tin tức AI"}</span>
          </button>

          <Link
            href="/admin/bai-viet/them"
            className="inline-flex items-center gap-1.5 bg-primary hover:bg-primary-hover text-white px-4 py-2.5 rounded-btn text-xs font-bold shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Thêm bài viết mới</span>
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

      {curateMessage && (
        <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs rounded-lg animate-in fade-in">
          {curateMessage}
        </div>
      )}

      {/* Toolbar */}
      <div className="bg-surface p-4 rounded-card border border-border flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tiêu đề bài viết..."
            className="w-full bg-bg border border-border rounded-btn pl-9 pr-3 py-1.5 text-xs text-text focus:outline-none focus:border-primary"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="bg-bg border border-border rounded-btn px-3 py-1.5 text-xs text-text focus:outline-none cursor-pointer"
        >
          <option value="">Tất cả nhóm bài viết</option>
          <option value="kien-thuc-ve-go">Kiến thức về gỗ</option>
          <option value="huong-dan-lua-chon">Hướng dẫn lựa chọn</option>
          <option value="bao-quan-san-pham">Bảo quản sản phẩm</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-surface rounded-card border border-border overflow-x-auto shadow-xs">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-border bg-bg text-text-muted uppercase font-semibold">
              <th className="py-3 px-3">Thumbnail</th>
              <th className="py-3 px-3">Tiêu đề bài viết</th>
              <th className="py-3 px-3">Chủ đề</th>
              <th className="py-3 px-3">Thời gian đọc</th>
              <th className="py-3 px-3">Ngày phát hành</th>
              <th className="py-3 px-3">Trạng thái</th>
              <th className="py-3 px-3 text-center">Nổi bật</th>
              <th className="py-3 px-3 text-right">Hành động</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {filtered.map((post) => (
              <tr key={post.id} className="hover:bg-bg/50 transition-colors">
                <td className="py-2.5 px-3">
                  <div className="relative w-14 h-10 rounded overflow-hidden bg-bg border border-border flex-shrink-0">
                    <Image
                      src={post.thumbnail || "/images/placeholder.svg"}
                      alt={post.title}
                      fill
                      className="object-cover"
                    />
                  </div>
                </td>

                <td className="py-2.5 px-3 max-w-[280px]">
                  <span className="font-bold text-text line-clamp-1">
                    {post.title}
                  </span>
                  <span className="text-[11px] text-text-muted line-clamp-1 mt-0.5">
                    {post.excerpt}
                  </span>
                </td>

                <td className="py-2.5 px-3 capitalize text-text-muted">
                  {post.category.replace(/-/g, " ")}
                </td>

                <td className="py-2.5 px-3 text-text-muted">
                  {post.readingTime} phút
                </td>

                <td className="py-2.5 px-3 text-text-muted">
                  {formatDate(post.publishedAt)}
                </td>

                <td className="py-2.5 px-3">
                  <StatusBadge status={post.status} />
                </td>

                {/* Featured Toggle */}
                <td className="py-2.5 px-3 text-center">
                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(post.id, post.title, post.featured)}
                    title={post.featured ? "Bỏ ghim nổi bật" : "Ghim lên trang chủ"}
                    className={`p-1.5 rounded-full transition-colors ${
                      post.featured
                        ? "bg-amber-100 text-amber-600"
                        : "text-border hover:text-amber-500"
                    }`}
                  >
                    <Star className={`w-4 h-4 ${post.featured ? "fill-current" : ""}`} />
                  </button>
                </td>

                <td className="py-2.5 px-3 text-right">
                  <div className="inline-flex items-center gap-2">
                    <Link
                      href={`/bai-viet/${post.slug}`}
                      target="_blank"
                      title="Xem bài viết ngoài trang"
                      className="p-1 rounded text-text-muted hover:text-primary transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </Link>

                    <Link
                      href={`/admin/bai-viet/${post.id}`}
                      title="Chỉnh sửa"
                      className="p-1 rounded text-text-muted hover:text-blue-600 transition-colors"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleDelete(post.id, post.title)}
                      title="Xóa bài viết"
                      className="p-1 rounded text-text-muted hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
