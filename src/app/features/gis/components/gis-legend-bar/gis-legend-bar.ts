import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * FE-REQ-207-gis-anchor FR-020 — thanh chú giải cố định ở đáy bản đồ, luôn hiện, không nút ẩn.
 * Ô màu là ngoại lệ có nền màu duy nhất ngoài ký hiệu trên bản đồ (HC-08).
 */
@Component({
  selector: 'app-gis-legend-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="gis-legend-bar" aria-label="Chú thích bản đồ">
      <span class="gis-legend-item"
        ><span class="swatch swatch-tower" aria-hidden="true"></span>Cột</span
      >
      <span class="gis-legend-item"
        ><span class="swatch swatch-line" aria-hidden="true"></span>Dây bình thường</span
      >
      <span class="gis-legend-item"
        ><span class="swatch swatch-watch" aria-hidden="true"></span>Cần theo dõi</span
      >
      <span class="gis-legend-item"
        ><span class="swatch swatch-emergency" aria-hidden="true"></span>Khẩn cấp</span
      >
      <span class="gis-legend-item"
        ><span class="swatch swatch-province" aria-hidden="true"></span>Tỉnh/Thành</span
      >
      <span class="gis-legend-item"
        ><span class="swatch swatch-ward" aria-hidden="true"></span>Phường/Xã</span
      >
      <span class="gis-legend-item"
        ><span class="swatch swatch-badge" aria-hidden="true"></span>Số lộ tuyến</span
      >
      <span class="gis-legend-band">Tầng: {{ bandLabel() }}</span>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .gis-legend-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 16px;
      padding: 6px 12px;
      background: var(--color-surface-panel);
      border-top: 1px solid var(--color-border-default);
      font-family: var(--font-sans);
      font-size: 12px;
      color: var(--color-text-primary);
    }
    .gis-legend-item {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .gis-legend-band {
      margin-left: auto;
      color: var(--color-text-secondary);
      font-weight: 600;
    }
    .swatch {
      display: inline-block;
      box-sizing: border-box;
    }
    .swatch-tower {
      width: 10px;
      height: 10px;
      border: 2px solid var(--color-gis-line);
      border-radius: 50%;
      background: var(--color-surface-panel);
    }
    .swatch-line,
    .swatch-watch,
    .swatch-emergency {
      width: 18px;
      height: 3px;
      border-radius: 2px;
      background: var(--color-gis-line);
    }
    .swatch-watch {
      background: var(--color-gis-watch);
    }
    .swatch-emergency {
      background: var(--color-gis-emergency);
    }
    .swatch-province {
      width: 14px;
      height: 14px;
      border: 2px solid var(--color-surface-panel);
      border-radius: 50%;
      background: var(--color-brand-primary);
      box-shadow: 0 0 0 1px var(--color-border-default);
    }
    .swatch-ward {
      width: 12px;
      height: 12px;
      border: 2px solid var(--color-brand-primary);
      border-radius: 50%;
      background: var(--color-surface-panel);
    }
    .swatch-badge {
      width: 18px;
      height: 10px;
      border: 1.5px solid var(--color-gis-line);
      border-radius: 3px;
      background: var(--color-surface-panel);
    }
  `,
})
export class GisLegendBar {
  readonly bandLabel = input.required<string>();
}
