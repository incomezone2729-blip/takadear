import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_ONLY_TELEGRAM_EVENTS,
  escapeTelegramHtml,
  formatTelegramNotification,
  sendTelegramNotification,
  validateTelegramNotificationBody,
} from './telegram';

test('escapeTelegramHtml neutralizes HTML injection characters', () => {
  assert.equal(escapeTelegramHtml('<script>alert("x") & y</script>'), '&lt;script&gt;alert("x") &amp; y&lt;/script&gt;');
});

test('validateTelegramNotificationBody validates allowed types and rejects malformed input', () => {
  assert.equal(validateTelegramNotificationBody(null).ok, false);
  assert.equal(validateTelegramNotificationBody({ type: 'unknown_event' }).ok, false);
  assert.equal(validateTelegramNotificationBody({ type: 'spin', amount: -5 }).ok, false);

  const valid = validateTelegramNotificationBody({
    type: 'withdrawal_request',
    userName: 'করিম',
    method: 'bKash',
    maskedNumber: '017****5678',
    amount: 150,
    balance: 25.5,
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.event.type, 'withdrawal_request');
    assert.equal(valid.event.amount, 150);
    assert.equal(valid.event.balance, 25.5);
  }

  assert.equal(ADMIN_ONLY_TELEGRAM_EVENTS.has('admin_adjust'), true);
  assert.equal(ADMIN_ONLY_TELEGRAM_EVENTS.has('spin'), false);
});

test('formatTelegramNotification builds clear Bengali HTML messages for all key events', () => {
  const fixedDate = new Date('2026-11-13T10:00:00Z');

  const signup = formatTelegramNotification(
    {
      type: 'account_created',
      uid: 'u_123',
      userName: 'রহিম <admin>',
      refCode: 'TKRAH1234',
      referredBy: 'TKKAR9999',
      emailMasked: 'ra***m@gmail.com',
    },
    fixedDate
  );
  assert.match(signup, /নতুন অ্যাকাউন্ট তৈরি হয়েছে/);
  assert.match(signup, /রহিম &lt;admin&gt;/);
  assert.match(signup, /TKKAR9999/);

  const spin = formatTelegramNotification(
    { type: 'spin', uid: 'u_123', userName: 'রহিম', amount: 1.5, balance: 21.5 },
    fixedDate
  );
  assert.match(spin, /লাকি স্পিন আয়/);
  assert.match(spin, /\+৳1\.50/);
  assert.match(spin, /৳21\.50/);

  const support = formatTelegramNotification(
    {
      type: 'support_message',
      uid: 'u_123',
      userName: 'করিম',
      refCode: 'TKKAR1234',
      emailMasked: 'ka***m@gmail.com',
      userSuspended: true,
      text: 'দয়া করে <help> করুন ' + 'অ'.repeat(260),
    },
    fixedDate
  );
  assert.match(support, /নতুন লাইভ সাপোর্ট মেসেজ/);
  assert.match(support, /সাসপেন্ডেড অ্যাকাউন্ট/);
  assert.match(support, /মেসেজ প্রিভিউ:/);
  assert.match(support, /ka\*\*\*m@gmail\.com/);
  assert.match(support, /দয়া করে &lt;help&gt; করুন/);
  assert.match(support, /…<\/blockquote>/);

  const adWatch = formatTelegramNotification(
    { type: 'ad_watch', uid: 'u_1', userName: 'রহিম', count: 5, amount: 0.1, balance: 12.5 },
    fixedDate
  );
  assert.match(adWatch, /অ্যাড দেখে আয়/);
  assert.match(adWatch, /5টি/);
  assert.match(adWatch, /\+৳0\.10/);
  assert.match(adWatch, /৳12\.50/);

  const adValidation = validateTelegramNotificationBody({
    type: 'ad_watch',
    userName: 'রহিম',
    count: 5,
    amount: 0.1,
    balance: 12.5,
  });
  assert.equal(adValidation.ok, true);
});

test('sendTelegramNotification skips when unconfigured and posts JSON payload when configured', async () => {
  const skipped = await sendTelegramNotification(
    { type: 'checkin', uid: 'u_1', amount: 0.05 },
    { botToken: '', chatId: '' }
  );
  assert.equal(skipped.ok, true);
  assert.equal(skipped.skipped, true);

  let calledUrl = '';
  let calledBody: Record<string, unknown> = {};
  const mockFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calledUrl = String(url);
    calledBody = JSON.parse(String(init?.body || '{}')) as Record<string, unknown>;
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  const sent = await sendTelegramNotification(
    { type: 'task', uid: 'u_1', userName: 'সালমা', taskTitle: 'বিজ্ঞাপন দেখুন', amount: 0.5, balance: 10 },
    { botToken: '123:TESTTOKEN', chatId: '8968701306', fetchImpl: mockFetch }
  );
  assert.equal(sent.ok, true);
  assert.match(calledUrl, /https:\/\/api\.telegram\.org\/bot123%3ATESTTOKEN\/sendMessage/);
  assert.equal(calledBody.chat_id, '8968701306');
  assert.equal(calledBody.parse_mode, 'HTML');
  assert.match(String(calledBody.text), /টাস্ক সম্পন্ন আয়/);
});

