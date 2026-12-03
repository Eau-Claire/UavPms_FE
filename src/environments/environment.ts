export const environment = {
  apiBaseUrl: '/api/v1',
  fallbackApiBaseUrl: '/api-fallback/v1',
  notificationsHubUrl: '/hubs/notifications',
  fallbackNotificationsHubUrl: '/hubs-fallback/notifications',
  dashboardPollIntervalMs: 30_000,
  mqttTelemetry: {
    brokerUrl: '',
    topic: '',
    username: '',
    password: '',
  },
};
