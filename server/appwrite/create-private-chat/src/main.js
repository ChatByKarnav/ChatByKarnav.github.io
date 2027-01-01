import { Client, Account, Users, TablesDB, Storage, ID, Query, Permission, Role } from 'node-appwrite';
import { createHmac, timingSafeEqual } from 'node:crypto';

const DATABASE_ID = 'default';
const CONVERSATIONS = 'conversations';
const MESSAGES = 'messages';
const BUCKET_ID = '6af69e6400039d8f5222';

const uniqueIds = (values) => [...new Set((Array.isArray(values) ? values : []).filter(v => typeof v === 'string' && v.trim()).map(v => v.trim()))];
const rowData = (row) => ({ ...(row?.data || {}), ...(row || {}) });
export const participantPermissions = (members) =>
  uniqueIds(members).map(uid => Permission.read(Role.user(uid)));
export const isConversationMember = (conversation, uid) =>
  uniqueIds(conversation?.members).includes(uid);
export const canEditMessage = (message, uid) => message?.sender === uid;
export const canDeleteMessage = (message, conversation, uid) =>
  canEditMessage(message, uid) ||
  (conversation?.isGroup === true && uniqueIds(conversation?.admins).includes(uid));
export function hasExactReadPermissions(permissions, readerIds) {
  const expected = new Set(uniqueIds(readerIds).map(id =>
    id === 'users' ? Permission.read(Role.users()) : Permission.read(Role.user(id))
  ));
  const actual = Array.isArray(permissions) ? permissions : [];
  return actual.length === expected.size && actual.every(permission => expected.has(permission));
}
export const messagePermissionsFor = (message, conversation) =>
  message?.convId === 'global' ? [Permission.read(Role.users())] : participantPermissions(conversation?.members);
export const messagePreview = (message) =>
  String(message?.text || (message?.image ? '📷 Photo' : message?.video ? '🎥 Video' :
    message?.fileUrl ? `📄 ${message.fileName || 'File'}` : message?.audio ? '🎤 Voice note' : '')).slice(0, 100);
export async function createMessageRow(db, { data, members }) {
  return db.createRow({
    databaseId: DATABASE_ID,
    tableId: MESSAGES,
    rowId: ID.unique(),
    data,
    permissions: data.convId === 'global'
      ? [Permission.read(Role.users())]
      : participantPermissions(members)
  });
}
export async function updateConversationRow(db, conversationId, members, data) {
  return db.updateRow({
    databaseId: DATABASE_ID,
    tableId: CONVERSATIONS,
    rowId: conversationId,
    data,
    permissions: participantPermissions(members)
  });
}
const fail = (res, message, status = 400) => res.json({ ok: false, error: message }, status);

