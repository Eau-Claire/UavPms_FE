import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { MaintenanceApi } from './maintenance-api';

describe('MaintenanceApi extendDueDate (PUT /maintenance/tickets/{id}/due-date)', () => {
  const url = `${environment.apiBaseUrl}/maintenance/tickets`;
  let api: MaintenanceApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    api = TestBed.inject(MaintenanceApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('sends only the new UTC due date and returns the updated ticket', () => {
    let dueDate: string | null | undefined;
    api.extendDueDate('t1', '2099-01-02T03:00:00.000Z').subscribe((ticket) => (dueDate = ticket.dueDate));

    const request = http.expectOne(`${url}/t1/due-date`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ dueDate: '2099-01-02T03:00:00.000Z' });
    request.flush({ data: { id: 't1', status: 'Assigned', dueDate: '2099-01-02T03:00:00Z' } });

    expect(dueDate).toBe('2099-01-02T03:00:00Z');
  });

  it.each([400, 403, 404, 500])('propagates HTTP %i instead of reporting success', (status) => {
    let error: unknown = null;
    api.extendDueDate('t1', '2099-01-02T03:00:00.000Z').subscribe({ error: (err: unknown) => (error = err) });

    http
      .expectOne(`${url}/t1/due-date`)
      .flush({ success: false, errorCode: 'DUE_DATE_MUST_EXTEND' }, { status, statusText: 'Error' });

    expect(error).toBeInstanceOf(HttpErrorResponse);
    expect((error as HttpErrorResponse).status).toBe(status);
  });
});
