export const environment = {
  apiBaseUrl: 'https://uavpms.ddns.net/api/v1',
  fallbackApiBaseUrl: 'https://uavpms.duckdns.org/api/v1',
  notificationsHubUrl: 'https://uavpms.ddns.net/hubs/notifications',
  fallbackNotificationsHubUrl: 'https://uavpms.duckdns.org/hubs/notifications',
  dashboardPollIntervalMs: 30_000,
  mqttTelemetry: {
    brokerUrl: 'wss://fff1a88e.ala.us-east-1.emqxsl.com:8084/mqtt',
    topic: 'drone/DRONE_01/telemetry',
    username: 'drone10',
    password: 'drone1010',
  },
};
