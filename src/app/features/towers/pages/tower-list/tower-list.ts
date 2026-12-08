import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize, firstValueFrom, Subscription } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup, TowerPage, TowerSummary, TowerUpsertRequest } from '../../../../models/assets.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { TowerFormDialog } from '../../components/tower-form-dialog/tower-form-dialog';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import {
  buildCleanImportFile,
  buildTowerSampleXlsx,
  parseTowerImportFile,
  RawTowerImportRow,
  ValidatedTowerImportRow,
  towerImportKey,
  validateTowerImportRows,
} from '../../data-access/tower-excel-import';
import { canManageInfrastructure } from '../../data-access/tower-labels';
import { apiErrorMessage, apiErrorStatus, towerApiErrorMessage, TowersApi } from '../../data-access/towers-api';

const EMPTY_PAGE: TowerPage = { items: [], pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 } };
const CACHE_TTL_MS = 60_000;
const SEARCH_DEBOUNCE_MS = 300;
/** BE giới hạn `pageSize <= 100` (HC-04). */
const IMPORT_LOOKUP_PAGE_SIZE = 100;

interface CachedTowerPage {
  readonly data: TowerPage;
  readonly cachedAt: number;
}

@Component({
  selector: 'app-tower-list',
  imports: [FeedbackToast, DecimalPipe, RouterLink, Pagination, TowerFormDialog],
  templateUrl: './tower-list.html',
  styleUrl: './tower-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:keydown.escape)': 'onEscapeKey()',
  },
})
export class TowerList implements OnDestroy {
  private readonly api = inject(TowersApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly linesApi = inject(LinesApi);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);

  private activeLoadSub: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pageCache = new Map<string, CachedTowerPage>();

  protected readonly canManage = computed(() => canManageInfrastructure(this.auth.user()?.role));
  protected readonly skeletonRows = readonlyRange(10);

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly linesError = signal('');
  protected readonly result = signal<TowerPage>(EMPTY_PAGE);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loadError = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(10);

  protected readonly search = signal('');
  protected readonly regionId = signal('');
  protected readonly lineId = signal('');
  protected readonly statusFilter = signal<'' | 'active' | 'inactive'>('');

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<TowerSummary | null>(null);
  protected readonly saving = signal(false);
  protected readonly formError = signal('');

  protected readonly importing = signal(false);
  protected readonly importParsing = signal(false);
  protected readonly importPreviewOpen = signal(false);
  protected readonly importFileName = signal('');
  protected readonly importRawRows = signal<readonly RawTowerImportRow[]>([]);
  protected readonly importExistingKeys = signal<ReadonlySet<string>>(new Set());

  protected readonly importPreviewRows = computed<readonly ValidatedTowerImportRow[]>(() =>
    validateTowerImportRows(this.importRawRows(), this.lines(), this.importExistingKeys()),
  );
  protected readonly importValidRows = computed<readonly ValidatedTowerImportRow[]>(() =>
    this.importPreviewRows().filter((row) => row.isValid),
  );
  protected readonly importInvalidCount = computed(
    () => this.importPreviewRows().length - this.importValidRows().length,
  );

  protected readonly hasActiveFilters = computed(() =>
    Boolean(this.search().trim() || this.regionId() || this.lineId() || this.statusFilter()),
  );

  protected readonly displayedItems = computed<readonly TowerSummary[]>(() => {
    const items = this.result().items;
    const status = this.statusFilter();
    if (!status) return items;
    const expectActive = status === 'active';
    return items.filter((t) => (t.isActive !== false) === expectActive);
  });

  private readonly regionNames = computed(() => new Map(this.regions().map((region) => [region.id, region.name])));

