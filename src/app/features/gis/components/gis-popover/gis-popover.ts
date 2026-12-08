import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';
import { Router } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { Auth } from '../../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import { EntityLink } from '../../../../shared/components/entity-link/entity-link';
import { GIS_SEVERITY_LABELS } from '../../../../shared/gis/gis-style';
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
 * FR-027/028: chỉ hiện mức lỗi và thao tác chi tiết được phép.
 */
@Component({
  selector: 'app-gis-popover',
  imports: [EntityLink, NzButtonModule, NzIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gis-popover.html',
  styleUrl: './gis-popover.scss',
})
export class GisPopover {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly view = input.required<GisPopoverView>();
  readonly categoryReady = input(true);
  readonly closed = output<void>();
  readonly openingDetail = output<void>();
  protected readonly severityLabels = GIS_SEVERITY_LABELS;
  protected readonly level = computed(() => this.view().level);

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

  protected readonly canOpenLines = computed(
    () =>
      Boolean(this.line() || this.span()?.lineId) &&
      canAccess(this.auth.user()?.role, ROUTE_ROLES.lineManagement),
  );

  protected openDetail(): void {
    const view = this.view();
    if (view.kind === 'tower') {
      this.openingDetail.emit();
      void this.router.navigate(['/towers', view.id]);
      return;
    }
    if (!this.canOpenLines()) return;
    this.openingDetail.emit();
    const id = view.kind === 'line' ? view.id : view.lineId;
    const extras = view.kind === 'span' ? { queryParams: { span: view.id } } : {};
    void this.router.navigate(['/lines', id], extras);
  }

  /** Đưa focus vào popover khi mở để Esc / Tab dùng được ngay (HC-06). */
  focus(): void {
    this.host.nativeElement.querySelector<HTMLElement>('.gis-popover')?.focus();
  }
}
