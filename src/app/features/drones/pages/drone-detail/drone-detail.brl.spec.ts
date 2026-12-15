import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { BetaflightSerialService } from '../../../../core/services/betaflight-serial.service';
import { ToastService } from '../../../../core/toast/toast.service';
import { FlightControllerMetadata } from '../../../../models/flight-controller.models';
import { DroneDetail } from './drone-detail';

const droneUrl = `${environment.apiBaseUrl}/drones/syn-drone`;
const inspectionsUrl = `${environment.apiBaseUrl}/uavs/syn-drone/inspections`;

function setup(binding?: Record<string, unknown>, latest: Record<string, unknown> | null = null) {
  const connectRealSerial = vi.fn<() => Promise<FlightControllerMetadata>>();
  TestBed.configureTestingModule({
    imports: [DroneDetail],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: 'syn-drone' }) } } },
      { provide: Auth, useValue: { user: signal({ role: 'Technician' }) } },
      {
        provide: BetaflightSerialService,
        useValue: { connectRealSerial, connectionState: signal('disconnected'), isWebSerialSupported: () => true },
      },
    ],
  });
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(DroneDetail);
  http.expectOne(droneUrl).flush({
    id: 'syn-drone', code: 'SYN-UAV', name: 'UAV thử nghiệm', activeFlightController: binding, batteryLevel: null,
  });
  http.expectOne(`${inspectionsUrl}/latest`).flush(latest);
  http.expectOne((req) => req.url === `${droneUrl}/technical-inspections`).flush([]);
  fixture.detectChanges();
  const root = fixture.nativeElement as HTMLElement;
  return { fixture, root, http, connectRealSerial };
}

