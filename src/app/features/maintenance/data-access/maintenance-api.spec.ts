import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../../../environments/environment';
import { MaintenanceTicket, MaintenanceTicketPage } from '../../../models/maintenance.models';
import { MaintenanceApi, maintenanceErrorMessage, toDueDateIso } from './maintenance-api';

describe('MaintenanceApi (V3 contract)', () => {
  const url = `${environment.apiBaseUrl}/maintenance/tickets`;
  let api: MaintenanceApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(MaintenanceApi);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('lists tickets with 1-based page query (never pageIndex), optional status/priority, and omits materials', () => {
    let result: MaintenanceTicketPage | undefined;
    api
      .list({ page: 2, pageSize: 10, status: 'Open', priority: '' })
      .subscribe((value) => (result = value));

    const request = http.expectOne((req) => req.url === url);
    expect(request.request.params.get('page')).toBe('2');
    expect(request.request.params.has('pageIndex')).toBe(false);
    expect(request.request.params.get('pageSize')).toBe('10');
    expect(request.request.params.get('status')).toBe('Open');
    expect(request.request.params.has('priority')).toBe(false);

    request.flush({
      success: true,
      data: {
        items: [
          {
            id: 't1',
            ticketCode: 'TKT-1',
            anomalyId: 'a1',
            towerId: null,
            managerId: 'm1',
            technicianId: null,
            status: 'Open',
            priority: 'High',
            description: 'Nứt sứ',
            dueDate: '2026-11-07T00:00:00Z',
            createdAt: '2026-10-31T00:00:00Z',
            maintenanceProofs: [],
            materialLogs: [{ id: 'ml-legacy', componentName: 'Sứ' }],
          },
        ],
        totalCount: 21,
        page: 2,
        pageSize: 10,
      },
    });

    expect(result?.totalCount).toBe(21);
    expect(result?.page).toBe(2);
    expect(result?.items[0]).toEqual(
      expect.objectContaining({
        id: 't1',
        ticketCode: 'TKT-1',
        technicianId: undefined,
        towerId: undefined,
        status: 'Open',
        proofs: [],
      }),
    );
    expect('materials' in (result?.items[0] as object)).toBe(false);
  });

  it('does not expose logMaterial or /materials calls (D-23)', () => {
    expect('logMaterial' in api).toBe(false);
  });

  it("loads the technician's own tickets from /my", () => {
    let result: readonly MaintenanceTicket[] = [];
    api.mine().subscribe((value) => (result = value));
    http.expectOne(`${url}/my`).flush({
      data: [
        {
          id: 't1',
          ticketCode: 'TKT-1',
          status: 'InProgress',
          priority: 'Low',
          technicianId: 'u1',
        },
      ],
    });
    expect(result.map((ticket) => ticket.technicianId)).toEqual(['u1']);
  });

  it('normalizes V3 detail payload (actualStartedAt, report fields, reworks[], proofs) without materials or fake defect image', () => {
    let ticket: MaintenanceTicket | undefined;
    api.get('t1').subscribe((value) => (ticket = value));
    http.expectOne(`${url}/t1`).flush({
      data: {
        id: 't1',
        ticketCode: 'TKT-1',
        anomalyId: 'a1',
        towerId: null,
        managerId: 'm1',
        technicianId: 'u1',
        status: 'PendingVerification',
        priority: 'Emergency',
        description: 'x',
        createdAt: '2026-12-01T00:00:00Z',
        startedAt: '2026-12-02T01:00:00Z',
        actualStartedAt: '2026-12-02T01:00:00Z',
        rootCause: 'Đứt dây néo do gió bão',
        correctiveAction: 'Thay mới và căng lại lực',
        executionMethod: 'PowerCut',
        actualCompletedAt: '2026-12-02T05:30:00Z',
        verificationNotes: 'Đã kiểm tra đạt',
        tower: { id: 'tw1', towerCode: 'T-01', towerType: 'Thép', regionId: 'r1' },
        anomaly: {
          id: 'a1',
          validationStatus: 'Confirmed',
          mediaId: 'md1',
          missionId: 'ms1',
          categoryCode: 'INSULATOR_CRACK',
          categoryName: 'Nứt sứ',
          isEmergencyClass: true,
          boundingBox: '{"x":0.1,"y":0.2,"width":0.3,"height":0.4}',
        },
        manager: { id: 'm1', email: 'm@x.vn', fullName: 'Quản lý' },
        technician: { id: 'u1', email: 't@x.vn', fullName: 'Kỹ thuật' },
        maintenanceProofs: [
          {
            id: 'p0',
            proofType: 'Before',
            fileUrl: 'https://img/before.jpg',
            technicianNotes: 'Trước sửa',
            uploadedAt: '2026-12-02T02:00:00Z',
          },
          {
            id: 'p1',
            proofType: 'After',
            fileUrl: 'https://img/after.jpg',
            technicianNotes: 'Sau sửa',
            uploadedAt: '2026-12-02T04:00:00Z',
          },
        ],
        reworks: [
          {
            reworkNumber: 1,
            reason: 'Ảnh chụp hơi mờ',
            requestedById: null,
            requestedAt: '2026-12-02T06:00:00Z',
            resubmittedAt: null,
          },
        ],
        materialLogs: [{ id: 'ml1', componentName: 'Sứ cách điện' }],
      },
    });

    expect(ticket?.towerId).toBe('tw1');
    expect(ticket?.actualStartedAt).toBe('2026-12-02T01:00:00Z');
    expect(ticket?.rootCause).toBe('Đứt dây néo do gió bão');
    expect(ticket?.correctiveAction).toBe('Thay mới và căng lại lực');
    expect(ticket?.executionMethod).toBe('PowerCut');
    expect(ticket?.actualCompletedAt).toBe('2026-12-02T05:30:00Z');
    expect(ticket?.verificationNotes).toBe('Đã kiểm tra đạt');
    expect(ticket?.proofs.map((p) => p.proofType)).toEqual(['Before', 'After']);
    expect(ticket?.reworks).toEqual([
      {
        reworkNumber: 1,
        reason: 'Ảnh chụp hơi mờ',
        requestedById: null,
        requestedAt: '2026-12-02T06:00:00Z',
        resubmittedAt: null,
      },
    ]);
    expect(ticket?.anomaly?.imageUrl).toBeUndefined();
    expect('materials' in (ticket as object)).toBe(false);
  });

  it('lists technicians with their active ticket count', () => {
    let result: unknown;
    api.technicians().subscribe((value) => (result = value));
    http
      .expectOne(`${url}/technicians`)
      .flush({ data: [{ id: 'u1', fullName: 'A', email: 'a@x.vn', activeTicketCount: 3 }] });
    expect(result).toEqual([{ id: 'u1', fullName: 'A', email: 'a@x.vn', activeTicketCount: 3 }]);
  });

  it('assigns a technician with the due date as a UTC instant at the end of the local day', () => {
    api.assign('t1', { technicianId: 'u1', dueDate: '2026-11-05' }).subscribe();
    const request = http.expectOne(`${url}/t1/assign`);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body.technicianId).toBe('u1');
    expect(request.request.body.dueDate).toBe(new Date('2026-11-05T23:59:59').toISOString());
    request.flush({ data: { id: 't1', status: 'Open', technicianId: 'u1' } });
  });

  it('executes V3 start, submitForVerification, rework, close (with verificationNotes), and cancel (with cancelReason)', () => {
    api.updateStatus('t1', 'InProgress').subscribe();
    const startReq = http.expectOne(`${url}/t1/status`);
    expect(startReq.request.method).toBe('PUT');
    expect(startReq.request.body).toEqual({ status: 'InProgress' });
    startReq.flush({ data: { id: 't1', status: 'InProgress', actualStartedAt: '2026-12-07T01:00:00Z' } });

    api
      .submitForVerification('t1', {
        rootCause: '  Nứt bát sứ chuỗi néo  ',
        correctiveAction: '  Thay bát sứ mới đạt chuẩn  ',
        executionMethod: 'Hotline',
        actualCompletedAt: '2026-12-07T07:30:00.000Z',
      })
      .subscribe();
    const submitReq = http.expectOne(`${url}/t1/status`);
    expect(submitReq.request.method).toBe('PUT');
    expect(submitReq.request.body).toEqual({
      status: 'PendingVerification',
      rootCause: 'Nứt bát sứ chuỗi néo',
      correctiveAction: 'Thay bát sứ mới đạt chuẩn',
      executionMethod: 'Hotline',
      actualCompletedAt: '2026-12-07T07:30:00.000Z',
    });
    submitReq.flush({ data: { id: 't1', status: 'PendingVerification' } });

    api.rework('t1', '  Ảnh sau sửa bị mờ  ').subscribe();
    const reworkReq = http.expectOne(`${url}/t1/status`);
    expect(reworkReq.request.method).toBe('PUT');
    expect(reworkReq.request.body).toEqual({
      status: 'InProgress',
      reworkReason: 'Ảnh sau sửa bị mờ',
    });
    reworkReq.flush({ data: { id: 't1', status: 'InProgress' } });

    api.close('t1', '  Đạt yêu cầu nghiệm thu  ').subscribe();
    const closeReq = http.expectOne(`${url}/t1/close`);
    expect(closeReq.request.method).toBe('PUT');
    expect(closeReq.request.body).toEqual({ verificationNotes: 'Đạt yêu cầu nghiệm thu' });
    closeReq.flush({ data: { id: 't1', status: 'Closed' } });

    api.cancelTicket('t1', '  Trùng phiếu  ').subscribe();
    http.expectNone(`${url}/t1/cancel`);
    const cancelReq = http.expectOne(`${url}/t1/status`);
    expect(cancelReq.request.method).toBe('PUT');
    expect(cancelReq.request.body).toEqual({ status: 'Cancelled', cancelReason: 'Trùng phiếu' });
    expect('reason' in (cancelReq.request.body as object)).toBe(false);
    cancelReq.flush({ data: { id: 't1', status: 'Cancelled' } });
  });

  it('uploads proof as multipart with explicit Before or After proofType', () => {
    let beforeType = '';
    api
      .uploadProof('t1', new File(['x'], 'before.jpg', { type: 'image/jpeg' }), ' Trước khi thay ', 'Before')
      .subscribe((proof) => (beforeType = proof.proofType));
    const reqBefore = http.expectOne(`${url}/t1/proof`);
    expect(reqBefore.request.method).toBe('POST');
    const bodyBefore = reqBefore.request.body as FormData;
    expect(bodyBefore.get('file')).toBeInstanceOf(File);
    expect(bodyBefore.get('technicianNotes')).toBe('Trước khi thay');
    expect(bodyBefore.get('proofType')).toBe('Before');
    reqBefore.flush({
      data: {
        id: 'p0',
        proofType: 'Before',
        fileUrl: 'http://minio/before.jpg',
        technicianNotes: 'Trước khi thay',
        uploadedAt: '2026-12-07T01:00:00Z',
      },
    });
    expect(beforeType).toBe('Before');

    let afterUrl = '';
    api
      .uploadProof('t1', new File(['y'], 'after.jpg', { type: 'image/jpeg' }), ' Đã thay sứ ', 'After')
      .subscribe((proof) => (afterUrl = proof.fileUrl));
    const reqAfter = http.expectOne(`${url}/t1/proof`);
    const bodyAfter = reqAfter.request.body as FormData;
    expect(bodyAfter.get('proofType')).toBe('After');
    reqAfter.flush({
      data: {
        id: 'p1',
        proofType: 'After',
        fileUrl: 'http://minio/after.jpg',
        technicianNotes: 'Đã thay sứ',
        uploadedAt: '2026-12-07T02:00:00Z',
      },
    });
    expect(afterUrl).toBe('http://minio/after.jpg');
  });

  it('maps V3 backend error codes and HTTP status codes to clear Vietnamese messages', () => {
    const error = (status: number, body: unknown) => new HttpErrorResponse({ status, error: body });

    expect(maintenanceErrorMessage(error(403, { errorCode: 'TICKET_WORK_REQUIRES_TECHNICIAN' }), 'f')).toContain(
      'kỹ thuật viên',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'REPAIR_PROOF_BEFORE_AFTER_REQUIRED' }), 'f')).toContain(
      'Trước sửa',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'ROOT_CAUSE_REQUIRED' }), 'f')).toContain('nguyên nhân');
    expect(maintenanceErrorMessage(error(400, { errorCode: 'INVALID_ROOT_CAUSE_LENGTH' }), 'f')).toContain('10');
    expect(maintenanceErrorMessage(error(400, { errorCode: 'CORRECTIVE_ACTION_REQUIRED' }), 'f')).toContain(
      'biện pháp',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'INVALID_CORRECTIVE_ACTION_LENGTH' }), 'f')).toContain(
      '10',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'INVALID_EXECUTION_METHOD' }), 'f')).toContain('Hình thức');
    expect(maintenanceErrorMessage(error(400, { errorCode: 'ACTUAL_COMPLETED_AT_REQUIRED' }), 'f')).toContain(
      'hoàn thành',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'INVALID_ACTUAL_COMPLETED_AT' }), 'f')).toContain(
      'hoàn thành',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'VERIFICATION_NOTES_REQUIRED' }), 'f')).toContain(
      'nghiệm thu',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'REWORK_REASON_REQUIRED' }), 'f')).toContain('làm lại');
    expect(maintenanceErrorMessage(error(400, { errorCode: 'CANCEL_REASON_REQUIRED' }), 'f')).toBe(
      'Vui lòng nhập lý do hủy phiếu.',
    );
    expect(maintenanceErrorMessage(error(400, { errorCode: 'CANCEL_REASON_TOO_LONG' }), 'f')).toBe(
      'Lý do hủy phiếu tối đa 500 ký tự.',
    );
    expect(maintenanceErrorMessage(error(401, null), 'f')).toContain('Phiên đăng nhập');
    expect(maintenanceErrorMessage(error(403, null), 'f')).toBe('Bạn không có quyền thực hiện thao tác này.');
    expect(maintenanceErrorMessage(error(404, null), 'f')).toBe('Không tìm thấy phiếu bảo trì.');
    expect(maintenanceErrorMessage(error(409, null), 'f')).toContain('xung đột');
    expect(maintenanceErrorMessage(error(0, null), 'f')).toBe('Không thể kết nối đến máy chủ.');
    expect(maintenanceErrorMessage(error(500, null), 'fallback')).toBe('fallback');
  });

  it('keeps ISO due dates as they are', () => {
    expect(toDueDateIso('2026-11-05T10:00:00Z')).toBe('2026-11-05T10:00:00.000Z');
  });
});
