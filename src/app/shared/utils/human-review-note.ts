/** BE từng ghi phần đánh giá tự động vào cùng trường với ghi chú của người thẩm định. */
export function humanReviewNote(note: string | null | undefined): string {
  const text = note?.trim() ?? '';
  return /^ai evaluation\s*:/i.test(text) ? '' : text;
}
