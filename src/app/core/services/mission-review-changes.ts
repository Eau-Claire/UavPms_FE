import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class MissionReviewChanges {
  private readonly confirmed = new Subject<string>();
  readonly confirmed$ = this.confirmed.asObservable();

  publish(missionId: string): void {
    if (missionId) this.confirmed.next(missionId);
  }
}
