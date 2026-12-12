import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SystemSettingsApi, validateSystemSettingValue } from './system-settings-api';

const validity = { key: 'Assessment:ValidityHours', dataType: 'Int' } as const;
const reserve = { key: 'Assessment:ReserveBatteryPercent', dataType: 'Double' } as const;

describe('BE-REQ-220 MF01 configuration', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shows the two BE keys in Pre-Mission with hours and percent', async () => {
    const result = firstValueFrom(TestBed.inject(SystemSettingsApi).getAll());
    const testing = TestBed.inject(HttpTestingController);
    testing.expectOne(req => req.url.endsWith('/system-settings')).flush({
      success: true,
      data: [{ ...validity, value: '168' }, { ...reserve, value: '20' }],
    });

    expect(await result).toMatchObject([{ group: 'PreMission', unit: 'giờ' }, { group: 'PreMission', unit: '%' }]);
  });

  it.each(['0', '169', '1.5', '0x10', '1e2'])('rejects validity hours %s outside the allowed integer format or bounds', value => {
    expect(validateSystemSettingValue(validity, value)).not.toBeNull();
  });

  it.each(['0', '100', 'Infinity', 'NaN', '0x10'])('rejects reserve percent %s outside the allowed format or bounds', value => {
    expect(validateSystemSettingValue(reserve, value)).not.toBeNull();
  });

  it('allows the validated hour boundaries and decimal reserve percent', () => {
    expect(validateSystemSettingValue(validity, '1')).toBeNull();
    expect(validateSystemSettingValue(validity, '168')).toBeNull();
    expect(validateSystemSettingValue(reserve, '12.5')).toBeNull();
  });
});
