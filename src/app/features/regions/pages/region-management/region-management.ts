import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal, ViewEncapsulation } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import {
  isLevel1RegionType,
  REGION_TYPE_CITY,
  REGION_TYPE_WARD,
  RegionLookup,
  RegionUpsertRequest,
} from '../../../../models/assets.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';

type RegionStatusFilter = '' | 'active' | 'inactive';

@Component({
  selector: 'app-region-management',
  imports: [FeedbackToast, ReactiveFormsModule, RouterLink, Pagination],
  templateUrl: './region-management.html',
  styleUrl: './region-management.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegionManagement {
  private readonly api = inject(RegionsApi);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly activeCities = signal<readonly RegionLookup[]>([]);
  protected readonly cityLoadError = signal('');
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly busy = signal(false);
  protected readonly statusBusy = signal(false);
  protected readonly error = signal('');
  protected readonly formError = signal('');

  protected readonly search = signal('');
  protected readonly statusFilter = signal<RegionStatusFilter>('');
  protected readonly hasActiveFilters = computed(() =>
    Boolean(this.search().trim() || this.statusFilter()),
  );

  protected readonly page = signal(1);
  protected readonly pageSize = signal(10);
  protected readonly skeletonRows = Array.from({ length: 8 }, (_, i) => i + 1);

  protected readonly detailRegion = signal<RegionLookup | null>(null);
  protected readonly modalOpen = signal(false);
  protected readonly editing = signal<RegionLookup | null>(null);

  protected readonly filteredRegions = computed(() => {
    const term = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return this.regions().filter((region) => {
      const haystack = `${region.code ?? ''} ${region.name} ${region.description ?? ''}`.toLowerCase();
      const matchSearch = !term || haystack.includes(term);
      const isActive = region.isActive !== false;
      const matchStatus = !status || (status === 'active' ? isActive : !isActive);
      return matchSearch && matchStatus;
    });
  });

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredRegions().length / this.pageSize())),
  );

  protected readonly paginatedRegions = computed(() => {
    const p = this.page();
    const s = this.pageSize();
    return this.filteredRegions().slice((p - 1) * s, p * s);
  });

  protected readonly form = this.fb.nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(50)]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['', [Validators.maxLength(500)]],
  });

  constructor() {
    this.load();
  }

  protected load(): void {
    this.fetching.set(true);
    this.error.set('');
    this.cityLoadError.set('');

    this.api
      .listAll({ includeInactive: true, type: REGION_TYPE_WARD, refresh: true })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.initialLoading.set(false);
          this.fetching.set(false);
        }),
      )
      .subscribe({
        next: (items) =>
          this.regions.set(items.filter((region) => !isLevel1RegionType(region.type))),
        error: (err: unknown) => {
          this.error.set(describeHttpError(err, 'Không thể tải danh sách khu vực.'));
        },
      });

    this.api
      .listAll({ type: REGION_TYPE_CITY, refresh: true })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (cities) => this.activeCities.set(cities.filter((city) => city.isActive !== false)),
        error: (err: unknown) => {
          this.activeCities.set([]);
          this.cityLoadError.set(
            describeHttpError(err, 'Không thể tải thông tin Thành phố/Tỉnh cấp cha.'),
          );
        },
      });
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.search.set(target?.value ?? '');
    this.page.set(1);
  }

  protected onStatusEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.statusFilter.set((target?.value ?? '') as RegionStatusFilter);
    this.page.set(1);
  }

  protected clearFilters(): void {
    this.search.set('');
    this.statusFilter.set('');
    this.page.set(1);
  }

  protected isRegionActive(region: RegionLookup): boolean {
    return region.isActive !== false;
  }

  protected statusLabel(region: RegionLookup): string {
    return this.isRegionActive(region) ? 'Hoạt động' : 'Ngừng hoạt động';
  }

  protected statusColorClass(region: RegionLookup): string {
    return this.isRegionActive(region) ? 'text-emerald-600 font-medium' : 'text-amber-700 font-medium';
  }

  protected openDetail(region: RegionLookup): void {
    this.detailRegion.set(region);
  }

  protected closeDetail(): void {
    this.detailRegion.set(null);
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formError.set('');
    this.form.reset({ code: '', name: '', description: '' });
    this.modalOpen.set(true);
  }

  protected openEdit(region: RegionLookup): void {
    this.editing.set(region);
    this.formError.set('');
    this.form.reset({
      code: region.code ?? '',
      name: region.name,
      description: region.description ?? '',
    });
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    if (this.busy()) return;
    this.modalOpen.set(false);
    this.editing.set(null);
  }

  protected save(): void {
    if (this.busy()) return;
    this.formError.set('');
    const raw = this.form.getRawValue();
    const code = raw.code.trim();
    const name = raw.name.trim();
    const description = raw.description.trim();

    if (this.form.invalid || !code || !name) {
      this.form.markAllAsTouched();
      this.formError.set(!code ? 'Vui lòng nhập mã khu vực.' : 'Vui lòng nhập tên khu vực.');
      return;
    }

    const current = this.editing();
    const resolved = this.resolveParentId(current);
    if (resolved.error || !resolved.parentId) {
      this.formError.set(resolved.error ?? 'Không xác định được khu vực cấp cha.');
      return;
    }

    const payload: RegionUpsertRequest = {
      code,
      name,
      description: description || null,
      type: REGION_TYPE_WARD,
      parentId: resolved.parentId,
    };

    this.busy.set(true);
    const request$ = current ? this.api.update(current.id, payload) : this.api.create(payload);

    request$
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (saved) => {
          if (current) {
            this.regions.update((list) => list.map((item) => (item.id === current.id ? { ...item, ...saved } : item)));
            this.toast.success(`Đã cập nhật khu vực ${saved.name || name}.`);
          } else {
            this.regions.update((list) => [{ ...saved, isActive: saved.isActive ?? true }, ...list]);
            this.toast.success(`Đã tạo khu vực ${saved.name || name} thành công.`);
          }
          this.modalOpen.set(false);
          this.editing.set(null);
        },
        error: (err: unknown) => {
          this.formError.set(
            describeHttpError(err, current ? 'Không thể cập nhật khu vực.' : 'Không thể tạo khu vực mới.'),
          );
        },
      });
  }

  protected toggleStatus(region: RegionLookup): void {
    if (this.statusBusy()) return;
    const nextActive = !this.isRegionActive(region);
    this.statusBusy.set(true);
    this.api
      .setStatus(region.id, nextActive)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.statusBusy.set(false)),
      )
      .subscribe({
        next: (updated) => {
          const merged: RegionLookup = { ...region, ...updated, isActive: nextActive };
          this.regions.update((list) => list.map((item) => (item.id === region.id ? merged : item)));
          if (this.detailRegion()?.id === region.id) {
            this.detailRegion.set(merged);
          }
          this.toast.success(
            nextActive
              ? `Đã kích hoạt lại khu vực ${region.name}.`
              : `Đã ngừng hoạt động khu vực ${region.name}.`,
          );
        },
        error: (err: unknown) => {
          this.toast.error(
            describeHttpError(
              err,
              nextActive ? 'Không thể kích hoạt lại khu vực.' : 'Không thể ngừng hoạt động khu vực.',
            ),
          );
        },
      });
  }

  private resolveParentId(current: RegionLookup | null): {
    readonly parentId?: string;
    readonly error?: string;
  } {
    if (current?.parentId) return { parentId: current.parentId };
    if (this.cityLoadError()) return { error: this.cityLoadError() };
    const cities = this.activeCities();
    if (cities.length === 0) {
      return { error: 'Chưa có Thành phố/Tỉnh đang hoạt động để gắn khu vực cấp Phường.' };
    }
    if (cities.length > 1) {
      return {
        error: 'Hệ thống đang có nhiều hơn 1 Thành phố đang hoạt động, không thể tự động gán khu vực cấp cha.',
      };
    }
    return { parentId: cities[0].id };
  }
}