function enter(root: HTMLElement, selector: string, value: string): void {
  const input = root.querySelector<HTMLInputElement>(selector)!;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('Drone Detail — BRL-02 và BRL-04', () => {
  it('tái sử dụng UID thật, giữ firmware trống và hướng dẫn gỡ ghép cũ khi API trả 409', () => {
    const { fixture, root, http } = setup();
    expect(root.textContent).toContain('Chưa khai báo');
    enter(root, '#fcUid', 'SYN-FC');
    root.querySelector<HTMLButtonElement>('[data-testid="bist-submit-btn"]')!.click();
    const request = http.expectOne({ method: 'POST', url: `${droneUrl}/flight-controller` });
    expect(request.request.body.flightControllerUid).toBe('SYN-FC');
    expect(request.request.body.firmwareName).toBeUndefined();
    request.flush({ errorCode: 'FC_ALREADY_PAIRED' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(TestBed.inject(ToastService).toasts().find((toast) => toast.type === 'error')?.message)
      .toMatch(/đang gắn.*khác.*ngắt kết nối.*cũ/i);
    expect(root.querySelector<HTMLInputElement>('#fcUid')?.value).toBe('SYN-FC');
    http.verify();
  });

  it('ghép FC trước rồi mới lưu BIST và giữ số đo khi phải thử lại BIST', () => {
    const { fixture, root, http } = setup();
    enter(root, '#fcUid', 'SYN-FC');
    enter(root, '#bistBattery', '86');
    root.querySelector<HTMLButtonElement>('[data-testid="bist-submit-btn"]')!.click();
    const pair = http.expectOne({ method: 'POST', url: `${droneUrl}/flight-controller` });
    http.expectNone(inspectionsUrl);
    pair.flush({ id: 'fc-1', flightControllerUid: 'SYN-FC', isActive: true });
    http.expectOne(inspectionsUrl).flush({ errorCode: 'FORBIDDEN' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(root.querySelector<HTMLInputElement>('#bistBattery')?.value).toBe('86');
    root.querySelector<HTMLButtonElement>('[data-testid="bist-submit-btn"]')!.click();
    http.expectNone(`${droneUrl}/flight-controller`);
    const retry = http.expectOne(inspectionsUrl);
    expect(retry.request.body.metrics[0]).toMatchObject({ metricCode: 'BATTERY_PERCENT', numericValue: 86 });
    retry.flush({ id: 'syn-inspection', status: 'Incomplete' });
    http.verify();
  });

  it('nạp lại tám số đo; có mục Không đạt thì hiện Cần bảo trì, không bao giờ Đạt chuẩn', () => {
    const { root, http } = setup(undefined, {
      id: 'syn-inspection', status: 'Passed', validUntil: '2099-01-01T00:00:00Z',
      sourceType: 'bist', conclusion: 'Passed', notes: 'Biên bản mẫu',
      metrics: [
        { metricCode: 'BATTERY_PERCENT', numericValue: 86 },
        { metricCode: 'BATTERY_VOLTAGE', numericValue: 24 },
        { metricCode: 'GPS_SATELLITES', numericValue: 12 },
        { metricCode: 'RF_LINK_TELEMETRY', numericValue: 75 },
        { metricCode: 'FRAME_INTEGRITY', boolValue: false },
        { metricCode: 'PROPELLERS_OK', boolValue: true },
        { metricCode: 'MOTORS_OK', boolValue: true },
        { metricCode: 'CAMERA_PAYLOAD_OK', boolValue: true },
      ],
    });
    for (const [id, value] of [['bistBattery', '86'], ['bistVoltage', '24'], ['bistGps', '12'], ['bistRf', '75']]) {
      expect(root.querySelector<HTMLInputElement>(`#${id}`)?.value).toBe(value);
    }
    for (const [id, label] of [['framePassed', 'Không đạt'], ['propellersPassed', 'Đạt'], ['motorsPassed', 'Đạt'], ['cameraPassed', 'Đạt']]) {
      expect(root.querySelector<HTMLSelectElement>(`#${id}`)?.selectedOptions[0]?.textContent).toBe(label);
    }
    expect(root.querySelector<HTMLTextAreaElement>('#bistNotes')?.value).toBe('Biên bản mẫu');
    expect(root.querySelector<HTMLSelectElement>('#bistSource')?.value).toBe('bist');
    expect(root.querySelector('[data-testid="drone-readiness-badge"]')?.textContent).toContain('Cần bảo trì');
    expect(root.textContent).not.toContain('Đạt chuẩn');
    http.verify();
  });

  it.each(['metadata', 'disconnect'])('báo các mục thiếu sau đọc FC (%s) và giữ số đo nhập tay', async (mode) => {
    const { fixture, root, http, connectRealSerial } = setup();
    enter(root, '#bistVoltage', '24');
    if (mode === 'metadata') connectRealSerial.mockResolvedValue({ uid: 'SYN-FC' });
    else connectRealSerial.mockRejectedValue(new Error('Serial failed'));

    root.querySelector<HTMLButtonElement>('[data-testid="fc-connect-btn"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const alert = root.querySelector('[data-testid="missing-metrics-alert"][role="alert"]');
    expect(alert?.textContent).toContain('Dung lượng pin');
    expect(alert?.textContent).toContain('Tín hiệu vô tuyến');
    expect(root.querySelector<HTMLInputElement>('#bistBattery')?.value).toBe('');
    expect(root.querySelector<HTMLInputElement>('#bistVoltage')?.value).toBe('24');
    expect(root.textContent).not.toMatch(/(^|\D)0%/);
    expect(root.querySelector('[data-testid="bist-manual-form"]')).not.toBeNull();
    http.verify();
  });

  it('hiển thị 400 METRICS_REQUIRED, sau đó lưu số đo thật và báo kết quả còn thiếu', () => {
    const { fixture, root, http } = setup();
    const submit = root.querySelector<HTMLButtonElement>('[data-testid="bist-submit-btn"]')!;
    enter(root, '#bistNotes', 'Ghi chú thử nghiệm');
    submit.click();
    const empty = http.expectOne({ method: 'POST', url: inspectionsUrl });
    expect(empty.request.body.metrics).toEqual([]);
    empty.flush({ errorCode: 'METRICS_REQUIRED' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="missing-metrics-alert"]')?.textContent).toContain('Dung lượng pin');
    expect(root.querySelector<HTMLTextAreaElement>('#bistNotes')?.value).toBe('Ghi chú thử nghiệm');

    enter(root, '#bistBattery', '86');
    submit.click();
    const retry = http.expectOne({ method: 'POST', url: inspectionsUrl });
    expect(retry.request.body.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ metricCode: 'BATTERY_PERCENT', numericValue: 86 }),
    ]));
    expect(retry.request.body.metrics).toHaveLength(1);
    expect(retry.request.body.missingMetricCodes).toContain('RF_LINK_TELEMETRY');
    retry.flush({
      id: 'syn-inspection', readiness: 'MaintenanceRequired',
      missingMetrics: ['FLIGHT_CONTROLLER'],
    });
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="missing-metrics-alert"]')?.textContent).toContain('Tín hiệu vô tuyến');
    expect(root.querySelector('[data-testid="missing-metrics-alert"]')?.textContent).toContain('Flight Controller');
    expect(root.querySelector('[data-testid="drone-readiness-badge"]')?.textContent).toContain('Cần bảo trì');
    expect(root.querySelector<HTMLInputElement>('#bistBattery')?.value).toBe('86');
    http.verify();
  });

  it('BRL-12: chọn Camera / Gimbal Không đạt thì tự đặt Failed, gửi Failed và badge là Cần bảo trì', () => {
    const { fixture, root, http } = setup({ id: 'fc-1', flightControllerUid: 'SYN-FC', isActive: true });
    enter(root, '#bistBattery', '86');
    enter(root, '#bistVoltage', '24');
    enter(root, '#bistGps', '12');
    enter(root, '#bistRf', '75');
    for (const id of ['framePassed', 'propellersPassed', 'motorsPassed']) {
      const select = root.querySelector<HTMLSelectElement>(`#${id}`)!;
      select.value = select.options[1].value;
      select.dispatchEvent(new Event('change'));
    }
    const camera = root.querySelector<HTMLSelectElement>('#cameraPassed')!;
    const failOption = Array.from(camera.options).find((option) => option.textContent?.trim() === 'Không đạt')!;
    camera.value = failOption.value;
    camera.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const conclusion = root.querySelector<HTMLSelectElement>('#bistConclusion')!;
    expect(conclusion.querySelector<HTMLOptionElement>('option[value="Passed"]')?.disabled).toBe(false);

    root.querySelector<HTMLButtonElement>('[data-testid="bist-submit-btn"]')!.click();
    const request = http.expectOne({ method: 'POST', url: inspectionsUrl });
    expect(request.request.body.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ metricCode: 'CAMERA_PAYLOAD_OK', boolValue: false, passed: false }),
      ]),
    );
    request.flush({
      id: 'syn-inspection', status: 'Failed', conclusion: 'Failed', validUntil: '2099-01-01T00:00:00Z',
      metrics: [{ metricCode: 'CAMERA_PAYLOAD_OK', boolValue: false, passed: false }],
    });
    fixture.detectChanges();
    const badge = root.querySelector('[data-testid="drone-readiness-badge"]')?.textContent ?? '';
    expect(badge).toContain('Cần bảo trì');
    expect(badge).not.toContain('Đạt chuẩn');
    http.verify();
  });

  it('gửi metricCode RF_LINK_TELEMETRY đúng với BE DroneTechnicalHealthEvaluationPolicy kèm unit % và passed null', () => {
    const { root, http } = setup({ id: 'fc-1', flightControllerUid: 'SYN-FC', isActive: true });
    enter(root, '#bistRf', '82');
    root.querySelector<HTMLButtonElement>('[data-testid="bist-submit-btn"]')!.click();
    const request = http.expectOne({ method: 'POST', url: inspectionsUrl });
    expect(request.request.body.metrics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          metricCode: 'RF_LINK_TELEMETRY',
          numericValue: 82,
          unit: '%',
          passed: null,
        }),
      ]),
    );
    request.flush({ id: 'syn-rf', status: 'Passed', conclusion: 'Passed', metrics: [] });
    http.verify();
  });
});
