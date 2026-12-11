import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { MissionsApi } from './missions-api';

interface Schedule { readonly plannedStart: string; readonly plannedEnd: string }
type D28Api = MissionsApi & { reschedule(id: string, schedule: Schedule): Observable<unknown> };

describe('D-28 reschedule contract', () => {
  const schedule = {
    plannedStart: '2099-08-10T01:00:00.000Z',
    plannedEnd: '2099-08-10T03:00:00.000Z',
  };
  const url = `${environment.apiBaseUrl}/missions/mission-1`;
  let api: D28Api;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(MissionsApi) as D28Api;
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends only the two UTC date fields to the existing PUT', () => {
    const input = { ...schedule, title: 'Must not be sent' };
    api.reschedule('mission-1', input).subscribe();
    const request = http.expectOne({ method: 'PUT', url });
    expect(request.request.body).toEqual(schedule);
    request.flush({ success: true, data: { ...schedule, id: 'mission-1', status: 'PendingAcceptance' } });
  });

  it('does not turn booking conflict into success or make another request', () => {
    const next = vi.fn();
    const error = vi.fn();
    api.reschedule('mission-1', schedule).subscribe({ next, error });
    http.expectOne({ method: 'PUT', url }).flush(
      { errorCode: 'RESOURCE_BOOKING_CONFLICT' }, { status: 409, statusText: 'Conflict' },
    );
    expect(next).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.objectContaining({ status: 409 }));
  });
});
