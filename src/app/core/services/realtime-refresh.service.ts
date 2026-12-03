import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

export type RealtimeRefreshTopic =
  | 'notification'
  | 'mission'
  | 'maintenance'
  | 'assessment'
  | 'ai-analysis';

/**
 * Kênh tín hiệu nhẹ ở lớp core để các màn hình và store làm mới dữ liệu khi nhận sự kiện SignalR
 * mà không tạo phụ thuộc chéo giữa các feature module.
 */
@Injectable({
  providedIn: 'root',
})
export class RealtimeRefreshService {
  private readonly subject = new Subject<RealtimeRefreshTopic>();
  readonly events$ = this.subject.asObservable();

  notify(topic: RealtimeRefreshTopic): void {
    this.subject.next(topic);
  }
}
