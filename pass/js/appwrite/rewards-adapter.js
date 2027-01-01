import { getAppwriteClient } from './appwrite-client.js';
const EXECUTIONS_URL = 'https://nyc.cloud.appwrite.io/v1/functions/beta-api/executions';
const PROJECT_ID = '6af69d7f00178e3e64c2';
async function requestRewards(action) {
  const { account } = getAppwriteClient();
  const jwt = await account.createJWT();
  const response = await fetch(EXECUTIONS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Appwrite-Project': PROJECT_ID },
    body: JSON.stringify({ body: JSON.stringify({ action, userJwt: jwt.jwt }), async: false, method: 'POST', path: '/', headers: { 'Content-Type': 'application/json' } })
  });
  const execution = await response.json();
  if (!response.ok) throw new Error(execution.message || 'Rewards service could not be reached.');
  let result;
  try { result = JSON.parse(execution.responseBody || '{}'); } catch { throw new Error('Rewards service returned an unreadable response.'); }
  if (execution.responseStatusCode < 200 || execution.responseStatusCode >= 300 || !result.ok) throw new Error(result.error || 'Could not load rewards data.');
  return result;
}
export async function getXpProgress() {
  const result = await requestRewards('xp.progress');
  return { lifetimeXp: Number(result.lifetimeXp) || 0, spendableXp: Number(result.spendableXp) || 0, level: Number(result.level) || 1, unlimited: Boolean(result.unlimited) };
}
export async function getGemsBalance() {
  const result = await requestRewards('gems.balance');
  return { balance: Number(result.balance) || 0, unlimited: Boolean(result.unlimited) };
}
