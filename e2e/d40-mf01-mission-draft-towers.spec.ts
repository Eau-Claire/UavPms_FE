import { expect, Page, test } from '@playwright/test';

const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
const REGION_ID = '22222222-2222-4222-8222-222222222222';
const ASSESSMENT_ID = '33333333-3333-4333-8333-333333333333';
const MISSION_ID = '44444444-4444-4444-8444-444444444444';

function makeJwt(role: string): string {
  const encode = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    sub: `${role.toLowerCase()}-1`,
    role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  return `${header}.${payload}.sig`;
}

async function seedSession(page: Page, role: 'SystemAdmin' | 'Manager' | 'Inspector') {
  const token = makeJwt(role);
  await page.addInitScript(
    ({ userRole, accessToken }) => {
      localStorage.setItem(
        'uavpms.session',
        JSON.stringify({
          user: {
            id: `${userRole.toLowerCase()}-1`,
            email: `${userRole.toLowerCase()}@example.test`,
            fullName: `Test ${userRole}`,
            role: userRole,
            mustChangePassword: false,
          },
          tokens: { accessToken, refreshToken: 'e2e-refresh-token' },
        }),
      );
    },
    { userRole: role, accessToken: token },
  );
}

const PROJECT_DETAIL = {
  id: PROJECT_ID,
  projectCode: 'DKT-D40-E2E',
  name: 'Đợt E2E nhiều tuyến',
  regionId: REGION_ID,
  regionName: 'Phường Tăng Nhơn Phú',
  transmissionLines: [
    { id: 'l1', lineCode: 'LN-171', name: 'Đường dây 171' },
    { id: 'l2', lineCode: 'LN-172', name: 'Đường dây 172' },
  ],
  status: 'Active',
  startDate: '2026-12-01T00:00:00Z',
  endDate: '2099-12-31T23:59:59Z',
  towers: [
    { towerId: 't1', towerCode: 'T-171-01', transmissionLineId: 'l1', transmissionLineCode: 'LN-171', sequenceOrder: 1 },
    { towerId: 't2', towerCode: 'T-171-02', transmissionLineId: 'l1', transmissionLineCode: 'LN-171', sequenceOrder: 2 },
    { towerId: 't4', towerCode: 'T-171-04', transmissionLineId: 'l1', transmissionLineCode: 'LN-171', sequenceOrder: 4 },
    { towerId: 't201', towerCode: 'T-172-01', transmissionLineId: 'l2', transmissionLineCode: 'LN-172', sequenceOrder: 1 },
  ],
  missions: [],
};

const REGION_TOWERS = [
  { id: 't1', regionId: REGION_ID, towerCode: 'T-171-01', latitude: 10.8401, longitude: 106.7901, towerType: 'Cột thép' },
  { id: 't2', regionId: REGION_ID, towerCode: 'T-171-02', latitude: 10.8411, longitude: 106.7911, towerType: 'Cột thép' },
  { id: 't4', regionId: REGION_ID, towerCode: 'T-171-04', latitude: 10.8431, longitude: 106.7931, towerType: 'Cột thép' },
  { id: 't201', regionId: REGION_ID, towerCode: 'T-172-01', latitude: 10.8501, longitude: 106.8001, towerType: 'Cột thép' },
];

