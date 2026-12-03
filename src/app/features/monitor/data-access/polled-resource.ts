import { DestroyRef, Signal, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, auditTime, catchError, finalize, map, merge, of, startWith, switchMap } from 'rxjs';
import { RealtimeRefreshService } from '../../../core/services/realtime-refresh.service';
import { describeHttpError, readBackendError } from '../../../shared/errors/business-error-messages';

export interface PolledResource<T> {
  readonly value: Signal<T | undefined>;
  readonly loading: Signal<boolean>;
  readonly error: Signal<string | null>;
  /** Epoch milliseconds of the last successful load. */
  readonly loadedAt: Signal<number | null>;
  refresh(): void;
}

export interface PollOptions {
  readonly errorMessage: string;
}

type LoadResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: unknown };

/**
 * Tải dữ liệu một lần khi khởi tạo, khi có sự kiện SignalR từ RealtimeRefreshService và khi người dùng bấm Làm mới.
 * Không tự động poll theo chu kỳ hay focus cửa sổ để tránh làm gián đoạn thao tác nhập liệu.
 */
export function pollResource<T>(load: () => Observable<T>, options: PollOptions): PolledResource<T> {
  const destroyRef = inject(DestroyRef);
  const refreshBus = inject(RealtimeRefreshService);
  const value = signal<T | undefined>(undefined);
  const loading = signal(false);
  const error = signal<string | null>(null);
  const loadedAt = signal<number | null>(null);
  const manual = new Subject<void>();
  const realtime$ = refreshBus.events$.pipe(auditTime(300));

  merge(realtime$, manual)
    .pipe(
      startWith(null),
      switchMap(() => {
        loading.set(true);
        return load().pipe(
          map((result): LoadResult<T> => ({ ok: true, value: result })),
          catchError((err: unknown) => of<LoadResult<T>>({ ok: false, error: err })),
          finalize(() => loading.set(false)),
        );
      }),
      takeUntilDestroyed(destroyRef),
    )
    .subscribe((result) => {
      if (result.ok) {
        value.set(result.value);
        error.set(null);
        loadedAt.set(Date.now());
      } else {
        const { status } = readBackendError(result.error);
        if (status === 401 || status === 403) {
          value.set(undefined);
          loadedAt.set(null);
        }
        error.set(describeHttpError(result.error, options.errorMessage));
      }
    });

  return {
    value: value.asReadonly(),
    loading: loading.asReadonly(),
    error: error.asReadonly(),
    loadedAt: loadedAt.asReadonly(),
    refresh: () => manual.next(),
  };
}
