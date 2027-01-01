import { createHash, createHmac, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes, randomInt } from 'node:crypto';
import nodemailer from 'nodemailer';
import { Client, Account, Users, Teams, TablesDB, ID, Query } from 'node-appwrite';

const DATABASE_ID = 'default';
const APPLICATIONS_TABLE_ID = 'betaApplications';
const BETA_TEAM_ID = 'beta-members';
const MAX_REASON = 4000;
const MAX_FEATURES = 2000;
const PUSH_WORKER = 'https://chatbykarnav-push.karnavgandhi21.workers.dev/';

const BRAND_URL = 'https://chatbykarnav.github.io/';
const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;

// Best-effort per-instance throttle. Provider-side rate limits remain the final guard.
const AI_REQUEST_WINDOW_MS = 60 * 1000;
const AI_MAX_REQUESTS_PER_WINDOW = 8;
const aiRequestWindows = new Map();

function recoveryKey() {
  const configured = process.env.CHILD_RECOVERY_ENCRYPTION_KEY || '';
  const key = /^[a-f0-9]{64}$/i.test(configured)
    ? Buffer.from(configured, 'hex')
    : Buffer.from(configured, 'base64');
  if (key.length !== 32) throw new Error('Child recovery encryption is not configured.');
  return key;
}
function decryptParentEmail(value) {
  const parts = String(value || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Stored parent contact has an unsupported format.');
  const decipher = createDecipheriv('aes-256-gcm', recoveryKey(), Buffer.from(parts[1], 'base64'));
  decipher.setAuthTag(Buffer.from(parts[2], 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(parts[3], 'base64')), decipher.final()]).toString('utf8');
}
function makeCode() { return String(randomInt(0, 1000000)).padStart(6, '0'); }
function codeHash(uid, code) { return createHmac('sha256', recoveryKey()).update(`${uid}:${code}`).digest('hex'); }
function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
function mailTransport() {
  const host = process.env.SMTP_HOST || '';
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER || '';
  const pass = process.env.SMTP_PASS || '';
  if (!host || !user || !pass || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Email service is not configured.');
  return nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
}
function emailHtml({ title, intro, code, expiry, footer }) {
  const safeTitle = String(title).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeIntro = String(intro).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeFooter = String(footer || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  return `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Arial,sans-serif;color:#172033"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:28px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px;padding:32px"><tr><td><div style="font-size:22px;font-weight:700;color:#2457d6">ChatByKarnav</div><h1 style="font-size:22px;margin:26px 0 12px">${safeTitle}</h1><p style="font-size:15px;line-height:1.6">${safeIntro}</p>${code ? `<div style="margin:24px 0;padding:18px;background:#f1f4fb;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px">${code}</div>` : ''}${expiry ? `<p style="font-size:13px;color:#596579">This code expires in ${expiry} minutes. Never share it with anyone.</p>` : ''}<p style="font-size:13px;color:#596579;line-height:1.6">${safeFooter}</p><hr style="border:0;border-top:1px solid #e7eaf0;margin:26px 0"><p style="font-size:12px;color:#7b8494">ChatByKarnav · <a href="${BRAND_URL}" style="color:#2457d6">chatbykarnav.github.io</a></p></td></tr></table></td></tr></table></body></html>`;
}
async function sendBrandedEmail(to, subject, title, intro, footer = 'If you did not expect this message, you can ignore it.') {
  await mailTransport().sendMail({
    from: { name: process.env.SMTP_FROM_NAME || 'ChatByKarnav', address: process.env.SMTP_FROM || process.env.SMTP_USER },
    to, subject, text: `${title}\n\n${intro}\n\n${BRAND_URL}`,
    html: emailHtml({ title, intro, footer })
  });
}
async function sendActivityEmail(to, subject, title, intro, details = '') {
  const safeDetails = String(details || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeIntro = String(intro || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const safeTitle = String(title || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const textBody = `${title}\n\n${intro}${details ? `\n\n${details}` : ''}\n\n${BRAND_URL}\n\nYou can manage optional email notifications in ChatByKarnav settings.`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4f6fb;font-family:Arial,sans-serif;color:#172033"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 10px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:580px;background:#fff;border-radius:14px;padding:28px"><tr><td><div style="font-size:22px;font-weight:bold;color:#2457d6">ChatByKarnav</div><h1 style="font-size:21px">${safeTitle}</h1><p style="font-size:15px;line-height:1.6">${safeIntro}</p>${safeDetails ? `<div style="padding:14px;background:#f1f4fb;border-radius:10px;white-space:pre-wrap">${safeDetails}</div>` : ''}<p style="margin-top:24px"><a href="${BRAND_URL}" style="display:inline-block;padding:12px 18px;background:#2457d6;color:#fff;text-decoration:none;border-radius:8px">Open ChatByKarnav</a></p><p style="font-size:12px;color:#687386">Manage optional notifications in your account settings. Security alerts are always sent.</p><hr style="border:0;border-top:1px solid #e7eaf0"><p style="font-size:12px;color:#7b8494">ChatByKarnav · <a href="${BRAND_URL}">chatbykarnav.github.io</a></p></td></tr></table></td></tr></table></body></html>`;
  await mailTransport().sendMail({ from: { name: process.env.SMTP_FROM_NAME || 'ChatByKarnav', address: process.env.SMTP_FROM || process.env.SMTP_USER }, to, subject, text: textBody, html });
}
async function sendAdminAlert(subject, title, intro, details = '') {
  const recipient = process.env.ADMIN_NOTIFY_EMAIL || 'karnavgandhi21@gmail.com';
  try {
    await sendActivityEmail(recipient, subject, title, intro, details);
    return true;
  } catch (mailError) {
    // Admin email failure must never discard a submitted report or block a user flow.
    return false;
  }
}
async function sendUserNotice(user, subject, title, intro, details = '', { security = false } = {}) {
  if (!user?.email) return { skipped: true };
  const prefs = user.prefs && typeof user.prefs === 'object' ? user.prefs : {};
  if (!security && prefs.emailUpdates === false) return { skipped: true, preference: true };
  await sendActivityEmail(user.email, subject, title, intro, details);
  return { sent: true };
}

// Child identity and guardian contact are determined from the server-only childAccounts registry.
// Beta application notices for children must go to the verified parent/guardian contact.
// The child registry is authoritative. Auth email addresses may be shared parent contacts.
async function findChildAccount(tables, userId) {
  const registered = await tables.listRows({
    databaseId: DATABASE_ID,
    tableId: 'childAccounts',
    queries: [Query.equal('uid', [userId]), Query.limit(1)]
  });
  return registered.rows?.[0] || null;
}

async function sendBetaApplicationNotice(users, tables, userId, subject, title, intro, details = '') {
  const applicant = await users.get(userId);
  const child = await findChildAccount(tables, userId);
  if (child) {
    if (!child?.parentEmail || child.parentVerified !== true) {
      return { skipped: true, reason: 'verified_parent_contact_unavailable' };
    }
    const parentEmail = decryptParentEmail(child.parentEmail).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail) ||
        parentEmail.toLowerCase().endsWith('@child.chatbykarnav.invalid')) {
      return { skipped: true, reason: 'parent_contact_invalid' };
    }
    const childName = cleanText(child.username || applicant.name || 'child account', 40);
    const parentSubject = subject.replace(/^Your ChatByKarnav beta application/i, "A child's ChatByKarnav beta application");
    await sendActivityEmail(
      parentEmail,
      parentSubject,
      `Child ${title}`,
      `For child account "${childName}": ${intro}`,
      details
    );
    return { sent: true, recipient: 'parent_or_guardian' };
  }
  return sendUserNotice(applicant, subject, title, intro, details);
}

async function sendCodeEmail(to, kind, code) {
  const verification = kind === 'parent-verification';
  const subject = verification ? 'Verify your parent or guardian email – ChatByKarnav' : 'Child account password recovery – ChatByKarnav';
  const title = verification ? 'Confirm your email address' : 'Child account password recovery';
  const intro = verification
    ? 'A child account was created using this email address as its parent or guardian contact. Enter this code in ChatByKarnav to verify the contact.'
    : 'A password recovery request was made for a child account linked to this email address. Enter this code in ChatByKarnav to continue.';
  await mailTransport().sendMail({
    from: { name: process.env.SMTP_FROM_NAME || 'ChatByKarnav', address: process.env.SMTP_FROM || process.env.SMTP_USER },
    to, subject, text: `${title}\n\n${intro}\n\nCode: ${code}\nExpires in 10 minutes. Never share this code.\n\n${BRAND_URL}`,
    html: emailHtml({ title, intro, code, expiry: 10, footer: 'If you did not request this, you can ignore this email. For your safety, do not forward or share this code.' })
  });
}
async function notify(uid, title, message) {
  if (!uid) return;
  const internalSecret = process.env.CBK_PUSH_INTERNAL_SECRET || '';
  if (!internalSecret) {
    log('Push notification skipped: CBK_PUSH_INTERNAL_SECRET is not configured.');
    return;
  }
  try {
    const response = await fetch(`${PUSH_WORKER.replace(/\/+$/, '')}/send`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-CBK-Internal-Secret': internalSecret
      },
      // The Worker deliberately sends a generic notification without message previews.
      body: JSON.stringify({ targetUid: uid })
    });
    if (!response.ok) log(`Push delivery request failed with status ${response.status}.`);
  } catch (_) { /* Notifications are best-effort; never fail an existing workflow. */ }
}

function parseBody(req) {
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');
  return req.body || req.bodyJson || {};
}
function json(res, status, payload) {
  return res.json(payload, status);
}
function cleanText(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}


function adminOwnerIds() {
  return (process.env.ADMIN_USER_IDS || '').split(',').map(v => v.trim()).filter(Boolean);
}
function adminSecret() {
  const secret = process.env.ADMIN_OTP_SECRET || '';
  if (secret.length < 32) throw new Error('ADMIN_OTP_SECRET must contain at least 32 characters.');
  return secret;
}
function adminDigest(value) {
  return createHmac('sha256', adminSecret()).update(String(value)).digest('hex');
}
function isProtectedOwner(uid) { return adminOwnerIds().includes(uid); }
function isAdminUser(user) {
  return !!user && (isProtectedOwner(user.$id) || (Array.isArray(user.labels) && user.labels.includes('cbkadmin')));
}
function makeAdminSession(uid) {
  const payload = Buffer.from(JSON.stringify({ uid, exp: Date.now() + 30 * 24 * 60 * 60 * 1000, nonce: randomBytes(16).toString('hex') })).toString('base64url');
  return `${payload}.${adminDigest(payload)}`;
}
function verifyAdminSession(token, uid) {
  if (typeof token !== 'string' || token.length > 2048) return false;
  const parts = token.split('.');
  if (parts.length !== 2 || !safeEqualHex(adminDigest(parts[0]), parts[1])) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    return payload.uid === uid && Number(payload.exp) > Date.now();
  } catch { return false; }
}
async function getAdminChallenge(tables, uid) {
  const found = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'adminAuth', queries: [Query.equal('uid', [uid]), Query.limit(1)] });
  return found.rows?.[0] || null;
}
async function saveAdminChallenge(tables, uid, data, existing) {
  if (existing) return tables.updateRow({ databaseId: DATABASE_ID, tableId: 'adminAuth', rowId: existing.$id, data });
  return tables.createRow({ databaseId: DATABASE_ID, tableId: 'adminAuth', rowId: ID.unique(), data: { uid, ...data } });
}
async function enforceDurableRateLimit(tables, req, action, { limit, windowMs, identity = '' }) {
  const forwarded = req.headers?.['x-forwarded-for'] || req.headers?.['x-real-ip'] || 'unknown';
  const ip = String(Array.isArray(forwarded) ? forwarded[0] : forwarded).split(',')[0].trim().slice(0, 100) || 'unknown';
  const bucketInput = identity ? `${action}:user:${identity}` : `${action}:ip:${ip}`;
  const bucket = createHmac('sha256', recoveryKey()).update(bucketInput).digest('hex');
  const now = Date.now();
  const cutoff = new Date(now - windowMs).toISOString();
  const recent = await tables.listRows({
    databaseId: DATABASE_ID, tableId: 'securityRateLimits',
    queries: [Query.equal('bucket', [bucket]), Query.equal('action', [action]), Query.greaterThanEqual('createdAt', [cutoff]), Query.limit(limit + 1)]
  });
  if ((recent.rows || []).length >= limit) return false;
  await tables.createRow({
    databaseId: DATABASE_ID, tableId: 'securityRateLimits', rowId: ID.unique(),
    data: { bucket, action, createdAt: new Date(now).toISOString() }
  });
  // Gradually prune expired events so the private ledger remains bounded during normal use.
  const expired = await tables.listRows({
    databaseId: DATABASE_ID, tableId: 'securityRateLimits',
    queries: [Query.lessThan('createdAt', [new Date(now - 24 * 60 * 60 * 1000).toISOString()]), Query.limit(20)]
  });
  for (const row of expired.rows || []) {
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: 'securityRateLimits', rowId: row.$id }).catch(() => {});
  }
  return true;
}
function callRowPermissions(caller, receiver) {
  return [...new Set([caller, receiver])].map(uid => `read("user:${uid}")`);
}
function callLogPermissions(caller, receiver) {
  return [...new Set([caller, receiver])].map(uid => `read("user:${uid}")`);
}

async function appendAdminAudit(tables, actorUid, targetUid, action) {
  await tables.createRow({ databaseId: DATABASE_ID, tableId: 'adminAudit', rowId: ID.unique(), data: { actorUid, targetUid, action, createdAt: new Date().toISOString() } });
}

function aiUsageFor(uid) {
  const now = Date.now();
  let entry = aiRequestWindows.get(uid);
  if (!entry || now - entry.startedAt >= AI_REQUEST_WINDOW_MS) {
    entry = { startedAt: now, count: 0 };
    aiRequestWindows.set(uid, entry);
  }
  return entry;
}
function aiSystemPrompt() {
  return [
    'You are CBK Buddy, the helpful assistant inside ChatByKarnav, a child-focused messaging app.',
    'Be kind, age-appropriate, calm, inclusive, and clear. Use simple language when helpful.',
    'Help with learning, writing, translation, creativity, and general questions.',
    'Never ask for passwords, verification codes, home addresses, phone numbers, or other private identifying information.',
    'Do not encourage secrecy from parents or trusted adults. For danger, abuse, self-harm, or urgent safety concerns, encourage the user to contact a trusted adult and local emergency support.',
    'Do not provide sexual content, instructions for wrongdoing, dangerous challenges, or instructions that could cause physical harm.',
    'Be honest about uncertainty. Do not claim to be human or to have taken actions outside this chat.'
  ].join(' ');
}
function normalizeProfileText(value) {
  const confusables = { 'а':'a','е':'e','о':'o','р':'p','с':'c','х':'x','у':'y','і':'i','ј':'j','ѕ':'s','ӏ':'l','α':'a','β':'b','ε':'e','ι':'i','κ':'k','ο':'o','ρ':'p','τ':'t','υ':'u','χ':'x' };
  return String(value || '').normalize('NFKC').toLowerCase()
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
    .replace(/[аеорсхуіјѕӏαβεικορτυχ]/g, ch => confusables[ch] || ch)
    .replace(/[013457@$]/g, ch => ({ '0':'o','1':'i','3':'e','4':'a','5':'s','7':'t','@':'a','$':'s' }[ch] || ch))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();
}
async function requestGroqProfileScreen({ name, bio, avatar }) {
  const apiKey = process.env.AI_API_KEY || '';
  if (!apiKey) throw Object.assign(new Error('Profile safety screening is unavailable. Try again later.'), { statusCode: 503 });
  const image = typeof avatar === 'string' && avatar.startsWith('data:image/');
  const model = image
    ? (process.env.AI_VISION_MODEL || 'meta-llama/llama-4-scout-17b-16e-instruct')
    : (process.env.AI_MODEL || 'openai/gpt-oss-20b');
  const userText = [
    'Review this child-facing public profile update. Detect inappropriate, sexual, hateful, threatening, harassing, violent, self-harm-promoting, or personally identifying content.',
    'Look for misspellings, deliberate spacing, punctuation, symbols, leetspeak, repeated letters, Unicode homoglyphs and disguised wording.',
    'Do not infer wrongdoing from a harmless name, emoji, culture, language, or ordinary phrase. If uncertain, set safe=false.',
    'Original display name: ' + name,
    'Normalized display name: ' + normalizeProfileText(name),
    'Original bio: ' + bio,
    'Normalized bio: ' + normalizeProfileText(bio),
    'Inspect the attached profile picture too, if provided. Reject explicit, sexualized, hateful, violent, self-harm, threatening, or otherwise unsafe imagery. If the image cannot be inspected confidently, set safe=false.',
    'Return only JSON: {"safe":true|false,"confidence":0.0,"reason":"short generic reason"}. Confidence must be between 0 and 1. Do not include the profile text in reason.'
  ].join('\n');
  const content = image ? [
    { type: 'text', text: userText },
    { type: 'image_url', image_url: { url: avatar } }
  ] : userText;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: 'You are a strict child-safety profile moderator. Be conservative and fail closed on ambiguity. Return valid JSON only.' }, { role: 'user', content }], temperature: 0, max_completion_tokens: 220, response_format: { type: 'json_object' }, stream: false }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error('Profile safety screening could not verify this update.'), { statusCode: response.status === 429 ? 429 : 503 });
    const raw = data?.choices?.[0]?.message?.content;
    if (typeof raw !== 'string' || !raw.trim()) throw Object.assign(new Error('Profile safety screening returned an unclear result.'), { statusCode: 503 });
    let verdict;
    try { verdict = JSON.parse(raw); } catch { throw Object.assign(new Error('Profile safety screening returned an unclear result.'), { statusCode: 503 }); }
    if (typeof verdict.safe !== 'boolean' || !Number.isFinite(Number(verdict.confidence))) throw Object.assign(new Error('Profile safety screening returned an unclear result.'), { statusCode: 503 });
    return { safe: verdict.safe, confidence: Number(verdict.confidence), reason: cleanText(verdict.reason, 120) };
  } catch (err) {
    if (err?.name === 'AbortError') throw Object.assign(new Error('Profile safety screening timed out. Your profile was not changed.'), { statusCode: 504 });
    throw err;
  } finally { clearTimeout(timeout); }
}

