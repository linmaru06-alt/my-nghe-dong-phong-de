/**
 * lib/site.ts
 * Quản lý tên miền chính thức của website.
 * Ưu tiên đọc từ biến môi trường SITE_URL hoặc NEXT_PUBLIC_SITE_URL,
 * mặc định: https://www.mynghedongphong.site
 */
export function getSiteUrl(): string {
  const envUrl =
    process.env.SITE_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://www.mynghedongphong.site";

  let trimmed = envUrl.trim().replace(/\/+$/, "");
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    trimmed = `https://${trimmed}`;
  }
  return trimmed;
}
