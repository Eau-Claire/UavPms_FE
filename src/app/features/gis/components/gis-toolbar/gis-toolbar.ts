import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { GisChip } from '../../data-access/gis-hotspots';
import type { GisOption } from '../../data-access/gis-hierarchy';
import type { GisSearchResult } from '../../data-access/gis-search';

/** FE-REQ-207-gis-anchor FR-005/018/021 — thanh công cụ 1 hàng phía trên bản đồ. */

interface ChipOption {
  readonly value: GisChip;
  readonly label: string;
}

const CHIPS: readonly ChipOption[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'emergency', label: 'Khẩn cấp' },
  { value: 'watch', label: 'Cần theo dõi' },
  { value: 'unprocessed', label: 'Chưa xử lý' },
];

@Component({
  selector: 'app-gis-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-toolbar.html',
  styleUrl: './gis-toolbar.scss',
})
export class GisToolbar {
  readonly provinceOptions = input.required<readonly GisOption[]>();
  readonly wardOptions = input.required<readonly GisOption[]>();
  readonly provinceFilter = input.required<string>();
  readonly wardFilter = input.required<string>();
  readonly chip = input.required<GisChip>();
  readonly searchQuery = input.required<string>();
  readonly searchResults = input.required<readonly GisSearchResult[]>();
  readonly searchOpen = input.required<boolean>();
  readonly regionsError = input<string>('');

  readonly provinceChange = output<string>();
  readonly wardChange = output<string>();
  readonly chipChange = output<GisChip>();
  readonly searchChange = output<string>();
  readonly searchSelect = output<GisSearchResult>();
  readonly searchClose = output<void>();
  readonly fullExtent = output<void>();

  protected readonly chips = CHIPS;

  protected onProvince(event: Event): void {
    this.provinceChange.emit((event.target as HTMLSelectElement).value);
  }

  protected onWard(event: Event): void {
    this.wardChange.emit((event.target as HTMLSelectElement).value);
  }

  protected onSearch(event: Event): void {
    this.searchChange.emit((event.target as HTMLInputElement).value);
  }

  /** Enter chọn gợi ý đầu tiên — thao tác nhanh bằng bàn phím (HC-06). */
  protected onSearchEnter(): void {
    const [first] = this.searchResults();
    if (first) this.searchSelect.emit(first);
  }
}
