import { Injectable, signal } from '@angular/core';
import { FlightControllerMetadata } from '../../models/flight-controller.models';

export type SerialConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface SimulatedFcProfile {
  id: string;
  name: string;
  uid: string;
  boardIdentifier: string;
  firmwareName: string;
  firmwareVersion: string;
  deviceName: string;
}

export const SIMULATED_FC_PROFILES: readonly SimulatedFcProfile[] = [
  {
    id: 'uav-hn-01',
    name: 'UAV-HN-01 (DJI M350 - S7X2 / Betaflight)',
    uid: '200021000A51353331343336',
    boardIdentifier: 'S7X2',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.5',
    deviceName: 'UAV-HCM-01',
  },
  {
    id: 'uav-hn-02',
    name: 'UAV-HN-02 (DJI M350 Alpha 2 - SpeedyBee F405 V3)',
    uid: '200021000A51353331343337',
    boardIdentifier: 'SPEEDYBEEF405V3',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.1',
    deviceName: 'UAV-HCM-02',
  },
  {
    id: 'uav-hn-03',
    name: 'UAV-HN-03 (DJI M300 Beta 1 - Matek F405-TE)',
    uid: '200021000A51353331343338',
    boardIdentifier: 'MATEKF405-TE',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.2',
    deviceName: 'UAV-HCM-03',
  },
  {
    id: 'uav-hn-04',
    name: 'UAV-HN-04 (Mavic 3E Rapid - SpeedyBee F405 V3)',
    uid: '200021000A51353331343339',
    boardIdentifier: 'SPEEDYBEEF405V3',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.0',
    deviceName: 'UAV-HCM-04',
  },
  {
    id: 'uav-hn-05',
    name: 'UAV-HN-05 (Autel EVO Max 4T - iFlight Blitz F7)',
    uid: '200021000A5135333134333A',
    boardIdentifier: 'IFLIGHT_BLITZ_F7',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.1',
    deviceName: 'UAV-HN-05',
  },
  {
    id: 'uav-hn-06',
    name: 'UAV-HN-06 (Inspire 3 RTK - Kakute F7)',
    uid: '200021000A5135333134333B',
    boardIdentifier: 'KAKUTEF7',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.3',
    deviceName: 'UAV-HN-06',
  },
  {
    id: 'uav-hn-07',
    name: 'UAV-HN-07 (Freefly Alta X - SpeedyBee F405 V3)',
    uid: '200021000A5135333134333C',
    boardIdentifier: 'SPEEDYBEEF405V3',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.5',
    deviceName: 'UAV-HN-07',
  },
  {
    id: 'uav-dn-01',
    name: 'UAV-DN-01 (DJI M350 Miền Trung - Matek F405-TE)',
    uid: '200021000A5135333134333D',
    boardIdentifier: 'MATEKF405-TE',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.1',
    deviceName: 'UAV-DN-01',
  },
  {
    id: 'uav-dn-02',
    name: 'UAV-DN-02 (Matrice 30T - SpeedyBee F405 V3)',
    uid: '200021000A5135333134333E',
    boardIdentifier: 'SPEEDYBEEF405V3',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.2',
    deviceName: 'UAV-DN-02',
  },
  {
    id: 'uav-hcm-01',
    name: 'UAV-HCM-01 (DJI M350 Miền Nam - SpeedyBee F405 V3)',
    uid: '200021000A5135333134333F',
    boardIdentifier: 'SPEEDYBEEF405V3',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.4',
    deviceName: 'UAV-HCM-01',
  },
  {
    id: 'uav-hcm-02',
    name: 'UAV-HCM-02 (Mavic 3 Thermal - Matek F405-TE)',
    uid: '200021000A51353331343340',
    boardIdentifier: 'MATEKF405-TE',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.1',
    deviceName: 'UAV-HCM-02',
  },
  {
    id: 'f405-speedybee',
    name: 'SpeedyBee F405 V3 (Legacy Demo UID)',
    uid: 'BF-F405-A1B2C3D4',
    boardIdentifier: 'SPEEDYBEEF405V3',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.1',
    deviceName: 'UAV-Survey-Hexa-01',
  },
  {
    id: 'f722-matek',
    name: 'Matek F722-SE (Legacy Demo UID)',
    uid: 'BF-F722-E5F6G7H8',
    boardIdentifier: 'MATEKF722',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.0',
    deviceName: 'UAV-LineInspector-02',
  },
  {
    id: 'h743-kakute',
    name: 'Holybro Kakute H7 (Legacy Demo UID)',
    uid: 'BF-H743-9A8B7C6D',
    boardIdentifier: 'KAKUTEH7',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.2',
    deviceName: 'UAV-Thermal-Drone-03',
  },
  {
    id: 'unregistered-new-fc',
    name: 'Flight Controller Mới Chưa Đăng Ký (Unregistered)',
    uid: 'BF-NEW-FC-UNPAIRED-99',
    boardIdentifier: 'MATEKF405TE',
    firmwareName: 'Betaflight',
    firmwareVersion: '4.5.1',
    deviceName: 'New-Assembled-Quadcopter',
  },
];

