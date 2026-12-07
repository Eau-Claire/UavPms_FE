import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { Auth } from '../../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import { EntityLink } from '../../../../shared/components/entity-link/entity-link';
import { statusTone } from '../../../../shared/status/status';
import type {
  GisLinePopover,
  GisPopoverView,
  GisSpanPopover,
  GisTowerPopover,
} from '../../data-access/gis-map-view';

const DIALOG_LABELS: Readonly<Record<GisPopoverView['kind'], string>> = {
  tower: 'Thông tin cột',
  span: 'Thông tin khoảng cột',
  line: 'Thông tin tuyến',
};

/**
 * FE-REQ-207-gis-anchor FR-014 — popover duy nhất trong khung bản đồ (`role="dialog"`, Esc đóng).
 * Nút chi tiết chỉ hiện khi role vào được trang đích; mã thực thể qua `app-entity-link` (FR-025).
 */
@Component({
  selector: 'app-gis-popover',
  imports: [EntityLink, NzIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-popover.html',
  styleUrl: './gis-popover.scss',
})
export class GisPopover {
  private readonly auth = inject(Auth);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly view = input.required<GisPopoverView>();
  readonly closed = output<void>();
  readonly fitLine = output<string>();

  protected readonly dialogLabel = computed(() => DIALOG_LABELS[this.view().kind]);
  protected readonly tower = computed<GisTowerPopover | null>(() => {
    const view = this.view();
    return view.kind === 'tower' ? view : null;
  });
  protected readonly span = computed<GisSpanPopover | null>(() => {
    const view = this.view();
    return view.kind === 'span' ? view : null;
  });
  protected readonly line = computed<GisLinePopover | null>(() => {
    const view = this.view();
    return view.kind === 'line' ? view : null;
  });

  protected readonly canOpenLines = computed(() =>
    canAccess(this.auth.user()?.role, ROUTE_ROLES.lineManagement),
  );

  protected toneClass(status: string | null): string {
    return status ? `tone-${statusTone(status)}` : '';
  }

  /** Đưa focus vào popover khi mở để Esc / Tab dùng được ngay (HC-06). */
  focus(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.gis-popover')?.focus();
  }
}
