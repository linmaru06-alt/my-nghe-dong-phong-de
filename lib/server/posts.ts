import fs from "fs/promises";
import path from "path";
import { revalidatePath } from "next/cache";
import { v2 as cloudinary } from "cloudinary";

const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const API_KEY = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

const isCloudinaryConfigured = Boolean(CLOUD_NAME && API_KEY && API_SECRET);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: API_KEY,
    api_secret: API_SECRET,
    secure: true,
  });
}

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

const POSTS_FILE = path.join(process.cwd(), "data", "posts.json");

interface PostsCache {
  data: Post[];
  timestamp: number;
}
let memoryPostsCache: PostsCache | null = null;
const CACHE_TTL_MS = 5000; // 5s TTL
const TMP_POSTS_FILE = path.join(require("os").tmpdir(), "dongphong_posts.json");

export function clearPostsCache(): void {
  memoryPostsCache = null;
}

/**
 * Đọc danh sách tất cả bài viết trực tiếp từ Cloudinary / data/posts.json / bộ nhớ /tmp trên Vercel
 */
import { supabase, supabaseAdmin } from "@/lib/supabase";

const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    !process.env.NEXT_PUBLIC_SUPABASE_URL.includes("placeholder")
);

export async function getAllPosts(): Promise<Post[]> {
  const now = Date.now();
  if (memoryPostsCache && now - memoryPostsCache.timestamp < CACHE_TTL_MS) {
    return memoryPostsCache.data;
  }

  // 1. Supabase là nguồn dữ liệu chính duy nhất.
  // Chỉ fallback sang data/posts.json khi KẾT NỐI/TRUY VẤN Supabase gặp lỗi (không fallback khi bảng trống 0 dòng).
  if (isSupabaseConfigured) {
    try {
      const { data, error } = await supabase
        .from("posts")
        .select("*")
        .order("created_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const mapped: Post[] = data.map((item: any) => ({
          id: item.id,
          slug: item.slug,
          title: item.title,
          category: item.category,
          excerpt: item.excerpt || "",
          content: item.content || "",
          thumbnail: item.thumbnail || "",
          relatedProducts: item.related_products || item.relatedProducts || [],
          tags: item.tags || [],
          featured: item.featured ?? false,
          status: item.status || "published",
          publishedAt: item.published_at || item.publishedAt || item.created_at || new Date().toISOString().split("T")[0],
          readingTime: item.read_time || item.readingTime || 5,
        }));
        memoryPostsCache = { data: mapped, timestamp: Date.now() };
        return mapped;
      }

      if (error) {
        console.warn("[Posts Server Layer] Lỗi truy vấn Supabase, dùng data/posts.json dự phòng:", error.message);
      }
    } catch (err: any) {
      console.warn("[Posts Server Layer] Lỗi kết nối Supabase, dùng data/posts.json dự phòng:", err.message);
    }
  }

  // 2. Fallback dự phòng khi không cấu hình hoặc mất kết nối Supabase: đọc từ data/posts.json
  try {
    const fileContent = await fs.readFile(POSTS_FILE, "utf-8");
    const posts: Post[] = JSON.parse(fileContent);
    if (Array.isArray(posts)) {
      memoryPostsCache = { data: posts, timestamp: Date.now() };
      return posts;
    }
  } catch (error) {
    console.warn("[Posts Server Layer] Không thể đọc trực tiếp data/posts.json:", error);
  }

  // 3. Fallback tĩnh từ module bundle
  try {
    const fallback = require("@/data/posts.json");
    return Array.isArray(fallback) ? fallback : [];
  } catch {
    return [];
  }
}

/**
 * Lấy danh sách bài viết đã xuất bản (status = 'published')
 */
export async function getPublishedPosts(): Promise<Post[]> {
  const posts = await getAllPosts();
  return posts.filter((p) => p.status === "published");
}

/**
 * Lấy các bài viết mới nhất (cho Trang chủ hoặc Sidebar)
 */
export async function getLatestPosts(limit = 2): Promise<Post[]> {
  const published = await getPublishedPosts();
  const sorted = [...published].sort((a, b) => {
    const dateA = new Date(a.publishedAt || 0).getTime();
    const dateB = new Date(b.publishedAt || 0).getTime();
    return dateB - dateA;
  });
  return sorted.slice(0, limit);
}

