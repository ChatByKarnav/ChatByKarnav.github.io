import { APPWRITE_CONFIG, isAppwriteConfigured } from './appwrite-config.js';

let clientInstance;
let accountInstance;

export function getAppwriteClient() {
  if (!isAppwriteConfigured()) throw new Error('Appwrite is not configured.');
  if (!window.Appwrite?.Client || !window.Appwrite?.Account) {
    throw new Error('The Appwrite SDK could not be loaded. Check your connection and refresh.');
  }
  if (!clientInstance) {
    clientInstance = new window.Appwrite.Client()
      .setEndpoint(APPWRITE_CONFIG.endpoint)
      .setProject(APPWRITE_CONFIG.projectId);
    accountInstance = new window.Appwrite.Account(clientInstance);
  }
  return { mode: 'appwrite', client: clientInstance, account: accountInstance };
}

export function getConnectionStatus() {
  return { mode: 'appwrite-auth', endpoint: APPWRITE_CONFIG.endpoint, projectIdConfigured: isAppwriteConfigured() };
}
