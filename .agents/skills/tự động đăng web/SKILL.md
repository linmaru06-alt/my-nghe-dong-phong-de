---
name: tu-dong-dang-web
description: >-
  Kỹ năng toàn diện vận hành hệ thống xuất bản nội dung tự động 3 ca/ngày cho website Mỹ Nghệ Đông Phong. Bao gồm: chuẩn SEO & GEO hồn mộc, kiểm soát dữ liệu quy mô lớn, kiểm duyệt kỹ thuật tự động và xử lý sự cố CI/CD.
---

# Hệ Thống Kỹ Năng Tự Động Đăng Bài Website — Mỹ Nghệ Đông Phong

Thư mục này tổng hợp 4 bộ kỹ năng chuyên trách vận hành toàn bộ cỗ máy tự động hóa nội dung trên website và Supabase.

## Kiến Trúc AI Agent Vận Hành

Hệ thống sử dụng **Custom Node.js AI Agent** (`scripts/ai-schedule-publisher.mjs`) chạy tự động trên **GitHub Actions** (`.github/workflows/daily-publisher.yml`) và lấy trí tuệ từ **Google Gemini API**:

* **Bộ não viết bài (LLM):** **Google Gemini API** (hỗ trợ tự động fallback qua nhiều model Flash thế hệ mới khi quá tải hoặc thiếu từ).
* **Thân xác thực thi (Agent Engine):** Tự nhận diện 3 ca vàng (`07:30`, `11:30`, `20:30` VN), xoay vòng Ngũ Hành chống lặp chủ đề, tự lên mạng tìm ảnh mộc thật, kiểm duyệt SEO (`applyQualityGate`), lưu `data/posts.json` và đẩy lên **Supabase**.
* **Điều phối lịch trình (Orchestrator):** **GitHub Actions** tự động kích hoạt theo lịch cron hoặc chạy thủ công bất cứ lúc nào.

---

## 4 Phân Hệ Kỹ Năng Con:

1. **[dongphong-seo](./dongphong-seo/SKILL.md)**: Kỹ năng SEO & GEO chuyên sâu, chuẩn văn phong V3.0/V4.0 (PAS Flow, cấm gạch đầu dòng khô cứng, cấm thẻ table), mở bài Hook 40-60 từ đón đầu Google AI Overviews và lịch 3 ca vàng.
2. **[programmatic-seo](./programmatic-seo/SKILL.md)**: Cổng kiểm soát dữ liệu tự động, ma trận Content Pillar, chống trùng lặp slug, chống dồn cục từ khóa và xoay vòng Ngũ Hành.
3. **[blog-seo-check](./blog-seo-check/SKILL.md)**: Thanh tra và kiểm duyệt chất lượng kỹ thuật (tự động gắn `alt` ảnh mộc thật, kiểm tra liên kết nội bộ 7 danh mục, gắn khối lời tâm sự Zalo nghệ nhân).
4. **[ci-failure-triage](./ci-failure-triage/SKILL.md)**: Chẩn đoán, truy vết và xử lý nhanh mọi sự cố GitHub Actions CI/CD khi xuất bản bài viết tự động.

---

## Sơ Đồ Workflow Tự Động Đăng Bài Website (Mô Hình Node Kiểu n8n)

Quy trình chạy tự động từ lúc kích hoạt lịch trên GitHub Actions đến khi bài viết xuất hiện trên website và Supabase:

![Sơ đồ Workflow Tự Động Đăng Bài Website](./workflow-tu-dong-dang-web.png)

### Ánh Xạ Nhanh Từng Node Trong Workflow

| Cụm Node                    | Chức năng thực thi                                                             | File / Skill phụ trách                                                                                                          |
| :-------------------------- | :----------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------ |
| **1. Trigger & Slot**       | Chạy tự động 3 khung giờ vàng hoặc bấm tay (`workflow_dispatch`)               | `.github/workflows/daily-publisher.yml`                                                                                         |
| **2. Pillar & AI Writer**   | Xoay vòng 5 mệnh, chống lặp chủ đề, gọi Gemini viết bài 800-1.200 từ           | `scripts/ai-schedule-publisher.mjs`, [programmatic-seo](./programmatic-seo/SKILL.md), [dongphong-seo](./dongphong-seo/SKILL.md) |
| **3. Image & Quality Gate** | Tìm ảnh mộc thật trên mạng, loại `<table>`, gắn `alt`, link nội bộ và hộp Zalo | `findRealWebImage()`, `applyQualityGate()`, [blog-seo-check](./blog-seo-check/SKILL.md)                                         |
| **4. Save & Deploy**        | Ghi `data/posts.json`, upsert lên Supabase (retry 3 lần), commit & push GitHub | `seed-supabase.js`, [ci-failure-triage](./ci-failure-triage/SKILL.md)                                                           |