/**
 * Tìm bài viết theo slug hoặc id
 */
export async function getPostBySlug(rawSlug: string): Promise<Post | undefined> {
  if (!rawSlug) return undefined;
  const decoded = decodeURIComponent(rawSlug).trim().toLowerCase();
  const posts = await getAllPosts();
  return (
    posts.find((p) => p.slug.toLowerCase() === decoded) ||
    posts.find((p) => p.id.toLowerCase() === decoded)
  );
}

/**
 * Chuẩn hóa đối tượng Post sang đúng các cột thật sự tồn tại trong bảng `posts` trên Supabase:
 * id, title, slug, excerpt, content, thumbnail, category, read_time, status, published_at, related_products.
 * (Không gửi `featured` hay `tags` vì bảng `posts` trên Supabase không có 2 cột này.)
 */
function mapPostToSupabaseRow(b: Post) {
  return {
    id: b.id,
    title: b.title,
    slug: b.slug,
    excerpt: b.excerpt || null,
    content: b.content || "",
    thumbnail: b.thumbnail || null,
    category: b.category,
    read_time: b.readingTime || 5,
    status: b.status || "published",
    published_at: b.publishedAt || new Date().toISOString().split("T")[0],
    related_products: Array.isArray(b.relatedProducts) ? b.relatedProducts : [],
  };
}

/**
 * Ghi/cập nhật danh sách bài viết lên Supabase Database theo đúng schema thực tế của bảng `posts`.
 */
async function upsertPostsToSupabase(posts: Post[]): Promise<void> {
  if (!isSupabaseConfigured || posts.length === 0) return;

  const fullPayload = posts.map(mapPostToSupabaseRow);
  const { error: supaErr } = await supabaseAdmin
    .from("posts")
    .upsert(fullPayload, { onConflict: "id" });

  if (supaErr) {
    // Nếu CSDL cũ thiếu cột published_at hoặc related_products
    if (
      supaErr.code === "PGRST204" ||
      (supaErr.message &&
        (supaErr.message.includes("published_at") ||
          supaErr.message.includes("related_products") ||
          supaErr.message.includes("column")))
    ) {
      console.warn(
        "[Posts Server Layer] Supabase thiếu cột mở rộng, kích hoạt Fallback lưu cấu trúc chuẩn:",
        supaErr.message
      );
      const fallbackPayload = posts.map((b) => ({
        id: b.id,
        title: b.title,
        slug: b.slug,
        excerpt: b.excerpt || null,
        content: b.content || "",
        thumbnail: b.thumbnail || null,
        category: b.category,
        read_time: b.readingTime || 5,
        status: b.status || "published",
      }));
      const { error: fallbackErr } = await supabaseAdmin
        .from("posts")
        .upsert(fallbackPayload, { onConflict: "id" });
      if (fallbackErr) {
        console.error("[Posts Server Layer] Lỗi Supabase Fallback:", fallbackErr);
        throw new Error(`Lỗi đồng bộ Supabase: ${fallbackErr.message}`);
      }
      console.log("[Posts Server Layer] ✅ Đã lưu thành công vào Supabase qua cơ chế Fallback an toàn");
    } else {
      console.error("[Posts Server Layer] Lỗi Supabase:", supaErr);
      throw new Error(`Lỗi đồng bộ Supabase: ${supaErr.message}`);
    }
  } else {
    console.log("[Posts Server Layer] ✅ Đã đồng bộ lên Supabase Database thành công (Full Payload)");
  }
}

function revalidateBlogPaths(slug?: string) {
  try {
    revalidatePath("/");
    revalidatePath("/bai-viet");
    revalidatePath("/bai-viet/[slug]", "page");
    if (slug) {
      revalidatePath(`/bai-viet/${slug}`);
    }
    revalidatePath("/admin/bai-viet");
    revalidatePath("/admin");
  } catch (err) {
    console.warn("[Posts Server Layer] Không thể revalidate path:", err);
  }
}

/**
 * INSERT đúng 1 bài viết mới vào Supabase (không đọc/ghi lại các bài khác, không ghi vào data/posts.json).
 */
