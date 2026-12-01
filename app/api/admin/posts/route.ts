import { NextResponse } from "next/server";
import { getAllPosts, savePosts, saveSinglePostFromAdmin } from "@/lib/server/posts";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GET /api/admin/posts - Lấy danh sách bài viết trực tiếp từ Server Data Layer (Supabase)
export async function GET() {
  try {
    const posts = await getAllPosts();
    return NextResponse.json({ success: true, data: posts });
  } catch (error: any) {
    console.error("[API /api/admin/posts GET] Lỗi đọc bài viết:", error);
    return NextResponse.json(
      { success: false, error: "Không thể đọc dữ liệu bài viết từ máy chủ" },
      { status: 500 }
    );
  }
}

// POST /api/admin/posts - Lưu đúng 1 bài viết (post) hoặc mảng bài viết (posts) lên Supabase
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { post, posts } = body;

    if (post && typeof post === "object") {
      await saveSinglePostFromAdmin(post);
      return NextResponse.json({
        success: true,
        message: "Đã lưu bài viết lên Supabase thành công",
      });
    }

    if (!Array.isArray(posts)) {
      return NextResponse.json(
        { success: false, error: "Dữ liệu gửi lên phải chứa 'post' hoặc danh sách 'posts' hợp lệ" },
        { status: 400 }
      );
    }

    const result = await savePosts(posts);

    return NextResponse.json({
      success: true,
      message: "Đã lưu và đồng bộ thành công bài viết lên trang chính",
      total: result.total,
    });
  } catch (error: any) {
    console.error("[API /api/admin/posts POST] Lỗi lưu bài viết:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Lỗi khi lưu dữ liệu bài viết" },
      { status: 500 }
    );
  }
}

// DELETE /api/admin/posts?id=xxx - Xóa chính xác bài viết theo ID
export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { success: false, error: "Thiếu tham số id bài viết cần xóa" },
        { status: 400 }
      );
    }

    const { deletePostById } = await import("@/lib/server/posts");
    await deletePostById(id);

    return NextResponse.json({
      success: true,
      message: `Đã xóa bài viết ${id} thành công`,
    });
  } catch (error: any) {
    console.error("[API /api/admin/posts DELETE] Lỗi xóa bài viết:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Lỗi khi xóa bài viết" },
      { status: 500 }
    );
  }
}

