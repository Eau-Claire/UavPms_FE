import { Injectable } from '@angular/core';

export interface TrustedDeviceEntry {
  readonly deviceId: string;
  readonly email: string;
  readonly username?: string;
  readonly deviceTrustToken: string;
  readonly trustedUntil: number;
}

const TRUST_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class TrustedDeviceService {
  private readonly deviceIdKey = 'uavpms.device_id';
  private readonly trustedDevicesKey = 'uavpms.trusted_devices';

  getDeviceId(): string {
    try {
      let id = localStorage.getItem(this.deviceIdKey);
      if (!id) {
        id = 'dev_' + crypto.randomUUID();
        localStorage.setItem(this.deviceIdKey, id);
      }
      return id;
    } catch {
      return 'dev_default';
    }
  }

  getTrustToken(emailOrUsername: string, deviceId = this.getDeviceId()): string | undefined {
    const identity = emailOrUsername.trim().toLowerCase();
    if (!identity || deviceId === 'dev_default') return undefined;
    const entries = this.readEntries().filter((entry) => entry.deviceId === deviceId && entry.trustedUntil > Date.now());
    if (identity.includes('@')) return entries.find((entry) => entry.email === identity)?.deviceTrustToken;

    // Chỉ dùng username do máy chủ trả về. Không đoán tài khoản từ phần trước @.
    const matches = entries.filter((entry) => entry.username === identity);
    return matches.length === 1 ? matches[0].deviceTrustToken : undefined;
  }

  isDeviceTrusted(emailOrUsername: string): boolean {
    return Boolean(this.getTrustToken(emailOrUsername));
  }

  trustDevice(email: string, deviceId: string, token: string, expiresAt?: unknown, username?: string): void {
    const identity = email.trim().toLowerCase();
    if (!identity || !deviceId || deviceId === 'dev_default' || !token.trim()) return;

    const now = Date.now();
    const localLimit = now + TRUST_WINDOW_MS;
    let trustedUntil = localLimit;
    if (typeof expiresAt === 'number') trustedUntil = expiresAt;
    if (typeof expiresAt === 'string') trustedUntil = Date.parse(expiresAt);
    if (!Number.isFinite(trustedUntil) || trustedUntil <= now) return;

    const entries = this.readEntries().filter((entry) =>
      (entry.email !== identity || entry.deviceId !== deviceId) && entry.trustedUntil > now,
    );
    this.writeEntries([...entries, {
      email: identity,
      deviceId,
      username: username?.trim().toLowerCase() || undefined,
      deviceTrustToken: token,
      trustedUntil: Math.min(trustedUntil, localLimit),
    }]);
  }

  untrustDevice(emailOrUsername?: string): void {
    const identity = emailOrUsername?.trim().toLowerCase();
    const deviceId = this.getDeviceId();
    const entries = this.readEntries().filter((entry) =>
      identity && (entry.deviceId !== deviceId || (entry.email !== identity && entry.username !== identity)),
    );
    this.writeEntries(entries);
  }

  private readEntries(): readonly TrustedDeviceEntry[] {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(this.trustedDevicesKey) ?? '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((value: unknown): value is TrustedDeviceEntry => {
        if (!value || typeof value !== 'object') return false;
        const item = value as Partial<TrustedDeviceEntry>;
        return typeof item.email === 'string' && typeof item.deviceId === 'string' &&
          typeof item.deviceTrustToken === 'string' && !!item.deviceTrustToken.trim() &&
          typeof item.trustedUntil === 'number' && Number.isFinite(item.trustedUntil);
      });
    } catch {
      return [];
    }
  }

  private writeEntries(entries: readonly TrustedDeviceEntry[]): void {
    try {
      localStorage.setItem(this.trustedDevicesKey, JSON.stringify(entries));
    } catch {
      // Trình duyệt không cho lưu thì lần đăng nhập tiếp theo tiếp tục qua OTP.
    }
  }
}

