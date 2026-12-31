'use strict';
// URL-enabled cloud function called by the Monarca server (UniPushSender) to send a store notification
// through uni-push 2.0. Request: POST JSON { clientIds: [...<=500], title, content, payload: { link } }
// with header X-Monarca-Push-Secret equal to "secret" in config.json (same value as MONARCA_PUSH_SECRET on the server).
const crypto = require('crypto');
const { secret } = require('./config.json');
const uniPush = uniCloud.getPushManager({ appId: '__UNI__F62FACB' });

function sameSecret(given) {
  const a = Buffer.from(String(given || ''));
  const b = Buffer.from(String(secret || ''));
  return b.length >= 16 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

exports.main = async (event) => {
  const headers = event.headers || {};
  if (!sameSecret(headers['x-monarca-push-secret'] || headers['X-Monarca-Push-Secret'])) {
    return { errCode: 401, errMsg: 'UNAUTHORIZED' };
  }
  let body = event.body || '{}';
  if (event.isBase64Encoded) body = Buffer.from(body, 'base64').toString('utf8');
  let req;
  try { req = JSON.parse(body); } catch (e) { return { errCode: 400, errMsg: 'BAD_JSON' }; }
  const ids = Array.isArray(req.clientIds) ? req.clientIds.filter(id => typeof id === 'string').slice(0, 500) : [];
  const title = String(req.title || '').slice(0, 80);
  const content = String(req.content || '').slice(0, 300);
  if (!ids.length || !title || !content) return { errCode: 400, errMsg: 'BAD_REQUEST' };
  const result = await uniPush.sendMessage({
    push_clientid: ids,
    title,
    content,
    payload: req.payload || {},
    force_notification: true,
    request_id: crypto.randomBytes(16).toString('hex'),
    settings: { ttl: 3 * 24 * 3600 * 1000 }
  });
  if (result && result.errCode) return { errCode: 502, errMsg: String(result.errMsg || 'PUSH_FAILED') };
  return { errCode: 0, accepted: ids.length };
};