const MSP_FC_VARIANT = 2;
const MSP_FC_VERSION = 3;
const MSP_BOARD_INFO = 4;
const MSP_NAME = 11;
const MSP_UID = 160;

const MAVLINK_STX_V1 = 0xfe;
const MAVLINK_STX_V2 = 0xfd;
const MAVLINK_MSG_HEARTBEAT = 0;
const MAVLINK_MSG_COMMAND_LONG = 76;
const MAVLINK_MSG_AUTOPILOT_VERSION = 148;
const MAV_CMD_REQUEST_MESSAGE = 512;
const MAV_CMD_REQUEST_AUTOPILOT_CAPABILITIES = 520;
const MAVLINK_CRC_EXTRA: Readonly<Record<number, number>> = {
  [MAVLINK_MSG_HEARTBEAT]: 50,
  [MAVLINK_MSG_COMMAND_LONG]: 152,
  [MAVLINK_MSG_AUTOPILOT_VERSION]: 178,
};
const MAV_AUTOPILOT_ARDUPILOT = 3;
const MAV_AUTOPILOT_PX4 = 12;

interface ParsedMavlinkFrame {
  readonly version: 1 | 2;
  readonly sysid: number;
  readonly compid: number;
  readonly msgid: number;
  readonly payload: Uint8Array;
  readonly nextOffset: number;
}

interface MavlinkHeartbeatInfo {
  readonly sysid: number;
  readonly compid: number;
  readonly autopilot: number;
  readonly version: 1 | 2;
}

interface WebSerialPort {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  getInfo?: () => { usbVendorId?: number; usbProductId?: number };
  writable: WritableStream<Uint8Array>;
  readable: ReadableStream<Uint8Array>;
}

interface WebSerialNavigator {
  serial: {
    requestPort(options?: { filters?: { usbVendorId: number }[] }): Promise<WebSerialPort>;
  };
}

@Injectable({
  providedIn: 'root',
})
export class BetaflightSerialService {
  readonly connectionState = signal<SerialConnectionState>('disconnected');
  readonly activeMetadata = signal<FlightControllerMetadata | null>(null);
  readonly isSimulated = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  private port: WebSerialPort | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private pendingRead: Promise<ReadableStreamReadResult<Uint8Array>> | null = null;
  private rxBuffer: number[] = [];

  isWebSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  async connectRealSerial(): Promise<FlightControllerMetadata> {
    if (!this.isWebSerialSupported()) {
      const err = 'Trình duyệt của bạn không hỗ trợ Web Serial API. Vui lòng sử dụng Google Chrome hoặc Edge, hoặc dùng chế độ Giả lập (Simulator).';
      this.errorMessage.set(err);
      this.connectionState.set('error');
      throw new Error(err);
    }

    try {
      this.connectionState.set('connecting');
      this.errorMessage.set(null);
      this.isSimulated.set(false);
      this.rxBuffer = [];
      this.pendingRead = null;

      const nav = navigator as unknown as WebSerialNavigator;
      // Không lọc usbVendorId để hiển thị mọi cổng COM Type-C (Pixhawk 6C, CP210x, CH340, FTDI, STM32...).
      this.port = await nav.serial.requestPort();

      await this.port.open({ baudRate: 115200 });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();

      const metadata = await this.detectAndReadControllerMetadata();
      this.activeMetadata.set(metadata);
      this.connectionState.set('connected');
      return metadata;
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Không thể kết nối đến cổng Serial của Flight Controller.';
      this.errorMessage.set(message);
      this.connectionState.set('error');
      await this.disconnect();
      throw err;
    }
  }

