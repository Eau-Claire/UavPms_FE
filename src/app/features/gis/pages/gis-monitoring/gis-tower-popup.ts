/** FE-REQ-206 FR-004 — nội dung popup khi click 1 cột trên `/gis`. Không đưa tọa độ vào popup (dữ liệu nhạy cảm). */
export interface TowerPopupInfo {
  readonly towerId: string;
  readonly towerCode: string;
  readonly lineCode: string | null;
  readonly lineName: string | null;
  readonly towerType?: string;
  readonly address?: string;
  readonly openDefects: number;
}

const MISSING_VALUE = '—';

function lineLabel(info: TowerPopupInfo): string {
  if (info.lineCode && info.lineName) return `${info.lineCode} – ${info.lineName}`;
  return info.lineCode || info.lineName || MISSING_VALUE;
}

function appendRow(list: HTMLElement, label: string, value: string): void {
  const term = document.createElement('dt');
  term.textContent = label;
  const detail = document.createElement('dd');
  detail.textContent = value;
  list.append(term, detail);
}

/** Đường dẫn chi tiết cột; trang gọi `router.navigateByUrl` khi click để không tải lại toàn bộ app. */
export function towerDetailUrl(towerId: string): string {
  return `/towers/${encodeURIComponent(towerId)}?from=gis`;
}

export function buildTowerPopupContent(info: TowerPopupInfo): HTMLElement {
  const root = document.createElement('div');
  root.className = 'gis-tower-popup';

  const title = document.createElement('strong');
  title.className = 'gis-tower-popup-title';
  title.textContent = info.towerCode || MISSING_VALUE;
  root.append(title);

  const list = document.createElement('dl');
  appendRow(list, 'Tuyến', lineLabel(info));
  appendRow(list, 'Loại cột', info.towerType || MISSING_VALUE);
  appendRow(list, 'Địa chỉ', info.address || MISSING_VALUE);
  appendRow(list, 'Lỗi đang mở', String(info.openDefects));
  root.append(list);

  const link = document.createElement('a');
  link.className = 'app-btn-action';
  link.href = towerDetailUrl(info.towerId);
  link.textContent = 'Chi tiết';
  root.append(link);
  return root;
}
