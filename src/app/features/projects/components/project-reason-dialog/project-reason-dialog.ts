import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, input, output, signal, viewChild } from '@angular/core';

/** Lý do đóng sớm (BE-REQ-202 FR-008): 10..500 ký tự khi dự án chưa đạt 100%. */
export const MIN_REASON_LENGTH = 10;
export const MAX_REASON_LENGTH = 500;

/** Hộp xác nhận có ô lý do cho Đóng/Hủy dự án; trang cha gửi request. */
@Component({
  selector: 'app-project-reason-dialog',
  template: `
    <dialog #dialog class="tower-dialog" role="alertdialog" aria-labelledby="project-reason-title" (cancel)="onCancel($event)" (keydown.escape)="onCancel($event)">
      <header class="tower-dialog-head">
        <h2 id="project-reason-title">{{ title() }}</h2>
        <button type="button" class="tower-dialog-close" aria-label="Đóng" [disabled]="busy()" (click)="close()">×</button>
      </header>
      <div class="tower-dialog-body">
        @if (errorMessage()) {
          <p class="tower-dialog-error" role="alert">{{ errorMessage() }}</p>
        }
        <p>{{ message() }}</p>
        <div class="tower-field">
          <label for="project-reason">{{ reasonLabel() }} @if (reasonRequired()) { <span aria-hidden="true">*</span> }</label>
          <textarea id="project-reason" rows="3" [attr.maxlength]="maxLength" [value]="reason()" (input)="onInput($event)" [attr.aria-invalid]="invalid()" [attr.aria-describedby]="invalid() ? 'project-reason-error' : null"></textarea>
          @if (invalid()) {
            <small id="project-reason-error" class="tower-field-error">Vui lòng nhập {{ minLength }}–{{ maxLength }} ký tự.</small>
          }
        </div>
      </div>
      <footer class="tower-dialog-actions">
        <button type="button" class="button secondary" [disabled]="busy()" (click)="close()">Hủy</button>
        <button type="button" class="button danger" [disabled]="busy()" (click)="submit()">{{ busy() ? 'Đang xử lý...' : confirmLabel() }}</button>
      </footer>
    </dialog>
  `,
  styleUrl: '../../../towers/components/tower-form-dialog/tower-form-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectReasonDialog {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly reasonLabel = input('Lý do');
  readonly confirmLabel = input('Xác nhận');
  readonly reasonRequired = input(false);
  readonly busy = input(false);
  readonly errorMessage = input('');
  readonly confirmed = output<string>();
  readonly closed = output<void>();

  protected readonly minLength = MIN_REASON_LENGTH;
  protected readonly maxLength = MAX_REASON_LENGTH;
  protected readonly reason = signal('');
  protected readonly invalid = signal(false);

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  protected onInput(event: Event): void {
    this.reason.set((event.target as HTMLTextAreaElement | null)?.value ?? '');
    this.invalid.set(false);
  }

  protected submit(): void {
    if (this.busy()) return;
    const text = this.reason().trim();
    const tooShort = this.reasonRequired() && text.length < MIN_REASON_LENGTH;
    if (tooShort || text.length > MAX_REASON_LENGTH) {
      this.invalid.set(true);
      return;
    }
    this.confirmed.emit(text);
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected close(): void {
    if (this.busy()) return;
    const dlg = this.dialog().nativeElement;
    if (dlg.open && typeof dlg.close === 'function') dlg.close();
    this.closed.emit();
  }
}