async function requestGroqChat(messages, maxTokens = 700) {
  const apiKey = process.env.AI_API_KEY || '';
  if (!apiKey) throw Object.assign(new Error('CBK AI is not configured yet.'), { statusCode: 503 });
  const model = process.env.AI_MODEL || 'openai/gpt-oss-20b';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model, messages, temperature: 0.6, max_completion_tokens: maxTokens, stream: false }),
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      if (response.status === 429) throw Object.assign(new Error('CBK AI is busy. Please wait a moment and try again.'), { statusCode: 429 });
      if (response.status === 401 || response.status === 403) throw Object.assign(new Error('CBK AI provider authentication failed. Please contact support.'), { statusCode: 503 });
      throw Object.assign(new Error('CBK AI could not complete that request. Please try again.'), { statusCode: 502 });
    }
    const answer = data?.choices?.[0]?.message?.content;
    if (typeof answer !== 'string' || !answer.trim()) throw Object.assign(new Error('CBK AI returned an empty response. Please try again.'), { statusCode: 502 });
    return { answer: answer.trim(), model, usage: data.usage || null };
  } catch (err) {
    if (err?.name === 'AbortError') throw Object.assign(new Error('CBK AI took too long to respond. Please try again.'), { statusCode: 504 });
    throw err;
  } finally { clearTimeout(timeout); }
}

const GEM_FEATURE_REWARDS = Object.freeze({
  'message-edit-delete': 5, 'message-reactions': 5, 'group-polls': 5,
  'voice-messages': 5, 'advanced-search': 5, 'typing-indicators': 5,
  'online-presence': 5, 'beta-feedback': 5, 'feature-voting': 5, 'whats-new': 5
});
const GEM_STORE_PRICES = Object.freeze({"frames-01":40,"frames-02":50,"frames-03":60,"frames-04":70,"frames-05":80,"frames-06":90,"frames-07":40,"frames-08":50,"frames-09":60,"frames-10":70,"frames-11":80,"frames-12":90,"frames-13":40,"frames-14":50,"frames-15":60,"frames-16":70,"frames-17":80,"frames-18":90,"frames-19":40,"frames-20":50,"frames-21":60,"frames-22":70,"frames-23":80,"frames-24":90,"frames-25":40,"frames-26":50,"frames-27":60,"frames-28":70,"frames-29":80,"frames-30":90,"avatar-01":30,"avatar-02":40,"avatar-03":50,"avatar-04":60,"avatar-05":70,"avatar-06":80,"avatar-07":30,"avatar-08":40,"avatar-09":50,"avatar-10":60,"avatar-11":70,"avatar-12":80,"avatar-13":30,"avatar-14":40,"avatar-15":50,"avatar-16":60,"avatar-17":70,"avatar-18":80,"avatar-19":30,"avatar-20":40,"avatar-21":50,"avatar-22":60,"avatar-23":70,"avatar-24":80,"avatar-25":30,"avatar-26":40,"avatar-27":50,"avatar-28":60,"avatar-29":70,"avatar-30":80,"themes-01":50,"themes-02":60,"themes-03":70,"themes-04":80,"themes-05":90,"themes-06":100,"themes-07":50,"themes-08":60,"themes-09":70,"themes-10":80,"themes-11":90,"themes-12":100,"themes-13":50,"themes-14":60,"themes-15":70,"themes-16":80,"themes-17":90,"themes-18":100,"themes-19":50,"themes-20":60,"themes-21":70,"themes-22":80,"themes-23":90,"themes-24":100,"themes-25":50,"themes-26":60,"themes-27":70,"themes-28":80,"themes-29":90,"themes-30":100,"stickers-01":20,"stickers-02":30,"stickers-03":40,"stickers-04":50,"stickers-05":60,"stickers-06":70,"stickers-07":20,"stickers-08":30,"stickers-09":40,"stickers-10":50,"stickers-11":60,"stickers-12":70,"stickers-13":20,"stickers-14":30,"stickers-15":40,"stickers-16":50,"stickers-17":60,"stickers-18":70,"stickers-19":20,"stickers-20":30,"stickers-21":40,"stickers-22":50,"stickers-23":60,"stickers-24":70,"stickers-25":20,"stickers-26":30,"stickers-27":40,"stickers-28":50,"stickers-29":60,"stickers-30":70,"badges-01":30,"badges-02":40,"badges-03":50,"badges-04":60,"badges-05":70,"badges-06":80,"badges-07":30,"badges-08":40,"badges-09":50,"badges-10":60,"badges-11":70,"badges-12":80,"badges-13":30,"badges-14":40,"badges-15":50,"badges-16":60,"badges-17":70,"badges-18":80,"badges-19":30,"badges-20":40,"badges-21":50,"badges-22":60,"badges-23":70,"badges-24":80,"badges-25":30,"badges-26":40,"badges-27":50,"badges-28":60,"badges-29":70,"badges-30":80});
async function listGemStoreOwned(tables, uid) {
  const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'gemTransactions', queries: [Query.equal('uid', [uid]), Query.equal('kind', ['purchase']), Query.orderDesc('createdAt'), Query.limit(200)] });
  return (result.rows || []).map(row => String(row.note || '').replace(/^Store purchase: /, '')).filter(Boolean);
}
const GEM_EQUIP_CATEGORIES = Object.freeze(['themes', 'frames', 'avatar', 'badges']);
const GEM_COSMETIC_CATEGORIES = Object.freeze(['frames', 'avatar', 'badges']);
function gemItemPattern(category) { return new RegExp(`^${category}-(0[1-9]|[12][0-9]|30)$`); }
// Themes keep their original row id so existing equipped themes keep working.
function gemEquipRowId(uid, category) {
  if (category === 'themes') return `gt${createHash('sha256').update(uid).digest('hex').slice(0, 30)}`;
  return `gq${createHash('sha256').update(`${uid}:${category}`).digest('hex').slice(0, 30)}`;
}
function gemEquipNote(category, itemId) { return `${category === 'themes' ? 'Equipped theme' : 'Equipped item'}: ${itemId || 'none'}`; }
function parseEquippedNote(category, note) {
  const prefix = category === 'themes' ? 'Equipped theme: ' : 'Equipped item: ';
  const text = String(note || '');
  if (!text.startsWith(prefix)) return '';
  const itemId = text.slice(prefix.length).trim();
  return gemItemPattern(category).test(itemId) ? itemId : '';
}
// Returns { [uid]: { frames, avatar, badges } } for accounts that have something equipped.
async function readEquippedCosmetics(tables, uids) {
  const rowKey = new Map();
  for (const uid of uids) for (const category of GEM_COSMETIC_CATEGORIES) rowKey.set(gemEquipRowId(uid, category), { uid, category });
  const ids = [...rowKey.keys()];
  const out = {};
  for (let i = 0; i < ids.length; i += 90) {
    const page = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'gemTransactions', queries: [Query.equal('$id', ids.slice(i, i + 90)), Query.limit(90)] });
    for (const row of page.rows || []) {
      const key = rowKey.get(row.$id);
      if (!key || row.uid !== key.uid) continue;
      const itemId = parseEquippedNote(key.category, row.note);
      if (!itemId) continue;
      if (!out[key.uid]) out[key.uid] = {};
      out[key.uid][key.category] = itemId;
    }
  }
  return out;
}
async function getGemWallet(tables, uid) {
  const found = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'gemWallets', queries: [Query.equal('uid', [uid]), Query.limit(1)] });
  return found.rows?.[0] || null;
}
async function getOrCreateGemWallet(tables, uid) {
  const existing = await getGemWallet(tables, uid);
  if (existing) return existing;
  try {
    return await tables.createRow({ databaseId: DATABASE_ID, tableId: 'gemWallets', rowId: ID.unique(), data: { uid, balance: 0, updatedAt: new Date().toISOString() } });
  } catch (err) {
    // A concurrent first request may have created the unique uid row.
    const raced = await getGemWallet(tables, uid);
    if (raced) return raced;
    throw err;
  }
}
async function changeGemBalance(tables, { uid, actorUid, amount, kind, note, ledgerId }) {
  if (!Number.isSafeInteger(amount) || amount === 0) throw new Error('Invalid gem amount.');
  const wallet = await getOrCreateGemWallet(tables, uid);
  const next = Number(wallet.balance || 0) + amount;
  if (!Number.isSafeInteger(next) || next < 0) throw new Error('Insufficient gems.');
  const ledger = await tables.createRow({
    databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: ledgerId || ID.unique(),
    data: { uid, actorUid, amount, kind, note: cleanText(note, 500), createdAt: new Date().toISOString() }
  });
  try {
    const updated = await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'gemWallets', rowId: wallet.$id, data: { balance: next, updatedAt: new Date().toISOString() } });
    return { wallet: updated, ledger };
  } catch (err) {
    // Do not silently leave an un-applied ledger entry behind.
    await tables.deleteRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: ledger.$id }).catch(() => {});
    throw err;
  }
}


const XP_GEM_RATE = 100;
const XP_STORE_ITEMS = Object.freeze([
 {id:'xp-title-explorer',title:'Curious Explorer',category:'Title',description:'For players who explore the game library.',cost:250},
 {id:'xp-title-arcade-pro',title:'Arcade Pro',category:'Title',description:'Show off your arcade dedication.',cost:600},
 {id:'xp-title-puzzle-master',title:'Puzzle Master',category:'Title',description:'A title for logic lovers.',cost:800},
 {id:'xp-badge-starter',title:'First Steps',category:'Badge',description:'A permanent starter achievement badge.',cost:150},
 {id:'xp-badge-daily',title:'Daily Player',category:'Badge',description:'Celebrate regular play.',cost:500},
 {id:'xp-badge-champion',title:'PBK Champion',category:'Badge',description:'A premium XP-only profile badge.',cost:1500},
 {id:'xp-frame-neon',title:'Neon Frame',category:'Profile frame',description:'A bright neon profile frame unlock.',cost:700},
 {id:'xp-frame-galaxy',title:'Galaxy Frame',category:'Profile frame',description:'A cosmic profile frame unlock.',cost:1200},
 {id:'xp-theme-arcade',title:'Arcade Nights',category:'Game theme',description:'An exclusive arcade colour theme unlock.',cost:900},
 {id:'xp-theme-aurora',title:'Aurora',category:'Game theme',description:'An exclusive aurora colour theme unlock.',cost:1400},
 {id:'xp-sticker-pack',title:'Player Sticker Pack',category:'Sticker pack',description:'A collectible PBK sticker pack unlock.',cost:350},
 {id:'xp-avatar-legend',title:'Legend Avatar',category:'Avatar',description:'An exclusive avatar unlock.',cost:1800}
]);
async function getXpWallet(tables,uid){const r=await tables.listRows({databaseId:DATABASE_ID,tableId:'xpWallets',queries:[Query.equal('uid',[uid]),Query.limit(1)]});return r.rows?.[0]||null;}
async function getOrCreateXpWallet(tables,uid){const old=await getXpWallet(tables,uid);if(old)return old;try{return await tables.createRow({databaseId:DATABASE_ID,tableId:'xpWallets',rowId:ID.unique(),data:{uid,lifetimeXp:0,spendableXp:0,updatedAt:new Date().toISOString()}});}catch(e){const raced=await getXpWallet(tables,uid);if(raced)return raced;throw e;}}
async function changeXpBalance(tables,{uid,actorUid,amount,lifetimeDelta=0,kind,note='',referenceId='',ledgerId}){if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(lifetimeDelta)||(amount===0&&lifetimeDelta===0))throw new Error('Invalid XP adjustment.');const wallet=await getOrCreateXpWallet(tables,uid);const spendableXp=Number(wallet.spendableXp||0)+amount,lifetimeXp=Number(wallet.lifetimeXp||0)+lifetimeDelta;if(!Number.isSafeInteger(spendableXp)||spendableXp<0||!Number.isSafeInteger(lifetimeXp)||lifetimeXp<0)throw new Error('Insufficient spendable XP.');const ledger=await tables.createRow({databaseId:DATABASE_ID,tableId:'xpTransactions',rowId:ledgerId||ID.unique(),data:{uid,actorUid,amount,lifetimeDelta,kind,referenceId:cleanText(referenceId,100),note:cleanText(note,500),createdAt:new Date().toISOString()}});try{const updated=await tables.updateRow({databaseId:DATABASE_ID,tableId:'xpWallets',rowId:wallet.$id,data:{spendableXp,lifetimeXp,updatedAt:new Date().toISOString()}});return{wallet:updated,ledger};}catch(e){await tables.deleteRow({databaseId:DATABASE_ID,tableId:'xpTransactions',rowId:ledger.$id}).catch(()=>{});throw e;}}
async function listXpOwned(tables,uid){const r=await tables.listRows({databaseId:DATABASE_ID,tableId:'xpTransactions',queries:[Query.equal('uid',[uid]),Query.equal('kind',['purchase']),Query.orderDesc('createdAt'),Query.limit(200)]});return(r.rows||[]).map(x=>x.referenceId).filter(Boolean);}