export async function insertSinglePostToSupabase(post: Post): Promise<void> {
  memoryPostsCache = null;

  if (!isSupabaseConfigured) {
    throw new Error("Chưa cấu hình Supabase (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).");
  }

  const row = mapPostToSupabaseRow(post);
  const { error: supaErr } = await supabaseAdmin.from("posts").insert([row]);

  if (supaErr) {
    if (
      supaErr.code === "PGRST204" ||
      (supaErr.message &&
        (supaErr.message.includes("published_at") ||
          supaErr.message.includes("related_products") ||
          supaErr.message.includes("column")))
    ) {
      const fallbackRow = {
        id: post.id,
        title: post.title,
        slug: post.slug,
        excerpt: post.excerpt || null,
        content: post.content || "",
        thumbnail: post.thumbnail || null,
        category: post.category,
        read_time: post.readingTime || 5,
        status: post.status || "published",
      };
      const { error: fbErr } = await supabaseAdmin.from("posts").insert([fallbackRow]);
      if (fbErr) {
        throw new Error(`Lỗi INSERT bài viết vào Supabase: ${fbErr.message}`);
      }
    } else {
      throw new Error(`Lỗi INSERT bài viết vào Supabase: ${supaErr.message}`);
    }
  }

  revalidateBlogPaths(post.slug);
}

/**
 * Lưu/cập nhật đúng 1 bài viết từ trang Admin lên Supabase (không động vào các bài khác hoặc data/posts.json).
 */
export async function saveSinglePostFromAdmin(post: Post): Promise<void> {
  memoryPostsCache = null;

  if (isSupabaseConfigured) {
    await upsertPostsToSupabase([post]);
  } else {
    const existing = await getAllPosts();
    const idx = existing.findIndex((p) => p.id === post.id);
    const next = [...existing];
    if (idx >= 0) next[idx] = post;
    else next.unshift(post);
    await fs.writeFile(POSTS_FILE, JSON.stringify(next, null, 2), "utf-8");
  }

  revalidateBlogPaths(post.slug);
}

/**
 * Lưu danh sách bài viết lên Supabase (chỉ lưu local JSON khi chưa cấu hình Supabase) và làm mới cache Blog.
 */
export async function savePosts(posts: Post[]): Promise<{ success: boolean; total: number }> {
  memoryPostsCache = null;

  if (isSupabaseConfigured) {
    await upsertPostsToSupabase(posts);
  } else {
    try {
      const dataDir = path.dirname(POSTS_FILE);
      await fs.mkdir(dataDir, { recursive: true });
      await fs.writeFile(POSTS_FILE, JSON.stringify(posts, null, 2), "utf-8");
    } catch (err: any) {
      console.warn("[Posts Server Layer] Không thể ghi data/posts.json:", err.message);
    }
  }

  revalidateBlogPaths();
  return { success: true, total: posts.length };
}

/**
 * Xóa hẳn một bài viết khỏi Supabase theo ID (và xóa cache /tmp nếu có).
 */
export async function deletePostById(id: string): Promise<{ success: boolean }> {
  memoryPostsCache = null;

  if (isSupabaseConfigured) {
    try {
      await supabaseAdmin.from("product_posts").delete().eq("post_id", id);
    } catch {}

    const { error } = await supabaseAdmin.from("posts").delete().eq("id", id);
    if (error) {
      console.error("[Posts Server Layer] Lỗi xóa bài viết trên Supabase:", error.message);
      throw new Error(`Không thể xóa bài viết khỏi Supabase: ${error.message}`);
    }
    console.log(`[Posts Server Layer] ✅ Đã xóa hẳn bài viết #${id} khỏi Supabase`);
  } else {
    try {
      const all = await getAllPosts();
      const filtered = all.filter((p) => p.id !== id);
      await fs.writeFile(POSTS_FILE, JSON.stringify(filtered, null, 2), "utf-8");
    } catch {}
  }

  // Xóa file cache /tmp cũ nếu tồn tại để không còn giữ bản cũ
  try {
    await fs.unlink(TMP_POSTS_FILE);
  } catch {}

  revalidateBlogPaths();
  return { success: true };
}


