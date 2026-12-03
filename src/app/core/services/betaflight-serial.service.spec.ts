import { TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BetaflightSerialService, SIMULATED_FC_PROFILES } from "./betaflight-serial.service";

describe("BetaflightSerialService", () => {
  let service: BetaflightSerialService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [BetaflightSerialService],
    });
    service = TestBed.inject(BetaflightSerialService);
  });

  afterEach(async () => {
    await service.disconnect();
  });

  it("initializes in disconnected state", () => {
    expect(service.connectionState()).toBe("disconnected");
    expect(service.activeMetadata()).toBeNull();
    expect(service.isSimulated()).toBe(false);
    expect(service.errorMessage()).toBeNull();
  });

  it("connects to a simulated preset profile correctly", async () => {
    const preset = SIMULATED_FC_PROFILES[0];
    const meta = await service.connectSimulated(preset.id);

    expect(service.connectionState()).toBe("connected");
    expect(service.isSimulated()).toBe(true);
    expect(meta.uid).toBe(preset.uid);
    expect(meta.boardIdentifier).toBe(preset.boardIdentifier);
    expect(meta.firmwareName).toBe(preset.firmwareName);
    expect(service.activeMetadata()?.uid).toBe(preset.uid);
  });

  it("connects to a custom simulated UID correctly", async () => {
    const meta = await service.connectSimulated("CUSTOM-FC-ABC-123");

    expect(service.connectionState()).toBe("connected");
    expect(service.isSimulated()).toBe(true);
    expect(meta.uid).toBe("CUSTOM-FC-ABC-123");
    expect(service.activeMetadata()?.uid).toBe("CUSTOM-FC-ABC-123");
  });

  it("disconnects and cleans up connection state", async () => {
    await service.connectSimulated();
    expect(service.connectionState()).toBe("connected");

    await service.disconnect();
    expect(service.connectionState()).toBe("disconnected");
    expect(service.activeMetadata()).toBeNull();
    expect(service.isSimulated()).toBe(false);
  });

  it("handles connectRealSerial gracefully when Web Serial is not supported", async () => {
    vi.spyOn(service, "isWebSerialSupported").mockReturnValue(false);

    await expect(service.connectRealSerial()).rejects.toThrow();
    expect(service.connectionState()).toBe("error");
    expect(service.errorMessage()).toContain("Web Serial API");
  });

  it("calls navigator.serial.requestPort without USB vendor filters", async () => {
    const requestPort = vi.fn().mockRejectedValue(new Error("User cancelled"));
    const originalSerial = (navigator as unknown as { serial?: unknown }).serial;
    Object.defineProperty(navigator, "serial", {
      value: { requestPort },
      configurable: true,
    });

    try {
      await expect(service.connectRealSerial()).rejects.toThrow("User cancelled");
      expect(requestPort).toHaveBeenCalledWith();
    } finally {
      if (originalSerial === undefined) {
        delete (navigator as unknown as { serial?: unknown }).serial;
      } else {
        Object.defineProperty(navigator, "serial", { value: originalSerial, configurable: true });
      }
    }
  });

  it("auto-detects Pixhawk 6C PX4 over MAVLink v2 and reads UID2 and firmware version", async () => {
    const buildMavlinkV2 = (msgid: number, payload: Uint8Array, crcExtra: number): Uint8Array => {
      const frame = new Uint8Array(12 + payload.length);
      frame[0] = 0xfd;
      frame[1] = payload.length;
      frame[5] = 1;
      frame[6] = 1;
      frame[7] = msgid & 0xff;
      frame[8] = (msgid >> 8) & 0xff;
      frame[9] = (msgid >> 16) & 0xff;
      frame.set(payload, 10);
      let crc = 0xffff;
      const acc = (b: number) => {
        let tmp = b ^ (crc & 0xff);
        tmp ^= (tmp << 4) & 0xff;
        crc = ((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4)) & 0xffff;
      };
      for (let i = 1; i < 10 + payload.length; i++) acc(frame[i]);
      acc(crcExtra);
      frame[10 + payload.length] = crc & 0xff;
      frame[11 + payload.length] = (crc >> 8) & 0xff;
      return frame;
    };

    const heartbeat = new Uint8Array(9);
    heartbeat[5] = 12; // MAV_AUTOPILOT_PX4
    const hbFrame = buildMavlinkV2(0, heartbeat, 50);

    const autopilotPayload = new Uint8Array(78);
    const avView = new DataView(autopilotPayload.buffer);
    avView.setUint32(16, (1 << 24) | (15 << 16) | (2 << 8), true); // v1.15.2
    avView.setUint16(32, 0x3162, true); // Holybro VID
    avView.setUint16(34, 0x0041, true);
    const uidBytes = [0x00, 0x3d, 0x00, 0x2a, 0x31, 0x32, 0x51, 0x0e, 0x33, 0x39, 0x35, 0x34];
    autopilotPayload.set(uidBytes, 60);
    const avFrame = buildMavlinkV2(148, autopilotPayload, 178);

    const writes: Uint8Array[] = [];
    let readStep = 0;
    const fakePort = {
      open: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      getInfo: () => ({ usbVendorId: 0x3162, usbProductId: 0x0041 }),
      writable: {
        getWriter: () => ({
          write: vi.fn((chunk: Uint8Array) => {
            writes.push(chunk);
            return Promise.resolve();
          }),
          releaseLock: vi.fn(),
        }),
      },
      readable: {
        getReader: () => ({
          read: vi.fn(async () => {
            readStep += 1;
            if (readStep === 1) return { value: hbFrame, done: false };
            if (readStep === 2) return { value: avFrame, done: false };
            return { value: undefined, done: true };
          }),
          cancel: vi.fn().mockResolvedValue(undefined),
          releaseLock: vi.fn(),
        }),
      },
    };

    const originalSerial = (navigator as unknown as { serial?: unknown }).serial;
    Object.defineProperty(navigator, "serial", {
      value: { requestPort: vi.fn().mockResolvedValue(fakePort) },
      configurable: true,
    });

    try {
      const meta = await service.connectRealSerial();
      expect(meta.uid).toBe("003D002A3132510E33393534");
      expect(meta.firmwareName).toBe("PX4");
      expect(meta.firmwareVersion).toBe("1.15.2");
      expect(meta.boardIdentifier).toBe("Pixhawk (Holybro)");
      expect(meta.apiVersion).toBe("MAVLink v2");
      expect(writes.length).toBeGreaterThanOrEqual(1);
    } finally {
      if (originalSerial === undefined) {
        delete (navigator as unknown as { serial?: unknown }).serial;
      } else {
        Object.defineProperty(navigator, "serial", { value: originalSerial, configurable: true });
      }
    }
  });
});
