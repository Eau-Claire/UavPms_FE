import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { finalize } from 'rxjs';
import { MissionTarget } from '../../../../models/missions.models';
import {
  AnomalyApi,
  AnomalyTowerAssignment,
  anomalyErrorMessage,
} from '../../data-access/anomaly-api';

/**
 * Gắn cột điện cho một phát hiện AI (`PUT /anomalies/{id}/tower`) từ danh sách cột
 * thuộc phạm vi nhiệm vụ (`MissionTargets`) qua dropdown có ô tìm kiếm bên trong.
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
        <h3 id="tower-assign-title" class="info-section-title">Cột điện liên kết</h3>
        @if (towerId()) {
          <span class="tower-current">
            <span nz-icon nzType="environment" aria-hidden="true"></span>
            {{ towerCode() || 'Đã gắn cột (chưa có mã)' }}
          </span>
        } @else {
          <span class="tower-missing">
            <span nz-icon nzType="warning" aria-hidden="true"></span>
            Chưa gắn cột điện
          </span>
        }
      </div>

      @if (highlight()) {
        <p class="tower-assign-hint" role="alert">
          Vui lòng chọn cột điện thuộc nhiệm vụ để gán cho bất thường bên dưới.
        </p>
      }

      @if (!disabled()) {
        <div class="tower-picker">
          <label class="tower-picker-label" for="tower-mission-select-trigger">
            Chọn cột điện trong nhiệm vụ
          </label>
          <button
            id="tower-mission-select-trigger"
            type="button"
            class="tower-select-trigger"
            aria-haspopup="listbox"
            [attr.aria-expanded]="dropdownOpen()"
            [disabled]="busy() || loadingTowers()"
            (click)="toggleDropdown()"
          >
            <span class="tower-select-value">
              @if (loadingTowers()) {
                Đang tải cột điện của nhiệm vụ
              } @else if (busy()) {
                Đang gán cột điện
              } @else if (towerId()) {
                {{ towerCode() || 'Đã gắn cột' }}
              } @else {
                Chọn cột điện trong phạm vi nhiệm vụ
              }
            </span>
            <span
              class="tower-select-caret"
              nz-icon
              [nzType]="loadingTowers() || busy() ? 'loading' : 'down'"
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
                  placeholder="Tìm theo mã cột trong nhiệm vụ"
                  aria-label="Tìm cột điện trong nhiệm vụ"
                  [value]="filterQuery()"
                  (input)="onFilterInput($event)"
                  (keydown.enter)="$event.preventDefault()"
                />
              </div>

              @if (filteredTowers().length) {
                <ul class="tower-dropdown-list" role="listbox" aria-label="Danh sách cột điện thuộc nhiệm vụ">
                  @for (tower of filteredTowers(); track tower.towerId) {
                    <li role="presentation">
                      <button
                        type="button"
                        role="option"
                        class="tower-dropdown-option"
                        [class.is-selected]="tower.towerId === towerId()"
                        [attr.aria-selected]="tower.towerId === towerId()"
                        [disabled]="busy()"
                        (click)="selectTower(tower)"
                      >
                        <span class="tower-option-main">
                          <strong>{{ tower.towerCode || 'Cột điện' }}</strong>
                          @if (tower.sequence !== null && tower.sequence !== undefined) {
                            <small>Thứ tự #{{ tower.sequence }}</small>
                          }
                        </span>
                        @if (tower.towerId === towerId()) {
                          <span class="tower-tag">Đang gắn</span>
                        }
                      </button>
                    </li>
                  }
                </ul>
              } @else if (!missionTowers().length) {
                <p class="tower-assign-meta">Nhiệm vụ này chưa có cột điện trong phạm vi.</p>
              } @else {
                <p class="tower-assign-meta">Không có cột điện khớp từ khóa trong nhiệm vụ.</p>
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
    .tower-assign { display: grid; gap: 10px; padding: 12px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; }
    .tower-assign-required { border-color: #f59e0b; background: #fffbeb; }
    .tower-assign-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .tower-assign-head .info-section-title { margin: 0; }
    .tower-current { font-weight: 700; color: #0369a1; display: inline-flex; gap: 4px; align-items: center; }
    .tower-missing { font-weight: 700; color: #b45309; display: inline-flex; gap: 4px; align-items: center; }
    .tower-assign-hint { margin: 0; font-size: 13px; color: #92400e; }
    .tower-assign-meta { margin: 0; padding: 8px 10px; font-size: 12px; color: #475569; }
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
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-size: 13px;
      font-weight: 500;
      text-align: left;
      cursor: pointer;
    }
    .tower-select-trigger:disabled { opacity: 0.6; cursor: not-allowed; }
    .tower-select-trigger:focus-visible { outline: 2px solid #0284c7; outline-offset: 2px; }
    .tower-select-value { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tower-select-caret { flex-shrink: 0; color: #64748b; font-size: 12px; }
    .tower-dropdown-panel {
      display: grid;
      gap: 6px;
      padding: 8px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
    }
    .tower-dropdown-search {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 32px;
      padding: 0 10px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #f8fafc;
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
      border-radius: 6px;
      background: #ffffff;
      color: #0f172a;
      text-align: left;
      cursor: pointer;
      font-size: 13px;
    }
    .tower-dropdown-option:hover:not(:disabled) { background: #f1f5f9; }
    .tower-dropdown-option.is-selected { background: #eff6ff; border-color: #bfdbfe; }
    .tower-dropdown-option:focus-visible { outline: 2px solid #0284c7; outline-offset: -2px; }
    .tower-option-main { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
    .tower-option-main strong { font-weight: 600; color: #0f172a; }
    .tower-option-main small { font-size: 12px; color: #64748b; }
    .tower-tag { font-size: 11px; font-weight: 700; color: #166534; background: #dcfce7; padding: 2px 8px; border-radius: 999px; flex-shrink: 0; }
    .tower-assign-message { margin: 0; font-size: 13px; color: #166534; }
    .tower-assign-message.is-error { color: #b91c1c; }
  `,
})
export class AnomalyTowerAssignmentPanel {
  private readonly api = inject(AnomalyApi);
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  readonly anomalyId = input.required<string>();
  readonly towerId = input<string | null>(null);
  readonly towerCode = input<string | null>(null);
  readonly missionTowers = input<readonly MissionTarget[]>([]);
  readonly loadingTowers = input(false);
  readonly disabled = input(false);
  /** Set after the backend rejected a confirmation with `TOWER_REQUIRED`. */
  readonly highlight = input(false);

  readonly assigned = output<AnomalyTowerAssignment>();

  protected readonly dropdownOpen = signal(false);
  protected readonly filterQuery = signal('');
  protected readonly busy = signal(false);
  protected readonly message = signal('');
  protected readonly messageIsError = signal(false);

  protected readonly filteredTowers = computed(() => {
    const query = this.filterQuery().trim().toLowerCase();
    const sorted = [...this.missionTowers()].sort((a, b) => (a.sequence ?? 9999) - (b.sequence ?? 9999));
    if (!query) return sorted;
    return sorted.filter((tower) => {
      const codeMatch = tower.towerCode.toLowerCase().includes(query);
      const seqMatch =
        tower.sequence !== null && tower.sequence !== undefined && String(tower.sequence).includes(query);
      return codeMatch || seqMatch;
    });
  });

  protected toggleDropdown(): void {
    if (this.busy() || this.loadingTowers()) return;
    this.dropdownOpen.update((open) => !open);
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
    const inputEl = event.target as HTMLInputElement | null;
    this.filterQuery.set(inputEl?.value ?? '');
  }

  protected selectTower(tower: MissionTarget): void {
    this.closeDropdown();
    if (!tower.towerId || tower.towerId === this.towerId()) return;
    this.assign(tower.towerId);
  }

  protected assign(towerId: string): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    this.api
      .assignTower(this.anomalyId(), towerId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (result) => {
          this.showMessage(`Đã gán cột ${result.towerCode || ''} cho bất thường.`, false);
          this.assigned.emit(result);
        },
        error: (err: unknown) => this.showMessage(anomalyErrorMessage(err, 'Không thể gán cột điện.'), true),
      });
  }

  private showMessage(text: string, isError: boolean): void {
    this.message.set(text);
    this.messageIsError.set(isError);
  }
}
