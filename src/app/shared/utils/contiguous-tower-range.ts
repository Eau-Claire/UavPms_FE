export const CONTIGUOUS_TOWER_RANGE_ERROR =
  'Chỉ được chọn các vị trí cột liên tiếp nhau trên đường dây.';

export interface ContiguousToggleResult {
  readonly nextIds: readonly string[];
  readonly error: string;
}

/**
 * Cập nhật tập cột đã chọn theo quy tắc 1 dải liên tiếp trên cùng một tuyến:
 * chọn 2 đầu mút sẽ tự lấp đầy các cột hoạt động ở giữa; không cho bỏ cột nằm giữa dải.
 */
export function toggleContiguousTower(
  orderedLineTowerIds: readonly string[],
  currentSelectedIds: readonly string[],
  targetId: string,
): ContiguousToggleResult {
  const index = orderedLineTowerIds.indexOf(targetId);
  if (index < 0) return { nextIds: currentSelectedIds, error: '' };

  const first = orderedLineTowerIds.indexOf(currentSelectedIds[0] ?? '');
  const last = orderedLineTowerIds.indexOf(currentSelectedIds.at(-1) ?? '');

  if (currentSelectedIds.includes(targetId)) {
    if (index > first && index < last) {
      return { nextIds: currentSelectedIds, error: CONTIGUOUS_TOWER_RANGE_ERROR };
    }
    return {
      nextIds: currentSelectedIds.filter((id) => id !== targetId),
      error: '',
    };
  }

  const from = first < 0 ? index : Math.min(index, first);
  const to = Math.max(index, last);
  return {
    nextIds: orderedLineTowerIds.slice(from, to + 1),
    error: '',
  };
}

/** Kiểm tra `selectedIds` tạo thành đúng 1 dải liên tiếp (≥ 1 cột) theo thứ tự cột của tuyến. */
export function isContiguousTowerRange(
  orderedLineTowerIds: readonly string[],
  selectedIds: readonly string[],
): boolean {
  if (!selectedIds.length) return false;
  const first = orderedLineTowerIds.indexOf(selectedIds[0]);
  return first >= 0 && selectedIds.every((id, offset) => orderedLineTowerIds[first + offset] === id);
}

/** Chuẩn hóa tập cột đã lưu theo thứ tự cột của tuyến, bỏ qua phần tử trùng hoặc ngoài tuyến. */
export function normalizeContiguousSelection(
  orderedLineTowerIds: readonly string[],
  rawIds: readonly string[],
): readonly string[] {
  const wanted = new Set(rawIds);
  return orderedLineTowerIds.filter((id) => wanted.has(id));
}

/** So sánh 2 danh sách cột theo đúng thứ tự. */
export function sameTowerSequence(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}
