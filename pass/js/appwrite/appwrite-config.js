// Public browser configuration shared with the existing CBK/PBK Auth integration.
// This is not an API key. PassByKarnav uses Appwrite Auth only in this first phase.
export const APPWRITE_CONFIG = Object.freeze({
  endpoint: 'https://nyc.cloud.appwrite.io/v1',
  projectId: '6af69d7f00178e3e64c2',
  sdkVersion: '29.2.0',
  authMode: 'existing-cbk-accounts-only',
});
