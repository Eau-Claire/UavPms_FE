import { vi } from 'vitest';

function createStubMqttClient() {
  const client = {
    on: vi.fn().mockImplementation(() => client),
    once: vi.fn().mockImplementation(() => client),
    off: vi.fn().mockImplementation(() => client),
    subscribe: vi.fn().mockImplementation(() => client),
    unsubscribe: vi.fn().mockImplementation(() => client),
    publish: vi.fn().mockImplementation(() => client),
    end: vi.fn().mockImplementation(() => client),
    removeAllListeners: vi.fn().mockImplementation(() => client),
  };
  return client;
}

const connectStub = vi.fn(() => createStubMqttClient());

// Global unit-test guard (C-04): prevent any spec from opening real WSS/MQTT connections to EMQX.
// Specs that declare their own `vi.mock('mqtt', ...)` still override this setup stub.
vi.mock('mqtt', () => ({
  default: { connect: connectStub },
  connect: connectStub,
}));
