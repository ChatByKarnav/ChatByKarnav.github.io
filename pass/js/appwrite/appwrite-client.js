import { APPWRITE_CONFIG } from './appwrite-config.js';

let clientInstance;
let accountInstance;

export function getAppwriteClient() {
  if (!window.Appwrite?.Client || !window.Appwrite?.Account) {
    throw new Error('The Appwrite SDK could not be loaded. Check your connection and refresh.');
  }
  if (!clientInstance) {
    clientInstance = new window.Appwrite.Client()
      .setEndpoint(APPWRITE_CONFIG.endpoint)
      .setProject(APPWRITE_CONFIG.projectId);
    accountInstance = new window.Appwrite.Account(clientInstance);
  }
  return { client: clientInstance, account: accountInstance };
}
