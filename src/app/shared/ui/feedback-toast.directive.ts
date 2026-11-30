import { Directive, effect, inject, input, untracked } from '@angular/core';
import { ToastService } from '../../core/toast/toast.service';

@Directive({ selector: 'ng-container[appFeedbackToast]' })
export class FeedbackToast {
  readonly appFeedbackToast = input.required<string>();
  readonly toastTone = input<'error' | 'warning' | 'info'>('error');
  private readonly toast = inject(ToastService);

  constructor() {
    effect(() => {
      const message = this.appFeedbackToast();
      const tone = this.toastTone();
      if (!message) return;
      untracked(() => this.toast[tone](message));
    });
  }
}