  async connectSimulated(profileOrUid?: string): Promise<FlightControllerMetadata> {
    this.connectionState.set('connecting');
    this.errorMessage.set(null);
    this.isSimulated.set(true);

    await new Promise((resolve) => setTimeout(resolve, 200));

    let profile = SIMULATED_FC_PROFILES.find((p) => p.id === profileOrUid || p.uid === profileOrUid);
    if (!profile) {
      if (profileOrUid && profileOrUid.trim()) {
        const clean = profileOrUid.trim().toUpperCase();
        profile = {
          id: 'custom-fc',
          name: `Custom FC (${clean})`,
          uid: clean,
          boardIdentifier: 'STM32F405',
          firmwareName: 'Betaflight',
          firmwareVersion: '4.5.1',
          deviceName: 'Custom-Drone-FC',
        };
      } else {
        profile = SIMULATED_FC_PROFILES[0];
      }
    }

    const metadata: FlightControllerMetadata = {
      uid: profile.uid,
      boardIdentifier: profile.boardIdentifier,
      firmwareName: profile.firmwareName,
      firmwareVersion: profile.firmwareVersion,
      deviceName: profile.deviceName,
      apiVersion: 'MSP v1.45',
    };

    this.activeMetadata.set(metadata);
    this.connectionState.set('connected');
    return metadata;
  }

  async disconnect(): Promise<void> {
    try {
      this.pendingRead = null;
      this.rxBuffer = [];
      if (this.reader) {
        await this.reader.cancel().catch(() => undefined);
        this.reader.releaseLock?.();
        this.reader = null;
      }
      if (this.writer) {
        this.writer.releaseLock?.();
        this.writer = null;
      }
      if (this.port) {
        await this.port.close().catch(() => undefined);
        this.port = null;
      }
    } catch {
      // Ignore cleanup error
    } finally {
      this.connectionState.set('disconnected');
      this.activeMetadata.set(null);
      this.isSimulated.set(false);
      this.errorMessage.set(null);
    }
  }

  private async detectAndReadControllerMetadata(): Promise<FlightControllerMetadata> {
    // Pixhawk / PX4 / ArduPilot tự phát HEARTBEAT qua MAVLink; nghe nhanh trước, rồi chủ động hỏi AUTOPILOT_VERSION.
    const heartbeat = await this.listenForMavlinkHeartbeat(900);
    if (heartbeat) {
      return await this.readMavlinkMetadata(heartbeat);
    }

    // Thử gửi yêu cầu MAVLink AUTOPILOT_VERSION phòng trường hợp FC chỉ trả lời theo yêu cầu.
    const mavResult = await this.requestMavlinkAutopilotVersion(1, 1, 800);
    if (mavResult) {
      return mavResult;
    }

    // Nếu không có MAVLink, chuyển sang giao thức Betaflight / INAV MSP.
    return await this.readBetaflightMetadataOverMsp();
  }

