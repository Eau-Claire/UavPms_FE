export interface DetectionAssetInput {
  readonly targetAssetType?: string | null;
  readonly towerId?: string | null;
  readonly tower?: string | null;
  readonly towerCode?: string | null;
  readonly spanId?: string | null;
  readonly spanCode?: string | null;
}

export interface DetectionAssetLookups {
  readonly towersById?: ReadonlyMap<string, string>;
  readonly spansById?: ReadonlyMap<string, string>;
}

export interface ResolvedDetectionAsset {
  readonly kind: 'span' | 'tower' | 'none';
  readonly label: 'Khoảng cột' | 'Cột điện' | 'Tài sản';
  readonly code: string;
}

const LEGACY_UNKNOWN_TOWER_LABELS = new Set([
  'cột chưa xác định',
  'chưa gắn cột',
  '—',
]);

function cleanAssetCode(value: string | null | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) return '';
  if (LEGACY_UNKNOWN_TOWER_LABELS.has(trimmed.toLowerCase())) return '';
  return trimmed;
}

/**
 * Chuẩn hóa nhãn và mã tài sản liên kết của phát hiện/khiếm khuyết (Tower XOR Span).
 * Không bịa nhãn "Cột chưa xác định"; thiếu cả hai trả `Tài sản: —`.
 */
export function resolveDetectionAsset(
  input: DetectionAssetInput,
  lookups?: DetectionAssetLookups,
): ResolvedDetectionAsset {
  const assetType = (input.targetAssetType ?? '').trim().toLowerCase();
  const towerId = (input.towerId ?? '').trim();
  const spanId = (input.spanId ?? '').trim();
  const towerCode =
    cleanAssetCode(input.towerCode) ||
    cleanAssetCode(input.tower) ||
    (towerId ? cleanAssetCode(lookups?.towersById?.get(towerId)) : '');
  const spanCode =
    cleanAssetCode(input.spanCode) ||
    (spanId ? cleanAssetCode(lookups?.spansById?.get(spanId)) : '');

  const isSpan = assetType === 'span' || (!towerId && !towerCode && Boolean(spanId || spanCode));
  if (isSpan) {
    return {
      kind: 'span',
      label: 'Khoảng cột',
      code: spanCode || '—',
    };
  }

  if (towerId || towerCode) {
    return {
      kind: 'tower',
      label: 'Cột điện',
      code: towerCode || '—',
    };
  }

  return {
    kind: 'none',
    label: 'Tài sản',
    code: '—',
  };
}
