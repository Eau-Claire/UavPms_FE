import { normalizeNotification, notificationBodyCopy } from './notifications-api';

describe('notification body copy', () => {
  it('drops the legacy before/after proof wording from the BE maintenance notification', () => {
    const notification = normalizeNotification({
      id: 'n1', title: 'Phiếu bảo trì chờ nghiệm thu',
      body: 'Phiếu TKT-1 đã có minh chứng trước/sau và báo cáo kỹ thuật, chờ bạn nghiệm thu.',
    });
    expect(notification.body).toBe('Phiếu TKT-1 đã có ảnh minh chứng và báo cáo kỹ thuật, chờ bạn nghiệm thu.');
  });

  it('keeps any other body unchanged', () => {
    expect(notificationBodyCopy('Nhiệm vụ MS-1 đã hoàn thành.')).toBe('Nhiệm vụ MS-1 đã hoàn thành.');
  });
});
