import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken, ADMIN_COOKIE_NAME } from "@/lib/auth-token";

export const dynamic = "force-dynamic";
// Thời gian chạy tối đa cho Serverless Function trên Vercel (Hobby tối đa 60s, Pro tối đa 300s)
export const maxDuration = 60;

/**
 * POST /api/admin/trigger-n8n
 * Gọi Webhook của n8n để kích hoạt quy trình tự động viết bài.
 * Chỉ cho phép người dùng đã xác thực quyền Admin.
 */
export async function POST(request: NextRequest) {
  try {
    // 1. Kiểm tra quyền Admin qua Cookie HTTP-Only
    const token = request.cookies.get(ADMIN_COOKIE_NAME)?.value;
    const { valid } = await verifyAdminToken(token);
    const isDev = process.env.NODE_ENV === "development";

    if (!valid && !isDev) {
      return NextResponse.json(
        { success: false, error: "Yêu cầu quyền Quản trị viên (phiên đăng nhập hết hạn hoặc không hợp lệ)." },
        { status: 401 }
      );
    }

    // 2. Kiểm tra biến môi trường N8N_WEBHOOK_URL
    const webhookUrl = process.env.N8N_WEBHOOK_URL;
    if (!webhookUrl) {
      return NextResponse.json(
        {
          success: false,
          error: "Chưa cấu hình biến môi trường N8N_WEBHOOK_URL trên máy chủ Vercel.",
        },
        { status: 500 }
      );
    }

    const passcode = process.env.N8N_WEBHOOK_PASSCODE || "";

    // 3. Thiết lập timeout 57 giây để tránh bị Vercel 504 Gateway Timeout trước khi kịp trả về thông báo
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 57000);

    try {
      console.log("[Admin Trigger n8n] Đang gửi POST tới webhook n8n...");
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-passcode": passcode,
        },
        body: JSON.stringify({
          triggeredAt: new Date().toISOString(),
          source: "dongphong-admin-dashboard",
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const errorText = await res.text().catch(() => "");
        return NextResponse.json(
          {
            success: false,
            error: `Máy chủ n8n phản hồi lỗi (Mã HTTP ${res.status}): ${errorText || "Vui lòng kiểm tra lại workflow trên n8n."}`,
          },
          { status: res.status >= 400 && res.status < 600 ? res.status : 502 }
        );
      }

      const text = await res.text();
      let n8nData: any = {};
      try {
        n8nData = JSON.parse(text);
      } catch {
        n8nData = { message: text };
      }

      // Tìm URL bài viết trong phản hồi của n8n (hỗ trợ nhiều format n8n có thể trả về)
      const postUrl =
        n8nData?.url ||
        n8nData?.postUrl ||
        n8nData?.data?.url ||
        n8nData?.data?.postUrl ||
        n8nData?.post?.url ||
        "";

      const postTitle =
        n8nData?.title ||
        n8nData?.postTitle ||
        n8nData?.data?.title ||
        n8nData?.post?.title ||
        "";

      return NextResponse.json({
        success: true,
        message: "n8n đã hoàn thành viết bài thành công!",
        postUrl,
        postTitle,
        data: n8nData,
      });
    } catch (fetchErr: any) {
      clearTimeout(timeoutId);
      if (fetchErr.name === "AbortError") {
        return NextResponse.json(
          {
            success: false,
            error:
              "Quá thời gian chờ phản hồi từ n8n (Timeout 57 giây). Quy trình n8n có thể vẫn đang chạy ngầm và bài viết sẽ xuất hiện sau ít phút.",
          },
          { status: 504 }
        );
      }
      return NextResponse.json(
        {
          success: false,
          error: `Không thể kết nối tới máy chủ n8n: ${fetchErr.message || "Vui lòng kiểm tra lại URL n8n."}`,
        },
        { status: 502 }
      );
    }
  } catch (error: any) {
    console.error("[API /api/admin/trigger-n8n] Lỗi máy chủ:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Lỗi máy chủ nội bộ." },
      { status: 500 }
    );
  }
}
