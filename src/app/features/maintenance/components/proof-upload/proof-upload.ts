import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { concatMap, finalize, from, tap } from 'rxjs';
import { MaintenanceProof } from '../../../../models/maintenance.models';
import { ToastService } from '../../../../core/toast/toast.service';
import { MaintenanceApi, maintenanceErrorMessage } from '../../data-access/maintenance-api';

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff'];

/** Backend UploadProofAsync validates allowed extensions and non-empty files; size limit is enforced by BE (Media:MaxUploadSizeMb). */
export const proofFileProblem = (file: File): string | null => {
  const name = file.name.toLowerCase();
  if (!ALLOWED_EXTENSIONS.some((extension) => name.endsWith(extension))) return `${file.name}: chỉ hỗ trợ ảnh JPG, PNG, WEBP, TIFF.`;
  if (file.size === 0) return `${file.name}: tệp rỗng.`;
  return null;
};

interface PendingProof {
  readonly key: number;
  readonly file: File;
  readonly previewUrl: string;
}

/** Chọn ảnh minh chứng sau sửa chữa, xem trước rồi POST từng ảnh tới `/maintenance/tickets/{id}/proof`. */
@Component({
  selector: 'app-proof-upload',
  imports: [ReactiveFormsModule],
  templateUrl: './proof-upload.html',
  styleUrl: './proof-upload.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProofUpload {
  private readonly api = inject(MaintenanceApi);
  private readonly destroyRef = inject(DestroyRef);
  // Kết quả tải lên báo bằng popup góc phải (tự tắt), không chiếm chỗ trong khung tải ảnh.
  private readonly toast = inject(ToastService);
  private nextKey = 0;

  readonly ticketId = input.required<string>();
  readonly uploaded = output<MaintenanceProof>();

  protected readonly accept = 'image/jpeg,image/png,image/webp,image/tiff,.jpg,.jpeg,.png,.webp,.tif,.tiff';
  protected readonly pending = signal<readonly PendingProof[]>([]);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notes = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] });

  constructor() {
    this.destroyRef.onDestroy(() => this.pending().forEach((item) => revoke(item.previewUrl)));
  }

  protected onFilesSelected(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    const files = Array.from(inputElement.files ?? []);
    inputElement.value = '';
    if (!files.length) return;
    const problems = files.map(proofFileProblem).filter((problem): problem is string => Boolean(problem));
    const accepted = files.filter((file) => !proofFileProblem(file));
    this.error.set(problems.join(' '));
    this.pending.update((items) => [
      ...items,
      ...accepted.map((file) => ({ key: this.nextKey++, file, previewUrl: createPreview(file) })),
    ]);
  }

  protected remove(item: PendingProof): void {
    revoke(item.previewUrl);
    this.pending.update((items) => items.filter((candidate) => candidate.key !== item.key));
  }

  protected formatSize(bytes: number): string {
    return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  protected upload(): void {
    const items = this.pending();
    if (!items.length || this.busy() || this.notes.invalid) return;

    const notes = this.notes.value;
    let done = 0;
    this.busy.set(true);
    this.error.set('');
    from(items)
      .pipe(
        concatMap((item) =>
          this.api.uploadProof(this.ticketId(), item.file, notes).pipe(
            tap((proof) => {
              done++;
              this.remove(item);
              this.uploaded.emit(proof);
            }),
          ),
        ),
        finalize(() => this.busy.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        complete: () => {
          this.notes.reset('');
          this.toast.success(`Đã tải lên ${done} ảnh minh chứng.`);
        },
        error: (error: unknown) => {
          const prefix = done ? `Đã tải lên ${done} ảnh. ` : '';
          this.error.set(prefix + maintenanceErrorMessage(error, 'Không thể tải ảnh minh chứng lên.'));
        },
      });
  }
}

const createPreview = (file: File): string => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : '');

const revoke = (url: string): void => {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
};
