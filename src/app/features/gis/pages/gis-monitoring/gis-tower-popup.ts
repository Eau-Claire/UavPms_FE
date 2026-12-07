// FE-REQ-206 stub (bước TEST) — sẽ cài đặt ở bước CODE.
export interface TowerPopupInfo {
  readonly towerId: string;
  readonly towerCode: string;
  readonly lineCode: string | null;
  readonly lineName: string | null;
  readonly towerType?: string;
  readonly address?: string;
  readonly openDefects: number;
}

export function buildTowerPopupContent(_info: TowerPopupInfo): HTMLElement {
  return document.createElement('div');
}