  private async listenForMavlinkHeartbeat(timeoutMs: number): Promise<MavlinkHeartbeatInfo | null> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const frame = this.consumeNextMavlinkFrame();
      if (frame) {
        if (frame.msgid === MAVLINK_MSG_HEARTBEAT && frame.payload.length >= 6) {
          return {
            sysid: frame.sysid,
            compid: frame.compid,
            autopilot: frame.payload[5],
            version: frame.version,
          };
        }
        continue;
      }
      const gotBytes = await this.fillRxBuffer(Math.min(250, Math.max(10, deadline - Date.now())));
      if (!gotBytes && Date.now() >= deadline) break;
    }
    return null;
  }

  private async readMavlinkMetadata(heartbeat: MavlinkHeartbeatInfo): Promise<FlightControllerMetadata> {
    const requested = await this.requestMavlinkAutopilotVersion(heartbeat.sysid, heartbeat.compid, 1800, heartbeat);
    if (requested) return requested;
    throw new Error(
      'Đã phát hiện tín hiệu MAVLink từ Flight Controller nhưng thiết bị không phản hồi UID phần cứng (AUTOPILOT_VERSION). Hãy thử chọn cổng COM còn lại của Pixhawk hoặc nhập UID thủ công.',
    );
  }

  private async requestMavlinkAutopilotVersion(
    sysid: number,
    compid: number,
    timeoutMs: number,
    heartbeatHint: MavlinkHeartbeatInfo | null = null,
  ): Promise<FlightControllerMetadata | null> {
    if (!this.writer) return null;

    await this.writer.write(buildMavlinkCommandLong(sysid, compid, MAV_CMD_REQUEST_MESSAGE, MAVLINK_MSG_AUTOPILOT_VERSION, 1));
    await this.writer.write(buildMavlinkCommandLong(sysid, compid, MAV_CMD_REQUEST_AUTOPILOT_CAPABILITIES, 1, 2));

    let latestHeartbeat = heartbeatHint;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const frame = this.consumeNextMavlinkFrame();
      if (frame) {
        if (frame.msgid === MAVLINK_MSG_HEARTBEAT && frame.payload.length >= 6) {
          latestHeartbeat = {
            sysid: frame.sysid,
            compid: frame.compid,
            autopilot: frame.payload[5],
            version: frame.version,
          };
        } else if (frame.msgid === MAVLINK_MSG_AUTOPILOT_VERSION) {
          const parsed = this.parseMavlinkAutopilotVersion(frame, latestHeartbeat);
          if (parsed) return parsed;
        }
        continue;
      }
      const gotBytes = await this.fillRxBuffer(Math.min(300, Math.max(10, deadline - Date.now())));
      if (!gotBytes && Date.now() >= deadline) break;
    }
    return null;
  }

  private parseMavlinkAutopilotVersion(
    frame: ParsedMavlinkFrame,
    heartbeat: MavlinkHeartbeatInfo | null,
  ): FlightControllerMetadata | null {
    const padded = new Uint8Array(78);
    padded.set(frame.payload.subarray(0, 78));
    const view = new DataView(padded.buffer);

    const uid2Hex = formatMavlinkUid2(padded.subarray(60, 78));
    const uid64Hex = formatMavlinkUid64(padded.subarray(8, 16));
    const uid = uid2Hex || uid64Hex;
    if (!uid) return null;

    const flightSw = view.getUint32(16, true);
    const firmwareVersion = flightSw > 0
      ? `${(flightSw >>> 24) & 0xff}.${(flightSw >>> 16) & 0xff}.${(flightSw >>> 8) & 0xff}`
      : undefined;

    const vendorId = view.getUint16(32, true);
    const productId = view.getUint16(34, true);
    const boardIdentifier = resolveMavlinkBoardLabel(vendorId, productId, this.port?.getInfo?.());

    const autopilot = heartbeat?.autopilot;
    let firmwareName = 'MAVLink';
    if (autopilot === MAV_AUTOPILOT_PX4) firmwareName = 'PX4';
    else if (autopilot === MAV_AUTOPILOT_ARDUPILOT) firmwareName = 'ArduPilot';

    return {
      uid,
      boardIdentifier,
      firmwareName,
      firmwareVersion,
      apiVersion: `MAVLink v${frame.version}`,
    };
  }

  private consumeNextMavlinkFrame(): ParsedMavlinkFrame | null {
    while (this.rxBuffer.length > 0) {
      const stxIdx = this.rxBuffer.findIndex((b) => b === MAVLINK_STX_V1 || b === MAVLINK_STX_V2);
      if (stxIdx < 0) {
        this.rxBuffer = [];
        return null;
      }
      if (stxIdx > 0) {
        this.rxBuffer.splice(0, stxIdx);
      }

      const stx = this.rxBuffer[0];
      if (stx === MAVLINK_STX_V1) {
        if (this.rxBuffer.length < 8) return null;
        const len = this.rxBuffer[1];
        const total = 8 + len;
        if (this.rxBuffer.length < total) return null;

        const frame = this.rxBuffer.slice(0, total);
        const msgid = frame[5];
        if (!verifyMavlinkCrc(frame, msgid, 6 + len)) {
          this.rxBuffer.shift();
          continue;
        }
        this.rxBuffer.splice(0, total);
        return {
          version: 1,
          sysid: frame[3],
          compid: frame[4],
          msgid,
          payload: new Uint8Array(frame.slice(6, 6 + len)),
          nextOffset: total,
        };
      }

      if (this.rxBuffer.length < 12) return null;
      const len = this.rxBuffer[1];
      const incompat = this.rxBuffer[2];
      const signed = (incompat & 0x01) !== 0;
      const total = 12 + len + (signed ? 13 : 0);
      if (this.rxBuffer.length < total) return null;

      const frame = this.rxBuffer.slice(0, total);
      const msgid = frame[7] | (frame[8] << 8) | (frame[9] << 16);
      if (!verifyMavlinkCrc(frame, msgid, 10 + len)) {
        this.rxBuffer.shift();
        continue;
      }
      this.rxBuffer.splice(0, total);
      return {
        version: 2,
        sysid: frame[5],
        compid: frame[6],
        msgid,
        payload: new Uint8Array(frame.slice(10, 10 + len)),
        nextOffset: total,
      };
    }
    return null;
  }

  private async fillRxBuffer(timeoutMs: number): Promise<boolean> {
    const reader = this.reader;
    if (!reader || timeoutMs <= 0) return false;

    if (!this.pendingRead) {
      this.pendingRead = reader.read();
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    const timeoutPromise = new Promise<'timeout'>((resolve) => {
      timer = setTimeout(() => resolve('timeout'), timeoutMs);
    });

    try {
      const outcome = await Promise.race([this.pendingRead, timeoutPromise]);
      if (outcome === 'timeout') {
        return false;
      }
      this.pendingRead = null;
      if (outcome.done || !outcome.value) return false;
      for (const byte of outcome.value) {
        this.rxBuffer.push(byte);
      }
      return true;
    } finally {
      if (timer !== null) clearTimeout(timer);
    }
  }

  private async readBetaflightMetadataOverMsp(): Promise<FlightControllerMetadata> {
    const uidResponse = await this.sendMspCommand(MSP_UID);
    const uid = this.parseMspUid(uidResponse);

    let firmwareName: string | undefined;
    try {
      const variantResp = await this.sendMspCommand(MSP_FC_VARIANT);
      if (variantResp && variantResp.length >= 4) {
        const variantStr = String.fromCharCode(...variantResp.slice(0, 4));
        if (variantStr === 'BTFL') firmwareName = 'Betaflight';
        else if (variantStr === 'INAV') firmwareName = 'INAV';
      }
    } catch {
      // Thiếu phản hồi MSP_FC_VARIANT thì để trống firmware.
    }

    let firmwareVersion: string | undefined;
    try {
      const versionResp = await this.sendMspCommand(MSP_FC_VERSION);
      if (versionResp && versionResp.length >= 3) {
        firmwareVersion = `${versionResp[0]}.${versionResp[1]}.${versionResp[2]}`;
      }
    } catch {
      // Phiên bản firmware là thông tin tùy chọn.
    }

    let boardIdentifier: string | undefined;
    try {
      const boardResp = await this.sendMspCommand(MSP_BOARD_INFO);
      if (boardResp && boardResp.length >= 4) {
        boardIdentifier = String.fromCharCode(...boardResp.slice(0, 4)).trim() || undefined;
      }
    } catch {
      // Mã bo mạch là thông tin tùy chọn.
    }

    let deviceName: string | undefined;
    try {
      const nameResp = await this.sendMspCommand(MSP_NAME);
      if (nameResp && nameResp.length > 0) {
        deviceName = String.fromCharCode(...nameResp).trim() || undefined;
      }
    } catch {
      // Tên thiết bị là thông tin tùy chọn.
    }

    return {
      uid,
      boardIdentifier,
      firmwareName,
      firmwareVersion,
      deviceName,
    };
  }

  private parseMspUid(payload: Uint8Array): string {
    if (payload.length !== 12) {
      throw new Error('Không đọc được UID hợp lệ của Flight Controller.');
    }
    return Array.from(payload)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }

  private async sendMspCommand(code: number): Promise<Uint8Array> {
    if (!this.writer || !this.reader) {
      throw new Error('Cổng Serial chưa được mở hoặc không khả dụng.');
    }
    const packet = new Uint8Array([36, 77, 60, 0, code, code]);
    await this.writer.write(packet);
    return await this.readMspResponse(code, 800);
  }

  private async readMspResponse(expectedCode: number, timeoutMs = 800): Promise<Uint8Array> {
    if (!this.reader) {
      throw new Error('Cổng Serial chưa được mở hoặc không khả dụng.');
    }
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      for (let i = 0; i <= this.rxBuffer.length - 6; i++) {
        if (this.rxBuffer[i] === 36 && this.rxBuffer[i + 1] === 77 && this.rxBuffer[i + 2] === 62) {
          const size = this.rxBuffer[i + 3];
          const code = this.rxBuffer[i + 4];
          const packetEnd = i + 5 + size + 1;
          if (this.rxBuffer.length >= packetEnd && code === expectedCode) {
            const payload = new Uint8Array(this.rxBuffer.slice(i + 5, i + 5 + size));
            this.rxBuffer.splice(0, packetEnd);
            return payload;
          }
        }
      }
      const gotBytes = await this.fillRxBuffer(Math.max(10, deadline - Date.now()));
      if (!gotBytes) break;
    }

    throw new Error(
      'Không nhận được phản hồi MAVLink hoặc Betaflight MSP từ cổng COM đã chọn. Với Pixhawk 6C, hãy thử cổng COM còn lại (cổng MAVLink) hoặc kiểm tra cáp USB.',
    );
  }
}

