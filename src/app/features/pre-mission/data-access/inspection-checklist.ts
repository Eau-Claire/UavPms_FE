import { TechnicalInspectionMetricInput } from './pre-mission-api';

export type ChecklistPreset = 'healthy' | 'warning' | 'critical';

export interface InspectionChecklistInput {
  /** `critical` marks the mechanical/sensor items as failed; the numeric readings decide the rest. */
  readonly preset: ChecklistPreset;
  readonly batteryLevel: number;
  readonly gpsSatellites: number;
  readonly rfLinkQuality: number;
  /** A Flight Controller of this UAV is connected (Web Serial or simulator) and paired. */
  readonly flightControllerConnected?: boolean;
}

/**
 * Checklist sent with `POST /uavs/{droneId}/inspections`. The backend rejects an empty list
 * (`METRICS_REQUIRED`) and evaluates battery/RF thresholds from `SystemSettings` when `passed` is omitted.
 */
export function buildInspectionChecklist(input: InspectionChecklistInput): TechnicalInspectionMetricInput[] {
  const mechanicalOk = input.preset !== 'critical';
  const severity = mechanicalOk ? 'Medium' : 'Critical';

  const check = (metricCode: string, subsystem: string, passed: boolean, critical = true): TechnicalInspectionMetricInput => ({
    metricCode,
    subsystem,
    boolValue: passed,
    passed,
    isRequired: true,
    critical,
    severity: passed ? (critical ? 'Medium' : 'Low') : severity,
  });

  const numericMetric = (
    metricCode: string,
    subsystem: string,
    numericValue: number,
    unit: string,
  ): TechnicalInspectionMetricInput => ({
    metricCode,
    subsystem,
    numericValue,
    unit,
    ...(mechanicalOk ? {} : { passed: false, severity: 'Critical' }),
    isRequired: true,
    critical: true,
  });

  return [
    check('FRAME_BODY', 'Airframe', mechanicalOk),
    check('PROP_INTEGRITY', 'Propulsion', mechanicalOk),
    check('MOTORS', 'Propulsion', mechanicalOk),
    numericMetric('BATTERY_HEALTH', 'Power', input.batteryLevel, '%'),
    check('IMU_CALIBRATION', 'Sensors', mechanicalOk),
    numericMetric('GPS_FIX', 'Navigation', input.gpsSatellites, 'sats'),
    {
      metricCode: 'FLIGHT_CONTROLLER',
      subsystem: 'Avionics',
      boolValue: mechanicalOk,
      valueText: input.flightControllerConnected ? 'Đã kết nối Flight Controller khi kiểm định' : null,
      passed: mechanicalOk,
      isRequired: true,
      critical: true,
      severity,
    },
    numericMetric('RF_LINK_TELEMETRY', 'Communication', input.rfLinkQuality, '%'),
    check('CAMERA_PAYLOAD', 'Payload', true, false),
  ];
}