// Deterministic first-pass safety checks. Message text remains inside Appwrite.
function normalizeForModeration(value) {
  const confusables = {
    'а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','у':'y','і':'i','ј':'j','ѕ':'s','ӏ':'l',
    'α':'a','β':'b','ε':'e','ι':'i','κ':'k','ο':'o','ρ':'p','τ':'t','υ':'u','χ':'x'
  };
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[аеорсхуіјѕӏαβεικορτυχ]/g, ch => confusables[ch] || ch)
    .replace(/[0@]/g, c => c === '0' ? 'o' : 'a')
    .replace(/[1!|]/g, 'i').replace(/[3]/g, 'e')
    .replace(/[4]/g, 'a').replace(/[5$]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/(.)\1{2,}/g, '$1$1')
    .replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function moderateMessageText(value) {
  const text = normalizeForModeration(value);
  const blockedWords = new Set([
    'fuck', 'fucking', 'fucked', 'fucker', 'motherfucker', 'shit', 'shitty',
    'bullshit', 'ass', 'bitch', 'bitches', 'bitching', 'asshole', 'assholes',
    'bastard', 'bastards', 'dickhead', 'dickheads', 'dick', 'prick',
    'piss off', 'pussy', 'cunt', 'cunts', 'slut', 'sluts', 'whore', 'whores'
  ]);
  const tokens = text.split(' ');
  if (tokens.some(word => blockedWords.has(word)) || blockedWords.has(text) || [...blockedWords].some(word => !word.includes(' ') && new RegExp('\\b' + [...word].join('\\s*') + '\\b').test(text))) {
    return { decision: 'block', category: 'profanity' };
  }
  const blockedPhrases = [
    /\bkill yourself\b/, /\bgo die\b/, /\byou should die\b/,
    /\bi am going to kill you\b/, /\bi will kill you\b/,
    /\bi am going to hurt you\b/, /\bi will hurt you\b/,
    /\bi hate you\b/, /\byou are worthless\b/, /\bnobody likes you\b/,
    /\byou deserve to be hurt\b/, /\byou are stupid\b/, /\byou are an idiot\b/,
    /\byou are ugly\b/, /\byou are pathetic\b/, /\bi will bully you\b/
  ];
  const blockedSexualSolicitation = [
    /\bsend (?:me )?(?:nudes|naked pictures?|explicit pictures?)\b/,
    /\bshow me your (?:body|private parts)\b/,
    /\b(?:send|share) (?:me )?(?:a )?(?:sexual|explicit) (?:photo|picture|video)\b/
  ];
  const flaggedGrooming = [
    /\bdon t tell (?:your )?(?:parents|mum|mom|dad|guardian|anyone)\b/,
    /\bkeep (?:this|our chat|it) (?:a )?secret\b/,
    /\bour little secret\b/,
    /\bmeet me (?:alone|in private|without anyone)\b/,
    /\bwhere do you live\b/, /\bwhat school do you go to\b/,
    /\bsend me your (?:address|phone number|location)\b/,
    /\bcan you send me (?:a )?(?:picture|photo|video) of yourself\b/
  ];
  const flaggedPhrases = [
    /\byou always ruin everything\b/, /\beveryone would be better without you\b/,
    /\bno one wants you here\b/, /\byou do not belong here\b/
  ];
  if (blockedPhrases.some(pattern => pattern.test(text))) return { decision: 'block', category: 'bullying' };
  if (blockedSexualSolicitation.some(pattern => pattern.test(text))) return { decision: 'block', category: 'sexual_safety' };
  if (flaggedGrooming.some(pattern => pattern.test(text))) return { decision: 'flag', category: 'grooming' };
  if (flaggedPhrases.some(pattern => pattern.test(text))) return { decision: 'flag', category: 'bullying' };
  return { decision: 'allow', category: '' };
}
async function flagMessageForReview(db, { sender, convId, messageId, category }) {
  await db.createRow({ databaseId: DATABASE_ID, tableId: 'safetyReports', rowId: ID.unique(), data: {
    reporterUid: 'system-moderation', reportedUid: sender || '', conversationId: convId || '', messageId: messageId || '',
    reportType: 'message', category, description: 'Automatically flagged by ChatByKarnav first-pass moderation. Review the message in the admin safety dashboard.',
    status: 'new', createdAt: new Date().toISOString(), adminNote: 'Automated flag; human review required.'
  }});
}

