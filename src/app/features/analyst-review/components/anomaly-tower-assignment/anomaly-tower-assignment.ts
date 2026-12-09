import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { finalize, Subscription } from 'rxjs';
import { SpanSummary } from '../../../../models/lines.models';
import { MissionTarget } from '../../../../models/missions.models';
import { MissionSpan } from '../../../../models/projects.models';
import {
  AnomalyApi,
  AnomalyAssetType,
  AnomalyTowerAssignment,
  anomalyErrorMessage,
  TowerLookupItem,
} from '../../data-access/anomaly-api';

interface AssignableOption {
  readonly id: string;
  readonly code: string;
  readonly sequence: number | null;
  readonly isSelected: boolean;
}

/**
 * Gắn cột điện hoặc khoảng cột cho phát hiện AI / báo lỗi hiện trường (`PUT /anomalies/{id}/tower`).
 * Hỗ trợ tìm trong phạm vi nhiệm vụ hoặc tra cứu toàn vùng khi không có nhiệm vụ.
 */
@Component({
  selector: 'app-anomaly-tower-assignment',
  imports: [NzIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closeDropdown()',
  },
  template: `
    <section
      class="tower-assign"
      [class.tower-assign-required]="highlight()"
      aria-labelledby="tower-assign-title"
    >
      <div class="tower-assign-head">
        <h3 id="tower-assign-title" class="info-section-title">Tài sản liên kết</h3>
        @if (hasAssignedAsset()) {
          <span class="tower-current">
            <span nz-icon nzType="environment" aria-hidden="true"></span>
            {{ currentAssetLabel() }}
          </span>
        } @else {
          <span class="tower-missing">
            <span nz-icon nzType="warning" aria-hidden="true"></span>
            Chưa gắn cột điện / khoảng cột
          </span>
        }
      </div>

      @if (highlight()) {
        <p class="tower-assign-hint" role="alert">
          Vui lòng chọn cột điện hoặc khoảng cột để gắn cho bất thường trước khi xác nhận.
        </p>
      }

      @if (!disabled()) {
        <div class="asset-type-switch" role="group" aria-label="Loại tài sản gắn kết">
          <button
            type="button"
            data-asset-type="Tower"
            class="asset-type-btn"
            [class.is-active]="activeAssetType() === 'Tower'"
            [attr.aria-pressed]="activeAssetType() === 'Tower'"
            [disabled]="busy()"
            (click)="switchAssetType('Tower')"
          >
            Vị trí cột
          </button>
          <button
            type="button"
            data-asset-type="Span"
            class="asset-type-btn"
            [class.is-active]="activeAssetType() === 'Span'"
            [attr.aria-pressed]="activeAssetType() === 'Span'"
            [disabled]="busy()"
            (click)="switchAssetType('Span')"
          >
            Khoảng cột
          </button>
        </div>

        <div class="tower-picker">
          <label class="tower-picker-label" for="tower-mission-select-trigger">
            {{ activeAssetType() === 'Span' ? 'Chọn khoảng cột' : 'Chọn cột điện' }}
          </label>
          <button
            id="tower-mission-select-trigger"
            type="button"
            class="tower-select-trigger"
            aria-haspopup="listbox"
            [attr.aria-expanded]="dropdownOpen()"
            [disabled]="busy() || isLoadingList()"
            (click)="toggleDropdown()"
          >
            <span class="tower-select-value">
              @if (isLoadingList()) {
                {{ activeAssetType() === 'Span' ? 'Đang tải danh sách khoảng cột' : 'Đang tải danh sách cột điện' }}
              } @else if (busy()) {
                Đang cập nhật tài sản gắn kết
              } @else if (activeTriggerValue(); as currentVal) {
                {{ currentVal }}
              } @else {
                {{ activeAssetType() === 'Span' ? 'Chọn khoảng cột' : 'Chọn cột điện' }}
              }
            </span>
            <span
              class="tower-select-caret"
              nz-icon
              [nzType]="isLoadingList() || busy() ? 'loading' : 'down'"
              aria-hidden="true"
            ></span>
          </button>

          @if (dropdownOpen()) {
            <div class="tower-dropdown-panel">
              <div class="tower-dropdown-search">
                <span nz-icon nzType="search" aria-hidden="true"></span>
                <input
                  id="tower-mission-search-input"
                  type="search"
                  [placeholder]="activeAssetType() === 'Span' ? 'Tìm theo mã khoảng cột' : 'Tìm theo mã cột'"
                  [attr.aria-label]="activeAssetType() === 'Span' ? 'Tìm khoảng cột' : 'Tìm cột điện'"
                  [value]="filterQuery()"
                  (input)="onFilterInput($event)"
                  (keydown.enter)="$event.preventDefault()"
                />
              </div>

              @if (searchingFallback()) {
                <p class="tower-assign-meta">Đang tìm kiếm dữ liệu...</p>
              } @else if (filteredOptions().length) {
                <ul
                  class="tower-dropdown-list"
                  role="listbox"
                  [attr.aria-label]="activeAssetType() === 'Span' ? 'Danh sách khoảng cột' : 'Danh sách cột điện'"
                >
                  @for (option of filteredOptions(); track option.id) {
                    <li role="presentation">
                      <button
                        type="button"
                        role="option"
                        class="tower-dropdown-option"
                        [class.is-selected]="option.isSelected"
                        [attr.aria-selected]="option.isSelected"
                        [disabled]="busy()"
                        (click)="selectOption(option)"
                      >
                        <span class="tower-option-main">
                          <strong>{{ option.code }}</strong>
                          @if (option.sequence !== null && option.sequence !== undefined) {
                            <small>Thứ tự #{{ option.sequence }}</small>
                          }
                        </span>
                        @if (option.isSelected) {
                          <span class="tower-tag">Đang gắn</span>
                        }
                      </button>
                    </li>
                  }
                </ul>
              } @else {
                <p class="tower-assign-meta">
                  {{
                    activeAssetType() === 'Span'
                      ? 'Không có khoảng cột phù hợp.'
                      : 'Không có cột điện phù hợp.'
                  }}
                </p>
              }
            </div>
          }
        </div>
      }

      @if (message(); as msg) {
        <p class="tower-assign-message" [class.is-error]="messageIsError()" role="status">{{ msg }}</p>
      }
    </section>
  `,
  styles: `
    .tower-assign { display: grid; gap: 10px; padding: 12px; border: 1px solid #cbd5e1; border-radius: 4px; background: #f8fafc; }
    .tower-assign-required { border-color: #f59e0b; background: #fffbeb; }
    .tower-assign-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .tower-assign-head .info-section-title { margin: 0; }
    .tower-current { font-weight: 700; color: #164397; display: inline-flex; gap: 4px; align-items: center; }
    .tower-missing { font-weight: 700; color: #b45309; display: inline-flex; gap: 4px; align-items: center; }
    .tower-assign-hint { margin: 0; font-size: 13px; color: #92400e; }
    .tower-assign-meta { margin: 0; padding: 8px 10px; font-size: 12px; color: #475569; }
    .asset-type-switch { display: inline-grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 2px; background: #e2e8f0; border-radius: 4px; }
    .asset-type-btn { height: 30px; padding: 0 10px; border: 0; border-radius: 3px; background: transparent; color: #475569; font-size: 12.5px; font-weight: 500; cursor: pointer; }
    .asset-type-btn.is-active { background: #ffffff; color: #164397; font-weight: 600; }
    .asset-type-btn:focus-visible { outline: 2px solid #164397; outline-offset: 1px; }
    .tower-picker { position: relative; display: grid; gap: 6px; }
    .tower-picker-label { font-size: 12px; font-weight: 600; color: #334155; }
    .tower-select-trigger {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      height: 36px;
      padding: 0 12px;
      border-radius: 4px;
      border: 1px solid #788699;
      background: #ffffff;
      color: #0f172a;
      font-size: 13px;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
    }
    .tower-select-trigger:disabled { opacity: 0.6; cursor: not-allowed; }
    .tower-select-trigger:focus-visible { outline: 2px solid #164397; outline-offset: 2px; }
    .tower-select-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tower-select-caret { flex-shrink: 0; color: #64748b; font-size: 12px; }
    .tower-dropdown-panel {
      display: grid;
      gap: 6px;
      padding: 8px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
    }
    .tower-dropdown-search {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 32px;
      padding: 0 10px;
      border: 1px solid #788699;
      border-radius: 4px;
      background: #ffffff;
      color: #64748b;
    }
    .tower-dropdown-search input {
      flex: 1;
      min-width: 0;
      border: none;
      background: transparent;
      color: #0f172a;
      font-size: 13px;
      outline: none;
    }
    .tower-dropdown-list {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 210px;
      overflow-y: auto;
      display: grid;
      gap: 4px;
    }
    .tower-dropdown-option {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 10px;
      border: 1px solid transparent;
      border-radius: 4px;
      background: #ffffff;
      color: #0f172a;
      text-align: left;
      cursor: pointer;
      font-size: 13px;
    }
    .tower-dropdown-option:hover:not(:disabled) { background: #edf2fa; }
    .tower-dropdown-option.is-selected { background: #ebf2fc; border-color: #9bb9e8; }
    .tower-dropdown-option:focus-visible { outline: 2px solid #164397; outline-offset: -2px; }
    .tower-option-main { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
    .tower-option-main strong { font-weight: 600; color: #0f172a; }
    .tower-option-main small { font-size: 12px; color: #64748b; }
    .tower-tag { font-size: 11px; font-weight: 600; color: #15803d; flex-shrink: 0; }
    .tower-assign-message { margin: 0; font-size: 13px; color: #15803d; }
    .tower-assign-message.is-error { color: #b91c1c; }
  `,
})
export class AnomalyTowerAssignmentPanel {
  private readonly api = inject(AnomalyApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private searchSub: Subscription | null = null;

  readonly anomalyId = input.required<string>();
  readonly targetAssetType = input<AnomalyAssetType | null>(null);
  readonly towerId = input<string | null>(null);
  readonly towerCode = input<string | null>(null);
  readonly spanId = input<string | null>(null);
  readonly spanCode = input<string | null>(null);
  readonly missionTowers = input<readonly MissionTarget[]>([]);
  readonly missionSpans = input<readonly MissionSpan[]>([]);
  readonly loadingTowers = input(false);
  readonly loadingSpans = input(false);
  readonly disabled = input(false);
  /** Set after the backend rejected a confirmation with `TOWER_REQUIRED`. */
  readonly highlight = input(false);

  readonly assigned = output<AnomalyTowerAssignment>();

  private readonly selectedAssetType = signal<AnomalyAssetType | null>(null);
  protected readonly dropdownOpen = signal(false);
  protected readonly filterQuery = signal('');
  protected readonly busy = signal(false);
  protected readonly searchingFallback = signal(false);
  protected readonly searchedTowers = signal<readonly TowerLookupItem[]>([]);
  protected readonly searchedSpans = signal<readonly SpanSummary[]>([]);
  protected readonly message = signal('');
  protected readonly messageIsError = signal(false);

  protected readonly activeAssetType = computed<AnomalyAssetType>(() => {
    const manual = this.selectedAssetType();
    if (manual) return manual;
    if (this.targetAssetType() === 'Span' || (!this.towerId() && Boolean(this.spanId()))) {
      return 'Span';
    }
    return 'Tower';
  });

  protected readonly hasAssignedAsset = computed(
    () => Boolean(this.towerId()) || Boolean(this.spanId()),
  );

  protected readonly currentAssetLabel = computed(() => {
    if (this.targetAssetType() === 'Span' || (!this.towerId() && this.spanId())) {
      return this.spanCode() || 'Đã gắn khoảng cột';
    }
    return this.towerCode() || 'Đã gắn cột (chưa có mã)';
  });

  protected readonly activeTriggerValue = computed(() => {
    if (this.activeAssetType() === 'Span') {
      return this.spanId() ? (this.spanCode() || 'Đã gắn khoảng cột') : '';
    }
    return this.towerId() ? (this.towerCode() || 'Đã gắn cột') : '';
  });

  protected readonly isLoadingList = computed(() =>
    this.activeAssetType() === 'Span' ? this.loadingSpans() : this.loadingTowers(),
  );

  protected readonly filteredOptions = computed<readonly AssignableOption[]>(() => {
    const query = this.filterQuery().trim().toLowerCase();
    if (this.activeAssetType() === 'Span') {
      const source = this.missionSpans().length
        ? this.missionSpans().map((span) => ({
            id: span.spanId,
            code: span.spanCode,
            sequence: span.sequenceOrder ?? null,
          }))
        : this.searchedSpans().map((span) => ({
            id: span.id,
            code: span.spanCode,
            sequence: span.sequenceOrder ?? null,
          }));
      return source
        .sort((a, b) => (a.sequence ?? 9999) - (b.sequence ?? 9999))
        .filter((item) => !query || item.code.toLowerCase().includes(query))
        .map((item) => ({ ...item, isSelected: item.id === this.spanId() }));
    }

    const source = this.missionTowers().length
      ? this.missionTowers().map((tower) => ({
          id: tower.towerId,
          code: tower.towerCode || 'Cột điện',
          sequence: tower.sequence ?? null,
        }))
      : this.searchedTowers().map((tower) => ({
          id: tower.id,
          code: tower.towerCode || 'Cột điện',
          sequence: tower.sequenceOrder ?? null,
        }));

    return source
      .sort((a, b) => (a.sequence ?? 9999) - (b.sequence ?? 9999))
      .filter((item) => {
        if (!query) return true;
        const codeMatch = item.code.toLowerCase().includes(query);
        const seqMatch = item.sequence !== null && String(item.sequence).includes(query);
        return codeMatch || seqMatch;
      })
      .map((item) => ({ ...item, isSelected: item.id === this.towerId() }));
  });

  constructor() {
    effect(() => {
      this.anomalyId();
      untracked(() => {
        this.selectedAssetType.set(null);
        this.dropdownOpen.set(false);
        this.filterQuery.set('');
        this.message.set('');
        this.searchedTowers.set([]);
        this.searchedSpans.set([]);
      });
    });

    this.destroyRef.onDestroy(() => this.searchSub?.unsubscribe());
  }

  protected switchAssetType(type: AnomalyAssetType): void {
    if (this.busy() || this.activeAssetType() === type) return;
    this.selectedAssetType.set(type);
    this.filterQuery.set('');
    this.dropdownOpen.set(false);
    this.message.set('');
  }

  protected toggleDropdown(): void {
    if (this.busy() || this.isLoadingList()) return;
    const willOpen = !this.dropdownOpen();
    this.dropdownOpen.set(willOpen);
    if (willOpen) {
      this.loadFallbackIfNeeded(this.filterQuery());
    }
  }

  protected closeDropdown(): void {
    this.dropdownOpen.set(false);
  }

  protected onDocumentClick(event: Event): void {
    if (!this.dropdownOpen()) return;
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.closeDropdown();
    }
  }