  constructor() {
    this.regionsApi.getAll().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (regions) => this.regions.set(regions),
      error: () => this.regions.set([]),
    });

    // FE-REQ-207 Q-A: link vùng từ /gis (`/towers?regionId=`) mở danh sách đã lọc sẵn (link tạm tới FE-REQ-209).
    const initialRegionId = this.route.snapshot.queryParamMap.get('regionId');
    if (initialRegionId) this.regionId.set(initialRegionId);

    this.loadLines();
    this.load(1);
  }

  /** Tuyến dùng cho bộ lọc, form và đối chiếu import; lỗi được báo thật (không giả "không có tuyến"). */
  protected loadLines(): void {
    this.linesError.set('');
    this.linesApi
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (lines) => this.lines.set(lines),
        error: (error: unknown) => this.linesError.set(describeHttpError(error, 'Không thể tải danh sách đường dây.')),
      });
  }

  ngOnDestroy(): void {
    this.activeLoadSub?.unsubscribe();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  private getCacheKey(targetPage: number): string {
    return `${this.regionId()}|${this.lineId()}|${this.statusFilter()}|${this.search().trim().toLowerCase()}|${targetPage}|${this.pageSize()}`;
  }

  protected towerStatusLabel(tower: TowerSummary): string {
    return tower.isActive === false ? 'Ngừng hoạt động' : 'Hoạt động';
  }

  protected towerStatusClass(tower: TowerSummary): string {
    return tower.isActive === false ? 'text-amber-700 font-medium' : 'text-emerald-600 font-medium';
  }

  protected regionName(tower: TowerSummary): string {
    return tower.regionName || this.regionNames().get(tower.regionId) || '—';
  }

  protected displayRegion(tower: TowerSummary): string {
    const name = this.regionName(tower);
    return name
      .replace(/^Phường\s+/i, 'P. ')
      .replace(/,\s*Quận\s+/i, ', Q. ')
      .replace(/,\s*TP\.\s*/i, ', ');
  }

  protected lineLabel(tower: TowerSummary): string {
    return tower.transmissionLineCode || '—';
  }

  protected displayTowerType(type?: string | null): string {
    if (!type) return '—';
    const lower = type.toLowerCase();
    if (lower.includes('bu-lông') || lower.includes('bu lông')) return 'Thép bu-lông';
    if (lower.includes('đơn thân')) return 'Thép đơn thân';
    return type;
  }

  protected displayAddress(address?: string | null): string {
    if (!address) return '—';
    return address.replace(/,\s*(TP\.\s*Hồ Chí Minh|TP\.HCM|Thành phố Hồ Chí Minh)$/i, '');
  }

  protected refresh(): void {
    this.pageCache.clear();
    this.load(this.page(), { forceRefresh: true });
  }

  protected load(targetPage = this.page(), options: { forceRefresh?: boolean } = {}): void {
    const cacheKey = this.getCacheKey(targetPage);
    if (!options.forceRefresh) {
      const cached = this.pageCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
        this.activeLoadSub?.unsubscribe();
        this.fetching.set(false);
        this.loadError.set('');
        this.page.set(cached.data.pagination.page);
        this.result.set(cached.data);
        return;
      }
    }

    this.activeLoadSub?.unsubscribe();
    this.fetching.set(true);
    this.loadError.set('');

    const status = this.statusFilter();
    const isActiveParam = status === 'active' ? true : status === 'inactive' ? false : undefined;

    this.activeLoadSub = this.api
      .list({
        page: targetPage,
        pageSize: this.pageSize(),
        regionId: this.regionId() || undefined,
        transmissionLineId: this.lineId() || undefined,
        search: this.search().trim() || undefined,
        includeInactive: true,
        isActive: isActiveParam,
      })
      .subscribe({
        next: (data) => {
          this.pageCache.set(cacheKey, { data, cachedAt: Date.now() });
          this.page.set(data.pagination.page);
          this.result.set(data);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (error: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.loadError.set(
            apiErrorStatus(error) === 403
              ? 'Bạn không có quyền xem danh sách vị trí cột.'
              : apiErrorMessage(error, 'Không thể tải danh sách vị trí cột.'),
          );
        },
      });
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.search.set(target?.value ?? '');
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      this.load(1);
    }, SEARCH_DEBOUNCE_MS);
  }

  protected onRegionEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.regionId.set(target?.value ?? '');
    this.load(1);
  }

  protected onLineEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.lineId.set(target?.value ?? '');
    this.load(1);
  }

  protected onStatusEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.statusFilter.set((target?.value ?? '') as '' | 'active' | 'inactive');
    this.load(1);
  }

  protected goToPage(targetPage: number): void {
    const clamped = Math.max(1, targetPage);
    if (clamped === this.page()) return;
    this.load(clamped);
  }

  protected resetFilters(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.search.set('');
    this.regionId.set('');
    this.lineId.set('');
    this.statusFilter.set('');
    this.load(1);
  }

  protected openCreate(): void {
    this.editing.set(null);
    this.formError.set('');
    this.formOpen.set(true);
  }

  protected openEdit(tower: TowerSummary): void {
    this.editing.set(tower);
    this.formError.set('');
    this.formOpen.set(true);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
    this.editing.set(null);
  }

  protected save(request: TowerUpsertRequest): void {
    const current = this.editing();
    this.saving.set(true);
    this.formError.set('');
    const request$ = current ? this.api.update(current.id, request) : this.api.create(request);
    request$.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.closeForm();
        this.toast.success(current ? 'Đã cập nhật vị trí cột thành công.' : 'Đã thêm vị trí cột thành công.');
        this.pageCache.clear();
        this.load(this.page(), { forceRefresh: true });
      },
      error: (error: unknown) =>
        this.formError.set(towerApiErrorMessage(error, current ? 'Không thể cập nhật vị trí cột.' : 'Không thể tạo vị trí cột.')),
    });
  }

  protected downloadImportTemplate(): void {
    const blob = buildTowerSampleXlsx(this.lines());
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'mau-nhap-cot-dien.xlsx';
    anchor.click();
    URL.revokeObjectURL(url);
  }

  protected async importFile(event: Event): Promise<void> {
    const inputElement = event.target as HTMLInputElement;
    const file = inputElement.files?.[0];
    inputElement.value = '';
    if (!file) return;

    if (!/\.(xlsx|csv)$/i.test(file.name)) {
      this.toast.error('Vui lòng chọn tệp Excel (.xlsx) hoặc CSV (.csv).');
      return;
    }

    this.importParsing.set(true);
    try {
      const rows = await parseTowerImportFile(file);
      if (!rows.length) {
        this.toast.warning('Tệp không có dòng dữ liệu nào để xem trước.');
        return;
      }

      const existingKeys = await this.loadExistingTowerKeys();
      this.importExistingKeys.set(existingKeys);
      this.importFileName.set(file.name);
      this.importRawRows.set(rows);
      this.importPreviewOpen.set(true);
    } catch (error: unknown) {
      // Lỗi đọc tệp là Error; lỗi tải danh sách cột là HttpErrorResponse.
      const message = error instanceof Error ? error.message : describeHttpError(error, 'Không thể đọc tệp Excel.');
      this.toast.error(message);
    } finally {
      this.importParsing.set(false);
    }
  }

  protected removeImportRow(rowNumber: number): void {
    this.importRawRows.update((rows) => rows.filter((row) => row.rowNumber !== rowNumber));
  }

  protected removeAllInvalidImportRows(): void {
    const validRowNumbers = new Set(this.importValidRows().map((row) => row.rowNumber));
    this.importRawRows.update((rows) => rows.filter((row) => validRowNumbers.has(row.rowNumber)));
  }

  protected closeImportPreview(): void {
    if (this.importing()) return;
    this.importPreviewOpen.set(false);
    this.importRawRows.set([]);
    this.importFileName.set('');
  }

  protected onEscapeKey(): void {
    if (this.importPreviewOpen()) {
      this.closeImportPreview();
    }
  }

  protected confirmImport(): void {
    const validRows = this.importValidRows();
    if (!validRows.length || this.importing()) return;

    const cleanFile = buildCleanImportFile(validRows);
    this.importing.set(true);
    this.api
      .import(cleanFile)
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.importing.set(false)))
      .subscribe({
        next: (result) => {
          this.importPreviewOpen.set(false);
          this.importRawRows.set([]);
          this.importFileName.set('');
          this.toast.success(
            `Đã nhập ${result.importedCount} vị trí cột, bỏ qua ${result.skippedCount} dòng không hợp lệ hoặc trùng mã.`,
          );
          this.pageCache.clear();
          this.load(1, { forceRefresh: true });
        },
        error: (error: unknown) => {
          this.toast.error(towerApiErrorMessage(error, 'Không thể nhập tệp Excel.'));
        },
      });
  }

  /**
   * Khóa `(tuyến, mã cột)` đã có để cảnh báo trùng khi xem trước. Lỗi tải được ném ra để `importFile`
   * báo cho người dùng — không đoán danh sách rỗng (BE vẫn chặn trùng khi nhập).
   */
  private async loadExistingTowerKeys(): Promise<ReadonlySet<string>> {
    const keys = new Set<string>();
    let page = 1;
    let totalPages = 1;
    while (page <= totalPages) {
      const result = await firstValueFrom(this.api.list({ page, pageSize: IMPORT_LOOKUP_PAGE_SIZE, includeInactive: true }));
      for (const tower of result.items) {
        if (tower.transmissionLineId) keys.add(towerImportKey(tower.transmissionLineId, tower.towerCode));
      }
      totalPages = result.pagination.totalPages;
      page++;
    }
    return keys;
  }
}

function readonlyRange(count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}
