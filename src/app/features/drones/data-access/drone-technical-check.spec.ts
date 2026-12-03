import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { describe, expect, it } from 'vitest';
import { inspectionForm, inspectionPayload } from './drone-technical-check';

describe('BIST inspection payload', () => {
  it('marks all 8 metrics as critical', () => {
    const form = inspectionForm(TestBed.inject(FormBuilder));
    form.patchValue({
      batteryPercent: 90,
      batteryVoltage: 24,
      gpsSatelliteCount: 14,
      rfSignalQuality: 90,
      framePassed: true,
      propellersPassed: true,
      motorsPassed: true,
      cameraPassed: true,
    });
    const payload = inspectionPayload(form);
    expect(payload?.metrics).toHaveLength(8);
    expect(payload?.metrics.every((metric) => metric.critical === true)).toBe(true);
  });
});