  protected onFilterInput(event: Event): void {
    const query = (event.target as HTMLInputElement | null)?.value ?? '';
    this.filterQuery.set(query);
    if (this.dropdownOpen()) {
      this.loadFallbackIfNeeded(query);
    }
  }

  protected selectOption(option: AssignableOption): void {
    this.closeDropdown();
    if (!option.id) return;
    if (this.activeAssetType() === 'Span') {
      if (option.id === this.spanId()) return;
      this.assignSpan(option.id);
      return;
    }
    if (option.id === this.towerId() && this.targetAssetType() !== 'Span') return;
    this.assignTower(option.id);
  }

  private loadFallbackIfNeeded(query: string): void {
    const type = this.activeAssetType();
    if (type === 'Span') {
      if (this.missionSpans().length > 0 || typeof this.api.searchSpans !== 'function') return;
      this.searchSub?.unsubscribe();
      this.searchingFallback.set(true);
      this.searchSub = this.api
        .searchSpans(query, 20)
        .pipe(
          takeUntilDestroyed(this.destroyRef),
          finalize(() => this.searchingFallback.set(false)),
        )
        .subscribe({
          next: (items) => this.searchedSpans.set(items),
          error: (err: unknown) =>
            this.showMessage(anomalyErrorMessage(err, 'Không thể tải danh sách khoảng cột.'), true),
        });
      return;
    }

    if (this.missionTowers().length > 0 || typeof this.api.searchTowers !== 'function') return;
    this.searchSub?.unsubscribe();
    this.searchingFallback.set(true);
    this.searchSub = this.api
      .searchTowers(query, 20)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.searchingFallback.set(false)),
      )
      .subscribe({
        next: (items) => this.searchedTowers.set(items),
        error: (err: unknown) =>
          this.showMessage(anomalyErrorMessage(err, 'Không thể tải danh sách cột điện.'), true),
      });
  }

  private assignTower(towerId: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    const target =
      this.targetAssetType() === 'Span' || Boolean(this.spanId())
        ? { targetAssetType: 'Tower' as const, towerId, spanId: null }
        : towerId;
    this.api
      .assignTower(this.anomalyId(), target)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.showMessage(`Đã gán cột ${result.towerCode || ''} cho bất thường.`, false);
          this.assigned.emit(result);
        },
        error: (err: unknown) =>
          this.showMessage(anomalyErrorMessage(err, 'Không thể gán cột điện.'), true),
      });
  }

  private assignSpan(spanId: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    this.api
      .assignTower(this.anomalyId(), { targetAssetType: 'Span', towerId: null, spanId })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.showMessage(`Đã gán khoảng cột ${result.spanCode || ''} cho bất thường.`, false);
          this.assigned.emit(result);
        },
        error: (err: unknown) =>
          this.showMessage(anomalyErrorMessage(err, 'Không thể gán khoảng cột.'), true),
      });
  }

  private showMessage(text: string, isError: boolean): void {
    this.message.set(text);
    this.messageIsError.set(isError);
  }
}