export default async ({ req, res, log, error }) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'Use POST.' });
  let body;
  try { body = parseBody(req); }
  catch { return json(res, 400, { ok: false, error: 'Request body must be valid JSON.' }); }

  const action = cleanText(body.action, 40);
  const isAdminAction = action.startsWith('admin.') && !['admin.auth.start', 'admin.auth.verify', 'admin.notify.deployment'].includes(action);
  const isAdminAuthAction = action === 'admin.auth.start' || action === 'admin.auth.verify';
  const isPublicSupportAction = action === 'support.submit';
  const isPublicChildCreate = action === 'child.create';
  const isPublicChildRecovery = action === 'child.recovery.request' || action === 'child.recovery.complete';
  const isInternalSmtpTest = action === 'internal.smtp.verify';
  const isDeploymentNotice = action === 'admin.notify.deployment';
  const serverKey = req.headers?.['x-appwrite-key'];
  const endpoint = process.env.APPWRITE_FUNCTION_API_ENDPOINT;
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID;
  if (!serverKey || !endpoint || !projectId) {
    error('Missing Appwrite runtime credentials.');
    return json(res, 503, { ok: false, error: 'Beta service is not configured.' });
  }

  try {
    const adminClient = new Client().setEndpoint(endpoint).setProject(projectId).setKey(serverKey);
    const users = new Users(adminClient);
    const teams = new Teams(adminClient);
    const tables = new TablesDB(adminClient);
    let currentUser = null;

    if (isInternalSmtpTest) {
      const expectedToken = process.env.SMTP_TEST_TOKEN || '';
      const suppliedToken = typeof body.testToken === 'string' ? body.testToken : '';
      const expectedBuffer = Buffer.from(expectedToken);
      const suppliedBuffer = Buffer.from(suppliedToken);
      if (!expectedToken || expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
        return json(res, 401, { ok: false, error: 'Unauthorized SMTP test.' });
      }
    } else if (isDeploymentNotice) {
      const expectedToken = process.env.ADMIN_DEPLOYMENT_WEBHOOK_SECRET || '';
      const suppliedToken = req.headers?.['x-cbk-deployment-secret'] || '';
      const expectedBuffer = Buffer.from(expectedToken);
      const suppliedBuffer = Buffer.from(String(suppliedToken));
      if (!expectedToken || expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
        return json(res, 401, { ok: false, error: 'Unauthorized deployment notification.' });
      }
    } else if (isAdminAction || isAdminAuthAction) {
      const jwt = typeof body.userJwt === 'string' ? body.userJwt : req.headers?.['x-appwrite-user-jwt'];
      if (!jwt) return json(res, 401, { ok: false, error: 'Sign in to your ChatByKarnav account first.' });
      const userClient = new Client().setEndpoint(endpoint).setProject(projectId).setJWT(jwt);
      currentUser = await new Account(userClient).get();
    } else if (!isPublicSupportAction && !isPublicChildCreate && !isPublicChildRecovery && !isInternalSmtpTest) {
      const jwt = typeof body.userJwt === 'string' ? body.userJwt : req.headers?.['x-appwrite-user-jwt'];
      if (!jwt) return json(res, 401, { ok: false, error: 'Sign in to your ChatByKarnav account first.' });
      const userClient = new Client().setEndpoint(endpoint).setProject(projectId).setJWT(jwt);
      currentUser = await new Account(userClient).get();
    }

    if (action === 'internal.smtp.verify' || action === 'admin.smtp.verify') {
      const transport = mailTransport();
      await transport.verify();
      log('SMTP connectivity verified successfully; no email was sent.');
      return json(res, 200, { ok: true, smtp: 'connected', message: 'SMTP connection and authentication succeeded. No email was sent.' });
    }

    if (action === 'admin.auth.start') {
      if (!isAdminUser(currentUser)) return json(res, 403, { ok: false, error: 'This account does not have administrator access.' });
      if (await findChildAccount(tables, currentUser.$id)) return json(res, 403, { ok: false, error: 'Child accounts cannot access administrator sign-in.' });
      if (!currentUser.emailVerification || !currentUser.email || currentUser.email.toLowerCase().endsWith('@child.chatbykarnav.invalid')) {
        return json(res, 403, { ok: false, error: 'Administrator sign-in requires a verified email address.' });
      }
      const existing = await getAdminChallenge(tables, currentUser.$id);
      if (existing?.sentAt && Date.now() - new Date(existing.sentAt).getTime() < RESEND_COOLDOWN_MS) {
        return json(res, 429, { ok: false, error: 'Please wait before requesting another code.' });
      }
      const code = makeCode();
      const sentAt = new Date().toISOString();
      await saveAdminChallenge(tables, currentUser.$id, { otpHash: adminDigest(`${currentUser.$id}:${code}`), expiresAt: new Date(Date.now() + CODE_TTL_MS).toISOString(), sentAt, attempts: 0 }, existing);
      await mailTransport().sendMail({
        from: { name: process.env.SMTP_FROM_NAME || 'ChatByKarnav', address: process.env.SMTP_FROM || process.env.SMTP_USER },
        to: currentUser.email,
        subject: 'Your ChatByKarnav administrator sign-in code',
        text: `Your administrator sign-in code is ${code}. It expires in 10 minutes. Never share it.\n\n${BRAND_URL}`,
        html: emailHtml({ title: 'Administrator sign-in', intro: 'Use this one-time code to sign in to the ChatByKarnav admin dashboard.', code, expiry: 10, footer: 'If you did not request this code, ignore this email.' })
      });
      log(`Admin OTP issued for account ${currentUser.$id}.`);
      return json(res, 200, { ok: true, message: 'A one-time code was sent to your verified email.' });
    }

    if (action === 'admin.auth.verify') {
      if (!isAdminUser(currentUser)) return json(res, 403, { ok: false, error: 'This account does not have administrator access.' });
      if (await findChildAccount(tables, currentUser.$id)) return json(res, 403, { ok: false, error: 'Child accounts cannot access administrator sign-in.' });
      const code = cleanText(body.code, 6);
      if (!/^\d{6}$/.test(code)) return json(res, 400, { ok: false, error: 'Enter the six-digit code.' });
      const challenge = await getAdminChallenge(tables, currentUser.$id);
      if (!challenge || !challenge.otpHash || !challenge.expiresAt || new Date(challenge.expiresAt).getTime() < Date.now()) {
        return json(res, 401, { ok: false, error: 'The code has expired. Request a new one.' });
      }
      if (Number(challenge.attempts || 0) >= 5) return json(res, 429, { ok: false, error: 'Too many incorrect attempts. Request a new code.' });
      const expected = adminDigest(`${currentUser.$id}:${code}`);
      if (!safeEqualHex(expected, challenge.otpHash)) {
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'adminAuth', rowId: challenge.$id, data: { attempts: Number(challenge.attempts || 0) + 1 } });
        return json(res, 401, { ok: false, error: 'Incorrect code.' });
      }
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'adminAuth', rowId: challenge.$id, data: { otpHash: '', expiresAt: new Date(0).toISOString(), attempts: 5 } });
      return json(res, 200, { ok: true, adminSession: makeAdminSession(currentUser.$id), expiresIn: 2592000 });
    }

    if (isAdminAction) {
      if (!isAdminUser(currentUser)) return json(res, 403, { ok: false, error: 'Administrator access has been revoked.' });
      if (!verifyAdminSession(body.adminSession, currentUser.$id)) return json(res, 401, { ok: false, error: 'Administrator verification expired. Sign in again.' });
    }

    if (action === 'profile.save') {
      const rawName = typeof body.name === 'string' ? body.name.trim() : '';
      const rawBio = typeof body.bio === 'string' ? body.bio.trim() : '';
      const name = rawName;
      const bio = rawBio;
      const avatar = typeof body.avatar === 'string' ? body.avatar.trim() : '🙂';
      if (!name) return json(res, 400, { ok: false, error: 'A display name is required.' });
      if (name.length > 40 || bio.length > 280) return json(res, 400, { ok: false, error: 'The display name or bio is longer than allowed.' });
      if (avatar.length > 120000) return json(res, 413, { ok: false, error: 'The profile picture is too large. Choose a smaller image.' });
      if (avatar.startsWith('data:image/')) {
        if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(avatar)) return json(res, 400, { ok: false, error: 'This profile picture format cannot be safely checked. Use a PNG, JPEG or WebP image.' });
      } else if (Array.from(avatar).length > 8) return json(res, 400, { ok: false, error: 'The avatar value is invalid.' });
      const usage = aiUsageFor(currentUser.$id);
      if (usage.count >= AI_MAX_REQUESTS_PER_WINDOW) return json(res, 429, { ok: false, error: 'Profile safety checks are busy. Please wait a minute and try again.' });
      usage.count++;
      let verdict;
      try { verdict = await requestGroqProfileScreen({ name, bio, avatar }); }
      catch (screenError) {
        const status = Number(screenError?.statusCode) || 503;
        return json(res, status, { ok: false, error: screenError?.message || 'Profile safety screening is unavailable. Your profile was not changed.' });
      }
      if (!verdict.safe || verdict.confidence < 0.9) {
        log(`Profile update rejected by safety screening for account ${currentUser.$id}.`);
        return json(res, 422, { ok: false, error: 'This profile update could not be approved. Please change the name, bio or picture and try again.' });
      }
      let previousRow = null;
      let rowExisted = true;
      try { previousRow = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'publicProfiles', rowId: currentUser.$id }); }
      catch (lookupError) { if (Number(lookupError?.code) === 404) rowExisted = false; else throw lookupError; }
      const previousName = currentUser.name || '';
      let authNameChanged = false;
      try {
        if (name !== previousName) { await users.updateName({ userId: currentUser.$id, name }); authNameChanged = true; }
        const profileData = { uid: currentUser.$id, name, avatar, bio };
        if (rowExisted) await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'publicProfiles', rowId: currentUser.$id, data: profileData });
        else await tables.createRow({ databaseId: DATABASE_ID, tableId: 'publicProfiles', rowId: currentUser.$id, data: profileData });
      } catch (saveError) {
        if (authNameChanged) await users.updateName({ userId: currentUser.$id, name: previousName }).catch(() => log(`Profile name rollback failed for account ${currentUser.$id}.`));
        throw saveError;
      }
      log(`Profile update approved and saved for account ${currentUser.$id}.`);
      return json(res, 200, { ok: true, profile: { name, avatar, bio }, screened: true });
    }

    if (action === 'ai.status') {
      const child = await findChildAccount(tables, currentUser.$id);
      return json(res, 200, { ok: true, available: !!process.env.AI_API_KEY, provider: 'groq', model: process.env.AI_MODEL || 'openai/gpt-oss-20b', childAccount: !!child, parentVerified: child ? child.parentVerified === true : null });
    }

    if (action === 'ai.chat') {
      const child = await findChildAccount(tables, currentUser.$id);
      if (child && child.parentVerified !== true) return json(res, 403, { ok: false, error: 'A parent or guardian must verify this account before using CBK AI.' });
      if (!process.env.AI_API_KEY) return json(res, 503, { ok: false, error: 'CBK AI is not configured yet.' });
      const usageWindow = aiUsageFor(currentUser.$id);
      if (usageWindow.count >= AI_MAX_REQUESTS_PER_WINDOW) return json(res, 429, { ok: false, error: 'You have reached the short-term AI limit. Please wait a minute and try again.' });
      const incoming = Array.isArray(body.messages) ? body.messages : [{ role: 'user', content: body.message }];
      if (!incoming.length || incoming.length > 8) return json(res, 400, { ok: false, error: 'Send between 1 and 8 recent messages.' });
      const messages = [{ role: 'system', content: aiSystemPrompt() }];
      let totalChars = 0;
      for (const item of incoming) {
        if (!item || !['user', 'assistant'].includes(item.role) || typeof item.content !== 'string') return json(res, 400, { ok: false, error: 'Messages may contain only user and assistant text.' });
        const content = item.content.trim();
        if (!content || content.length > 3000) return json(res, 400, { ok: false, error: 'Each message must contain 1–3000 characters.' });
        totalChars += content.length;
        if (totalChars > 8000) return json(res, 413, { ok: false, error: 'This conversation is too long. Start a new AI chat.' });
        messages.push({ role: item.role, content });
      }
      if (messages[messages.length - 1].role !== 'user') return json(res, 400, { ok: false, error: 'The latest message must be from the user.' });
      usageWindow.count++;
      const result = await requestGroqChat(messages, 700);
      // Never log prompts, responses, or provider credentials.
      return json(res, 200, { ok: true, answer: result.answer, model: result.model, usage: result.usage ? { promptTokens: result.usage.prompt_tokens || 0, completionTokens: result.usage.completion_tokens || 0 } : null });
    }

    if (action === 'admin.ai.status') {
      const usersResult = await users.list({ queries: [Query.limit(1)] }).catch(() => ({ total: null }));
      return json(res, 200, { ok: true, provider: 'groq', configured: !!process.env.AI_API_KEY, model: process.env.AI_MODEL || 'openai/gpt-oss-20b', functionId: 'beta-api', note: 'Request counters are process-local best-effort throttles; provider limits are authoritative.', userDirectoryReachable: Array.isArray(usersResult.users) });
    }

    if (action === 'admin.roles.list') {
      const result = await users.list({ queries: [Query.limit(100)] });
      const admins = (result.users || []).filter(u => isAdminUser(u)).map(u => ({ $id: u.$id, email: u.email || '', name: u.name || '', owner: isProtectedOwner(u.$id) }));
      return json(res, 200, { ok: true, admins });
    }

    if (action === 'admin.roles.grant' || action === 'admin.roles.revoke') {
      const targetUid = cleanText(body.userId, 36);
      if (!targetUid) return json(res, 400, { ok: false, error: 'A valid account ID is required.' });
      if (isProtectedOwner(targetUid)) return json(res, 403, { ok: false, error: 'Protected owner accounts cannot be changed.' });
      const target = await users.get(targetUid);
      if (action === 'admin.roles.grant') {
        if (await findChildAccount(tables, targetUid)) return json(res, 400, { ok: false, error: 'Child accounts cannot be granted administrator access.' });
        if (!target.email || !target.emailVerification || target.email.toLowerCase().endsWith('@child.chatbykarnav.invalid')) {
          return json(res, 400, { ok: false, error: 'Only accounts with a verified email address can become administrators.' });
        }
        const labels = Array.isArray(target.labels) ? target.labels : [];
        if (!labels.includes('cbkadmin')) await users.updateLabels({ userId: targetUid, labels: [...labels, 'cbkadmin'] });
        await appendAdminAudit(tables, currentUser.$id, targetUid, 'grant');
        log(`Administrator ${currentUser.$id} granted admin access to ${targetUid}.`);
        return json(res, 200, { ok: true, action: 'grant', userId: targetUid });
      }
      const labels = (Array.isArray(target.labels) ? target.labels : []).filter(label => label !== 'cbkadmin');
      await users.updateLabels({ userId: targetUid, labels });
      await appendAdminAudit(tables, currentUser.$id, targetUid, 'revoke');
      log(`Administrator ${currentUser.$id} revoked admin access from ${targetUid}.`);
      return json(res, 200, { ok: true, action: 'revoke', userId: targetUid });
    }

    if (isDeploymentNotice) {
      const status = cleanText(body.deploymentStatus, 30) || 'completed';
      const environment = cleanText(body.environment, 40) || 'GitHub Pages';
      const ref = cleanText(body.ref, 120);
      const sha = cleanText(body.sha, 64);
      const url = cleanText(body.deploymentUrl, 300);
      await sendAdminAlert(`ChatByKarnav deployment ${status}`, 'New deployment event', `A ${environment} deployment reported status: ${status}.`, `Ref: ${ref || 'unknown'}\nCommit: ${sha || 'unknown'}\nURL: ${url || BRAND_URL}`);
      log(`Admin deployment email processed for ${environment} (${status}).`);
      return json(res, 200, { ok: true, notified: true });
    }

    if (action === 'child.create') {
      if (!await enforceDurableRateLimit(tables, req, 'child.create', { limit: 4, windowMs: 60 * 60 * 1000 })) {
        return json(res, 429, { ok: false, error: 'Too many child account registration attempts. Please try again later.' });
      }
      // childAccounts is the authoritative server-only registry linking each child Auth user to its guardian contact.
      const username = cleanText(body.username, 20);
      const normalizedUsername = username.toLowerCase();
      const parentEmail = cleanText(body.parentEmail, 254).toLowerCase();
      const password = typeof body.password === 'string' ? body.password : '';
      if (!/^[a-zA-Z0-9._]{3,20}$/.test(username)) return json(res, 400, { ok: false, error: 'Username must be 3–20 characters and use only letters, numbers, dots or underscores.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail)) return json(res, 400, { ok: false, error: 'Enter a valid parent or guardian email address.' });
      if (password.length < 8 || password.length > 256) return json(res, 400, { ok: false, error: 'Password must be at least 8 characters.' });
      const key = recoveryKey();
      const existing = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'childAccounts', queries: [Query.equal('normalizedUsername', [normalizedUsername]), Query.limit(1)] });
      if (existing.rows?.length) return json(res, 409, { ok: false, error: 'That username is already taken. Choose another one.' });
      // One child account per parent email. Compare decrypted server-only contacts; never expose them to clients.
      const childRows = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'childAccounts', queries: [Query.limit(500)] });
      if ((childRows.rows || []).length >= 500) return json(res, 503, { ok: false, error: 'Child account registration is temporarily unavailable. Please contact support.' });
      for (const registeredChild of childRows.rows || []) {
        if (!registeredChild.parentEmail) continue;
        let registeredParentEmail = '';
        try { registeredParentEmail = decryptParentEmail(registeredChild.parentEmail).trim().toLowerCase(); } catch { continue; }
        if (registeredParentEmail === parentEmail) return json(res, 409, { ok: false, error: 'This parent or guardian email is already linked to a child account. Only one child account is allowed per parent email.' });
      }
      // Child Auth identity is synthetic and non-deliverable. Keep the real parent email
      // only in the encrypted childAccounts registry for guardian verification/recovery.
      // This SHA-256 format must match childLoginEmail() in both frontend versions.
      const usernameDigest = createHash('sha256').update(normalizedUsername).digest('hex').slice(0, 40);
      const email = `child-${usernameDigest}@child.chatbykarnav.invalid`;
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      const encrypted = Buffer.concat([cipher.update(parentEmail, 'utf8'), cipher.final()]);
      const encryptedParentEmail = `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${encrypted.toString('base64')}`;
      const code = makeCode();
      let childUser;
      let childRow;
      try {
        childUser = await users.create({ userId: ID.unique(), email, password, name: username });
        childRow = await tables.createRow({
          databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: ID.unique(),
          data: { uid: childUser.$id, username, normalizedUsername, parentEmail: encryptedParentEmail, createdAt: new Date().toISOString(), parentVerified: false, parentVerifyHash: codeHash(childUser.$id, code), parentVerifyExpires: new Date(Date.now() + CODE_TTL_MS).toISOString(), parentVerifySentAt: new Date().toISOString(), parentVerifyAttempts: 0, recoveryAttempts: 0 }
        });
      } catch (creationError) {
        if (childUser?.$id) await users.delete(childUser.$id).catch(() => {});
        if (Number(creationError?.code) === 409) {
          return json(res, 409, { ok: false, error: childUser ? 'That username is already taken. Choose another one.' : 'That child login is already registered. Choose another username.' });
        }
        throw creationError;
      }
      let emailSent = false;
      try { await sendCodeEmail(parentEmail, 'parent-verification', code); emailSent = true; }
      catch (mailError) {
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: childRow.$id, data: { parentVerifyHash: '', parentVerifyExpires: null, parentVerifySentAt: null } }).catch(() => {});
        log(`Parent verification email could not be sent for child ${childUser.$id}; resend remains available.`);
      }
      log(`Child account ${childUser.$id} created; parent recovery contact encrypted; verification email ${emailSent ? 'sent' : 'pending resend'}.`);
      await sendAdminAlert('New ChatByKarnav child account', 'Child account created', `A new child account was registered: ${username}.`, `Account ID: ${childUser.$id}\nParent verification email: ${emailSent ? 'sent' : 'pending resend'}`);
      return json(res, 200, { ok: true, uid: childUser.$id, username, authEmailMode: 'synthetic-invalid', parentVerificationRequired: true, emailSent, message: emailSent ? 'Child account created with a private sign-in address. A verification code has been sent to the parent or guardian email.' : 'Child account created with a private sign-in address, but the parent verification email could not be sent. Please use resend verification.' });
    }

    if (action === 'child.auth.migrate') {
      // Legacy migration is intentionally disabled: child Auth accounts must retain
      // their synthetic .invalid login address and must never be changed to a parent email.
      return json(res, 410, { ok: false, error: 'Child login addresses are private and cannot be migrated to parent email addresses.' });
    }

    if (action === 'child.parent.verify') {
      const code = cleanText(body.code, 6);
      if (!/^\d{6}$/.test(code)) return json(res, 400, { ok: false, error: 'Enter the six-digit verification code.' });
      const registered = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'childAccounts', queries: [Query.equal('uid', [currentUser.$id]), Query.limit(1)] });
      const row = registered.rows?.[0];
      if (!row) return json(res, 403, { ok: false, error: 'This child account is not registered.' });
      if (row.parentVerified) return json(res, 200, { ok: true, parentVerified: true, message: 'Parent or guardian email is already verified.' });
      if (Number(row.parentVerifyAttempts || 0) >= 5) return json(res, 429, { ok: false, error: 'Too many incorrect codes. Request a new verification code.' });
      if (!row.parentVerifyHash || !row.parentVerifyExpires || new Date(row.parentVerifyExpires).getTime() < Date.now()) return json(res, 400, { ok: false, error: 'The code is invalid or expired. Request a new code.' });
      if (!safeEqualHex(row.parentVerifyHash, codeHash(currentUser.$id, code))) {
        const attempts = Number(row.parentVerifyAttempts || 0) + 1;
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { parentVerifyAttempts: attempts, ...(attempts >= 5 ? { parentVerifyHash: '', parentVerifyExpires: null } : {}) } });
        return json(res, attempts >= 5 ? 429 : 400, { ok: false, error: attempts >= 5 ? 'Too many incorrect codes. Request a new verification code.' : 'The code is invalid or expired. Request a new code.' });
      }
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { parentVerified: true, parentVerifyHash: '', parentVerifyExpires: null, parentVerifyAttempts: 0 } });
      // The custom parent-code verification is the authoritative verification for child Auth email.
      await users.updateEmailVerification({ userId: currentUser.$id, emailVerification: true });
      log(`Parent contact verified for child account ${currentUser.$id}.`);
      return json(res, 200, { ok: true, parentVerified: true, message: 'Parent or guardian email verified successfully.' });
    }

    if (action === 'child.parent.resend') {
      if (!await enforceDurableRateLimit(tables, req, 'child.parent.resend', { limit: 3, windowMs: 60 * 60 * 1000, identity: currentUser.$id })) {
        return json(res, 429, { ok: false, error: 'Too many verification email requests. Please try again later.' });
      }
      const registered = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'childAccounts', queries: [Query.equal('uid', [currentUser.$id]), Query.limit(1)] });
      const row = registered.rows?.[0];
      if (!row) return json(res, 403, { ok: false, error: 'This child account is not registered.' });
      if (row.parentVerified) return json(res, 200, { ok: true, parentVerified: true, message: 'Parent or guardian email is already verified.' });
      if (row.parentVerifySentAt && Date.now() - new Date(row.parentVerifySentAt).getTime() < RESEND_COOLDOWN_MS) return json(res, 429, { ok: false, error: 'Please wait before requesting another verification email.' });
      const to = decryptParentEmail(row.parentEmail);
      const code = makeCode();
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { parentVerifyHash: codeHash(currentUser.$id, code), parentVerifyExpires: new Date(Date.now() + CODE_TTL_MS).toISOString(), parentVerifySentAt: new Date().toISOString(), parentVerifyAttempts: 0 } });
      try { await sendCodeEmail(to, 'parent-verification', code); }
      catch (mailError) {
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { parentVerifyHash: '', parentVerifyExpires: null, parentVerifySentAt: null } }).catch(() => {});
        throw mailError;
      }
      return json(res, 200, { ok: true, message: 'A new verification code has been sent to the registered parent or guardian email.' });
    }

    if (action === 'child.recovery.request') {
      if (!await enforceDurableRateLimit(tables, req, 'child.recovery.request', { limit: 5, windowMs: 15 * 60 * 1000 })) {
        return json(res, 200, { ok: true, message: 'If the account is eligible, recovery instructions will be sent to its registered parent or guardian email.' });
      }
      const username = cleanText(body.username, 20).toLowerCase();
      if (!/^[a-z0-9._]{3,20}$/.test(username)) return json(res, 200, { ok: true, message: 'If the account is eligible, recovery instructions will be sent to its registered parent or guardian email.' });
      const found = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'childAccounts', queries: [Query.equal('normalizedUsername', [username]), Query.limit(1)] });
      const row = found.rows?.[0];
      const generic = { ok: true, message: 'If the account is eligible, recovery instructions will be sent to its registered parent or guardian email.' };
      if (!row || !row.parentEmail || row.parentVerified !== true) return json(res, 200, generic);
      if (row.recoveryCodeSentAt && Date.now() - new Date(row.recoveryCodeSentAt).getTime() < RESEND_COOLDOWN_MS) return json(res, 200, generic);
      const to = decryptParentEmail(row.parentEmail);
      const code = makeCode();
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { recoveryCodeHash: codeHash(row.uid, code), recoveryCodeExpires: new Date(Date.now() + CODE_TTL_MS).toISOString(), recoveryCodeSentAt: new Date().toISOString(), recoveryAttempts: 0 } });
      try { await sendCodeEmail(to, 'child-recovery', code); }
      catch (mailError) {
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { recoveryCodeHash: '', recoveryCodeExpires: null, recoveryCodeSentAt: null } }).catch(() => {});
        log('Child recovery email delivery failed; public response kept generic.');
      }
      return json(res, 200, generic);
    }

    if (action === 'child.recovery.complete') {
      if (!await enforceDurableRateLimit(tables, req, 'child.recovery.complete', { limit: 10, windowMs: 15 * 60 * 1000 })) {
        return json(res, 429, { ok: false, error: 'Too many recovery attempts. Request a new code later.' });
      }
      const username = cleanText(body.username, 20).toLowerCase();
      const code = cleanText(body.code, 6);
      const password = typeof body.password === 'string' ? body.password : '';
      const genericError = { ok: false, error: 'The recovery details are invalid or expired. Request a new recovery code.' };
      if (!/^[a-z0-9._]{3,20}$/.test(username) || !/^\d{6}$/.test(code) || password.length < 8 || password.length > 256) return json(res, 400, genericError);
      const found = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'childAccounts', queries: [Query.equal('normalizedUsername', [username]), Query.limit(1)] });
      const row = found.rows?.[0];
      if (!row || !row.parentEmail || row.parentVerified !== true || !row.recoveryCodeHash || !row.recoveryCodeExpires || new Date(row.recoveryCodeExpires).getTime() < Date.now()) return json(res, 400, genericError);
      if (Number(row.recoveryAttempts || 0) >= 5) return json(res, 429, { ok: false, error: 'Too many incorrect recovery codes. Request a new code.' });
      if (!safeEqualHex(row.recoveryCodeHash, codeHash(row.uid, code))) {
        const attempts = Number(row.recoveryAttempts || 0) + 1;
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { recoveryAttempts: attempts, ...(attempts >= 5 ? { recoveryCodeHash: '', recoveryCodeExpires: null } : {}) } });
        return json(res, attempts >= 5 ? 429 : 400, { ok: false, error: attempts >= 5 ? 'Too many incorrect recovery codes. Request a new code.' : genericError.error });
      }
      // Consume the one-time code before changing the password so a later retry cannot reuse it.
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: row.$id, data: { recoveryCodeHash: '', recoveryCodeExpires: null, recoveryCodeSentAt: null, recoveryAttempts: 0 } });
      await users.updatePassword({ userId: row.uid, password });
      log(`Child account password recovered using the registered parent contact for ${row.uid}.`);
      return json(res, 200, { ok: true, message: 'Password updated. You can now sign in with your new password.' });
    }

    if (action === 'child.verify') {
      const registered = await tables.listRows({
        databaseId: DATABASE_ID, tableId: 'childAccounts',
        queries: [Query.equal('uid', [currentUser.$id]), Query.limit(1)]
      });
      if (!registered.rows?.length) return json(res, 200, { ok: true, child: false });
      return json(res, 200, { ok: true, child: true, username: registered.rows[0].username, parentVerified: registered.rows[0].parentVerified === true });
    }

    if (action === 'password.changed' || action === 'email.changed') {
      const isPassword = action === 'password.changed';
      const when = new Date().toISOString();
      const intro = isPassword
        ? 'Your ChatByKarnav account password was changed.'
        : 'The email address associated with your ChatByKarnav account was changed.';
      await sendUserNotice(currentUser,
        isPassword ? 'Your ChatByKarnav password was changed' : 'Your ChatByKarnav email address was changed',
        isPassword ? 'Password changed' : 'Email address changed',
        intro,
        `Time recorded by the notification service: ${when}. If you did not make this change, secure your account immediately by resetting your password and contacting ChatByKarnav support.`,
        { security: true });
      log(`${action} security email sent for user ${currentUser.$id}.`);
      await sendAdminAlert(`ChatByKarnav account security event: ${action}`, 'Account security change', `A member account had a ${isPassword ? 'password' : 'email address'} change.`, `Account ID: ${currentUser.$id}\nEvent: ${action}\nTime: ${when}`);
      return json(res, 200, { ok: true, sent: true });
    }

    if (action === 'conversation.new_peer') {
      const conversationId = cleanText(body.conversationId, 36);
      const peerId = cleanText(body.peerId, 36);
      if (!conversationId || !peerId || peerId === currentUser.$id) return json(res, 400, { ok: false, error: 'A valid new conversation and recipient are required.' });
      const conversation = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: conversationId });
      const members = Array.isArray(conversation.members) ? conversation.members : [];
      if (conversation.isGroup === true || !members.includes(currentUser.$id) || !members.includes(peerId) || conversation.createdBy !== currentUser.$id) {
        return json(res, 403, { ok: false, error: 'This new-conversation notification could not be verified.' });
      }
      const peer = await users.get(peerId);
      const senderName = cleanText(currentUser.name || 'A ChatByKarnav member', 80);
      const result = await sendUserNotice(peer,
        `${senderName} started a conversation with you`, 'New private conversation',
        `${senderName} started a new private conversation with you on ChatByKarnav.`,
        'Sign in to open your conversation.');
      return json(res, 200, { ok: true, ...result });
    }

    if (action === 'message.new') {
      const messageId = cleanText(body.messageId, 36);
      if (!messageId) return json(res, 400, { ok: false, error: 'A valid message ID is required.' });
      const message = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'messages', rowId: messageId });
      if (message.sender !== currentUser.$id) return json(res, 403, { ok: false, error: 'Only the message sender can request this notification.' });
      const conversation = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: message.convId });
      const members = Array.isArray(conversation.members) ? conversation.members : [];
      if (!members.includes(currentUser.$id)) return json(res, 403, { ok: false, error: 'You are not a member of this conversation.' });
      // Resolve recipients only from the conversation record; never trust a client-supplied target.
      const recipients = [...new Set(members.filter(uid =>
        typeof uid === 'string' && uid && uid !== currentUser.$id &&
        !(Array.isArray(message.deletedFor) && message.deletedFor.includes(uid))
      ))];
      let sent = 0;
      let pushRequested = 0;
      for (const uid of recipients) {
        const recipient = await users.get(uid);
        const prefs = recipient.prefs && typeof recipient.prefs === 'object' ? recipient.prefs : {};
        let updatedPrefs = { ...prefs };
        const child = await findChildAccount(tables, uid);
        if (!child) {
          const lastPush = Number(prefs.cbkLastPushAt || 0);
          if (!lastPush || Date.now() - lastPush >= 10 * 60 * 1000) {
            await notify(uid, 'New ChatByKarnav message', 'You have a new message.');
            pushRequested++;
            updatedPrefs.cbkLastPushAt = Date.now();
          }
        }
        const lastSent = Number(prefs.cbkLastMessageEmailAt || 0);
        if (prefs.emailUpdates === false || (lastSent && Date.now() - lastSent < 10 * 60 * 1000)) continue;
        const senderName = cleanText(message.senderName || currentUser.name || 'A member', 80);
        const result = await sendUserNotice(recipient, `${senderName} sent you a message on ChatByKarnav`, 'New message', `${senderName} sent you a new message.`, 'Sign in to ChatByKarnav to read it.');
        if (result.sent) {
          await users.updatePrefs({ userId: uid, prefs: { ...updatedPrefs, cbkLastMessageEmailAt: Date.now() } });
          sent++;
        } else if (updatedPrefs.cbkLastPushAt !== prefs.cbkLastPushAt) {
          await users.updatePrefs({ userId: uid, prefs: updatedPrefs });
        }
      }
      return json(res, 200, { ok: true, sent, pushRequested, throttled: true });
    }

    if (action === 'group.member.added' || action === 'group.invite' || action === 'group.updated') {
      const conversationId = cleanText(body.conversationId, 36);
      const targetUid = cleanText(body.targetUid, 36);
      if (!conversationId) return json(res, 400, { ok: false, error: 'A valid group conversation is required.' });
      const group = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: conversationId });
      const members = Array.isArray(group.members) ? group.members : [];
      const admins = Array.isArray(group.admins) ? group.admins : [];
      if (group.isGroup !== true || !members.includes(currentUser.$id) || !(admins.includes(currentUser.$id) || group.createdBy === currentUser.$id)) {
        return json(res, 403, { ok: false, error: 'Only a group administrator can send this notification.' });
      }
      const recipients = action === 'group.updated' ? members.filter(id => id !== currentUser.$id) : [targetUid];
      if (!recipients.length || recipients.some(id => !id || !members.includes(id))) return json(res, 400, { ok: false, error: 'The notification recipient must be a current group member.' });
      const subject = action === 'group.invite' ? 'You were invited to a ChatByKarnav group' : action === 'group.member.added' ? 'You were added to a ChatByKarnav group' : 'A ChatByKarnav group was updated';
      const title = action === 'group.updated' ? 'Group updated' : action === 'group.invite' ? 'Group invitation' : 'Added to a group';
      const groupName = cleanText(group.name || 'a ChatByKarnav group', 120);
      let sent = 0;
      for (const uid of [...new Set(recipients)]) {
        const recipient = await users.get(uid);
        const result = await sendUserNotice(recipient, subject, title, `There is an update about ${groupName}.`, 'Open ChatByKarnav to view the group.');
        if (result.sent) sent++;
      }
      return json(res, 200, { ok: true, sent });
    }

    if (action === 'account.created') {
      if (await findChildAccount(tables, currentUser.$id)) return json(res, 200, { ok: true, skipped: true });
      const prefs = currentUser.prefs && typeof currentUser.prefs === 'object' ? currentUser.prefs : {};
      if (prefs.cbkAccountConfirmationSentAt) return json(res, 200, { ok: true, alreadySent: true });
      if (!currentUser.email) return json(res, 200, { ok: true, skipped: true });
      await sendBrandedEmail(currentUser.email, 'Your ChatByKarnav account is ready', 'Welcome to ChatByKarnav', 'Your ChatByKarnav account was created successfully. Please complete the email verification step shown by the website before signing in.');
      const sentAt = new Date().toISOString();
      await users.updatePrefs({ userId: currentUser.$id, prefs: { ...prefs, cbkAccountConfirmationSentAt: sentAt } });
      log(`Account-created confirmation sent for user ${currentUser.$id}.`);
      await sendAdminAlert('New ChatByKarnav account', 'Account created', 'A new member account was created.', `Account ID: ${currentUser.$id}\nEmail verification: ${currentUser.emailVerification ? 'verified' : 'not verified'}`);
      return json(res, 200, { ok: true, sent: true });
    }

    if (action === 'security.new-signin') {
      const childRow = await findChildAccount(tables, currentUser.$id);
      const isChild = !!childRow;
      let recipient = currentUser.email;
      let prefs = currentUser.prefs && typeof currentUser.prefs === 'object' ? currentUser.prefs : {};
      if (isChild) {
        if (!childRow?.parentEmail || childRow.parentVerified !== true) return json(res, 200, { ok: true, skipped: true });
        if (childRow.lastSecurityAlertAt && Date.now() - new Date(childRow.lastSecurityAlertAt).getTime() < 10 * 60 * 1000) return json(res, 200, { ok: true, deduplicated: true });
        recipient = decryptParentEmail(childRow.parentEmail);
      } else {
        if (!recipient) return json(res, 200, { ok: true, skipped: true });
        if (prefs.cbkLastSecurityAlertAt && Date.now() - new Date(prefs.cbkLastSecurityAlertAt).getTime() < 10 * 60 * 1000) return json(res, 200, { ok: true, deduplicated: true });
      }
      await sendBrandedEmail(recipient, 'New sign-in to your ChatByKarnav account', 'New sign-in detected', isChild ? `A child account (${childRow.username}) has just signed in to ChatByKarnav. If this was not expected, please help the child change their password.` : 'A sign-in to your ChatByKarnav account was just completed. If this was not you, change your password and review your account security.');
      const sentAt = new Date().toISOString();
      if (isChild) await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'childAccounts', rowId: childRow.$id, data: { lastSecurityAlertAt: sentAt } });
      else await users.updatePrefs({ userId: currentUser.$id, prefs: { ...prefs, cbkLastSecurityAlertAt: sentAt } });
      log(`New sign-in security alert sent for user ${currentUser.$id}.`);
      await sendAdminAlert('ChatByKarnav new sign-in', 'New account sign-in', `A ${isChild ? 'child' : 'member'} account signed in.`, `Account ID: ${currentUser.$id}\nTime: ${sentAt}`);
      return json(res, 200, { ok: true, sent: true });
    }

    if (action === 'support.submit') {
      const name = cleanText(body.name, 40);
      const email = cleanText(body.email, 254).toLowerCase();
      const topic = cleanText(body.topic, 80);
      const message = cleanText(body.message, 5000);
      if (cleanText(body.website, 200)) return json(res, 400, { ok: false, error: 'Invalid submission.' });
      if (name.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || topic.length < 2 || message.length < 10) {
        return json(res, 400, { ok: false, error: 'Please provide a name, valid email, topic and message of at least 10 characters.' });
      }
      const row = await tables.createRow({
        databaseId: DATABASE_ID, tableId: 'supportRequests', rowId: ID.unique(),
        data: { uid: 'guest', displayName: name, title: topic, description: `Reply email: ${email}\n\nMessage:\n${message}`, status: 'open', createdAt: new Date().toISOString(), adminNote: '' }
      });
      try { await sendActivityEmail(email, 'We received your ChatByKarnav support request', 'Support request received', 'Thanks for contacting ChatByKarnav. Your request has been received and will be reviewed.', `Reference: ${row.$id}\nTopic: ${topic}`); } catch (mailError) { log(`Support confirmation email failed for request ${row.$id}.`); }
      log(`Public support request ${row.$id} received.`);
      await sendAdminAlert('New ChatByKarnav support request', 'New support request', `A support request was submitted by ${name}.`, `Reference: ${row.$id}\nTopic: ${topic}`);
      const adminNotifyUid = process.env.ADMIN_NOTIFY_USER_ID || '';
      if (adminNotifyUid) await notify(adminNotifyUid, 'New support request', `${name} submitted a support request.`);
      return json(res, 200, { ok: true, message: 'Your support request was submitted.' });
    }

    const findApplication = async (uid) => {
      const found = await tables.listRows({
        databaseId: DATABASE_ID,
        tableId: APPLICATIONS_TABLE_ID,
        queries: [Query.equal('uid', [uid]), Query.limit(1)]
      });
      return found.rows?.[0] || null;
    };

    if (action === 'apply') {
      const displayName = cleanText(body.displayName || currentUser.name || 'Member', 40) || 'Member';
      const reason = cleanText(body.reason, MAX_REASON);
      const features = cleanText(body.features, MAX_FEATURES);
      if (reason.length < 10) return json(res, 400, { ok: false, error: 'Please provide at least 10 characters explaining why you want beta access.' });
      const existing = await findApplication(currentUser.$id);
      if (existing?.status === 'approved') return json(res, 200, { ok: true, status: 'approved', message: 'Your account already has beta access.' });
      if (existing?.status === 'pending') return json(res, 200, { ok: true, status: 'pending', message: 'Your application is already awaiting review.' });
      if (existing?.status === 'suspended') return json(res, 403, { ok: false, status: 'suspended', error: 'This account is suspended from the beta.' });
      const data = { uid: currentUser.$id, displayName, reason, features, status: 'pending', appliedAt: new Date().toISOString(), reviewedAt: null, reviewedBy: null, adminNote: '' };
      const row = existing
        ? await tables.updateRow({ databaseId: DATABASE_ID, tableId: APPLICATIONS_TABLE_ID, rowId: existing.$id, data })
        : await tables.createRow({ databaseId: DATABASE_ID, tableId: APPLICATIONS_TABLE_ID, rowId: ID.unique(), data });
      try {
        const mailResult = await sendBetaApplicationNotice(users, tables, currentUser.$id,
          'ChatByKarnav beta application received', 'Application received',
          'A ChatByKarnav beta application has been received and is awaiting review.',
          `Application status: ${row.status}.`);
        if (mailResult.skipped) log(`Beta application confirmation email skipped for ${currentUser.$id}: recipient unavailable.`);
      } catch (mailError) { log(`Beta application confirmation email failed for ${currentUser.$id}.`); }
      log(`Beta application submitted by ${currentUser.$id}.`);
      await sendAdminAlert('New ChatByKarnav beta application', 'New beta application', `${displayName} submitted a beta application.`, `Account ID: ${currentUser.$id}\nApplication ID: ${row.$id}`);
      const adminNotifyUid = process.env.ADMIN_NOTIFY_USER_ID || '';
      if (adminNotifyUid) await notify(adminNotifyUid, 'New beta application', `${displayName} submitted a ChatByKarnav beta application.`);
      return json(res, 200, { ok: true, status: row.status, message: 'Application submitted. An administrator will review it.' });
    }

    if (action === 'status.post') {
      const childAccount = await findChildAccount(tables, currentUser.$id);
      if (childAccount && childAccount.parentVerified !== true) return json(res, 403, { ok: false, error: 'A parent or guardian must verify this account before posting a status.' });
      const caption = cleanText(body.caption, 500);
      if (!caption) return json(res, 400, { ok: false, error: 'Write a status before posting.' });
      if (!await enforceDurableRateLimit(tables, req, 'status.post', { limit: 8, windowMs: 60 * 60 * 1000, identity: currentUser.$id })) {
        return json(res, 429, { ok: false, error: 'You have posted several statuses recently. Please wait before posting again.' });
      }
      const screen = await requestGroqProfileScreen({ name: currentUser.name || 'Member', bio: caption, avatar: '' }).catch(() => null);
      if (!screen || !screen.safe || screen.confidence < 0.9) {
        return json(res, 422, { ok: false, error: 'This status could not pass the safety check. Please edit it and try again.' });
      }
      const rowId = currentUser.$id;
      const existing = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'statuses', rowId }).catch(e => Number(e?.code) === 404 ? null : Promise.reject(e));
      const data = { uid: currentUser.$id, name: cleanText(currentUser.name || 'Member', 100), mediaUrl: '', caption };
      const permissions = ['read("users")', `update("user:${currentUser.$id}")`, `delete("user:${currentUser.$id}")`];
      const row = existing
        ? await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'statuses', rowId, data, permissions })
        : await tables.createRow({ databaseId: DATABASE_ID, tableId: 'statuses', rowId, data, permissions });
      return json(res, 200, { ok: true, status: { id: row.$id, caption: row.caption } });
    }

    if (action === 'call.start') {
      const callerChild = await findChildAccount(tables, currentUser.$id);
      if (callerChild && callerChild.parentVerified !== true) return json(res, 403, { ok: false, error: 'A parent or guardian must verify this account before making calls.' });
      const conversationId = cleanText(body.conversationId, 50);
      const receiver = cleanText(body.receiver, 36);
      const offer = typeof body.offer === 'string' ? body.offer : '';
      const withVideo = body.withVideo === true;
      if (!conversationId || !receiver || receiver === currentUser.$id || offer.length < 20 || offer.length > 30000) {
        return json(res, 400, { ok: false, error: 'The call request is invalid.' });
      }
      const conversation = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: conversationId }).catch(() => null);
      if (!conversation || conversation.isGroup === true || !Array.isArray(conversation.members) ||
          !conversation.members.includes(currentUser.$id) || !conversation.members.includes(receiver)) {
        return json(res, 403, { ok: false, error: 'Calls are only allowed between members of the selected one-to-one conversation.' });
      }
      if (!await enforceDurableRateLimit(tables, req, 'call.start', { limit: 8, windowMs: 60 * 60 * 1000, identity: currentUser.$id })) {
        return json(res, 429, { ok: false, error: 'You have started several calls recently. Please wait before trying again.' });
      }
      const parsedOffer = (() => { try { return JSON.parse(offer); } catch { return null; } })();
      if (!parsedOffer || typeof parsedOffer.sdp !== 'string' || parsedOffer.sdp.length > 25000 ||
          parsedOffer.type !== 'offer') {
        return json(res, 400, { ok: false, error: 'The call offer is invalid.' });
      }
      parsedOffer.callerName = cleanText(currentUser.name || 'Member', 100);
      parsedOffer.withVideo = withVideo;
      const call = await tables.createRow({
        databaseId: DATABASE_ID, tableId: 'calls', rowId: ID.unique(),
        data: { caller: currentUser.$id, receiver, offer: JSON.stringify(parsedOffer), answer: '', status: 'ringing' },
        permissions: callRowPermissions(currentUser.$id, receiver)
      });
      const receiverUser = await users.get(receiver).catch(() => null);
      const receiverChild = await findChildAccount(tables, receiver);
      if (receiverChild && receiverChild.parentVerified !== true) {
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: call.$id }).catch(() => {});
        return json(res, 403, { ok: false, error: 'The other account is not currently enabled for calls.' });
      }
      if (!receiverUser) {
        await tables.deleteRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: call.$id }).catch(() => {});
        return json(res, 404, { ok: false, error: 'The other account could not be found.' });
      }
      const logRow = await tables.createRow({
        databaseId: DATABASE_ID, tableId: 'call_logs', rowId: ID.unique(),
        data: { caller: currentUser.$id, callerName: cleanText(currentUser.name || 'Member', 100), receiver, receiverName: cleanText(receiverUser.name || 'Peer', 100), participants: [currentUser.$id, receiver], type: withVideo ? 'video' : 'voice', status: 'missed', chatId: conversationId },
        permissions: callLogPermissions(currentUser.$id, receiver)
      }).catch(() => null);
      if (logRow) await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: call.$id, data: { logId: logRow.$id } });
      return json(res, 200, { ok: true, callId: call.$id, logId: logRow?.$id || null });
    }

    if (action === 'call.answer') {
      const callId = cleanText(body.callId, 36);
      const answer = typeof body.answer === 'string' ? body.answer : '';
      if (!callId || answer.length < 20 || answer.length > 30000) return json(res, 400, { ok: false, error: 'The call answer is invalid.' });
      const call = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: callId }).catch(() => null);
      if (!call || call.receiver !== currentUser.$id || call.status !== 'ringing') return json(res, 403, { ok: false, error: 'This call cannot be answered by this account.' });
      let parsed;
      try { parsed = JSON.parse(answer); } catch { return json(res, 400, { ok: false, error: 'The call answer is invalid.' }); }
      if (parsed.type !== 'answer' || typeof parsed.sdp !== 'string' || parsed.sdp.length > 25000) return json(res, 400, { ok: false, error: 'The call answer is invalid.' });
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: callId, data: { answer: JSON.stringify({ type: parsed.type, sdp: parsed.sdp }), status: 'connected' } });
      if (call.logId) await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'call_logs', rowId: call.logId, data: { status: 'answered' } }).catch(() => {});
      return json(res, 200, { ok: true });
    }

    if (action === 'call.end') {
      const callId = cleanText(body.callId, 36);
      if (!callId) return json(res, 400, { ok: false, error: 'The call identifier is invalid.' });
      const call = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: callId }).catch(() => null);
      if (!call || ![call.caller, call.receiver].includes(currentUser.$id)) return json(res, 403, { ok: false, error: 'This account is not a participant in the call.' });
      if (call.status !== 'ended') await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'calls', rowId: callId, data: { status: 'ended' } });
      if (call.logId) await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'call_logs', rowId: call.logId, data: { status: call.status === 'connected' ? 'ended' : 'missed' } }).catch(() => {});
      return json(res, 200, { ok: true });
    }

    if (action === 'call.log.update') {
      const logId = cleanText(body.logId, 36);
      const status = cleanText(body.status, 20);
      if (!logId || !['answered', 'missed', 'ended'].includes(status)) return json(res, 400, { ok: false, error: 'The call log update is invalid.' });
      const logRow = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'call_logs', rowId: logId }).catch(() => null);
      if (!logRow || !Array.isArray(logRow.participants) || !logRow.participants.includes(currentUser.$id)) return json(res, 403, { ok: false, error: 'This account is not a participant in the call log.' });
      await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'call_logs', rowId: logId, data: { status } });
      return json(res, 200, { ok: true });
    }

    if (action === 'status') {
      const row = await findApplication(currentUser.$id);
      return json(res, 200, { ok: true, status: row?.status || 'not_applied', application: row ? { displayName: row.displayName, appliedAt: row.appliedAt, reviewedAt: row.reviewedAt, adminNote: row.adminNote || '' } : null });
    }


    if (action === 'xp.progress') {
      const unlimited=isAdminUser(currentUser),wallet=unlimited?null:await getOrCreateXpWallet(tables,currentUser.$id);
      const lifetimeXp=unlimited?0:Number(wallet.lifetimeXp||0);
      return json(res,200,{ok:true,unlimited,lifetimeXp,spendableXp:unlimited?0:Number(wallet.spendableXp||0),level:Math.floor(lifetimeXp/250)+1,gemsPerConversion:XP_GEM_RATE});
    }
    if (action === 'xp.game.complete') {
      if(isAdminUser(currentUser))return json(res,200,{ok:true,earned:0,unlimited:true,lifetimeXp:0,spendableXp:0,level:1});
      const gameId=cleanText(body.gameId,20),score=Number(body.score);
      if(!/^(arc|puz|brd|wrd|crt|mul)-[0-9]{2}$/.test(gameId)||!Number.isSafeInteger(score)||score<0||score>1000000)return json(res,400,{ok:false,error:'Invalid game result.'});
      const day=new Date().toISOString().slice(0,10),ledgerId='xr'+createHash('sha256').update(`${currentUser.$id}:${gameId}:${day}`).digest('hex').slice(0,30);
      try{await tables.getRow({databaseId:DATABASE_ID,tableId:'xpTransactions',rowId:ledgerId});const w=await getOrCreateXpWallet(tables,currentUser.$id);return json(res,200,{ok:true,earned:0,alreadyClaimed:true,lifetimeXp:Number(w.lifetimeXp||0),spendableXp:Number(w.spendableXp||0),level:Math.floor(Number(w.lifetimeXp||0)/250)+1});}catch(e){if(Number(e?.code)!==404)throw e;}
      const todayRows=(await tables.listRows({databaseId:DATABASE_ID,tableId:'xpTransactions',queries:[Query.equal('uid',[currentUser.$id]),Query.equal('kind',['game_reward']),Query.orderDesc('createdAt'),Query.limit(100)]})).rows||[];
      const todayEarned=todayRows.filter(x=>String(x.createdAt||'').startsWith(day)).reduce((sum,x)=>sum+Math.max(0,Number(x.amount)||0),0);
      const reward=Math.min(10+Math.min(40,Math.floor(score/10)),Math.max(0,200-todayEarned));
      if(reward<=0){const w=await getOrCreateXpWallet(tables,currentUser.$id);return json(res,200,{ok:true,earned:0,dailyCapReached:true,lifetimeXp:Number(w.lifetimeXp||0),spendableXp:Number(w.spendableXp||0),level:Math.floor(Number(w.lifetimeXp||0)/250)+1});}
      const r=await changeXpBalance(tables,{uid:currentUser.$id,actorUid:currentUser.$id,amount:reward,lifetimeDelta:reward,kind:'game_reward',note:`Daily game completion: ${gameId}`,referenceId:gameId,ledgerId});
      return json(res,200,{ok:true,earned:reward,alreadyClaimed:false,dailyCap:200,lifetimeXp:Number(r.wallet.lifetimeXp||0),spendableXp:Number(r.wallet.spendableXp||0),level:Math.floor(Number(r.wallet.lifetimeXp||0)/250)+1});
    }
    if (action === 'xp.store.list') {
      const unlimited=isAdminUser(currentUser),wallet=unlimited?null:await getOrCreateXpWallet(tables,currentUser.$id),owned=await listXpOwned(tables,currentUser.$id);
      return json(res,200,{ok:true,unlimited,items:XP_STORE_ITEMS,owned,lifetimeXp:unlimited?0:Number(wallet.lifetimeXp||0),spendableXp:unlimited?0:Number(wallet.spendableXp||0)});
    }
    if (action === 'xp.store.buy') {
      const item=XP_STORE_ITEMS.find(x=>x.id===cleanText(body.itemId,60));if(!item)return json(res,400,{ok:false,error:'This XP reward is unavailable.'});
      const ledgerId='xp'+createHash('sha256').update(`${currentUser.$id}:${item.id}`).digest('hex').slice(0,30);
      try{await tables.getRow({databaseId:DATABASE_ID,tableId:'xpTransactions',rowId:ledgerId});const w=isAdminUser(currentUser)?null:await getOrCreateXpWallet(tables,currentUser.$id);return json(res,200,{ok:true,alreadyOwned:true,spendableXp:isAdminUser(currentUser)?0:Number(w.spendableXp||0)});}catch(e){if(Number(e?.code)!==404)throw e;}
      if(isAdminUser(currentUser)){await tables.createRow({databaseId:DATABASE_ID,tableId:'xpTransactions',rowId:ledgerId,data:{uid:currentUser.$id,actorUid:currentUser.$id,amount:0,lifetimeDelta:0,kind:'purchase',referenceId:item.id,note:`XP store purchase: ${item.title}`,createdAt:new Date().toISOString()}});return json(res,200,{ok:true,purchased:true,unlimited:true,spendableXp:0});}
      const r=await changeXpBalance(tables,{uid:currentUser.$id,actorUid:currentUser.$id,amount:-item.cost,kind:'purchase',note:`XP store purchase: ${item.title}`,referenceId:item.id,ledgerId});
      return json(res,200,{ok:true,purchased:true,lifetimeXp:Number(r.wallet.lifetimeXp||0),spendableXp:Number(r.wallet.spendableXp||0)});
    }
    if (action === 'xp.gems.convert') {
      if(isAdminUser(currentUser))return json(res,403,{ok:false,error:'Administrator accounts have unlimited store access and cannot convert XP to Gems.'});
      const xpAmount=Number(body.xpAmount),conversionId=cleanText(body.conversionId,80);
      if(!Number.isSafeInteger(xpAmount)||xpAmount<XP_GEM_RATE||xpAmount>10000||xpAmount%XP_GEM_RATE!==0||!/^[A-Za-z0-9_-]{8,80}$/.test(conversionId))return json(res,400,{ok:false,error:'Convert XP in 100 XP increments (up to 10,000 XP per conversion).'});
      const digest=createHash('sha256').update(`${currentUser.$id}:${conversionId}`).digest('hex').slice(0,30),xpLedgerId='xc'+digest,gemLedgerId='xg'+digest;
      try{await tables.getRow({databaseId:DATABASE_ID,tableId:'xpTransactions',rowId:xpLedgerId});const w=await getOrCreateXpWallet(tables,currentUser.$id),g=await getGemWallet(tables,currentUser.$id);return json(res,200,{ok:true,alreadyConverted:true,lifetimeXp:Number(w.lifetimeXp||0),spendableXp:Number(w.spendableXp||0),gems:Number(g?.balance||0)});}catch(e){if(Number(e?.code)!==404)throw e;}
      const w=await getOrCreateXpWallet(tables,currentUser.$id);if(Number(w.spendableXp||0)<xpAmount)return json(res,400,{ok:false,error:'Not enough spendable XP.'});
      try{await tables.getRow({databaseId:DATABASE_ID,tableId:'gemTransactions',rowId:gemLedgerId});}catch(e){if(Number(e?.code)!==404)throw e;await changeGemBalance(tables,{uid:currentUser.$id,actorUid:currentUser.$id,amount:xpAmount/XP_GEM_RATE,kind:'earn',note:`PBK XP conversion: ${xpAmount} XP`,ledgerId:gemLedgerId});}
      const r=await changeXpBalance(tables,{uid:currentUser.$id,actorUid:currentUser.$id,amount:-xpAmount,kind:'gem_conversion',note:`Converted ${xpAmount} XP to ${xpAmount/XP_GEM_RATE} Gems`,referenceId:conversionId,ledgerId:xpLedgerId}),g=await getGemWallet(tables,currentUser.$id);
      return json(res,200,{ok:true,convertedXp:xpAmount,gemsEarned:xpAmount/XP_GEM_RATE,lifetimeXp:Number(r.wallet.lifetimeXp||0),spendableXp:Number(r.wallet.spendableXp||0),gems:Number(g?.balance||0)});
    }
    if(action==='admin.xp.balance'||action==='admin.xp.history'){
      const uid=cleanText(body.userId,36);if(!uid)return json(res,400,{ok:false,error:'Provide a member account ID.'});const target=await users.get(uid),wallet=await getXpWallet(tables,uid);
      const history=action==='admin.xp.history'?(await tables.listRows({databaseId:DATABASE_ID,tableId:'xpTransactions',queries:[Query.equal('uid',[uid]),Query.orderDesc('createdAt'),Query.limit(100)]})).rows||[]:[];
      return json(res,200,{ok:true,userId:uid,username:target.name||target.email||uid,lifetimeXp:Number(wallet?.lifetimeXp||0),spendableXp:Number(wallet?.spendableXp||0),level:Math.floor(Number(wallet?.lifetimeXp||0)/250)+1,history});
    }
    if(action==='admin.xp.adjust'){
      const uid=cleanText(body.userId,36),amount=Number(body.amount),direction=cleanText(body.direction,10),note=cleanText(body.note,500);
      if(!uid||!Number.isSafeInteger(amount)||amount<1||amount>1000000||!['grant','deduct'].includes(direction))return json(res,400,{ok:false,error:'Provide a valid member ID, amount and grant/deduct action.'});
      if(isProtectedOwner(uid))return json(res,403,{ok:false,error:'The protected owner account cannot have its XP adjusted.'});const target=await users.get(uid);if(isAdminUser(target))return json(res,409,{ok:false,error:'Administrators have unlimited XP shop access; no XP adjustment is needed.'});
      const grant=direction==='grant',r=await changeXpBalance(tables,{uid,actorUid:currentUser.$id,amount:grant?amount:-amount,lifetimeDelta:grant?amount:0,kind:grant?'admin_grant':'admin_deduct',note:note||`Administrator XP ${direction}`});
      await appendAdminAudit(tables,currentUser.$id,uid,`xp.${direction}:${amount}`);
      return json(res,200,{ok:true,userId:uid,lifetimeXp:Number(r.wallet.lifetimeXp||0),spendableXp:Number(r.wallet.spendableXp||0),level:Math.floor(Number(r.wallet.lifetimeXp||0)/250)+1});
    }

    if (action === 'gems.store.list') {
      const wallet = isAdminUser(currentUser) ? null : await getOrCreateGemWallet(tables, currentUser.$id);
      const owned = await listGemStoreOwned(tables, currentUser.$id);
      const equippedId = `gt${createHash('sha256').update(currentUser.$id).digest('hex').slice(0, 30)}`;
      let equippedTheme = '';
      try {
        const equipped = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: equippedId });
        equippedTheme = String(equipped.note || '').replace(/^Equipped theme: /, '');
        if (!owned.includes(equippedTheme) || !/^themes-(0[1-9]|[12][0-9]|30)$/.test(equippedTheme)) equippedTheme = '';
      } catch (lookupError) { if (Number(lookupError?.code) !== 404) throw lookupError; }
      const mine = (await readEquippedCosmetics(tables, [currentUser.$id]))[currentUser.$id] || {};
      const equipped = {};
      for (const category of GEM_COSMETIC_CATEGORIES) equipped[category] = owned.includes(mine[category]) ? mine[category] : '';
      return json(res, 200, { ok: true, balance: isAdminUser(currentUser) ? null : Number(wallet.balance || 0), unlimited: isAdminUser(currentUser), owned, equippedTheme, equipped });
    }

    if (action === 'gems.store.equip') {
      const itemId = cleanText(body.itemId, 40);
      const category = cleanText(body.category, 20) || itemId.split('-')[0];
      if (!GEM_EQUIP_CATEGORIES.includes(category)) return json(res, 400, { ok: false, error: 'Choose a valid store item to use.' });
      // An empty item id removes whatever is currently equipped in this category.
      if (itemId) {
        if (!gemItemPattern(category).test(itemId)) return json(res, 400, { ok: false, error: 'Choose a valid store item to use.' });
        const owned = await listGemStoreOwned(tables, currentUser.$id);
        if (!owned.includes(itemId)) return json(res, 403, { ok: false, error: 'You must own this item before using it.' });
      }
      const equippedId = gemEquipRowId(currentUser.$id, category);
      const data = { uid: currentUser.$id, actorUid: currentUser.$id, amount: 0, kind: 'equip', note: gemEquipNote(category, itemId), createdAt: new Date().toISOString() };
      try { await tables.getRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: equippedId }); await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: equippedId, data }); }
      catch (lookupError) { if (Number(lookupError?.code) !== 404) throw lookupError; await tables.createRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: equippedId, data }); }
      return json(res, 200, { ok: true, category, equippedItem: itemId, ...(category === 'themes' ? { equippedTheme: itemId } : {}) });
    }

    if (action === 'gems.cosmetics') {
      const requested = Array.isArray(body.uids) ? body.uids : [];
      const uids = [...new Set(requested.filter((uid) => typeof uid === 'string' && /^[A-Za-z0-9._-]{1,36}$/.test(uid)))].slice(0, 60);
      if (!uids.length) return json(res, 200, { ok: true, cosmetics: {} });
      return json(res, 200, { ok: true, cosmetics: await readEquippedCosmetics(tables, uids) });
    }

    if (action === 'gems.store.buy') {
      const itemId = cleanText(body.itemId, 40);
      const price = GEM_STORE_PRICES[itemId];
      if (!price) return json(res, 400, { ok: false, error: 'This store item is unavailable.' });
      const digest = createHash('sha256').update(`${currentUser.$id}:${itemId}`).digest('hex').slice(0, 32);
      const ledgerId = `gp${digest}`;
      try {
        await tables.getRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: ledgerId });
        const wallet = isAdminUser(currentUser) ? null : await getOrCreateGemWallet(tables, currentUser.$id);
        return json(res, 200, { ok: true, alreadyOwned: true, balance: isAdminUser(currentUser) ? null : Number(wallet.balance || 0), unlimited: isAdminUser(currentUser) });
      } catch (lookupError) { if (Number(lookupError?.code) !== 404) throw lookupError; }
      if (isAdminUser(currentUser)) {
        await tables.createRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: ledgerId, data: { uid: currentUser.$id, actorUid: currentUser.$id, amount: 0, kind: 'purchase', note: `Store purchase: ${itemId}`, createdAt: new Date().toISOString() } });
        return json(res, 200, { ok: true, purchased: true, balance: null, unlimited: true });
      }
      const result = await changeGemBalance(tables, { uid: currentUser.$id, actorUid: currentUser.$id, amount: -price, kind: 'purchase', note: `Store purchase: ${itemId}`, ledgerId });
      return json(res, 200, { ok: true, purchased: true, balance: Number(result.wallet.balance || 0), unlimited: false });
    }

    if (action === 'gems.balance') {
      const unlimited = isAdminUser(currentUser);
      const wallet = unlimited ? null : await getOrCreateGemWallet(tables, currentUser.$id);
      return json(res, 200, { ok: true, balance: unlimited ? null : Number(wallet.balance || 0), unlimited, display: unlimited ? '∞' : String(Number(wallet.balance || 0)) });
    }

    if (action === 'gems.earn') {
      const featureId = cleanText(body.featureId, 40);
      const reward = GEM_FEATURE_REWARDS[featureId];
      if (!reward) return json(res, 400, { ok: false, error: 'This feature is not eligible for a discovery reward.' });
      if (isAdminUser(currentUser)) return json(res, 200, { ok: true, earned: 0, unlimited: true, balance: null, alreadyClaimed: false });
      const digest = createHash('sha256').update(`${currentUser.$id}:${featureId}`).digest('hex').slice(0, 32);
      const ledgerId = `ge${digest}`;
      try {
        await changeGemBalance(tables, { uid: currentUser.$id, actorUid: currentUser.$id, amount: reward, kind: 'earn', note: `Feature discovery: ${featureId}`, ledgerId });
      } catch (err) {
        if (String(err?.message || '').toLowerCase().includes('already exists') || Number(err?.code) === 409) {
          const wallet = await getOrCreateGemWallet(tables, currentUser.$id);
          return json(res, 200, { ok: true, earned: 0, balance: Number(wallet.balance || 0), alreadyClaimed: true });
        }
        throw err;
      }
      const wallet = await getGemWallet(tables, currentUser.$id);
      return json(res, 200, { ok: true, earned: reward, balance: Number(wallet?.balance || 0), alreadyClaimed: false });
    }

    if (action === 'gems.request') {
      const amount = Number(body.amount);
      const reason = cleanText(body.reason, 500);
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > 100000 || reason.length < 5) {
        return json(res, 400, { ok: false, error: 'Request 1–100000 gems and provide a reason of at least 5 characters.' });
      }
      const recent = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'gemRequests', queries: [Query.equal('uid', [currentUser.$id]), Query.equal('status', ['pending']), Query.limit(1)] });
      if ((recent.rows || []).length) return json(res, 409, { ok: false, error: 'You already have a pending gem request.' });
      const request = await tables.createRow({ databaseId: DATABASE_ID, tableId: 'gemRequests', rowId: ID.unique(), data: { uid: currentUser.$id, amount, reason, status: 'pending', reviewedBy: '', createdAt: new Date().toISOString() } });
      return json(res, 200, { ok: true, request: { $id: request.$id, amount, reason, status: 'pending', createdAt: request.createdAt } });
    }

    if (action === 'gems.requests.mine') {
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'gemRequests', queries: [Query.equal('uid', [currentUser.$id]), Query.orderDesc('createdAt'), Query.limit(50)] });
      return json(res, 200, { ok: true, requests: result.rows || [] });
    }

    if (action === 'admin.gems.requests') {
      const status = cleanText(body.status, 20) || 'pending';
      if (!['pending', 'approved', 'rejected'].includes(status)) return json(res, 400, { ok: false, error: 'Invalid request status.' });
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'gemRequests', queries: [Query.equal('status', [status]), Query.orderDesc('createdAt'), Query.limit(Math.min(Math.max(Number(body.limit) || 100, 1), 200))] });
      return json(res, 200, { ok: true, requests: result.rows || [], total: result.total || 0 });
    }

    if (action === 'admin.gems.review') {
      const requestId = cleanText(body.requestId, 36);
      const decision = cleanText(body.decision, 20);
      if (!requestId || !['approve', 'reject'].includes(decision)) return json(res, 400, { ok: false, error: 'A request ID and approve/reject decision are required.' });
      const request = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'gemRequests', rowId: requestId });
      if (request.status !== 'pending') return json(res, 409, { ok: false, error: 'This request has already been reviewed.' });
      await users.get(request.uid);
      if (decision === 'approve') {
        const approvalLedgerId = `ga${createHash('sha256').update(request.$id).digest('hex').slice(0, 32)}`;
        let alreadyApplied = false;
        try {
          await tables.getRow({ databaseId: DATABASE_ID, tableId: 'gemTransactions', rowId: approvalLedgerId });
          alreadyApplied = true;
        } catch (lookupError) {
          if (Number(lookupError?.code) !== 404) throw lookupError;
        }
        if (!alreadyApplied) {
          await changeGemBalance(tables, { uid: request.uid, actorUid: currentUser.$id, amount: Number(request.amount), kind: 'request_approved', note: `Approved gem request ${request.$id}`, ledgerId: approvalLedgerId });
        }
      }
      const updated = await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'gemRequests', rowId: request.$id, data: { status: decision === 'approve' ? 'approved' : 'rejected', reviewedBy: currentUser.$id, reviewedAt: new Date().toISOString() } });
      await appendAdminAudit(tables, currentUser.$id, request.uid, `gems.request.${decision}:${request.$id}`);
      return json(res, 200, { ok: true, request: updated });
    }

    if (action === 'admin.gems.grant') {
      const targetUid = cleanText(body.userId, 36);
      const amount = Number(body.amount);
      const note = cleanText(body.note, 500);
      if (!targetUid || !Number.isSafeInteger(amount) || amount < 1 || amount > 1000000) return json(res, 400, { ok: false, error: 'Provide a valid member ID and grant amount (1–1000000).' });
      if (isProtectedOwner(targetUid)) return json(res, 403, { ok: false, error: 'Protected owner accounts cannot receive editable gem balances.' });
      const target = await users.get(targetUid);
      if (isAdminUser(target)) return json(res, 409, { ok: false, error: 'Administrators have unlimited gems; no balance change is needed.' });
      const result = await changeGemBalance(tables, { uid: targetUid, actorUid: currentUser.$id, amount, kind: 'admin_grant', note: note || 'Administrator gem grant' });
      await appendAdminAudit(tables, currentUser.$id, targetUid, `gems.grant:${amount}`);
      return json(res, 200, { ok: true, userId: targetUid, balance: Number(result.wallet.balance || 0), granted: amount });
    }

    const FEATURE_CATALOG = [
      { id: 'message-edit-delete', title: 'Message editing & deletion', description: 'Improve editing, undo and delete controls.' },
      { id: 'message-reactions', title: 'Message reactions', description: 'More emoji reactions and reaction details.' },
      { id: 'group-polls', title: 'Group polls', description: 'Create polls and vote inside group chats.' },
      { id: 'voice-messages', title: 'Voice messages', description: 'Record and send short voice notes.' },
      { id: 'advanced-search', title: 'Advanced search', description: 'Find messages, people and shared files.' },
      { id: 'typing-indicators', title: 'Typing indicators', description: 'See when other members are typing.' },
      { id: 'online-presence', title: 'Online status', description: 'See who is online and when they were last active.' },
      { id: 'beta-feedback', title: 'Beta feedback', description: 'Send feedback and report bugs.' },
      { id: 'feature-voting', title: 'Feature voting', description: 'Vote for the features you want next.' },
      { id: 'whats-new', title: 'What’s New', description: 'See new beta releases and improvements.' }
    ];

    if (action === 'feature.list') {
      const betaAccess = await findApplication(currentUser.$id);
      if (betaAccess?.status !== 'approved') return json(res, 403, { ok: false, error: 'Approved beta access is required to vote on features.' });
      const result = await tables.listRows({
        databaseId: DATABASE_ID, tableId: 'bugReports',
        queries: [Query.equal('severity', ['idea']), Query.equal('status', ['vote']), Query.limit(500)]
      });
      const rows = result.rows || [];
      const features = FEATURE_CATALOG.map(feature => ({
        ...feature,
        votes: rows.filter(row => row.title === feature.id).length,
        votedByMe: rows.some(row => row.title === feature.id && row.uid === currentUser.$id)
      })).sort((a, b) => b.votes - a.votes || a.title.localeCompare(b.title));
      return json(res, 200, { ok: true, features });
    }

    if (action === 'feature.vote') {
      const betaAccess = await findApplication(currentUser.$id);
      if (betaAccess?.status !== 'approved') return json(res, 403, { ok: false, error: 'Approved beta access is required to vote on features.' });
      const featureId = cleanText(body.featureId, 40);
      const feature = FEATURE_CATALOG.find(item => item.id === featureId);
      if (!feature) return json(res, 400, { ok: false, error: 'Choose a valid beta feature.' });
      const found = await tables.listRows({
        databaseId: DATABASE_ID, tableId: 'bugReports',
        queries: [Query.equal('uid', [currentUser.$id]), Query.equal('title', [feature.id]), Query.equal('severity', ['idea']), Query.limit(1)]
      });
      const existing = found.rows?.[0] || null;
      let voted;
      if (existing?.status === 'vote') {
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'bugReports', rowId: existing.$id, data: { status: 'withdrawn' } });
        voted = false;
      } else if (existing) {
        await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'bugReports', rowId: existing.$id, data: { status: 'vote', description: feature.description } });
        voted = true;
      } else {
        await tables.createRow({
          databaseId: DATABASE_ID, tableId: 'bugReports', rowId: ID.unique(),
          data: { uid: currentUser.$id, displayName: cleanText(currentUser.name || 'Member', 40) || 'Member', title: feature.id, description: feature.description, severity: 'idea', status: 'vote', createdAt: new Date().toISOString(), adminNote: '' }
        });
        voted = true;
      }
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'bugReports', queries: [Query.equal('title', [feature.id]), Query.equal('severity', ['idea']), Query.equal('status', ['vote']), Query.limit(500)] });
      return json(res, 200, { ok: true, featureId, voted, votes: (result.rows || []).length });
    }

    if (action === 'poll.vote') {
      const betaAccess = await findApplication(currentUser.$id);
      if (betaAccess?.status !== 'approved') return json(res, 403, { ok: false, error: 'Approved beta access is required to vote in beta polls.' });
      const messageId = cleanText(body.messageId, 36);
      const optionIndex = Number(body.optionIndex);
      if (!messageId || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex > 5) return json(res, 400, { ok: false, error: 'A valid poll option is required.' });
      const message = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'messages', rowId: messageId });
      const conversationId = cleanText(message.convId, 36);
      if (conversationId && conversationId !== 'global') {
        const conversation = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: conversationId });
        if (!Array.isArray(conversation.members) || !conversation.members.includes(currentUser.$id)) return json(res, 403, { ok: false, error: 'You are not a member of this conversation.' });
      }
      const prefix = 'CBK_POLL_V1:';
      if (typeof message.text !== 'string' || !message.text.startsWith(prefix)) return json(res, 400, { ok: false, error: 'This message is not a valid beta poll.' });
      let poll;
      try { poll = JSON.parse(message.text.slice(prefix.length)); } catch (_) { return json(res, 400, { ok: false, error: 'This poll is malformed.' }); }
      if (!Array.isArray(poll.options) || optionIndex >= poll.options.length) return json(res, 400, { ok: false, error: 'That poll option does not exist.' });
      const votes = poll.votes && typeof poll.votes === 'object' && !Array.isArray(poll.votes) ? poll.votes : {};
      if (Number(votes[currentUser.$id]) === optionIndex) delete votes[currentUser.$id]; else votes[currentUser.$id] = optionIndex;
      poll.votes = votes;
      const updated = await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'messages', rowId: messageId, data: { text: prefix + JSON.stringify(poll) } });
      return json(res, 200, { ok: true, messageId, votes: Object.keys(votes).length, text: updated.text });
    }

    if (action === 'bug.submit') {
      const title = cleanText(body.title, 160);
      const description = cleanText(body.description, 5000);
      const severity = cleanText(body.severity, 20);
      if (title.length < 4) return json(res, 400, { ok: false, error: 'Please enter a bug title of at least 4 characters.' });
      if (description.length < 10) return json(res, 400, { ok: false, error: 'Please describe the bug in at least 10 characters.' });
      if (!['low', 'normal', 'high', 'critical'].includes(severity)) return json(res, 400, { ok: false, error: 'Choose a valid severity.' });
      const report = await tables.createRow({
        databaseId: DATABASE_ID, tableId: 'bugReports', rowId: ID.unique(),
        data: { uid: currentUser.$id, displayName: cleanText(currentUser.name || 'Member', 40) || 'Member', title, description, severity, status: 'open', createdAt: new Date().toISOString(), adminNote: '' }
      });
      try { await sendUserNotice(currentUser, 'We received your ChatByKarnav bug report', 'Bug report received', 'Thank you for reporting a problem. The ChatByKarnav team has received your report.', `Reference: ${report.$id}\nTitle: ${title}\nSeverity: ${severity}.`); } catch (mailError) { log(`Bug report confirmation email failed for ${report.$id}.`); }
      log(`Bug report ${report.$id} submitted by ${currentUser.$id}.`);
      await sendAdminAlert('New ChatByKarnav bug report', 'New bug report', `A member submitted a ${severity} severity bug report.`, `Reference: ${report.$id}\nAccount ID: ${currentUser.$id}\nTitle: ${title}`);
      return json(res, 200, { ok: true, message: 'Bug report sent. Thank you for helping improve ChatByKarnav.', reportId: report.$id });
    }
    if (action === 'safety.report') {
      const reportType = cleanText(body.reportType, 20);
      const category = cleanText(body.category, 30);
      const description = cleanText(body.description, 2000);
      const allowedTypes = ['user', 'message', 'conversation'];
      const allowedCategories = ['bullying', 'harassment', 'threats', 'grooming', 'sexual_safety', 'scam', 'spam', 'impersonation', 'privacy', 'other'];
      if (!allowedTypes.includes(reportType) || !allowedCategories.includes(category)) return json(res, 400, { ok: false, error: 'Choose a valid report type and category.' });
      const recent = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'safetyReports', queries: [Query.equal('reporterUid', [currentUser.$id]), Query.greaterThanEqual('createdAt', [new Date(Date.now() - 60 * 60 * 1000).toISOString()]), Query.limit(6)] });
      if ((recent.rows || []).length >= 5) return json(res, 429, { ok: false, error: 'You have submitted several reports recently. Please wait before submitting another.' });
      let reportedUid = cleanText(body.reportedUid, 36);
      let conversationId = cleanText(body.conversationId, 50);
      let messageId = cleanText(body.messageId, 36);
      if (reportType === 'message') {
        if (!messageId) return json(res, 400, { ok: false, error: 'Select a message to report.' });
        const message = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'messages', rowId: messageId });
        conversationId = cleanText(message.convId, 50);
        if (!conversationId || message.sender === currentUser.$id) return json(res, 403, { ok: false, error: 'You cannot report your own message.' });
        if (conversationId !== 'global') {
          const conversation = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: conversationId });
          if (!Array.isArray(conversation.members) || !conversation.members.includes(currentUser.$id)) return json(res, 403, { ok: false, error: 'You are not a member of this conversation.' });
        }
        reportedUid = cleanText(message.sender, 36);
      } else if (reportType === 'conversation') {
        if (!conversationId) return json(res, 400, { ok: false, error: 'Select a conversation to report.' });
        const conversation = conversationId === 'global' ? null : await tables.getRow({ databaseId: DATABASE_ID, tableId: 'conversations', rowId: conversationId });
        if (conversation && (!Array.isArray(conversation.members) || !conversation.members.includes(currentUser.$id))) return json(res, 403, { ok: false, error: 'You are not a member of this conversation.' });
      } else {
        if (!reportedUid || reportedUid === currentUser.$id) return json(res, 400, { ok: false, error: 'Choose another account to report.' });
        await users.get(reportedUid);
      }
      const report = await tables.createRow({ databaseId: DATABASE_ID, tableId: 'safetyReports', rowId: ID.unique(), data: { reporterUid: currentUser.$id, reportedUid, conversationId, messageId, reportType, category, description, status: 'new', createdAt: new Date().toISOString(), adminNote: '' } });
      await sendAdminAlert('URGENT: New ChatByKarnav safety report', 'New safety report submitted', `A member submitted a ${category.replace('_', ' ')} report.`, `Report ID: ${report.$id}\nType: ${reportType}\nReporter account: ${currentUser.$id}\nReported account: ${reportedUid || 'Not specified'}\nConversation: ${conversationId || 'Not specified'}\nMessage ID: ${messageId || 'Not specified'}`);
      log(`Safety report ${report.$id} submitted by ${currentUser.$id} (${category}).`);
      return json(res, 200, { ok: true, reportId: report.$id, message: 'Your safety report was sent to the ChatByKarnav team.' });
    }

    if (action === 'admin.safety.list') {
      const status = cleanText(body.status, 20);
      const queries = [Query.orderDesc('createdAt'), Query.limit(Math.min(Math.max(Number(body.limit) || 100, 1), 200))];
      if (['new', 'reviewing', 'actioned', 'dismissed'].includes(status)) queries.unshift(Query.equal('status', [status]));
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'safetyReports', queries });
      return json(res, 200, { ok: true, rows: result.rows || [], total: result.total || 0 });
    }

    if (action === 'admin.safety.update') {
      const rowId = cleanText(body.rowId, 36);
      const status = cleanText(body.status, 20);
      const adminNote = cleanText(body.adminNote, 4000);
      if (!rowId || !['new', 'reviewing', 'actioned', 'dismissed'].includes(status)) return json(res, 400, { ok: false, error: 'A valid safety report and status are required.' });
      const updated = await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'safetyReports', rowId, data: { status, adminNote, reviewedAt: new Date().toISOString(), reviewedBy: 'administrator' } });
      log(`Administrator updated safety report ${rowId} to ${status}.`);
      return json(res, 200, { ok: true, report: updated });
    }

    if (action === 'admin.bugs.list') {
      const status = cleanText(body.status, 20);
      const queries = [Query.orderDesc('createdAt'), Query.limit(Math.min(Math.max(Number(body.limit) || 100, 1), 200))];
      if (['open', 'in_progress', 'resolved', 'closed'].includes(status)) queries.unshift(Query.equal('status', [status]));
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'bugReports', queries });
      return json(res, 200, { ok: true, rows: result.rows || [], total: result.total || 0 });
    }

    if (action === 'admin.bugs.update') {
      const rowId = cleanText(body.rowId, 36);
      const status = cleanText(body.status, 20);
      const adminNote = cleanText(body.adminNote, 4000);
      if (!rowId || !['open', 'in_progress', 'resolved', 'closed'].includes(status)) return json(res, 400, { ok: false, error: 'A valid bug report and status are required.' });
      const updated = await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'bugReports', rowId, data: { status, adminNote } });
      const reporter = await users.get((await tables.getRow({ databaseId: DATABASE_ID, tableId: 'bugReports', rowId })).uid).catch(() => null);
      if (reporter) { try { await sendUserNotice(reporter, `Your ChatByKarnav bug report is ${status.replace('_',' ')}`, 'Bug report updated', `The status of your bug report has changed to ${status.replace('_',' ')}.`, adminNote); } catch (mailError) { log(`Bug report update email failed for ${rowId}.`); } }
      log(`Admin updated bug report ${rowId} to ${status}.`);
      return json(res, 200, { ok: true, report: updated });
    }

    if (action === 'admin.support.list') {
      const status = cleanText(body.status, 20);
      const queries = [Query.orderDesc('createdAt'), Query.limit(Math.min(Math.max(Number(body.limit) || 100, 1), 200))];
      if (['open', 'in_progress', 'resolved', 'closed'].includes(status)) queries.unshift(Query.equal('status', [status]));
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'supportRequests', queries });
      return json(res, 200, { ok: true, rows: result.rows || [], total: result.total || 0 });
    }

    if (action === 'admin.support.update') {
      const rowId = cleanText(body.rowId, 36);
      const status = cleanText(body.status, 20);
      const adminNote = cleanText(body.adminNote, 4000);
      if (!rowId || !['open', 'in_progress', 'resolved', 'closed'].includes(status)) return json(res, 400, { ok: false, error: 'A valid support request and status are required.' });
      const updated = await tables.updateRow({ databaseId: DATABASE_ID, tableId: 'supportRequests', rowId, data: { status, adminNote } });
      const requestRow = await tables.getRow({ databaseId: DATABASE_ID, tableId: 'supportRequests', rowId });
      if (requestRow.uid && requestRow.uid !== 'guest') { const requester = await users.get(requestRow.uid).catch(() => null); if (requester) { try { await sendUserNotice(requester, `Your ChatByKarnav support request is ${status.replace('_',' ')}`, 'Support request updated', `The status of your support request has changed to ${status.replace('_',' ')}.`, adminNote); } catch (mailError) { log(`Support update email failed for ${rowId}.`); } } }
      else { const match = String(requestRow.description || '').match(/Reply email:\s*([^\s]+)/i); if (match && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(match[1])) { try { await sendActivityEmail(match[1], `Your ChatByKarnav support request is ${status.replace('_',' ')}`, 'Support request updated', `Your support request status changed to ${status.replace('_',' ')}.`, adminNote); } catch (mailError) { log(`Guest support update email failed for ${rowId}.`); } } }
      log(`Admin updated support request ${rowId} to ${status}.`);
      return json(res, 200, { ok: true, request: updated });
    }

    if (action === 'admin.users.list') {
      const search = cleanText(body.search, 256);
      const limit = Math.min(Math.max(Number(body.limit) || 50, 1), 100);
      const offset = Math.max(Number(body.offset) || 0, 0);
      const result = await users.list({
        queries: [Query.orderDesc('$createdAt'), Query.limit(limit), Query.offset(offset)],
        ...(search ? { search } : {})
      });
      const safeUsers = (result.users || []).map(u => ({
        $id: u.$id, name: u.name || '', email: u.email || '', phone: u.phone || '',
        status: !!u.status, emailVerification: !!u.emailVerification,
        registration: u.registration || '', accessedAt: u.accessedAt || '',
        labels: Array.isArray(u.labels) ? u.labels : [], mfa: !!u.mfa
      }));
      return json(res, 200, { ok: true, users: safeUsers, total: result.total || 0 });
    }

    if (action === 'admin.user.update') {
      const userId = cleanText(body.userId, 36);
      if (!userId) return json(res, 400, { ok: false, error: 'A valid user ID is required.' });
      if (isProtectedOwner(userId)) return json(res, 403, { ok: false, error: 'Protected owner accounts cannot be changed.' });
      let updated = await users.get(userId);
      const requestedName = typeof body.name === 'string' ? cleanText(body.name, 128) : null;
      const requestedEmail = typeof body.email === 'string' ? cleanText(body.email, 320) : null;
      // Do not call updateEmail when the admin is only changing another field.
      // Appwrite can reject a no-op email update as a duplicate-ID conflict.
      if (requestedName !== null && requestedName !== (updated.name || '')) {
        updated = await users.updateName({ userId, name: requestedName });
      }
      if (requestedEmail !== null && requestedEmail && requestedEmail.toLowerCase() !== (updated.email || '').toLowerCase()) {
        const duplicate = await users.list({ search: requestedEmail, queries: [Query.limit(100)] });
        const conflict = (duplicate.users || []).some(item => item.$id !== userId && (item.email || '').toLowerCase() === requestedEmail.toLowerCase());
        if (conflict) return json(res, 409, { ok: false, error: 'That email address is already used by another account. The other account was not changed.' });
        updated = await users.updateEmail({ userId, email: requestedEmail });
      }
      if (typeof body.status === 'boolean' && body.status !== !!updated.status) {
        updated = await users.updateStatus({ userId, status: body.status });
        log(`Administrator ${body.status ? 'restored' : 'suspended'} account ${userId}.`);
        if (!body.status) await sendAdminAlert('ChatByKarnav account suspended', 'Account suspended by administrator', 'An administrator disabled a member account after review.', `Account ID: ${userId}`);
      }
      if (typeof body.emailVerification === 'boolean' && body.emailVerification !== !!updated.emailVerification) {
        updated = await users.updateEmailVerification({ userId, emailVerification: body.emailVerification });
      }
      return json(res, 200, { ok: true, user: { $id: updated.$id, name: updated.name || '', email: updated.email || '', status: !!updated.status, emailVerification: !!updated.emailVerification } });
    }

    if (action === 'admin.user.recovery') {
      const userId = cleanText(body.userId, 36);
      if (!userId) return json(res, 400, { ok: false, error: 'A valid user ID is required.' });
      if (isProtectedOwner(userId)) return json(res, 403, { ok: false, error: 'Protected owner accounts cannot be changed.' });
      const target = await users.get(userId);
      if (!target.email) return json(res, 400, { ok: false, error: 'This account does not have an email address.' });
      const recovery = await fetch(`${endpoint}/account/recovery`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Appwrite-Project': projectId },
        body: JSON.stringify({ email: target.email, url: 'https://chatbykarnav.github.io/reset-password/' })
      });
      const result = await recovery.json().catch(() => ({}));
      if (!recovery.ok) return json(res, recovery.status, { ok: false, error: result.message || 'Could not send the password reset code.' });
      log(`Admin sent a password recovery code to user ${userId}.`);
      return json(res, 200, { ok: true, message: 'Password reset code sent to the account email.', userId: result.userId || userId });
    }

    if (action === 'admin.user.delete') {
      const userId = cleanText(body.userId, 36);
      const confirmation = cleanText(body.confirmUserId, 36);
      if (!userId || confirmation !== userId) return json(res, 400, { ok: false, error: 'Type the exact account ID to confirm deletion.' });
      if (isProtectedOwner(userId)) return json(res, 403, { ok: false, error: 'Protected owner accounts cannot be deleted.' });
      const target = await users.get(userId);
      const memberships = await teams.listMemberships({ teamId: BETA_TEAM_ID, queries: [Query.limit(100)] }).catch(() => ({ memberships: [] }));
      for (const membership of (memberships.memberships || []).filter(m => m.userId === userId)) {
        await teams.deleteMembership({ teamId: BETA_TEAM_ID, membershipId: membership.$id }).catch(() => {});
      }
      const application = await findApplication(userId).catch(() => null);
      if (application) await tables.deleteRow({ databaseId: DATABASE_ID, tableId: APPLICATIONS_TABLE_ID, rowId: application.$id }).catch(() => {});
      await tables.deleteRow({ databaseId: DATABASE_ID, tableId: 'publicProfiles', rowId: userId }).catch(() => {});
      const statuses = await tables.listRows({ databaseId: DATABASE_ID, tableId: 'statuses', queries: [Query.equal('uid', [userId]), Query.limit(100)] }).catch(() => ({ rows: [] }));
      for (const row of (statuses.rows || [])) await tables.deleteRow({ databaseId: DATABASE_ID, tableId: 'statuses', rowId: row.$id }).catch(() => {});
      await users.delete(userId);
      log(`Admin deleted account ${userId} (${target.email || 'no email'}).`);
      return json(res, 200, { ok: true, message: 'Account deleted. Shared chat history and uploaded files were retained.' });
    }

    if (action === 'admin.list') {
      const status = cleanText(body.status, 20);
      const queries = [Query.orderDesc('appliedAt'), Query.limit(Math.min(Math.max(Number(body.limit) || 100, 1), 200))];
      if (['pending', 'approved', 'rejected', 'suspended'].includes(status)) queries.unshift(Query.equal('status', [status]));
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: APPLICATIONS_TABLE_ID, queries });
      return json(res, 200, { ok: true, rows: result.rows || [], total: result.total || 0 });
    }

    if (action === 'admin.review') {
      const rowId = cleanText(body.rowId, 36);
      const status = cleanText(body.status, 20);
      const adminNote = cleanText(body.adminNote, 4000);
      if (!rowId || !['approved', 'rejected', 'suspended'].includes(status)) return json(res, 400, { ok: false, error: 'A valid application and review status are required.' });
      const row = await tables.getRow({ databaseId: DATABASE_ID, tableId: APPLICATIONS_TABLE_ID, rowId });
      await users.get(row.uid);
      const updated = await tables.updateRow({
        databaseId: DATABASE_ID,
        tableId: APPLICATIONS_TABLE_ID,
        rowId,
        data: { status, reviewedAt: new Date().toISOString(), reviewedBy: currentUser.$id, adminNote }
      });
      const memberships = await teams.listMemberships({ teamId: BETA_TEAM_ID, queries: [Query.limit(100)] });
      const membership = (memberships.memberships || []).find(m => m.userId === row.uid);
      if (status === 'approved' && !membership) {
        await teams.createMembership({ teamId: BETA_TEAM_ID, roles: ['member'], userId: row.uid, name: row.displayName || 'Beta member' });
      } else if (status !== 'approved' && membership) {
        await teams.deleteMembership({ teamId: BETA_TEAM_ID, membershipId: membership.$id });
      }
      log(`Administrator authenticated a review of beta application ${rowId} to ${status}.`);
      await notify(row.uid, `Beta application ${status}`, status === 'approved' ? 'Your ChatByKarnav beta access has been approved.' : status === 'suspended' ? 'Your ChatByKarnav beta access has been suspended.' : 'Your ChatByKarnav beta application was not approved. You may reapply later.');
      try {
        const mailResult = await sendBetaApplicationNotice(users, tables, row.uid,
          `Your ChatByKarnav beta application was ${status}`,
          `Beta application ${status}`,
          status === 'approved' ? 'Your beta access has been approved. Welcome to the ChatByKarnav beta.' : status === 'suspended' ? 'Your beta access has been suspended.' : 'Your beta application was not approved. You may reapply later.',
          adminNote);
        if (mailResult.skipped) log(`Beta review email skipped for application ${rowId}: recipient unavailable.`);
      } catch (mailError) { log(`Beta review email failed for application ${rowId}.`); }
      return json(res, 200, { ok: true, application: updated, betaTeamUpdated: true });
    }

    if (action === 'admin.email.announcement') {
      const title = cleanText(body.title, 120);
      const message = cleanText(body.message, 2000);
      if (title.length < 3 || message.length < 10) return json(res, 400, { ok: false, error: 'Provide an announcement title and message.' });
      const listed = await users.list({ queries: [Query.limit(100)] });
      let sent = 0, skipped = 0, failed = 0;
      for (const user of (listed.users || [])) {
        if (user.prefs?.emailAnnouncements !== true || !user.email) { skipped++; continue; }
        try { await sendActivityEmail(user.email, `ChatByKarnav update: ${title}`, title, message, 'You are receiving this because you opted in to ChatByKarnav announcements.'); sent++; }
        catch (_) { failed++; }
      }
      log(`Optional announcement email processed: ${sent} sent, ${skipped} skipped, ${failed} failed (first 100 accounts only).`);
      return json(res, 200, { ok: true, sent, skipped, failed, scanned: (listed.users || []).length, note: 'This run processes at most 100 accounts.' });
    }

    if (action === 'admin.stats') {
      const result = await tables.listRows({ databaseId: DATABASE_ID, tableId: APPLICATIONS_TABLE_ID, queries: [Query.limit(200)] });
      const rows = result.rows || [];
      return json(res, 200, { ok: true, total: result.total || rows.length, pending: rows.filter(r => r.status === 'pending').length, approved: rows.filter(r => r.status === 'approved').length, rejected: rows.filter(r => r.status === 'rejected').length, suspended: rows.filter(r => r.status === 'suspended').length });
    }

    return json(res, 400, { ok: false, error: 'Unknown action.' });
  } catch (err) {
    error(`Beta API error: ${err?.message || String(err)}`);
    const code = Number(err?.code) || 500;
    return json(res, code >= 400 && code < 600 ? code : 500, { ok: false, error: code === 404 ? 'Application not found.' : 'The beta request could not be completed.' });
  }
};

// Exposed only so the equip/cosmetics logic can be unit tested.
export const __gemsCosmeticsForTests = { gemEquipRowId, gemEquipNote, parseEquippedNote, readEquippedCosmetics, GEM_EQUIP_CATEGORIES };