export default async ({ req, res, log, error }) => {
  if (req.method !== 'POST') return fail(res, 'Use POST.', 405);
  let body;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || req.bodyJson || {}); }
  catch { return fail(res, 'Request body must be valid JSON.'); }

  const jwt = typeof body.userJwt === 'string' ? body.userJwt : req.headers?.['x-appwrite-user-jwt'];
  const serverKey = req.headers?.['x-appwrite-key'];
  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  if (!jwt) return fail(res, 'Sign in again to continue.', 401);
  if (!serverKey || !endpoint || !projectId) {
    error('Missing Appwrite runtime credentials.');
    return fail(res, 'Messaging service is not configured.', 500);
  }

  try {
    const userClient = new Client().setEndpoint(endpoint).setProject(projectId).setJWT(jwt);
    const currentUser = await new Account(userClient).get();
    const uid = currentUser.$id;
    const adminClient = new Client().setEndpoint(endpoint).setProject(projectId).setKey(serverKey);
    const users = new Users(adminClient);
    const db = new TablesDB(adminClient);
    const storage = new Storage(adminClient);
    const inviteSecret = process.env.CBK_INVITE_SIGNING_SECRET;
    const signInvite = (payload) => { if (!inviteSecret) throw new Error('Secure group invites are not configured.'); const raw = Buffer.from(JSON.stringify(payload)).toString('base64url'); const sig = createHmac('sha256', inviteSecret).update(raw).digest('base64url'); return `${raw}.${sig}`; };
    const readInvite = (token) => { const [raw, sig] = String(token || '').split('.'); if (!raw || !sig) throw new Error('Invalid group invite.'); if (!inviteSecret) throw new Error('Secure group invites are not configured.'); const expected = createHmac('sha256', inviteSecret).update(raw).digest(); let actual; try { actual = Buffer.from(sig, 'base64url'); } catch { throw new Error('Invalid group invite.'); } if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('Invalid group invite.'); const payload = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')); if (!payload.exp || payload.exp < Date.now() || typeof payload.convId !== 'string') throw new Error('This group invite has expired.'); return payload; };
    const action = body.action || 'conversation';

    const getConversation = async (id) => {
      if (typeof id !== 'string' || !id || id === 'global') throw new Error('Choose a valid conversation.');
      const c = rowData(await db.getRow({ databaseId: DATABASE_ID, tableId: CONVERSATIONS, rowId: id }));
      const members = uniqueIds(c.members);
      if (!isConversationMember({ members }, uid)) throw new Error('You are not a member of this conversation.');
      return { ...c, members, admins: uniqueIds(c.admins) };
    };
    const getMessage = async (id) => {
      if (typeof id !== 'string' || !id) throw new Error('Choose a valid message.');
      const m = rowData(await db.getRow({ databaseId: DATABASE_ID, tableId: MESSAGES, rowId: id }));
      if (m.convId === 'global') return { message: m, conversation: { isGroup: false, members: [], admins: [] } };
      const c = await getConversation(m.convId);
      return { message: m, conversation: c };
    };
    const updateMessage = async (id, data, message, conversation) =>
      db.updateRow({
        databaseId: DATABASE_ID,
        tableId: MESSAGES,
        rowId: id,
        data,
        permissions: messagePermissionsFor(message, conversation)
      });

    if (action === 'conversation') {
      const type = body.type;
      let members; let data; const admins = [uid];
      if (type === 'private') {
        const peerUid = typeof body.peerUid === 'string' ? body.peerUid.trim() : '';
        if (!peerUid || peerUid === uid) return fail(res, 'Choose another valid member.');
        members = uniqueIds([uid, peerUid]);
        const existing = await db.listRows({ databaseId: DATABASE_ID, tableId: CONVERSATIONS, queries: [Query.equal('isGroup', false), Query.contains('members', [uid]), Query.limit(100)] });
        const match = (existing.rows || []).map(rowData).find(c => Array.isArray(c.members) && c.members.length === 2 && members.every(id => c.members.includes(id)));
        if (match) return res.json({ ok: true, conversation: match, existing: true });
        await users.get(peerUid);
        const peerName = typeof body.peerName === 'string' ? body.peerName.trim().slice(0, 120) : 'Direct Chat';
        data = { name: peerName || 'Direct Chat', peerName: peerName || 'Direct Chat', members, admins, mutedBy: [], isGroup: false, lastMessage: '', createdBy: uid };
      } else if (type === 'group') {
        const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
        members = uniqueIds([uid, ...(Array.isArray(body.members) ? body.members : [])]);
        if (!name) return fail(res, 'Enter a group name.');
        if (members.length < 2 || members.length > 100) return fail(res, 'A group must contain 2–100 members.');
        for (const member of members) if (member !== uid) await users.get(member);
        data = { name, peerName: name, members, admins, mutedBy: [], isGroup: true, lastMessage: 'Group created', createdBy: uid };
      } else return fail(res, 'Unknown conversation type.');
      const conversation = await db.createRow({ databaseId: DATABASE_ID, tableId: CONVERSATIONS, rowId: ID.unique(), data, permissions: participantPermissions(members) });
      log(`Created ${type} conversation ${conversation.$id}.`);
      return res.json({ ok: true, conversation: rowData(conversation) });
    }

    if (action === 'send') {
      const convId = body.convId;
      let members = [];
      if (convId === 'global') members = [];
      else members = (await getConversation(convId)).members;
      const text = typeof body.text === 'string' ? body.text.slice(0, 5000) : '';
      const moderation = moderateMessageText(text);
      if (moderation.decision === 'block') return fail(res, 'Message blocked: profanity, bullying or threatening language was detected. Please rewrite your message.', 422);
      const mediaFields = ['image', 'video', 'fileUrl', 'audio'];
      const media = { image: '', video: '', fileUrl: '', audio: '' };
      if (body.fileId) {
        const file = await storage.getFile({ bucketId: BUCKET_ID, fileId: String(body.fileId) });
        if (Number(file.sizeOriginal) > 20 * 1000 * 1000) return fail(res, 'Attachments must be 20 MB or smaller so they remain within the configured malware-scanning limit.', 413);
        const requiredReaders = convId === 'global' ? ['users'] : members;
        if (!hasExactReadPermissions(file.$permissions, requiredReaders)) {
          return fail(res, 'The uploaded file permissions do not match this conversation.', 403);
        }
        const url = `${endpoint.replace(/\/$/, '')}/storage/buckets/${BUCKET_ID}/files/${file.$id}/view?project=${projectId}`;
        const field = body.mediaType === 'image' ? 'image' : body.mediaType === 'video' ? 'video' : body.mediaType === 'audio' ? 'audio' : 'fileUrl';
        media[field] = url;
      } else if (mediaFields.some(k => typeof body[k] === 'string' && body[k].trim())) {
        return fail(res, 'Send an uploaded file ID so the server can verify its permissions.', 400);
      }
      if (!text.trim() && !Object.values(media).some(Boolean)) return fail(res, 'A message cannot be empty.');
      const payload = {
        convId, sender: uid, senderName: String(currentUser.name || 'Member').slice(0, 100),
        text, ...media, fileName: typeof body.fileName === 'string' ? body.fileName.slice(0, 255) : '',
        fileSize: typeof body.fileSize === 'string' ? body.fileSize.slice(0, 40) : '',
        forwarded: body.forwarded === true, deletedFor: [], reactions: '{}', deliveredTo: [uid], readBy: [uid],
        effect: ['slam', 'confetti', 'ink'].includes(body.effect) ? body.effect : ''
      };
      const created = await createMessageRow(db, {
        data: payload,
        members: convId === 'global' ? ['users'] : members
      });
      if (moderation.decision === 'flag') { try { await flagMessageForReview(db, { sender: uid, convId, messageId: created.$id, category: moderation.category }); } catch (e) { log(`Moderation review flag could not be recorded for ${created.$id}.`); } }
      if (convId !== 'global') {
        const preview = text ? text.slice(0, 100) : media.image ? '📷 Photo' : media.video ? '🎥 Video' : media.fileUrl ? `📄 ${payload.fileName || 'File'}` : '🎤 Voice note';
        await updateConversationRow(db, convId, members, { lastMessage: preview });
      }
      return res.json({ ok: true, message: rowData(created) });
    }

    if (action === 'edit' || action === 'delete' || action === 'deleteForMe' || action === 'react' || action === 'receipt') {
      let message; let conversation;
      try {
        ({ message, conversation } = await getMessage(body.messageId));
      } catch (lookupError) {
        // Deletion is idempotent: a row already removed by another device/session
        // should not leave a stale message stuck in the user's chat UI.
        if ((action === 'delete' || action === 'deleteForMe') && /not found|does not exist/i.test(lookupError?.message || '')) {
          return res.json({ ok: true, alreadyDeleted: true });
        }
        throw lookupError;
      }
      if (action === 'edit') {
        if (!canEditMessage(message, uid)) return fail(res, 'Only the sender can edit this message.', 403);
        const text = typeof body.text === 'string' ? body.text.trim().slice(0, 5000) : '';
        if (!text) return fail(res, 'Message text cannot be empty.');
        const moderation = moderateMessageText(text);
        if (moderation.decision === 'block') return fail(res, 'Edit blocked: profanity, bullying or threatening language was detected. Please rewrite it.', 422);
        const updated = await updateMessage(body.messageId, { text }, message, conversation);
        if (moderation.decision === 'flag') { try { await flagMessageForReview(db, { sender: uid, convId: message.convId, messageId: body.messageId, category: moderation.category }); } catch (e) { log(`Moderation review flag could not be recorded for ${body.messageId}.`); } }
        return res.json({ ok: true, message: rowData(updated) });
      }
      if (action === 'delete') {
        if (!canDeleteMessage(message, conversation, uid)) return fail(res, 'Only the sender or a group admin can delete this message.', 403);
        await db.deleteRow({ databaseId: DATABASE_ID, tableId: MESSAGES, rowId: body.messageId });
        return res.json({ ok: true });
      }
      if (action === 'deleteForMe') {
        const deletedFor = uniqueIds([...uniqueIds(message.deletedFor), uid]);
        const updated = await updateMessage(body.messageId, { deletedFor }, message, conversation);
        return res.json({ ok: true, message: rowData(updated) });
      }
      if (action === 'react') {
        const emoji = typeof body.emoji === 'string' ? [...body.emoji.trim()].slice(0, 4).join('') : '';
        if (!emoji) return fail(res, 'Enter a valid reaction.');
        let reactions = {};
        try { reactions = typeof message.reactions === 'string' ? JSON.parse(message.reactions || '{}') : (message.reactions || {}); } catch { reactions = {}; }
        if (!reactions || typeof reactions !== 'object' || Array.isArray(reactions)) reactions = {};
        if (reactions[uid] === emoji) delete reactions[uid]; else reactions[uid] = emoji;
        const updated = await updateMessage(body.messageId, { reactions: JSON.stringify(reactions).slice(0, 2000) }, message, conversation);
        return res.json({ ok: true, message: rowData(updated) });
      }
      const receiptType = body.receiptType === 'delivered' ? 'deliveredTo' : 'readBy';
      const updated = await updateMessage(body.messageId, { [receiptType]: uniqueIds([...uniqueIds(message[receiptType]), uid]) }, message, conversation);
      return res.json({ ok: true, message: rowData(updated) });
    }

    if (action === 'createInvite') {
      const c = await getConversation(body.convId);
      if (!c.isGroup || !c.admins.includes(uid)) return fail(res, 'Only group admins can create invites.', 403);
      const hours = Math.max(1, Math.min(168, Number(body.hours) || 24));
      const token = signInvite({ convId: c.$id, issuer: uid, exp: Date.now() + hours * 3600000 });
      return res.json({ ok: true, token, expiresInHours: hours });
    }

    if (action === 'acceptInvite') {
      const invite = readInvite(body.token);
      const c = rowData(await db.getRow({ databaseId: DATABASE_ID, tableId: CONVERSATIONS, rowId: invite.convId }));
      if (!c.isGroup) return fail(res, 'This invite is not for a group.');
      const members = uniqueIds(c.members);
      if (!members.includes(uid)) {
        if (members.length >= 100) return fail(res, 'This group is full.');
        members.push(uid);
        const admins = uniqueIds(c.admins);
        await db.updateRow({ databaseId: DATABASE_ID, tableId: CONVERSATIONS, rowId: invite.convId, data: { members }, permissions: participantPermissions(members) });
        await db.createRow({ databaseId: DATABASE_ID, tableId: MESSAGES, rowId: ID.unique(), data: { convId: invite.convId, sender: 'system', senderName: 'System', text: 'A member joined the group.', deletedFor: [], reactions: '{}', deliveredTo: [], readBy: [] }, permissions: participantPermissions(members) });
      }
      return res.json({ ok: true, conversation: { ...c, members } });
    }

    if (action === 'groupAdmin') {
      const c = await getConversation(body.convId);
      if (!c.isGroup || !c.admins.includes(uid)) return fail(res, 'Only group admins can manage members.', 403);
      const target = typeof body.targetUid === 'string' ? body.targetUid : '';
      if (!target || !c.members.includes(target)) return fail(res, 'Choose a current group member.');
      let members = [...c.members], admins = [...c.admins];
      if (body.operation === 'promote') { if (!admins.includes(target)) admins.push(target); }
      else if (body.operation === 'demote') { if (target === uid) return fail(res, 'You cannot remove your own admin role.'); admins = admins.filter(id => id !== target); }
      else if (body.operation === 'remove') { if (target === uid) return fail(res, 'You cannot remove yourself as the only acting admin.'); members = members.filter(id => id !== target); admins = admins.filter(id => id !== target); }
      else return fail(res, 'Unknown group management operation.');
      const updated = await db.updateRow({ databaseId: DATABASE_ID, tableId: CONVERSATIONS, rowId: body.convId, data: { members, admins }, permissions: participantPermissions(members) });
      return res.json({ ok: true, conversation: rowData(updated) });
    }

    if (action === 'pin') {
      const c = await getConversation(body.convId);
      const { message } = await getMessage(body.messageId);
      if (message.convId !== body.convId) return fail(res, 'That message is not in this conversation.');
      const preview = `📌 ${String(message.text || 'Pinned Media').slice(0, 90)}`;
      const updated = await updateConversationRow(db, body.convId, c.members, { lastMessage: preview });
      return res.json({ ok: true, conversation: rowData(updated) });
    }

    if (action === 'forward') {
      const source = await getMessage(body.messageId);
      const target = await getConversation(body.targetConvId);
      const original = source.message;
      const forwardedText = String(original.text || '').slice(0, 5000);
      const moderation = moderateMessageText(forwardedText);
      if (moderation.decision === 'block') return fail(res, 'Forward blocked: profanity, bullying or threatening language was detected.', 422);
      const data = { convId: body.targetConvId, sender: uid, senderName: String(currentUser.name || 'Member').slice(0, 100), text: forwardedText, image: original.image || '', video: original.video || '', fileUrl: original.fileUrl || '', audio: original.audio || '', fileName: original.fileName || '', fileSize: original.fileSize || '', forwarded: true, deletedFor: [], reactions: '{}', deliveredTo: [uid], readBy: [uid], effect: '' };
      for (const field of ['image', 'video', 'fileUrl', 'audio']) {
        const url = data[field];
        if (!url) continue;
        const match = url.match(/\/files\/([^/]+)\/(?:view|download)/);
        if (!match) return fail(res, 'This attachment cannot be securely forwarded.', 400);
        const fileId = match[1];
        const file = await storage.getFile({ bucketId: BUCKET_ID, fileId });
        const sourceReaders = original.convId === 'global' ? ['users'] : source.conversation.members;
        if (!hasExactReadPermissions(file.$permissions, sourceReaders)) {
          return fail(res, 'This attachment is not restricted to its original conversation.', 403);
        }
        if (original.convId !== 'global') {
          const readers = uniqueIds([...sourceReaders, ...target.members]);
          await storage.updateFile({
            bucketId: BUCKET_ID,
            fileId,
            permissions: participantPermissions(readers)
          });
        }
      }
      const created = await createMessageRow(db, { data, members: target.members });
      if (moderation.decision === 'flag') { try { await flagMessageForReview(db, { sender: uid, convId: body.targetConvId, messageId: created.$id, category: moderation.category }); } catch (e) { log(`Moderation review flag could not be recorded for ${created.$id}.`); } }
      const preview = String(data.text || (data.image ? '📷 Photo' : data.video ? '🎥 Video' : data.fileUrl ? `📄 ${data.fileName || 'File'}` : '🎤 Voice note')).slice(0, 100);
      await updateConversationRow(db, body.targetConvId, target.members, { lastMessage: preview });
      return res.json({ ok: true, message: rowData(created) });
    }

    if (action === 'conversationUpdate') {
      const c = await getConversation(body.convId);
      const patch = {};
      // Only the authenticated member may add/remove their own preference marker.
      if (typeof body.muted === 'boolean') {
        const mutedBy = uniqueIds(c.mutedBy).filter(id => id !== uid);
        if (body.muted) mutedBy.push(uid);
        patch.mutedBy = mutedBy;
      }
      if (typeof body.typing === 'boolean') {
        const typingUsers = uniqueIds(c.typingUsers).filter(id => id !== uid);
        if (body.typing) typingUsers.push(uid);
        patch.typingUsers = typingUsers;
      }
      if (typeof body.name === 'string') {
        if (!c.isGroup || !c.admins.includes(uid)) return fail(res, 'Only group admins can rename a group.', 403);
        const name = body.name.trim().slice(0, 120);
        if (!name) return fail(res, 'Group name cannot be empty.');
        patch.name = name;
        patch.peerName = name;
      }
      if (!Object.keys(patch).length) return fail(res, 'No permitted conversation changes supplied.');
      const updated = await updateConversationRow(db, body.convId, c.members, patch);
      return res.json({ ok: true, conversation: rowData(updated) });
    }

    // Joining by conversation ID alone is unsafe. Add a server-validated invite
    // token/approval workflow before enabling group joins.

    return fail(res, 'Unknown messaging action.');
  } catch (err) {
    const message = err?.message || String(err);
    error(`Messaging action failed: ${message}`);
    const status = /not a member|Only the sender|Only group admins/i.test(message) ? 403 : /not found|does not exist/i.test(message) ? 404 : 400;
    return fail(res, status >= 500 ? 'Messaging service error.' : message, status);
  }
};

export { normalizeForModeration, moderateMessageText };
