import { expect, Page, test } from '@playwright/test';

const REGIONS = [
  { id: 'r1', name: 'Phường Tăng Nhơn Phú', code: 'HCM-TNP', type: 'Ward', isActive: true },
  { id: 'r2', name: 'Phường An Phú', code: 'HCM-AP', type: 'Ward', isActive: true },
];

const LINES = [
  {
    id: 'l1',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-171',
    name: 'Đường dây 171',
    voltageKv: 110,
    isActive: true,
    towerCount: 2,
    activeSpanCount: 1,
  },
  {
    id: 'l2',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-172',
    name: 'Đường dây 172',
    voltageKv: 110,
    isActive: true,
    towerCount: 3,
    activeSpanCount: 2,
  },
  {
    id: 'l-inactive',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    lineCode: 'LN-HCM-TDUC-999',
    name: 'Đường dây ngừng hoạt động',
    voltageKv: 110,
    isActive: false,
    towerCount: 1,
    activeSpanCount: 0,
  },
  {
    id: 'l-r2',
    regionId: 'r2',
    regionName: 'Phường An Phú',
    lineCode: 'LN-HCM-AP-201',
    name: 'Đường dây An Phú',
    voltageKv: 110,
    isActive: true,
    towerCount: 4,
    activeSpanCount: 3,
  },
];

