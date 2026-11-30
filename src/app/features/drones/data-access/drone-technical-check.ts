import { FormBuilder, Validators } from '@angular/forms';
import { UavInspectionConclusion, UavInspectionSourceType, UavRecord } from '../../../models/drone-management.models';

export const BIST_NUMERIC_FIELDS = [
  { field: 'batteryPercent', code: 'BATTERY_PERCENT', label: 'Dung lượng pin (%)', subsystem: 'Power', unit: '%', minimum: 50 },
  { field: 'batteryVoltage', code: 'BATTERY_VOLTAGE', label: 'Điện áp pin (V)', subsystem: 'Power', unit: 'V', minimum: 21 },
  { field: 'gpsSatelliteCount', code: 'GPS_SATELLITES', label: 'Số vệ tinh GNSS', subsystem: 'Navigation', unit: 'sats', minimum: 10 },
  { field: 'rfSignalQuality', code: 'RF_SIGNAL_QUALITY', label: 'Tín hiệu vô tuyến (%)', subsystem: 'Communication', unit: '%', minimum: 70 },
] as const;

export const BIST_CHECK_FIELDS = [
  { field: 'framePassed', code: 'FRAME_INTEGRITY', label: 'Khung thân', subsystem: 'Airframe' },
  { field: 'propellersPassed', code: 'PROPELLERS_OK', label: 'Cánh quạt', subsystem: 'Propulsion' },
  { field: 'motorsPassed', code: 'MOTORS_OK', label: 'Động cơ', subsystem: 'Propulsion' },
  { field: 'cameraPassed', code: 'CAMERA_PAYLOAD_OK', label: 'Camera / Gimbal', subsystem: 'Payload' },
] as const;

export const flightControllerForm = (fb: FormBuilder) => fb.nonNullable.group({
  flightControllerUid: ['', Validators.required],
  boardIdentifier: [''],
  firmwareName: [''],
  firmwareVersion: [''],
});

export const inspectionForm = (fb: FormBuilder) => fb.nonNullable.group({
  sourceType: ['manual' as UavInspectionSourceType | '', Validators.required],
  conclusion: ['Passed' as UavInspectionConclusion | '', Validators.required],
  batteryPercent: fb.control<number | null>(null, [Validators.min(0), Validators.max(100)]),
  batteryVoltage: fb.control<number | null>(null, Validators.min(0)),
  gpsSatelliteCount: fb.control<number | null>(null, Validators.min(0)),
  rfSignalQuality: fb.control<number | null>(null, [Validators.min(0), Validators.max(100)]),
  framePassed: fb.control<boolean | null>(null),
  propellersPassed: fb.control<boolean | null>(null),
  motorsPassed: fb.control<boolean | null>(null),
  cameraPassed: fb.control<boolean | null>(null),
  notes: [''],
});

export function flightControllerPayload(form: ReturnType<typeof flightControllerForm>) {
  const raw = form.getRawValue();
  return {
    flightControllerUid: raw.flightControllerUid.trim(),
    boardIdentifier: raw.boardIdentifier.trim() || undefined,
    firmwareName: raw.firmwareName.trim() || undefined,
    firmwareVersion: raw.firmwareVersion.trim() || undefined,
  };
}

export function isSameActiveController(
  active: UavRecord['activeFlightController'],
  controller: ReturnType<typeof flightControllerPayload>,
): boolean {
  return !!active?.isActive && active.flightControllerUid === controller.flightControllerUid &&
    (active.boardIdentifier || undefined) === controller.boardIdentifier &&
    (active.firmwareName || undefined) === controller.firmwareName &&
    (active.firmwareVersion || undefined) === controller.firmwareVersion;
}

export function inspectionPayload(form: ReturnType<typeof inspectionForm>) {
  const raw = form.getRawValue();
  if (form.invalid || !raw.sourceType || !raw.conclusion) return null;

  const readings = BIST_NUMERIC_FIELDS.map(({ field, code, subsystem, unit, minimum }) => {
    const numericValue = raw[field];
    return {
      metricCode: code, subsystem, unit, numericValue, boolValue: null,
      passed: numericValue === null ? null : numericValue >= minimum,
      isRequired: true,
      critical: field === 'batteryPercent',
    };
  });
  const checks = BIST_CHECK_FIELDS.map(({ field, code, subsystem }) => ({
    metricCode: code, subsystem, numericValue: null, boolValue: raw[field], passed: raw[field], isRequired: true,
  }));
  const allMetrics = [...readings, ...checks];
  const metrics = allMetrics.filter((metric) => metric.numericValue != null || metric.boolValue != null);
  return {
    sourceType: raw.sourceType,
    conclusion: raw.conclusion,
    notes: raw.notes.trim() || null,
    metrics,
    missingMetricCodes: allMetrics.filter((metric) => metric.numericValue == null && metric.boolValue == null)
      .map((metric) => metric.metricCode),
  };
}

type InspectionEvidence = Pick<NonNullable<UavRecord['lastTechnicalInspection']>, 'status' | 'validUntil'> &
  { readonly missingMetricCodes?: readonly string[] };

export function droneTechnicalState(
  controller: UavRecord['activeFlightController'],
  inspection: InspectionEvidence | null | undefined,
  now = Date.now(),
) {
  const linked = controller?.isActive === true && Boolean(controller.flightControllerUid);
  const hasPassed = inspection?.status?.trim().toLowerCase() === 'passed' && !inspection.missingMetricCodes?.length;
  const valid = hasPassed && Boolean(inspection.validUntil && Date.parse(inspection.validUntil) > now);
  const reasons: string[] = [];
  if (!linked) reasons.push('Chưa ghép FC.');
  if (!inspection) reasons.push('Chưa có biên bản kiểm định.');
  else if (!hasPassed) reasons.push('Biên bản kiểm định gần nhất chưa đạt.');
  else if (!valid) reasons.push('Biên bản kiểm định đã hết hạn hoặc thiếu ngày hiệu lực.');

  if (linked && valid) return { ready: true, label: 'Đạt chuẩn', reason: '' };
  if (inspection && !valid) return { ready: false, label: 'Cần bảo trì', reason: reasons.join(' ') };
  if (!inspection) return { ready: false, label: 'Chưa kiểm định', reason: reasons.join(' ') };
  return { ready: false, label: 'Chưa ghép FC', reason: reasons.join(' ') };
}
