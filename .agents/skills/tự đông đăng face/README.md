# 7 skills làm video & đăng Facebook — Mỹ Nghệ Đông Phong

Trình bày theo form skill trong repo `linmaru06-alt/my-nghe-dong-phong-de` (thư mục `.agents/skills/`): mỗi skill 1 thư mục riêng, bên trong có 1 file `SKILL.md` với frontmatter `name` + `description`, rồi tới các mục quy tắc đánh số.

5 skill marketing đã cài ngày 13/11 từ bộ coreyhaines31/marketingskills; 2 brief chuyên gia từ bộ agency-agents (dạng brief, chưa cài thành skill).

## Kiến Trúc AI Agent Vận Hành

Hệ thống làm video & xuất bản lên Facebook Page vận hành theo mô hình **Multi-Tool AI Agent** với **Muse** làm bộ não lõi điều phối toàn bộ quy trình 7 bước:

* **Lõi điều phối trung tâm (Core AI Agent):** **Muse** — chịu trách nhiệm lên ý tưởng 6 khung, chấm điểm chủ đề, viết kịch bản SOURCE (hook 5s + voiceover 5 phần), viết caption chuẩn chuyển đổi và gửi thẻ duyệt lúc `23:00`.
* **Công cụ sản xuất Media (Video & Voice):** Kết hợp **Google Flow / Veo 3.1 Lite** (dựng video AI dọc 9:16 kèm phụ đề karaoke) và **Google Drive** (kho lưu trữ clip sản phẩm thô khung `20:00`).
* **Cổng kiểm duyệt & Xuất bản (Human-in-the-loop & Connector):** Maru duyệt 1 lần/bài trên thẻ duyệt, sau đó Connector **`facebook_cli`** tự động hẹn giờ và đẩy bài lên Page **Mỹ Nghệ Đông Phong**.

## Quy trình 7 bước (để đọc cột Bước của từng skill)

![Sơ đồ Workflow Làm Video & Đăng Facebook](./workflow-tu-dong-dang-face.png)

| Bước | Việc |
|---|---|
| 1 | Chọn chủ đề theo 6 khung |
| 2 | Viết kịch bản theo SOURCE |
| 3 | Soát & chuẩn bị media |
| 4 | Dựng video qua Flow / Drive |
| 5 | QC video & ảnh |
| 6 | Viết caption & gói đủ 6 nội dung |
| 7 | Cổng duyệt — duyệt 23:00 → hẹn giờ ngay |

## Tổng quan 7 skill

| Thư mục | Bước | Trạng thái |
|---|---|---|
| marketingskills-content-strategy | 1 · 6 | Đã cài 13/11 |
| marketingskills-video | 2 · 4 · 5 | Đã cài 13/11 |
| marketingskills-copywriting | 2 · 6 | Đã cài 13/11 |
| marketingskills-social | 6 · 7 | Đã cài 13/11 |
| marketingskills-analytics | 1 · 7 | Đã cài 13/11 |
| brief-tiktok-strategist-content-creator | 2 | Dạng brief |
| brief-editing-coach-video-optimization | 4 · 5 | Dạng brief |

## Connector đăng bài (không phải skill)

| Connector | Bước | Việc | Trạng thái |
|---|---|---|---|
| `facebook_cli` | 7 | Đăng video/bài lên Page Mỹ Nghệ Đông Phong — Maru duyệt 1 lần/bài trên thẻ duyệt | Đã nối · đã đăng thử |