import crypto from 'node:crypto';
import {
  parseTelegramUnsafeMiniAppInput,
  verifyTelegramWebAppInitData,
} from './telegram';

function buildSignedTelegramInitData(params: Record<string, string>, botToken: string): string {
  const entries = Object.entries(params).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const checkString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(checkString).digest('hex');
  const sp = new URLSearchParams(params);
  sp.set('hash', hash);
  return sp.toString();
}

test('verifyTelegramWebAppInitData validates authentic signatures and rejects tampered or expired payloads', () => {
  const botToken = '99887766:AAFakeTelegramBotTokenForTest';
  const nowSec = 1700000100;
  const userJson = JSON.stringify({
    id: 556677889,
    first_name: 'Rafi',
    last_name: 'Ahmed',
    username: 'rafi_tg',
  });

  const validInitData = buildSignedTelegramInitData(
    {
      auth_date: String(nowSec - 60),
      start_param: 'TKD4567',
      user: userJson,
    },
    botToken
  );

  const okRes = verifyTelegramWebAppInitData(validInitData, botToken, nowSec);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.data.telegramId, '556677889');
    assert.equal(okRes.data.firstName, 'Rafi');
    assert.equal(okRes.data.lastName, 'Ahmed');
    assert.equal(okRes.data.username, 'rafi_tg');
    assert.equal(okRes.data.startParam, 'TKD4567');
  }

  // Tampered start_param fails HMAC check
  const tampered = validInitData.replace('TKD4567', 'TKD9999');
  assert.equal(verifyTelegramWebAppInitData(tampered, botToken, nowSec).ok, false);

  // Wrong bot token fails HMAC check
  assert.equal(verifyTelegramWebAppInitData(validInitData, 'wrong:token', nowSec).ok, false);

  // Expired auth_date (> 24h) fails check
  const expiredInitData = buildSignedTelegramInitData(
    {
      auth_date: String(nowSec - 90000),
      user: userJson,
    },
    botToken
  );
  assert.equal(verifyTelegramWebAppInitData(expiredInitData, botToken, nowSec).ok, false);

  // Fallback unsafe mini app parser extracts sanitized fields when initData token isn't configured
  const parsedUnsafe = parseTelegramUnsafeMiniAppInput({
    unsafeUser: { id: 556677889, first_name: 'Rafi', username: '@rafi_tg' },
    startParam: ' tkd4567 ',
  });
  assert.ok(parsedUnsafe);
  assert.equal(parsedUnsafe?.telegramId, '556677889');
  assert.equal(parsedUnsafe?.username, 'rafi_tg');
  assert.equal(parsedUnsafe?.startParam, 'TKD4567');
});

import {
  issueTelegramSessionToken,
  verifyTelegramSessionToken,
} from './crypto';

test('issueTelegramSessionToken and verifyTelegramSessionToken enforce HMAC integrity and expiry', () => {
  const now = 1_700_000_000_000;
  const issued = issueTelegramSessionToken('987654321', 'karim_tg', now);
  assert.equal(issued.actorUid, 'tg_987654321');
  assert.ok(issued.sessionToken.startsWith('tg1.'));

  const verified = verifyTelegramSessionToken(issued.sessionToken, now + 10_000);
  assert.deepEqual(verified, {
    actorUid: 'tg_987654321',
    telegramId: '987654321',
    username: 'karim_tg',
    issuedAt: now,
    expiresAt: issued.expiresAt,
  });

  // Tampered signature rejected
  const tampered = issued.sessionToken.slice(0, -4) + 'dead';
  assert.throws(
    () => verifyTelegramSessionToken(tampered, now + 10_000),
    /Invalid Telegram session token signature/
  );

  // Expired token rejected
  assert.throws(
    () => verifyTelegramSessionToken(issued.sessionToken, issued.expiresAt + 1000),
    /Telegram session token expired/
  );

  // Wrong prefix or malformed rejected
  assert.throws(
    () => verifyTelegramSessionToken('invalid.token.value', now),
    /Invalid Telegram session token format/
  );
  assert.throws(() => issueTelegramSessionToken('not-numeric', null, now), /Invalid Telegram user ID/);
});


