/** Định dạng GUID chuẩn (RFC 4122 / .NET 8-4-4-4-12 hex, không phân biệt hoa thường). */
export const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Kiểm tra chuỗi (sau khi cắt khoảng trắng hai đầu) có khớp định dạng GUID chuẩn hay không. */
export function isGuid(value: string | null | undefined): boolean {
  if (!value) return false;
  return GUID_RE.test(value.trim());
}