function accumulateMavlinkCrc(crc: number, byte: number): number {
  let tmp = byte ^ (crc & 0xff);
  tmp ^= (tmp << 4) & 0xff;
  return ((crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4)) & 0xffff;
}

function verifyMavlinkCrc(frame: readonly number[], msgid: number, crcOffset: number): boolean {
  const crcExtra = MAVLINK_CRC_EXTRA[msgid];
  if (crcExtra === undefined) return true;
  let crc = 0xffff;
  for (let i = 1; i < crcOffset; i++) {
    crc = accumulateMavlinkCrc(crc, frame[i]);
  }
  crc = accumulateMavlinkCrc(crc, crcExtra);
  const expectedLo = crc & 0xff;
  const expectedHi = (crc >> 8) & 0xff;
  return frame[crcOffset] === expectedLo && frame[crcOffset + 1] === expectedHi;
}

function buildMavlinkCommandLong(
  targetSys: number,
  targetComp: number,
  command: number,
  param1: number,
  seq: number,
): Uint8Array {
  const frame = new Uint8Array(12 + 33);
  frame[0] = MAVLINK_STX_V2;
  frame[1] = 33;
  frame[4] = seq & 0xff;
  frame[5] = 255;
  frame[6] = 190;
  frame[7] = MAVLINK_MSG_COMMAND_LONG;

  const view = new DataView(frame.buffer);
  view.setFloat32(10, param1, true);
  view.setUint16(38, command, true);
  frame[40] = targetSys & 0xff;
  frame[41] = targetComp & 0xff;
  frame[42] = 0;

  let crc = 0xffff;
  for (let i = 1; i < 43; i++) {
    crc = accumulateMavlinkCrc(crc, frame[i]);
  }
  crc = accumulateMavlinkCrc(crc, MAVLINK_CRC_EXTRA[MAVLINK_MSG_COMMAND_LONG]);
  frame[43] = crc & 0xff;
  frame[44] = (crc >> 8) & 0xff;
  return frame;
}

function formatMavlinkUid2(uid2: Uint8Array): string {
  const hasNonZero = uid2.some((b) => b !== 0);
  if (!hasNonZero) return '';
  const tailIsZero = uid2.slice(12).every((b) => b === 0);
  const bytes = tailIsZero ? uid2.slice(0, 12) : uid2;
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function formatMavlinkUid64(uid8: Uint8Array): string {
  if (!uid8.some((b) => b !== 0)) return '';
  return Array.from(uid8)
    .reverse()
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

function resolveMavlinkBoardLabel(
  vendorId: number,
  productId: number,
  usbInfo?: { usbVendorId?: number; usbProductId?: number },
): string | undefined {
  const vid = vendorId || usbInfo?.usbVendorId || 0;
  const pid = productId || usbInfo?.usbProductId || 0;
  if (vid === 0x3162) return 'Pixhawk (Holybro)';
  if (vid === 0x26ac) return 'Pixhawk (PX4)';
  if (!vid && !pid) return undefined;
  return `FC-${vid.toString(16).toUpperCase()}:${pid.toString(16).toUpperCase()}`;
}
