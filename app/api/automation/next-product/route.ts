import { NextRequest, NextResponse } from "next/server";
import { getAllProducts } from "@/lib/server/products";
import { getAllPosts } from "@/lib/server/posts";

export const dynamic = "force-dynamic";

/**
 * GET /api/automation/next-product
 * Lấy ngẫu nhiên 1 sản phẩm đã xuất bản (status = 'published') CHƯA từng được bất kỳ bài viết nào
 * (kể cả bản nháp) nhắc tới trong danh sách relatedProducts.
 * Bảo vệ bằng header: x-api-key == AUTOMATION_API_KEY
 */
export async function GET(request: NextRequest) {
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

    // 2. Lấy toàn bộ bài viết (cả published và draft) để tổng hợp các sản phẩm đã được nhắc tới
    const allPosts = await getAllPosts();
    const mentionedProductIds = new Set<string>();

    for (const post of allPosts) {
      if (Array.isArray(post.relatedProducts)) {
        for (const item of post.relatedProducts) {
          if (item) {
            mentionedProductIds.add(String(item).toLowerCase().trim());
          }
        }
      }
    }

    // 3. Lấy toàn bộ sản phẩm và lọc ra sản phẩm đủ điều kiện
    const allProducts = await getAllProducts();
    const eligibleProducts = allProducts.filter((product) => {
      if (product.status !== "published") return false;

      const id = String(product.id || "").toLowerCase().trim();
      const code = String(product.code || "").toLowerCase().trim();
      const slug = String(product.slug || "").toLowerCase().trim();

      // Sản phẩm chưa từng xuất hiện trong bất kỳ bài viết nào
      return !mentionedProductIds.has(id) && !mentionedProductIds.has(code) && !mentionedProductIds.has(slug);
    });

    // 4. Nếu không còn sản phẩm nào thỏa mãn
    if (eligibleProducts.length === 0) {
      return NextResponse.json({ empty: true });
    }

    // 5. Chọn ngẫu nhiên 1 sản phẩm
    const selected = eligibleProducts[Math.floor(Math.random() * eligibleProducts.length)];

    // 6. Xử lý đường dẫn ảnh đầu tiên và link sản phẩm đầy đủ
    const baseUrl = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://mynghedongphong.vn";
    const rawFirstImage = selected.images?.[0] || "";
    let fullImageUrl = "";
    if (rawFirstImage) {
      if (rawFirstImage.startsWith("http://") || rawFirstImage.startsWith("https://")) {
        fullImageUrl = rawFirstImage;
      } else {
        const cleanPath = rawFirstImage.startsWith("/") ? rawFirstImage : `/${rawFirstImage}`;
        fullImageUrl = `${baseUrl}${cleanPath}`;
      }
    }

    const fullProductUrl = `${baseUrl}/san-pham/${selected.slug}`;

    // Danh sách chuyên mục hợp lệ của bài viết
    const validCategories = [
      "kien-thuc-ve-go",
      "huong-dan-lua-chon",
      "bao-quan-san-pham",
      "tin-tuc",
    ];

    return NextResponse.json({
      empty: false,
      id: selected.id,
      code: selected.code,
      name: selected.name,
      slug: selected.slug,
      woodType: selected.woodType,
      description: selected.description || "",
      preservation: selected.preservation || "",
      sizes: selected.sizes || [],
      // Ảnh đầu tiên dưới dạng link đầy đủ https://
      image: fullImageUrl,
      firstImage: fullImageUrl,
      // Link trang sản phẩm đầy đủ https://mynghedongphong.vn/san-pham/slug
      url: fullProductUrl,
      productUrl: fullProductUrl,
      // Danh sách category hợp lệ của bài viết
      categories: validCategories,
      validCategories: validCategories,
    });
  } catch (error: any) {
    console.error("[API /api/automation/next-product] Lỗi xử lý:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Lỗi máy chủ khi lấy sản phẩm tiếp theo." },
      { status: 500 }
    );
  }
}
