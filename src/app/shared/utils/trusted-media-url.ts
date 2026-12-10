import { environment } from '../../../environments/environment';

/** Origin của một URL tuyệt đối hoặc tương đối (theo trang); `null` nếu không đọc được. */
function originOf(url: string, pageOrigin: string): string | null {
  try {
    return new URL(url, pageOrigin).origin;
  } catch {
    return null;
  }
}

/**
 * Chỉ nhận URL tệp từ nguồn của hệ thống: đường dẫn gốc `/...` (không phải `//host`), hoặc URL http(s) có
 * origin là trang, API (`apiBaseUrl`) hay kho media đã cấu hình (`trustedMediaOrigins`, MinIO của hệ thống).
 * URL khác trả `null` để không tải ảnh/video khảo sát từ nguồn lạ.
 */
export function trustedMediaUrl(
  raw: string | null | undefined,
  trustedOrigins: readonly string[] = environment.trustedMediaOrigins,
): string | null {
  const url = (raw ?? '').trim();
  if (!url) return null;
  if (url.startsWith('/')) return url.startsWith('//') ? null : url;
  if (!/^https?:\/\//i.test(url)) return null;

  const pageOrigin = globalThis.location?.origin;
  if (!pageOrigin) return null;
  const allowedOrigins = new Set<string>([pageOrigin]);
  const apiOrigin = originOf(environment.apiBaseUrl, pageOrigin);
  if (apiOrigin) allowedOrigins.add(apiOrigin);
  for (const origin of trustedOrigins) {
    const normalized = originOf(origin, pageOrigin);
    if (normalized) allowedOrigins.add(normalized);
  }

  const fileOrigin = originOf(url, pageOrigin);
  return fileOrigin && allowedOrigins.has(fileOrigin) ? url : null;
}