function makeJwt(role: string): string {
  const encode = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({
    sub: `${role.toLowerCase()}-1`,
    role,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  return `${header}.${payload}.sig`;
}

async function seedSession(page: Page, role: 'SystemAdmin' | 'Manager' | 'Inspector' | 'Analyst' | 'Technician') {
  const token = makeJwt(role);
  await page.addInitScript(
    ({ userRole, accessToken }) => {
      localStorage.setItem(
        'uavpms.session',
        JSON.stringify({
          user: {
            id: `${userRole.toLowerCase()}-1`,
            email: `${userRole.toLowerCase()}@evn.vn`,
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

function projectDto(overrides: Record<string, unknown> = {}) {
  return {
    id: 'p1',
    projectCode: 'DKT-2026-D40',
    name: 'Đợt kiểm tra nhiều tuyến',
    description: 'Kiểm tra định kỳ',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    transmissionLines: [{ id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' }],
    managerId: 'manager-1',
    managerName: 'Test Manager',
    status: 'Active',
    startDate: '2026-12-10T00:00:00Z',
    endDate: '2026-12-20T16:59:59Z',
    earlyCloseReason: null,
    closedAt: null,
    towerCount: 2,
    activeMissionCount: 0,
    createdAt: '2026-12-10T00:00:00Z',
    updatedAt: null,
    ...overrides,
  };
}

test.describe('FE-REQ-236 (D-40): Multi-line project scope (Fixture)', () => {
  test('creates 1-line and multi-line projects, clears selection on region switch, hides inactive lines, and never calls legacy routes', async ({
    page,
  }) => {
    await seedSession(page, 'Manager');
    const createdPayloads: Record<string, unknown>[] = [];
    const legacyRequests: string[] = [];

    await page.route('**/api/v1/**', async (route) => {
      const req = route.request();
      const url = req.url();
      const method = req.method();

      if (url.includes('/makeup-towers') || (url.includes('/projects/') && url.endsWith('/towers'))) {
        legacyRequests.push(`${method} ${url}`);
      }
      if (url.includes('/regions')) {
        return route.fulfill({ json: { success: true, data: { items: REGIONS } } });
      }
      if (url.includes('/lines')) {
        return route.fulfill({ json: { success: true, data: { items: LINES } } });
      }
      if (url.includes('/gis/infrastructure')) {
        return route.fulfill({ json: { success: true, data: { towers: [], spans: [] } } });
      }
      if (url.endsWith('/projects') && method === 'POST') {
        const body = req.postDataJSON() as Record<string, unknown>;
        createdPayloads.push(body);
        const id = createdPayloads.length === 1 ? 'p-one' : 'p-multi';
        const lineIds = (body['transmissionLineIds'] as string[]) ?? [];
        const dtoLines = LINES.filter((l) => lineIds.includes(l.id)).map((l) => ({
          id: l.id,
          lineCode: l.lineCode,
          name: l.name,
        }));
        return route.fulfill({
          json: {
            success: true,
            data: projectDto({
              id,
              projectCode: body['projectCode'],
              name: body['name'],
              regionId: body['regionId'],
              transmissionLines: dtoLines,
              status: 'Draft',
            }),
          },
        });
      }
      if (url.endsWith('/activate') && method === 'POST') {
        const id = url.includes('/p-one/') ? 'p-one' : 'p-multi';
        return route.fulfill({ json: { success: true, data: projectDto({ id, status: 'Active' }) } });
      }
      if (url.endsWith('/projects/p-one') && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              ...projectDto({
                id: 'p-one',
                regionId: 'r2',
                regionName: 'Phường An Phú',
                transmissionLines: [{ id: 'l-r2', lineCode: 'LN-HCM-AP-201', name: 'Đường dây An Phú' }],
              }),
              towers: [],
              missions: [],
            },
          },
        });
      }
      if (url.endsWith('/projects/p-multi') && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              ...projectDto({
                id: 'p-multi',
                transmissionLines: [
                  { id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' },
                  { id: 'l2', lineCode: 'LN-HCM-TDUC-172', name: 'Đường dây 172' },
                ],
              }),
              towers: [
                {
                  towerId: 't1',
                  towerCode: 'HCM-TNP-171-T01',
                  transmissionLineId: 'l1',
                  transmissionLineCode: 'LN-HCM-TDUC-171',
                  sequenceOrder: 1,
                  towerType: 'Cột thép',
                },
              ],
              missions: [],
            },
          },
        });
      }
      return route.fulfill({ json: { success: true, data: [] } });
    });

    // 1. Tạo đợt 1 tuyến ở vùng r2 (sau khi chọn r1 rồi đổi sang r2)
    await page.goto('/projects/new');
    await page.locator('#project-region').selectOption('r1');
    await expect(page.locator('input[data-line-id="l-inactive"]')).toHaveCount(0);
    await page.locator('input[data-line-id="l1"]').check();
    await page.locator('#project-region').selectOption('r2');
    await expect(page.locator('input[data-line-id]:checked')).toHaveCount(0);
    await page.locator('input[data-line-id="l-r2"]').check();

    await page.locator('#project-code').fill('DKT-ONE-LINE');
    await page.locator('#project-name').fill('Đợt một tuyến');
    await page.locator('#project-start').fill('10/12/2026');
    await page.locator('#project-end').fill('20/12/2026');
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/projects\/p-one$/);
    await expect(page.locator('.line-overview-card')).toContainText('LN-HCM-AP-201');

    // 2. Tạo đợt nhiều tuyến ở vùng r1
    await page.goto('/projects/new');
    await page.locator('#project-region').selectOption('r1');
    await page.locator('input[data-line-id="l1"]').check();
    await page.locator('input[data-line-id="l2"]').check();
    await page.locator('#project-code').fill('DKT-MULTI-LINE');
    await page.locator('#project-name').fill('Đợt nhiều tuyến');
    await page.locator('#project-start').fill('10/12/2026');
    await page.locator('#project-end').fill('20/12/2026');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/projects\/p-multi$/);
    await expect(page.locator('.line-overview-card')).toContainText('LN-HCM-TDUC-171');
    await expect(page.locator('.line-overview-card')).toContainText('LN-HCM-TDUC-172');
    await expect(page.locator('[role="tab"]')).toHaveCount(2);

    expect(createdPayloads[0]['transmissionLineIds']).toEqual(['l-r2']);
    expect(createdPayloads[1]['transmissionLineIds']).toEqual(['l1', 'l2']);
    expect(createdPayloads[1]).not.toHaveProperty('towerIds');
    expect(createdPayloads[1]).not.toHaveProperty('transmissionLineId');
    expect(legacyRequests).toEqual([]);
  });

  test('Active adds lines via PUT with full array, surfaces 409 PROJECT_LINE_LOCKED & 400 wrong-region/inactive errors keeping form', async ({
    page,
  }) => {
    await seedSession(page, 'SystemAdmin');
    const putBodies: Record<string, unknown>[] = [];
    let currentLines = [{ id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' }];

    await page.route('**/api/v1/**', async (route) => {
      const req = route.request();
      const url = req.url();
      const method = req.method();

      if (url.includes('/regions')) {
        return route.fulfill({ json: { success: true, data: { items: REGIONS } } });
      }
      if (url.includes('/lines')) {
        return route.fulfill({ json: { success: true, data: { items: LINES } } });
      }
      if (url.includes('/gis/infrastructure')) {
        return route.fulfill({ json: { success: true, data: { towers: [], spans: [] } } });
      }
      if (url.endsWith('/projects/p1') && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              ...projectDto({ id: 'p1', transmissionLines: currentLines, status: 'Active' }),
              towers: [],
              missions: [],
            },
          },
        });
      }
      if (url.endsWith('/projects/p1') && method === 'PUT') {
        const body = req.postDataJSON() as Record<string, unknown>;
        putBodies.push(body);
        if (putBodies.length === 1) {
          return route.fulfill({
            status: 409,
            json: { success: false, errorCode: 'PROJECT_LINE_LOCKED', message: 'PROJECT_LINE_LOCKED: cannot remove' },
          });
        }
        if (putBodies.length === 2) {
          return route.fulfill({
            status: 400,
            json: {
              success: false,
              errorCode: 'PROJECT_LINE_REGION_MISMATCH',
              message: 'PROJECT_LINE_REGION_MISMATCH: wrong region',
            },
          });
        }
        currentLines = [
          { id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' },
          { id: 'l2', lineCode: 'LN-HCM-TDUC-172', name: 'Đường dây 172' },
        ];
        return route.fulfill({
          json: { success: true, data: projectDto({ id: 'p1', transmissionLines: currentLines, status: 'Active' }) },
        });
      }
      return route.fulfill({ json: { success: true, data: [] } });
    });

    await page.goto('/projects/p1/edit');
    await expect(page.locator('input[data-line-id="l1"]')).toBeDisabled();
    await expect(page.locator('input[data-line-id="l1"]')).toBeChecked();
    await expect(page.locator('input[data-line-id="l2"]')).toBeEnabled();

    await page.locator('input[data-line-id="l2"]').check();

    // 1. 409 PROJECT_LINE_LOCKED giữ form và hiện lỗi rõ
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('.app-error-banner')).toContainText('chỉ được thêm tuyến mới, không thể bỏ tuyến đã gắn');
    await expect(page).toHaveURL(/\/projects\/p1\/edit$/);

    // 2. 400 PROJECT_LINE_REGION_MISMATCH giữ form và hiện lỗi rõ
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('.app-error-banner')).toContainText('không thuộc khu vực của đợt kiểm tra');
    await expect(page).toHaveURL(/\/projects\/p1\/edit$/);

    // 3. Thêm tuyến thành công và đọc lại trên chi tiết đợt
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/projects\/p1$/);
    await expect(page.locator('.line-overview-card')).toContainText('LN-HCM-TDUC-171');
    await expect(page.locator('.line-overview-card')).toContainText('LN-HCM-TDUC-172');
    expect(putBodies[2]['transmissionLineIds']).toEqual(['l1', 'l2']);
  });

  test('legacy 0-line Active project assigns lines via detail CTA and enforces RBAC /403', async ({ page }) => {
    await seedSession(page, 'Manager');
    let assigned = false;

    await page.route('**/api/v1/**', async (route) => {
      const req = route.request();
      const url = req.url();
      const method = req.method();
      if (url.includes('/regions')) return route.fulfill({ json: { success: true, data: { items: REGIONS } } });
      if (url.includes('/lines')) return route.fulfill({ json: { success: true, data: { items: LINES } } });
      if (url.includes('/gis/infrastructure')) {
        return route.fulfill({ json: { success: true, data: { towers: [], spans: [] } } });
      }
      if (url.endsWith('/projects/p-zero') && method === 'GET') {
        return route.fulfill({
          json: {
            success: true,
            data: {
              ...projectDto({
                id: 'p-zero',
                transmissionLines: assigned
                  ? [{ id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' }]
                  : [],
                status: 'Active',
                towerCount: assigned ? 2 : 0,
              }),
              towers: [],
              missions: [],
            },
          },
        });
      }
      if (url.endsWith('/projects/p-zero') && method === 'PUT') {
        assigned = true;
        return route.fulfill({
          json: {
            success: true,
            data: projectDto({
              id: 'p-zero',
              transmissionLines: [{ id: 'l1', lineCode: 'LN-HCM-TDUC-171', name: 'Đường dây 171' }],
              status: 'Active',
            }),
          },
        });
      }
      return route.fulfill({ json: { success: true, data: [] } });
    });

    await page.goto('/projects/p-zero');
    await expect(page.locator('.line-overview-card')).toContainText('Chưa gán đường dây');
    await page.getByRole('button', { name: 'Gán đường dây' }).click();
    await expect(page).toHaveURL(/\/projects\/p-zero\/edit$/);
    await page.locator('input[data-line-id="l1"]').check();
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/projects\/p-zero$/);
    await expect(page.locator('.line-overview-card')).toContainText('LN-HCM-TDUC-171');

    // Non-Manager/Admin bị chặn về /403
    await seedSession(page, 'Inspector');
    await page.goto('/projects/new');
    await expect(page).toHaveURL(/\/403$/);
  });
});
