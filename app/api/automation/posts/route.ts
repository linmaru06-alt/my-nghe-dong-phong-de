import { NextRequest, NextResponse } from "next/server";
import { getAllProducts, type Product } from "@/lib/server/products";
import { getAllPosts, clearPostsCache } from "@/lib/server/posts";
import { supabaseAdmin } from "@/lib/supabase";
import { slugify } from "@/lib/slugify";
import { revalidatePath } from "next/cache";

export const dynamic = "force-dynamic";

/**
 * Chuyển đổi nội dung thô (các đoạn văn phân cách bởi dòng trống)
 * thành cấu trúc HTML chuẩn (<p>...</p>, <h2>...</h2>) mà Blog đang dùng
 */
function convertContentToArticleHtml(raw: string): string {
  if (!raw) return "";

  // Nếu người dùng đã truyền sẵn định dạng HTML với thẻ <p> hoặc <h2>, giữ nguyên
  if (/<(p|h2|h3|section|figure|div)[^>]*>/i.test(raw)) {
    return raw.trim();
  }

  // Tách các đoạn văn bản bởi 1 hoặc nhiều dòng trống
  const paragraphs = raw.split(/\n\s*\n+/);

  return paragraphs
    .map((paragraph) => {
      const trimmed = paragraph.trim();
      if (!trimmed) return "";

      // Tiêu đề H2 Markdown (## Tiêu đề)
      if (/^##\s+/.test(trimmed)) {
        const title = trimmed.replace(/^##\s+/, "").trim();
        return `<h2>${title}</h2>`;
      }

      // Tiêu đề H3 Markdown (### Tiêu đề)
      if (/^###\s+/.test(trimmed)) {
        const title = trimmed.replace(/^###\s+/, "").trim();
        return `<h3>${title}</h3>`;
      }

      // Tiêu đề H1 Markdown (# Tiêu đề) -> chuyển thành H2 để bảo đảm chỉ 1 H1 duy nhất trên trang
      if (/^#\s+/.test(trimmed)) {
        const title = trimmed.replace(/^#\s+/, "").trim();
        return `<h2>${title}</h2>`;
      }

      // Thay thế xuống dòng đơn bên trong đoạn thành <br />
      const innerHtml = trimmed.replace(/\n/g, "<br />");
      return `<p>${innerHtml}</p>`;
    })
    .filter(Boolean)
    .join("\n\n");
}

/**
 * POST /api/automation/posts
 * Tạo bài viết blog mới từ hệ thống tự động (n8n).
 * Bảo vệ bằng header: x-api-key == AUTOMATION_API_KEY
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Kiểm tra xác thực qua header x-api-key
    const apiKey = request.headers.get("x-api-key");
    const expectedKey = process.env.AUTOMATION_API_KEY;

    if (!expectedKey || !apiKey || apiKey !== expectedKey) {
      return NextResponse.json(
        { success: false, error: "Unauthorized: Sai mã xác thực hoặc thiếu header x-api-key." },
        { status: 401 }
      );
    }

    // 2. Đọc payload JSON
    let body: any = {};
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Dữ liệu gửi lên không phải JSON hợp lệ." },
        { status: 400 }
      );
    }

    const {
      title,
      excerpt = "",
      content,
      category = "kien-thuc-ve-go",
      tags = [],
      productId,
      status = "published",
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json(
        { success: false, error: "Thiếu trường 'title' (tiêu đề bài viết)." },
        { status: 400 }
      );
    }

    if (!content || !content.trim()) {
      return NextResponse.json(
        { success: false, error: "Thiếu trường 'content' (nội dung bài viết)." },
        { status: 400 }
      );
    }

    // 3. Tìm sản phẩm tương ứng để lấy ảnh đầu tiên làm thumbnail và liên kết sản phẩm
    const allProducts = await getAllProducts();
    let matchedProduct: Product | undefined = undefined;
    if (productId) {
      const pid = String(productId).toLowerCase().trim();
      matchedProduct = allProducts.find(
        (p) =>
          String(p.id).toLowerCase().trim() === pid ||
          String(p.code).toLowerCase().trim() === pid ||
          String(p.slug).toLowerCase().trim() === pid
      );
    }

    const thumbnail = matchedProduct?.images?.[0] || "";
    const relatedProducts = productId
      ? [matchedProduct ? matchedProduct.id : String(productId)]
      : [];

    // 4. Định dạng nội dung bài viết sang HTML chuẩn
    const formattedContent = convertContentToArticleHtml(content);

    // 5. Tạo slug không dấu và chống trùng lặp
    let baseSlug = slugify(title);
    if (!baseSlug) {
      baseSlug = "bai-viet-" + Date.now();
    }
    let postSlug = baseSlug;
    let counter = 1;
    const allPosts = await getAllPosts();
    while (allPosts.some((p) => p.slug.toLowerCase() === postSlug.toLowerCase())) {
      counter++;
      postSlug = `${baseSlug}-${counter}`;
    }

    // 6. Tính thời gian đọc (readingTime)
    const plainText = (title + " " + excerpt + " " + content).replace(/<[^>]*>/g, " ").trim();
    const wordCount = plainText.split(/\s+/).filter(Boolean).length;
    const readingTime = Math.max(2, Math.ceil(wordCount / 180));

    // 7. Ngày xuất bản hôm nay (giờ VN UTC+7)
    const vnToday = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().split("T")[0];

    // 8. Chuẩn hóa tags và status
    const finalTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean)
      : typeof tags === "string"
      ? tags.split(",").map((t) => t.trim()).filter(Boolean)
      : [];

    const finalStatus = status === "draft" ? "draft" : "published";

    // 9. ID bài viết
    const id = "n8n-" + Date.now();

    // 10. Ghi trực tiếp vào Supabase (bảng posts), không ghi vào file data/posts.json
    const payload = {
      id,
      title: title.trim(),
      slug: postSlug,
      excerpt: excerpt ? excerpt.trim() : null,
      content: formattedContent,
      thumbnail: thumbnail || null,
      category: category.trim(),
      read_time: readingTime,
      featured: false,
      status: finalStatus,
      published_at: vnToday,
      related_products: relatedProducts,
      tags: finalTags,
    };

    const { error: supaErr } = await supabaseAdmin.from("posts").upsert([payload], { onConflict: "id" });

    if (supaErr) {
      console.warn("[API /api/automation/posts] CSDL thiếu cột mở rộng, kích hoạt Fallback lưu cơ bản:", supaErr.message);
      const fallbackPayload = {
        id,
        title: title.trim(),
        slug: postSlug,
        excerpt: excerpt ? excerpt.trim() : null,
        content: formattedContent,
        thumbnail: thumbnail || null,
        category: category.trim(),
        read_time: readingTime,
        featured: false,
        status: finalStatus,
      };
      const { error: fbErr } = await supabaseAdmin.from("posts").upsert([fallbackPayload], { onConflict: "id" });
      if (fbErr) {
        throw new Error(`Lỗi ghi vào Supabase: ${fbErr.message}`);
      }
    }

    // 11. Làm mới cache để bài viết xuất hiện ngay trên Blog
    clearPostsCache();
    try {
      revalidatePath("/");
      revalidatePath("/bai-viet");
      revalidatePath(`/bai-viet/${postSlug}`);
      revalidatePath("/admin/bai-viet");
    } catch (revErr) {
      console.warn("[API /api/automation/posts] Cảnh báo revalidate path:", revErr);
    }

    // 12. Trả về kết quả
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://mynghedongphong.vn";
    const fullPostUrl = `${baseUrl}/bai-viet/${postSlug}`;

    return NextResponse.json({
      success: true,
      id,
      slug: postSlug,
      url: fullPostUrl,
      postUrl: fullPostUrl,
      title: title.trim(),
      status: finalStatus,
      publishedAt: vnToday,
    });
  } catch (error: any) {
    console.error("[API /api/automation/posts] Lỗi tạo bài viết:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Lỗi máy chủ khi tạo bài viết." },
      { status: 500 }
    );
  }
}
