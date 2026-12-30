import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('messaging source grants only read permissions to conversation participants', async () => {
  const source = await readFile(path.join(root, 'appwrite/create-private-chat/src/main.js'), 'utf8');
  assert.doesNotMatch(source, /Permission\.update\(Role\.user/);
  assert.doesNotMatch(source, /Permission\.update\(Role\.users/);
  assert.doesNotMatch(source, /participantPermissions\(members,\s*admins\)/);
});

test('conversation preview writes are server-authorized and clients have no direct preview update', async () => {
  const source = await readFile(path.join(root, 'appwrite/create-private-chat/src/main.js'), 'utf8');
  const main = await readFile(path.join(root, '../index.html'), 'utf8');
  const beta = await readFile(path.join(root, '../beta/index.html'), 'utf8');
  assert.match(source, /export async function updateConversationRow/);
  assert.match(source, /tableId: CONVERSATIONS/);
  assert.doesNotMatch(main, /updateDocument\(DB_ID,\s*['"]conversations['"],[^]*lastMessage/);
  assert.doesNotMatch(beta, /updateDocument\(DB_ID,\s*['"]conversations['"],[^]*lastMessage/);
});

test('message editing and deletion require sender ownership or an authorized group admin', async () => {
  const { canEditMessage, canDeleteMessage } = await import('../appwrite/create-private-chat/src/main.js');
  const message = { sender: 'sender', convId: 'group-1' };
  assert.equal(canEditMessage(message, 'sender'), true);
  assert.equal(canEditMessage(message, 'other'), false);
  assert.equal(canDeleteMessage(message, { isGroup: true, admins: ['admin'] }, 'sender'), true);
  assert.equal(canDeleteMessage(message, { isGroup: true, admins: ['admin'] }, 'admin'), true);
  assert.equal(canDeleteMessage(message, { isGroup: true, admins: ['admin'] }, 'member'), false);
  assert.equal(canDeleteMessage(message, { isGroup: false, admins: ['other'] }, 'other'), false);
});

test('attachment permission checker rejects broad and extra read permissions', async () => {
  const { hasExactReadPermissions } = await import('../appwrite/create-private-chat/src/main.js');
  assert.equal(hasExactReadPermissions(['read("user:a")', 'read("user:b")'], ['a', 'b']), true);
  assert.equal(hasExactReadPermissions(['read("user:a")', 'read("users")'], ['a', 'b']), false);
  assert.equal(hasExactReadPermissions(['read("users")'], ['a', 'b']), false);
  assert.equal(hasExactReadPermissions(['read("user:a")'], ['a', 'b']), false);
});