test.describe('FE-REQ-237 (D-40): MF01 line/range & Mission Draft tower range (Fixture)', () => {
  test('MF01 selects 1 line from multi-line project, clears on line switch, enforces contiguous range; Mission Draft edits range via PUT /towers and reloads', async ({
    page,
  }) => {
    await seedSession(page, 'Manager');

    let savedTargetIds = ['t1', 't2'];
    let createdAssessmentPayload: Record<string, unknown> | null = null;
    const putTowersPayloads: Record<string, unknown>[] = [];

    await page.route('**/api/v1/**', async (route) => {
      const req = route.request();
      const url = req.url();
      const method = req.method();

      if (url.includes('/projects?') && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              items: [PROJECT_DETAIL],
              pagination: { page: 1, pageSize: 100, totalCount: 1, totalPages: 1 },
            },
          },
        });
      }
      if (url.endsWith(`/projects/${PROJECT_ID}`) && method === 'GET') {
        return route.fulfill({ json: { success: true, data: PROJECT_DETAIL } });
      }
      if (url.includes('/towers?') && url.includes(`regionId=${REGION_ID}`) && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: { items: REGION_TOWERS, pagination: { page: 1, pageSize: 100, totalCount: 4, totalPages: 1 } },
          },
        });
      }
      if (url.includes('/spans') && method === 'GET') {
        return route.fulfill({ json: { success: true, data: { items: [] } } });
      }
      if (url.endsWith('/pre-mission-assessments') && method === 'POST') {
        createdAssessmentPayload = req.postDataJSON() as Record<string, unknown>;
        return route.fulfill({
          status: 201,
          json: {
            success: true,
            data: {
              id: ASSESSMENT_ID,
              assessmentCode: 'PMA-D40-E2E',
              projectId: PROJECT_ID,
              regionId: REGION_ID,
              regionName: 'Phường Tăng Nhơn Phú',
              status: 'READY',
              plannedStart: '2099-12-08T03:00:00Z',
              plannedEnd: '2099-12-08T05:00:00Z',
              towers: [
                { id: 'at1', towerId: 't1', sequence: 1, towerCode: 'T-171-01' },
                { id: 'at2', towerId: 't2', sequence: 2, towerCode: 'T-171-02' },
                { id: 'at4', towerId: 't4', sequence: 3, towerCode: 'T-171-04' },
              ],
              personnelCandidates: [],
              uavCandidates: [],
            },
          },
        });
      }
      if (url.endsWith(`/pre-mission-assessments/${ASSESSMENT_ID}`) && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              id: ASSESSMENT_ID,
              assessmentCode: 'PMA-D40-E2E',
              projectId: PROJECT_ID,
              regionId: REGION_ID,
              regionName: 'Phường Tăng Nhơn Phú',
              status: 'READY',
              plannedStart: '2099-12-08T03:00:00Z',
              plannedEnd: '2099-12-08T05:00:00Z',
              completedMissionId: MISSION_ID,
              towers: [
                { id: 'at1', towerId: 't1', sequence: 1, towerCode: 'T-171-01' },
                { id: 'at2', towerId: 't2', sequence: 2, towerCode: 'T-171-02' },
                { id: 'at4', towerId: 't4', sequence: 3, towerCode: 'T-171-04' },
              ],
              personnelCandidates: [
                { id: 'c1', userId: 'u1', fullName: 'Insp 1', role: 'Inspector', isEligible: true, eligibilityStatus: 'Eligible', availabilityStatus: 'Available', findings: '' },
                { id: 'c2', userId: 'u2', fullName: 'Ana 1', role: 'Analyst', isEligible: true, eligibilityStatus: 'Eligible', availabilityStatus: 'Available', findings: '' },
                { id: 'c3', userId: 'u3', fullName: 'Tech 1', role: 'Technician', isEligible: true, eligibilityStatus: 'Eligible', availabilityStatus: 'Available', findings: '' },
              ],
              uavCandidates: [
                {
                  id: 'dc1',
                  droneId: 'd1',
                  uavCode: 'UAV-01',
                  model: 'M300',
                  isEligible: true,
                  isAvailable: true,
                  operationalStatus: 'Available',
                  technicalHealth: 'Healthy',
                  technicalEligibilityStatus: 'Eligible',
                  technicalInspectionId: 'insp-1',
                  batteryLevel: 85,
                },
              ],
              site: { status: 'PASS' },
              personnel: { status: 'PASS' },
              uav: { status: 'PASS' },
              technical: { status: 'PASS' },
              createdAt: '2026-12-13T00:00:00Z',
            },
          },
        });
      }
      if (url.endsWith(`/missions/${MISSION_ID}/draft`) && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              missionId: MISSION_ID,
              missionCode: 'MS-DRAFT-E2E',
              assessmentId: ASSESSMENT_ID,
              title: 'Nhiệm vụ nháp E2E',
              description: '',
              personnel: [{ userId: 'u1', role: 'INSPECTOR', isRequired: true }],
              droneIds: ['d1'],
              priority: 'NORMAL',
              objective: 'PERIODIC_INSPECTION',
              priorityDefects: [],
              emergencyReason: null,
              isImmediate: false,
              confirmationDeadline: null,
              managerInstructions: null,
            },
          },
        });
      }
      if (url.endsWith(`/missions/${MISSION_ID}`) && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              id: MISSION_ID,
              missionCode: 'MS-DRAFT-E2E',
              title: 'Nhiệm vụ nháp E2E',
              status: 'Draft',
              regionId: REGION_ID,
              boundaryWkt: '',
              targets: savedTargetIds.map((towerId, idx) => ({
                id: `mt-${towerId}`,
                towerId,
                towerCode: towerId.toUpperCase(),
                sequence: idx + 1,
                inspectionStatus: 'Pending',
              })),
              team: [],
            },
          },
        });
      }
      if (url.endsWith(`/missions/${MISSION_ID}/towers`) && method === 'PUT') {
        const body = req.postDataJSON() as Record<string, unknown>;
        putTowersPayloads.push(body);
        savedTargetIds = [...((body['towerIds'] as string[]) ?? [])];
        return route.fulfill({ json: { success: true, message: 'Mission towers confirmed' } });
      }
      if (url.endsWith(`/missions/${MISSION_ID}/draft`) && method === 'PUT') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              missionId: MISSION_ID,
              missionCode: 'MS-DRAFT-E2E',
              assessmentId: ASSESSMENT_ID,
              title: 'Nhiệm vụ nháp E2E',
              description: '',
              personnel: [{ userId: 'u1', role: 'INSPECTOR', isRequired: true }],
              droneIds: ['d1'],
              priority: 'NORMAL',
              objective: 'PERIODIC_INSPECTION',
              priorityDefects: [],
              emergencyReason: null,
              isImmediate: false,
              confirmationDeadline: null,
              managerInstructions: null,
            },
          },
        });
      }
      return route.fulfill({ json: { success: true, data: [] } });
    });

    // 1. MF01: chọn đợt nhiều tuyến -> đổi tuyến xóa cột cũ -> chọn dải liền nhau
    await page.goto('/pre-mission/new');
    await page.locator('#projectId').selectOption(PROJECT_ID);
    await page.locator('#assessment-line').selectOption('l2');
    await page.locator('.tower-pick-list input').first().check();
    await page.locator('#assessment-line').selectOption('l1');
    await expect(page.locator('.tower-pick-list input:checked')).toHaveCount(0);

    await page.locator('.tower-pick-list input').nth(0).check();
    await page.locator('.tower-pick-list input').nth(2).check();
    await expect(page.locator('.tower-pick-list input:checked')).toHaveCount(3);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(new RegExp(`/pre-mission/${ASSESSMENT_ID}$`));
    expect(createdAssessmentPayload?.['towerIds']).toEqual(['t1', 't2', 't4']);

    // 2. Mission Draft: mở ?editMissionId -> sửa dải cột -> PUT /towers -> tải lại giữ nguyên dải
    await page.goto(`/missions/new?editMissionId=${MISSION_ID}`);
    await expect(page.locator('input[data-draft-tower-id="t1"]')).toBeChecked();
    await expect(page.locator('input[data-draft-tower-id="t2"]')).toBeChecked();
    await expect(page.locator('input[data-draft-tower-id="t4"]')).not.toBeChecked();

    await page.locator('input[data-draft-tower-id="t4"]').check();
    await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect.poll(() => putTowersPayloads.length).toBe(1);
    expect(putTowersPayloads[0]['towerIds']).toEqual(['t1', 't2', 't4']);

    await page.reload();
    await expect(page.locator('input[data-draft-tower-id="t4"]')).toBeChecked();

    // 3. RBAC: Inspector bị chặn /403
    await seedSession(page, 'Inspector');
    await page.goto(`/missions/new?editMissionId=${MISSION_ID}`);
    await expect(page).toHaveURL(/\/403$/);
  });
});
