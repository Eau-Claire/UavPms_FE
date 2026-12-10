import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, Subscription } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { MISSION_AUDIT_TYPE, ReportDetail } from '../../../../models/reports.models';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { AsiaDatePipe } from '../../../../shared/pipes/asia-date.pipe';
import { pdfStatusLabel, reportPdfAction } from '../../data-access/report-pdf-state';
import { ReportsApi } from '../../data-access/reports-api';
import { saveReportFile } from '../../data-access/save-report-file';

@Component({
  selector: 'app-report-detail',
  imports: [RouterLink, AsiaDatePipe],
  templateUrl: './mission-report-page.html',
  styleUrl: './mission-report-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReportDetailPage implements OnInit {
  private readonly api = inject(ReportsApi);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  private reportId = '';
  private activeLoad?: Subscription;
  private activePdf?: Subscription;

  protected readonly report = signal<ReportDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly pdfStatusLabel = pdfStatusLabel;
  protected readonly pdfAction = computed(() => {
    const report = this.report();
    return report ? reportPdfAction(report) : null;
  });

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      this.reportId = params.get('id') ?? '';
      this.load();
    });
  }

  protected load(): void {
    this.activeLoad?.unsubscribe();
    // A PDF response belongs to this visit, not just the report ID.
    this.activePdf?.unsubscribe();
    this.activePdf = undefined;
    this.report.set(null);
    this.error.set('');
    this.loading.set(true);
    this.activeLoad = this.api.getReport(this.reportId).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)),
    ).subscribe({
      next: (report) => this.report.set(report),
      error: (err: unknown) => this.error.set(this.loadFailure(err)),
    });
  }

  protected savePdf(): void {
    const report = this.report();
    const action = this.pdfAction();
    if (!report || !action || this.busy()) return;

    const currentId = this.reportId;
    const response = action === 'generate'
      ? this.api.generateReportFile(report.id)
      : this.api.downloadReportFile(report.id, 'pdf');

    this.busy.set(true);
    this.activePdf = response.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: (file) => {
        if (currentId !== this.reportId) return;
        if (action === 'generate') this.report.set({ ...report, pdfReady: true });
        saveReportFile(file.blob, file.fileName || `${report.code || 'bao-cao'}.pdf`);
        this.toast.success('Đã tải tệp PDF thành công.');
      },
      error: (err: unknown) => this.actionFailure(currentId, err, 'Không thể tải tệp PDF. Vui lòng thử lại.'),
    });
  }

  protected createRevision(): void {
    const report = this.report();
    if (!report?.sourceId || report.type !== MISSION_AUDIT_TYPE || this.busy()) return;
    const currentId = this.reportId;
    this.busy.set(true);
    this.api.createMissionReport({ missionId: report.sourceId }).pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (revision) => {
        if (currentId !== this.reportId) return;
        this.toast.success('Đã tạo phiên bản biên bản mới.');
        void this.router.navigate(['/reports', revision.id], { queryParamsHandling: 'preserve' });
      },
      error: (err: unknown) => this.actionFailure(currentId, err, 'Không thể tạo phiên bản mới. Vui lòng thử lại.'),
    });
  }

  private actionFailure(id: string, err: unknown, fallback: string): void {
    if (id !== this.reportId) return;
    if (this.reportUnavailable(err)) {
      this.report.set(null);
      this.error.set(this.loadFailure(err));
    }
    this.toast.error(describeHttpError(err, fallback));
  }

  private loadFailure(err: unknown): string {
    if (this.reportUnavailable(err)) return 'Không thể xem báo cáo này. Báo cáo không có trong phạm vi truy cập.';
    return describeHttpError(err, 'Không thể tải chi tiết báo cáo. Vui lòng thử lại.');
  }

  private reportUnavailable(err: unknown): boolean {
    return err instanceof HttpErrorResponse && (err.status === 403 || err.status === 404);
  }
}
