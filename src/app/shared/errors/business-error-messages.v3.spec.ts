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

describe('business-error-messages BE-REQ-209 (FE-REQ-209-ward-only-regions)', () => {
  it.each([
    ['REGION_LEVEL_NOT_OPERATIONAL', 'Chỉ được chọn khu vực cấp Phường đang hoạt động (không chọn cấp Tỉnh/Thành phố).'],
    ['REGION_INACTIVE', 'Khu vực đã ngừng hoạt động, không thể chọn hoặc gán mới.'],
    ['REGION_HAS_ACTIVE_ASSETS', 'Không thể ngừng hoạt động hoặc đổi cấp khu vực khi vẫn còn tuyến, cột, UAV, dự án hoặc khu vực con đang hoạt động.'],
    ['REGION_TYPE_INVALID', 'Loại khu vực không hợp lệ.'],
    ['REGION_PARENT_REQUIRED', 'Khu vực cấp Phường cần gắn với một Thành phố/Tỉnh đang hoạt động.'],
    ['REGION_PARENT_INVALID', 'Khu vực cấp cha không hợp lệ hoặc đã ngừng hoạt động.'],
  ])('FR-007: maps %s to clear Vietnamese message via describeHttpError', (code, expected) => {
    expect(businessErrorMessage(code)).toBe(expected);
    const err = new HttpErrorResponse({ status: code === 'REGION_HAS_ACTIVE_ASSETS' ? 409 : 400, error: { errorCode: code } });
    expect(describeHttpError(err, 'fallback')).toBe(expected);
  });
});
