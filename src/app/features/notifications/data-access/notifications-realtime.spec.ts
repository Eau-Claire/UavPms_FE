import { realtimeReconnectDelayMs } from './notifications-realtime';

describe('realtimeReconnectDelayMs', () => {
  it('retries quickly at first, then every 15 seconds', () => {
    expect(realtimeReconnectDelayMs(0)).toBe(0);
    expect(realtimeReconnectDelayMs(1)).toBe(2_000);
    expect(realtimeReconnectDelayMs(2)).toBe(5_000);
    expect(realtimeReconnectDelayMs(3)).toBe(10_000);
    expect(realtimeReconnectDelayMs(4)).toBe(15_000);
  });

  it('never gives up (the SignalR default stops after 4 tries, leaving the tab without events until F5)', () => {
    // Trả `null` nghĩa là SignalR ngừng kết nối lại; chính sách này luôn trả một số.
    for (const retry of [5, 10, 100, 10_000]) {
      expect(realtimeReconnectDelayMs(retry)).toBe(15_000);
    }
  });
});
