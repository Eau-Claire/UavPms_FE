import { HttpErrorResponse } from '@angular/common/http';
import { businessErrorMessage, describeHttpError } from './business-error-messages';

describe('business-error-messages V3 (FE-REQ-201)', () => {
  it.each([
    'DUPLICATE_LINE_CODE',
    'DUPLICATE_TOWER_CODE',
    'LINE_HAS_TOWERS',
    'TOWER_LINE_REGION_MISMATCH',
    'INVALID_TOWER_REORDER_LIST',
    'INVALID_VOLTAGE_LEVEL',
    'RESOURCE_IN_ACTIVE_MISSION',
  ])('has a Vietnamese message for %s', (code) => {
    const message = businessErrorMessage(code);
    expect(message).toBeTruthy();
    expect(message).not.toMatch(/already exists|Cannot|Only 110kV/);
  });

  it('reads the code from errorCode on 400/409 and from message on 403', () => {
    const conflict = new HttpErrorResponse({ status: 409, error: { errorCode: 'LINE_HAS_TOWERS', message: 'Cannot change region or delete transmission line that still has towers.' } });
    expect(describeHttpError(conflict, 'x')).toBe(businessErrorMessage('LINE_HAS_TOWERS'));
    const badRequest = new HttpErrorResponse({ status: 400, error: { errorCode: 'TOWER_LINE_REGION_MISMATCH' } });
    expect(describeHttpError(badRequest, 'x')).toBe(businessErrorMessage('TOWER_LINE_REGION_MISMATCH'));
    const forbidden = new HttpErrorResponse({ status: 403, error: { errorCode: 'FORBIDDEN', message: 'REGION_OUTSIDE_MANAGER_SCOPE' } });
    expect(describeHttpError(forbidden, 'x')).toBe(businessErrorMessage('REGION_OUTSIDE_MANAGER_SCOPE'));
  });
});
