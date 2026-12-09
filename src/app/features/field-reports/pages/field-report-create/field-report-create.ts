import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup, TowerSummary } from '../../../../models/assets.models';
import {
  DefectCategoryItem,
  FieldReportAssetType,
  FieldReportSeverity,
} from '../../../../models/field-reports.models';
import { SpanSummary, TransmissionLineSummary } from '../../../../models/lines.models';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { FieldReportsApi } from '../../data-access/field-reports-api';

const MIN_DESCRIPTION_LEN = 10;
const MAX_DESCRIPTION_LEN = 500;
const MIN_FILES = 1;
const MAX_FILES = 10;
const VIDEO_EXT_RE = /\.(mp4|mov|avi|webm|mkv)$/i;

interface AttachedFilePreview {
  readonly id: string;
  readonly file: File;
  readonly name: string;
  readonly sizeLabel: string;
  readonly kind: 'image' | 'video';
  readonly previewUrl: string;
}

/** `/field-reports/new`: tạo báo lỗi hiện trường (Inspector, Technician, SystemAdmin). */
@Component({
  selector: 'app-field-report-create',
  imports: [RouterLink, FeedbackToast],
  templateUrl: './field-report-create.html',
  styleUrl: './field-report-create.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldReportCreate implements OnDestroy {
  private readonly api = inject(FieldReportsApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  private linesSub: Subscription | null = null;
  private assetsSub: Subscription | null = null;
  private fileCounter = 0;

  protected readonly minDescLen = MIN_DESCRIPTION_LEN;
  protected readonly maxDescLen = MAX_DESCRIPTION_LEN;
  protected readonly maxFiles = MAX_FILES;

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly towers = signal<readonly TowerSummary[]>([]);
  protected readonly spans = signal<readonly SpanSummary[]>([]);
  protected readonly categories = signal<readonly DefectCategoryItem[]>([]);

  protected readonly lookupError = signal('');
  protected readonly submitError = signal('');
  protected readonly fileError = signal('');
  protected readonly loadingLines = signal(false);
  protected readonly loadingAssets = signal(false);
  protected readonly submitting = signal(false);
  protected readonly submitted = signal(false);

  protected readonly regionId = signal('');
  protected readonly lineId = signal('');
  protected readonly targetAssetType = signal<FieldReportAssetType>('Tower');
  protected readonly towerId = signal('');
  protected readonly spanId = signal('');
  protected readonly categoryCode = signal('');
  protected readonly severity = signal<FieldReportSeverity>('Normal');
  protected readonly description = signal('');
  protected readonly sourceTicketId = signal('');
  protected readonly attachments = signal<readonly AttachedFilePreview[]>([]);

  protected readonly descriptionLength = computed(() => this.description().trim().length);
  protected readonly descriptionInvalid = computed(
    () =>
      this.descriptionLength() < MIN_DESCRIPTION_LEN ||
      this.descriptionLength() > MAX_DESCRIPTION_LEN,
  );
  protected readonly assetInvalid = computed(() =>
    this.targetAssetType() === 'Tower' ? !this.towerId() : !this.spanId(),
  );
  protected readonly filesInvalid = computed(
    () => this.attachments().length < MIN_FILES || this.attachments().length > MAX_FILES,
  );

  constructor() {
    this.loadInitialLookups();
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((params) => this.applyQueryPrefill(params));
  }

  ngOnDestroy(): void {
    this.linesSub?.unsubscribe();
    this.assetsSub?.unsubscribe();
    for (const item of this.attachments()) {
      this.revokePreviewUrl(item.previewUrl);
    }
  }

  private loadInitialLookups(): void {
    this.lookupError.set('');
    this.regionsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.regions.set(list),
        error: (err: unknown) =>
          this.lookupError.set(describeHttpError(err, 'Không thể tải danh sách khu vực.')),
      });

    this.api
      .getDefectCategories()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => this.categories.set(list),
        error: (err: unknown) =>
          this.lookupError.set(describeHttpError(err, 'Không thể tải danh mục khiếm khuyết.')),
      });
  }

  private applyQueryPrefill(params: ParamMap): void {
    const rawType = (params.get('assetType') ?? '').trim().toLowerCase();
    const assetType: FieldReportAssetType = rawType === 'span' ? 'Span' : 'Tower';
    const region = (params.get('regionId') ?? '').trim();
    const line = (params.get('lineId') ?? '').trim();
    const tower = (params.get('towerId') ?? '').trim();
    const span = (params.get('spanId') ?? '').trim();
    const ticket = (params.get('sourceTicketId') ?? '').trim();

    if (ticket) this.sourceTicketId.set(ticket);
    if (rawType === 'tower' || rawType === 'span') {
      this.targetAssetType.set(assetType);
    }
    if (region) {
      this.regionId.set(region);
      this.loadLinesForRegion(region, {
        lineId: line,
        assetType: rawType === 'span' ? 'Span' : 'Tower',
        towerId: tower,
        spanId: span,
      });
      return;
    }
    if (line) {
      this.lineId.set(line);
      this.loadAssetsForLine(line, { towerId: tower, spanId: span });
    }
  }

  protected onRegionChange(event: Event): void {
    const nextRegionId = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.regionId.set(nextRegionId);
    this.lineId.set('');
    this.towerId.set('');
    this.spanId.set('');
    this.lines.set([]);
    this.towers.set([]);
    this.spans.set([]);
    if (nextRegionId) {
      this.loadLinesForRegion(nextRegionId);
    }
  }

  protected onLineChange(event: Event): void {
    const nextLineId = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.lineId.set(nextLineId);
    this.towerId.set('');
    this.spanId.set('');
    this.towers.set([]);
    this.spans.set([]);
    if (nextLineId) {
      this.loadAssetsForLine(nextLineId);
    }
  }

  protected setAssetType(type: FieldReportAssetType): void {
    if (this.targetAssetType() === type) return;
    this.targetAssetType.set(type);
    if (type === 'Tower') {
      this.spanId.set('');
    } else {
      this.towerId.set('');
    }
  }

  protected onTowerChange(event: Event): void {
    this.towerId.set((event.target as HTMLSelectElement | null)?.value ?? '');
  }

  protected onSpanChange(event: Event): void {
    this.spanId.set((event.target as HTMLSelectElement | null)?.value ?? '');
  }

  protected onCategoryChange(event: Event): void {
    this.categoryCode.set((event.target as HTMLSelectElement | null)?.value ?? '');
  }

  protected onSeverityChange(event: Event): void {
    const value = (event.target as HTMLSelectElement | null)?.value;
    this.severity.set(value === 'Emergency' ? 'Emergency' : 'Normal');
  }

  protected onDescriptionInput(event: Event): void {
    this.description.set((event.target as HTMLTextAreaElement | null)?.value ?? '');
  }

  protected onFilesSelected(event: Event): void {
    const inputEl = event.target as HTMLInputElement | null;
    const selected = Array.from(inputEl?.files ?? []);
    if (!selected.length) return;

    this.fileError.set('');
    const current = this.attachments();
    if (current.length + selected.length > MAX_FILES) {
      this.fileError.set(`Chỉ được đính kèm tối đa ${MAX_FILES} tệp ảnh hoặc video.`);
    }

    const availableSlots = Math.max(0, MAX_FILES - current.length);
    const accepted = selected.slice(0, availableSlots).map((file): AttachedFilePreview => {
      const isVideo = file.type.startsWith('video/') || VIDEO_EXT_RE.test(file.name);
      return {
        id: `fr-file-${++this.fileCounter}`,
        file,
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        kind: isVideo ? 'video' : 'image',
        previewUrl: this.createPreviewUrl(file),
      };
    });

    if (accepted.length > 0) {
      this.attachments.set([...current, ...accepted]);
    }
    if (inputEl) inputEl.value = '';
  }

  protected removeAttachment(id: string): void {
    this.fileError.set('');
    const target = this.attachments().find((item) => item.id === id);
    if (target) this.revokePreviewUrl(target.previewUrl);
    this.attachments.update((items) => items.filter((item) => item.id !== id));
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.submitting()) return;

    this.submitted.set(true);
    this.submitError.set('');

    if (this.assetInvalid() || !this.categoryCode() || this.descriptionInvalid() || this.filesInvalid()) {
      return;
    }

    const assetType = this.targetAssetType();
    this.submitting.set(true);
    this.api
      .create({
        targetAssetType: assetType,
        towerId: assetType === 'Tower' ? this.towerId() : null,
        spanId: assetType === 'Span' ? this.spanId() : null,
        categoryCode: this.categoryCode(),
        severity: this.severity(),
        description: this.description().trim(),
        sourceTicketId: this.sourceTicketId().trim() || null,
        files: this.attachments().map((item) => item.file),
      })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.submitting.set(false)),
      )
      .subscribe({
        next: () => {
          this.toast.success('Đã gửi báo lỗi hiện trường thành công.');
          void this.router.navigate(['/field-reports']).catch(() => false);
        },
        error: (err: unknown) => {
          const message = describeHttpError(err, 'Không thể gửi báo lỗi hiện trường.');
          this.submitError.set(message);
          this.toast.error(message);
        },
      });
  }

  private loadLinesForRegion(
    regionId: string,
    prefill?: {
      lineId: string;
      assetType: FieldReportAssetType;
      towerId: string;
      spanId: string;
    },
  ): void {
    this.linesSub?.unsubscribe();
    this.loadingLines.set(true);
    this.linesSub = this.api
      .listLines(regionId)
      .pipe(finalize(() => this.loadingLines.set(false)))
      .subscribe({
        next: (list) => {
          this.lines.set(list);
          if (prefill?.lineId && list.some((line) => line.id === prefill.lineId)) {
            this.lineId.set(prefill.lineId);
            this.loadAssetsForLine(prefill.lineId, {
              towerId: prefill.assetType === 'Tower' ? prefill.towerId : '',
              spanId: prefill.assetType === 'Span' ? prefill.spanId : '',
            });
          }
        },
        error: (err: unknown) =>
          this.lookupError.set(describeHttpError(err, 'Không thể tải danh sách đường dây.')),
      });
  }

  private loadAssetsForLine(
    lineId: string,
    prefill?: { towerId: string; spanId: string },
  ): void {
    this.assetsSub?.unsubscribe();
    this.loadingAssets.set(true);
    let pending = 2;
    const done = () => {
      pending -= 1;
      if (pending <= 0) this.loadingAssets.set(false);
    };

    const towersSub = this.api
      .listTowers(lineId)
      .pipe(finalize(done))
      .subscribe({
        next: (list) => {
          this.towers.set(list);
          if (prefill?.towerId && list.some((t) => t.id === prefill.towerId)) {
            this.towerId.set(prefill.towerId);
          }
        },
        error: (err: unknown) =>
          this.lookupError.set(describeHttpError(err, 'Không thể tải danh sách vị trí cột.')),
      });

    const spansSub = this.api
      .listSpans(lineId)
      .pipe(finalize(done))
      .subscribe({
        next: (list) => {
          this.spans.set(list);
          if (prefill?.spanId && list.some((s) => s.id === prefill.spanId)) {
            this.spanId.set(prefill.spanId);
          }
        },
        error: (err: unknown) =>
          this.lookupError.set(describeHttpError(err, 'Không thể tải danh sách khoảng cột.')),
      });

    towersSub.add(spansSub);
    this.assetsSub = towersSub;
  }

  protected spanOptionLabel(span: SpanSummary): string {
    if (span.fromTowerCode && span.toTowerCode) {
      return `${span.spanCode} (${span.fromTowerCode} → ${span.toTowerCode})`;
    }
    return span.spanCode;
  }

  private createPreviewUrl(file: File): string {
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      return URL.createObjectURL(file);
    }
    return '';
  }

  private revokePreviewUrl(url: string): void {
    if (url && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      URL.revokeObjectURL(url);
    }
  }
}

const formatFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};
