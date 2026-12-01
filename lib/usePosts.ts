import { create } from "zustand";
import initialPosts from "../data/posts.json";

export interface Post {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  content: string;
  thumbnail: string;
  relatedProducts?: string[];
  tags?: string[];
  featured?: boolean;
  status: "published" | "draft";
  publishedAt: string;
  readingTime: number;
}

interface PostsState {
  posts: Post[];
  isLoaded: boolean;
  loadPosts: () => Promise<void>;
  getPostBySlug: (slug: string) => Post | undefined;
  getPostById: (id: string) => Post | undefined;
  savePost: (post: Post) => Promise<boolean>;
  addPost: (post: Post) => Promise<boolean>;
  updatePost: (id: string, post: Partial<Post>) => Promise<boolean>;
  deletePost: (id: string) => Promise<boolean>;
  toggleFeatured: (id: string) => Promise<boolean>;
  resetToDefault: () => Promise<void>;
}

const STORAGE_KEY = "dongphong_posts_v2";

async function syncPostsToBackend(posts: Post[]): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch("/api/admin/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ posts }),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      console.error("[usePosts] API đồng bộ trả về lỗi:", res.status, errJson);
      return false;
    }
    const json = await res.json().catch(() => ({}));
    return Boolean(json.success);
  } catch (err) {
    console.error("[usePosts] Không thể kết nối API đồng bộ bài viết:", err);
    return false;
  }
}

async function syncSinglePostToBackend(post: Post): Promise<boolean> {
  if (typeof window === "undefined") return false;
  try {
    const res = await fetch("/api/admin/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ post }),
    });
    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      console.error("[usePosts] API lưu bài viết trả về lỗi:", res.status, errJson);
      return false;
    }
    const json = await res.json().catch(() => ({}));
    return Boolean(json.success);
  } catch (err) {
    console.error("[usePosts] Không thể kết nối API lưu bài viết:", err);
    return false;
  }
}

function normalizeTitle(t: string): string {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();
}

function isTitleDuplicate(t1: string, t2: string): boolean {
  if (!t1 || !t2) return false;
  const n1 = normalizeTitle(t1);
  const n2 = normalizeTitle(t2);
  if (n1 === n2) return true;
  if (n1.includes(n2) || n2.includes(n1)) return true;

  const stopWords = new Set(["nghe", "nhan", "dong", "phong", "my", "nghe", "bai", "viet", "cha", "con", "truoc", "so", "phan", "ve", "su", "va", "cua", "cac"]);
  const w1 = new Set(n1.split(/\s+/).filter((w) => w.length > 2 && !stopWords.has(w)));
  const w2 = new Set(n2.split(/\s+/).filter((w) => w.length > 2 && !stopWords.has(w)));
  if (w1.size === 0 || w2.size === 0) return false;
  let matches = 0;
  w1.forEach((w) => {
    if (w2.has(w)) matches++;
  });
  const ratio = matches / Math.min(w1.size, w2.size);
  return ratio >= 0.55;
}

function deduplicatePostsList(list: Post[]): Post[] {
  const seenIds = new Set<string>();
  const seenSlugs = new Set<string>();
  const seenThumbnails = new Set<string>();
  const result: Post[] = [];

  for (const p of list) {
    if (seenIds.has(p.id)) continue;
    const normSlug = (p.slug || "").toLowerCase();
    if (normSlug && seenSlugs.has(normSlug)) continue;

    if (p.thumbnail && !p.thumbnail.includes("placeholder") && !p.thumbnail.includes("googleusercontent") && seenThumbnails.has(p.thumbnail)) {
      continue;
    }

    let isDup = false;
    for (const existing of result) {
      if (isTitleDuplicate(p.title, existing.title)) {
        isDup = true;
        break;
      }
    }
    if (isDup) continue;

    seenIds.add(p.id);
    if (normSlug) seenSlugs.add(normSlug);
    if (p.thumbnail && !p.thumbnail.includes("placeholder") && !p.thumbnail.includes("googleusercontent")) {
      seenThumbnails.add(p.thumbnail);
    }
    result.push(p);
  }

  return result;
}

export const usePostsStore = create<PostsState>((set, get) => ({
  posts: [],
  isLoaded: false,

  loadPosts: async () => {
    if (typeof window === "undefined") return;

    // 1. Luôn lấy dữ liệu thật từ Server (Supabase là nguồn dữ liệu duy nhất)
    try {
      const res = await fetch("/api/admin/posts", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data)) {
          const serverPosts: Post[] = json.data;
          localStorage.setItem(STORAGE_KEY, JSON.stringify(serverPosts));
          set({ posts: serverPosts, isLoaded: true });
          return;
        }
      }
    } catch (e) {
      console.warn("[usePosts] Không kết nối được API máy chủ, dùng dữ liệu dự phòng:", e);
    }

    // 2. Chỉ fallback sang localStorage / initialPosts khi KẾT NỐI server thất bại
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          set({ posts: parsed, isLoaded: true });
          return;
        }
      }
    } catch {}

    set({ posts: initialPosts as Post[], isLoaded: true });
  },

  getPostBySlug: (slug: string) => {
    return get().posts.find((p) => p.slug === slug);
  },

  getPostById: (id: string) => {
    return get().posts.find((p) => p.id === id);
  },

  savePost: async (post: Post) => {
    const isSynced = await syncSinglePostToBackend(post);
    if (!isSynced) return false;

    const list = [...get().posts];
    const index = list.findIndex((p) => p.id === post.id);

    if (index >= 0) {
      list[index] = post;
    } else {
      list.unshift(post);
    }

    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      localStorage.setItem(STORAGE_KEY + "_timestamp", Date.now().toString());
    }
    set({ posts: list });
    return true;
  },

  addPost: async (post: Post) => {
    return await get().savePost(post);
  },

  updatePost: async (id: string, updates: Partial<Post>) => {
    const existing = get().getPostById(id);
    if (existing) {
      return await get().savePost({ ...existing, ...updates });
    }
    return false;
  },

  deletePost: async (id: string) => {
    try {
      const res = await fetch(`/api/admin/posts?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        return false;
      }
      const json = await res.json().catch(() => ({}));
      if (!json.success) {
        return false;
      }
    } catch (e) {
      console.error("[usePosts] Lỗi khi xóa bài viết:", e);
      return false;
    }

    const list = get().posts.filter((p) => p.id !== id);
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      localStorage.setItem(STORAGE_KEY + "_timestamp", Date.now().toString());
    }
    set({ posts: list });
    return true;
  },

  toggleFeatured: async (id: string) => {
    const existing = get().getPostById(id);
    if (!existing) return false;
    return await get().savePost({ ...existing, featured: !existing.featured });
  },

  resetToDefault: async () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initialPosts));
    }
    set({ posts: initialPosts as Post[] });
    await syncPostsToBackend(initialPosts as Post[]);
  },
}));

