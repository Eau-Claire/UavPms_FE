import { Injectable } from '@angular/core';
import { EMPTY, Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class MissionReviewChanges {
  readonly confirmed$: Observable<string> = EMPTY;

  publish(_missionId: string): void {
    // Compile-only RED stub; real Subject ported in FE-REQ-229 CODE.
  }
}
