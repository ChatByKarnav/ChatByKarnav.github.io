export const APPWRITE_CONFIG = Object.freeze({
  endpoint: 'https://nyc.cloud.appwrite.io/v1',
  projectId: '6af69d7f00178e3e64c2',
  sdkVersion: '29.2.0',
  authMode: 'existing-cbk-accounts-only',
});

export function isAppwriteConfigured() {
  return Boolean(APPWRITE_CONFIG.endpoint && APPWRITE_CONFIG.projectId);
}
