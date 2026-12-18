export type TelegramEventType =
  | 'account_created'
  | 'checkin'
  | 'ad_watch'
  | 'task'
  | 'spin'
  | 'referral_bonus'
  | 'referral_friend_bonus'
  | 'account_submission'
  | 'account_approved'
  | 'withdrawal_request'
  | 'withdrawal_status'
  | 'admin_adjust'
  | 'support_message';

export const TELEGRAM_EVENT_TYPES: readonly TelegramEventType[] = [
  'account_created',
  'checkin',
  'ad_watch',
  'task',
  'spin',
  'referral_bonus',
  'referral_friend_bonus',
  'account_submission',
  'account_approved',
  'withdrawal_request',
  'withdrawal_status',
  'admin_adjust',
  'support_message',
];

export const ADMIN_ONLY_TELEGRAM_EVENTS: ReadonlySet<TelegramEventType> = new Set([
  'account_approved',
  'withdrawal_status',
  'admin_adjust',
]);

export interface TelegramClientNotificationInput {
  type: TelegramEventType;
  userName?: string;
  refCode?: string;
  referredBy?: string;
  targetUid?: string;
  amount?: number;
  delta?: number;
  balance?: number;
  streakDay?: number;
  taskId?: string;
  taskTitle?: string;
  prizeIndex?: number;
  count?: number;
  platform?: 'gmail' | 'facebook' | 'instagram';
  maskedIdentifier?: string;
  method?: string;
  maskedNumber?: string;
  receiptId?: string;
  status?: string;
  note?: string;
  userSuspended?: boolean;
  text?: string;
}

export interface TelegramNotificationPayload extends TelegramClientNotificationInput {
  uid: string;
  emailMasked?: string | null;
}

export function escapeTelegramHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function cleanStr(val: unknown, maxLen = 120): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function cleanMoney(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  return Math.round(num * 100) / 100;
}

function formatTaka(val: number | undefined): string {
  const num = Number(val ?? 0);
  return `৳${(Number.isFinite(num) ? num : 0).toFixed(2)}`;
}

export function formatDhakaTimestamp(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function validateTelegramNotificationBody(
  body: unknown
): { ok: true; event: TelegramClientNotificationInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid notification body' };
  }
  const raw = body as Record<string, unknown>;
  const type = raw.type;
  if (typeof type !== 'string' || !TELEGRAM_EVENT_TYPES.includes(type as TelegramEventType)) {
    return { ok: false, error: 'Unsupported Telegram notification type' };
  }

  const amount = cleanMoney(raw.amount);
  const delta = cleanMoney(raw.delta);
  const balance = cleanMoney(raw.balance);
  if (amount !== undefined && (amount < 0 || amount > 1000000)) {
    return { ok: false, error: 'Invalid amount' };
  }

  const platform =
    raw.platform === 'gmail' || raw.platform === 'facebook' || raw.platform === 'instagram'
      ? raw.platform
      : undefined;

  return {
    ok: true,
    event: {
      type: type as TelegramEventType,
      userName: cleanStr(raw.userName, 80),
      refCode: cleanStr(raw.refCode, 24),
      referredBy: cleanStr(raw.referredBy, 24),
      targetUid: cleanStr(raw.targetUid, 128),
      amount,
      delta,
      balance,
      streakDay: Number.isInteger(Number(raw.streakDay)) ? Number(raw.streakDay) : undefined,
      taskId: cleanStr(raw.taskId, 32),
      taskTitle: cleanStr(raw.taskTitle, 80),
      prizeIndex: Number.isInteger(Number(raw.prizeIndex)) ? Number(raw.prizeIndex) : undefined,
      count: Number.isInteger(Number(raw.count)) ? Number(raw.count) : undefined,
      platform,
      maskedIdentifier: cleanStr(raw.maskedIdentifier, 120),
      method: cleanStr(raw.method, 32),
      maskedNumber: cleanStr(raw.maskedNumber, 32),
      receiptId: cleanStr(raw.receiptId, 64),
      status: cleanStr(raw.status, 40),
      note: cleanStr(raw.note, 240),
      userSuspended: typeof raw.userSuspended === 'boolean' ? raw.userSuspended : undefined,
      text: cleanStr(raw.text, 600),
    },
  };
}

export function formatTelegramNotification(
  event: TelegramNotificationPayload,
  now: Date = new Date()
): string {
  const userName = escapeTelegramHtml(event.userName || 'ব্যবহারকারী');
  const refPart = event.refCode ? ` (${escapeTelegramHtml(event.refCode)})` : '';
  const emailPart = event.emailMasked ? `\n📧 <b>ইমেইল:</b> <code>${escapeTelegramHtml(event.emailMasked)}</code>` : '';
  const uidPart = `\n🆔 <b>UID:</b> <code>${escapeTelegramHtml(event.targetUid || event.uid)}</code>`;
  const balancePart =
    event.balance !== undefined
      ? `\n💳 <b>বর্তমান ব্যালেন্স:</b> <b>${formatTaka(event.balance)}</b>`
      : '';
  const timePart = `\n🕒 <i>${escapeTelegramHtml(formatDhakaTimestamp(now))}</i>`;

  switch (event.type) {
    case 'account_created': {
      const refBy = event.referredBy
        ? `\n🤝 <b>রেফার কোড ব্যবহার:</b> <code>${escapeTelegramHtml(event.referredBy)}</code>`
        : '';
      return (
        `🆕 <b>নতুন অ্যাকাউন্ট তৈরি হয়েছে!</b>\n` +
        `👤 <b>নাম:</b> ${userName}${refPart}` +
        emailPart +
        uidPart +
        refBy +
        timePart
      );
    }
    case 'checkin': {
      return (
        `📅 <b>দৈনিক চেক-ইন আয়</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `🔥 <b>দিন:</b> দিন ${event.streakDay ?? 1}\n` +
        `💰 <b>আয়:</b> +${formatTaka(event.amount)}` +
        balancePart +
        timePart
      );
    }
    case 'ad_watch': {
      return (
        `📺 <b>অ্যাড দেখে আয়</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `🎬 <b>দৈনিক অ্যাড:</b> ${event.count ?? 1}টি\n` +
        `💰 <b>আয়:</b> +${formatTaka(event.amount)}` +
        balancePart +
        timePart
      );
    }
    case 'task': {
      return (
        `✅ <b>টাস্ক সম্পন্ন আয়</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `🧩 <b>টাস্ক:</b> ${escapeTelegramHtml(event.taskTitle || event.taskId || 'টাস্ক')}\n` +
        `💰 <b>আয়:</b> +${formatTaka(event.amount)}` +
        balancePart +
        timePart
      );
    }
    case 'spin': {
      return (
        `🎡 <b>লাকি স্পিন আয়!</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `💰 <b>পুরস্কার:</b> +${formatTaka(event.amount)}` +
        balancePart +
        timePart
      );
    }
    case 'referral_bonus': {
      return (
        `🤝 <b>রেফারেল বোনাস আয়</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `👥 <b>সংখ্যা:</b> ${event.count ?? 1}টি রেফারেল\n` +
        `💰 <b>মোট আয়:</b> +${formatTaka(event.amount)}` +
        balancePart +
        timePart
      );
    }
    case 'referral_friend_bonus': {
      return (
        `🎁 <b>রেফারেল স্বাগত বোনাস আয়</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `💰 <b>বোনাস:</b> +${formatTaka(event.amount)}` +
        balancePart +
        timePart
      );
    }
    case 'account_submission': {
      const platformLabel =
        event.platform === 'facebook'
          ? 'ফেসবুক সেল'
          : event.platform === 'instagram'
            ? 'ইনস্টাগ্রাম সেল'
            : 'জিমেইল সেল';
      const icon = event.platform === 'facebook' ? '📘' : event.platform === 'instagram' ? '📸' : '📧';
      return (
        `${icon} <b>নতুন অ্যাকাউন্ট টাস্ক জমা হয়েছে</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `🏷️ <b>ধরন:</b> ${platformLabel}\n` +
        `🔎 <b>অ্যাকাউন্ট:</b> <code>${escapeTelegramHtml(event.maskedIdentifier || '***')}</code>\n` +
        `💰 <b>সম্ভাব্য মূল্য:</b> ${formatTaka(event.amount)}\n` +
        `⏳ <b>স্ট্যাটাস:</b> পেন্ডিং (অ্যাডমিন রিভিউ বাকি)` +
        timePart
      );
    }
    case 'account_approved': {
      const platformLabel =
        event.platform === 'facebook'
          ? 'ফেসবুক সেল'
          : event.platform === 'instagram'
            ? 'ইনস্টাগ্রাম সেল'
            : 'জিমেইল সেল';
      const isApproved = event.status === 'এপ্রুভড';
      const noteLine = event.note ? `\n📝 <b>নোট:</b> ${escapeTelegramHtml(event.note)}` : '';
      return (
        `${isApproved ? '🎉' : '❌'} <b>অ্যাকাউন্ট সাবমিশন ${escapeTelegramHtml(event.status || 'আপডেট')}</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${uidPart}\n` +
        `🏷️ <b>ধরন:</b> ${platformLabel} (<code>${escapeTelegramHtml(event.maskedIdentifier || '***')}</code>)\n` +
        `💰 <b>মূল্য:</b> ${formatTaka(event.amount)}` +
        noteLine +
        timePart
      );
    }
    case 'withdrawal_request': {
      const rcpt = event.receiptId ? `\n🧾 <b>রসিদ:</b> <code>${escapeTelegramHtml(event.receiptId)}</code>` : '';
      return (
        `🏦 <b>নতুন উইথড্র রিকোয়েস্ট!</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `📲 <b>মাধ্যম:</b> ${escapeTelegramHtml(event.method || 'bKash')}\n` +
        `📞 <b>নম্বর:</b> <code>${escapeTelegramHtml(event.maskedNumber || '***')}</code>\n` +
        `💸 <b>পরিমাণ:</b> <b>${formatTaka(event.amount)}</b>` +
        balancePart +
        rcpt +
        timePart
      );
    }
    case 'withdrawal_status': {
      const isCancelled = event.status === 'বাতিল';
      return (
        `${isCancelled ? '↩️' : '✅'} <b>উইথড্র ${escapeTelegramHtml(event.status || 'আপডেট')}</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${uidPart}\n` +
        `📲 <b>মাধ্যম:</b> ${escapeTelegramHtml(event.method || '')}\n` +
        `💸 <b>পরিমাণ:</b> ${formatTaka(event.amount)}${isCancelled ? ' (ওয়ালেটে রিফান্ড)' : ''}` +
        timePart
      );
    }
    case 'admin_adjust': {
      const delta = Number(event.delta ?? 0);
      const sign = delta >= 0 ? '+' : '-';
      const noteLine = event.note ? `\n📝 <b>কারণ:</b> ${escapeTelegramHtml(event.note)}` : '';
      return (
        `🛡️ <b>অ্যাডমিন ব্যালেন্স সমন্বয়</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${uidPart}\n` +
        `💰 <b>পরিবর্তন:</b> ${sign}${formatTaka(Math.abs(delta))}` +
        balancePart +
        noteLine +
        timePart
      );
    }
    case 'support_message': {
      const suspBadge = event.userSuspended ? '🚫 সাসপেন্ডেড অ্যাকাউন্ট' : '🟢 সচল অ্যাকাউন্ট';
      const normalized = (event.text || '').trim().replace(/\s+/g, ' ');
      const preview =
        normalized.length > 250 ? `${normalized.slice(0, 250)}…` : normalized;
      return (
        `💬 <b>নতুন লাইভ সাপোর্ট মেসেজ!</b>\n` +
        `👤 <b>ইউজার:</b> ${userName}${refPart}\n` +
        `🔖 <b>অবস্থা:</b> ${suspBadge}` +
        emailPart +
        uidPart +
        `\n📩 <b>মেসেজ প্রিভিউ:</b>\n<blockquote>${escapeTelegramHtml(preview)}</blockquote>` +
        timePart
      );
    }
  }
}

export async function sendTelegramNotification(
  event: TelegramNotificationPayload,
  options?: { botToken?: string; chatId?: string; fetchImpl?: typeof fetch }
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const botToken = (options?.botToken ?? process.env.TELEGRAM_BOT_TOKEN ?? '').trim();
  const chatId = (options?.chatId ?? process.env.TELEGRAM_CHAT_ID ?? '').trim();
  if (!botToken || !chatId) {
    return { ok: true, skipped: true };
  }

  const text = formatTelegramNotification(event);
  const fetchFn = options?.fetchImpl ?? fetch;

  try {
    const res = await fetchFn(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.warn(`Telegram notification rejected (${res.status}): ${detail.slice(0, 240)}`);
      return { ok: false, error: detail || `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`Telegram notification failed: ${msg}`);
    return { ok: false, error: msg };
  }
}

import crypto from 'node:crypto';
import {
  cleanTelegramId,
  cleanTelegramUsername,
  sanitizeReferralCodeInput,
  type TelegramWebAppUser,
} from '../utils/takadearLogic.ts';

export interface VerifiedTelegramMiniAppPayload {
  telegramId: string;
  firstName: string;
  lastName: string;
  username: string | null;
  startParam: string;
  authDate: number;
}

export function parseTelegramUnsafeMiniAppInput(input: {
  initData?: unknown;
  unsafeUser?: unknown;
  startParam?: unknown;
}): VerifiedTelegramMiniAppPayload | null {
  const rawInitData = typeof input.initData === 'string' ? input.initData.trim() : '';
  let userObj: TelegramWebAppUser | null = null;
  let parsedStart = typeof input.startParam === 'string' ? input.startParam : '';
  let parsedAuthDate = Math.floor(Date.now() / 1000);

  if (rawInitData) {
    const params = new URLSearchParams(rawInitData);
    const userJson = params.get('user');
    if (userJson) {
      try {
        userObj = JSON.parse(userJson) as TelegramWebAppUser;
      } catch {
        userObj = null;
      }
    }
    if (!parsedStart) {
      parsedStart = params.get('start_param') || '';
    }
    const authDateNum = Number(params.get('auth_date'));
    if (Number.isInteger(authDateNum) && authDateNum > 0) {
      parsedAuthDate = authDateNum;
    }
  }

  if (!userObj && input.unsafeUser && typeof input.unsafeUser === 'object') {
    userObj = input.unsafeUser as TelegramWebAppUser;
  }

  if (!userObj) return null;
  const telegramId = cleanTelegramId(userObj.id);
  if (!telegramId) return null;

  return {
    telegramId,
    firstName: typeof userObj.first_name === 'string' ? userObj.first_name.trim().slice(0, 40) : '',
    lastName: typeof userObj.last_name === 'string' ? userObj.last_name.trim().slice(0, 40) : '',
    username: cleanTelegramUsername(userObj.username),
    startParam: sanitizeReferralCodeInput(parsedStart),
    authDate: parsedAuthDate,
  };
}

export function verifyTelegramWebAppInitData(
  initData: string,
  botToken: string,
  nowSec: number = Math.floor(Date.now() / 1000),
  maxAgeSec = 86400
): { ok: true; data: VerifiedTelegramMiniAppPayload } | { ok: false; error: string } {
  const rawInit = typeof initData === 'string' ? initData.trim() : '';
  const cleanToken = typeof botToken === 'string' ? botToken.trim() : '';
  if (!rawInit || !cleanToken) {
    return { ok: false, error: 'Telegram initData ও bot token প্রয়োজন' };
  }

  const params = new URLSearchParams(rawInit);
  const hashHex = (params.get('hash') || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(hashHex)) {
    return { ok: false, error: 'Telegram initData hash সঠিক নয়' };
  }

  const pairs: Array<[string, string]> = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      pairs.push([key, value]);
    }
  });
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(cleanToken).digest();
  const expectedHashHex = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const a = Buffer.from(expectedHashHex, 'hex');
  const b = Buffer.from(hashHex, 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, error: 'Telegram initData স্বাক্ষর যাচাই ব্যর্থ হয়েছে' };
  }

  const authDate = Number(params.get('auth_date') || 0);
  if (!Number.isInteger(authDate) || authDate <= 0) {
    return { ok: false, error: 'Telegram auth_date পাওয়া যায়নি' };
  }
  if (nowSec - authDate > maxAgeSec || authDate - nowSec > 300) {
    return { ok: false, error: 'Telegram সেশনের মেয়াদ শেষ হয়েছে, অনুগ্রহ করে মিনি অ্যাপ পুনরায় খুলুন' };
  }

  const rawUserJson = params.get('user');
  if (!rawUserJson) {
    return { ok: false, error: 'Telegram user তথ্য পাওয়া যায়নি' };
  }

  let parsedUser: TelegramWebAppUser;
  try {
    parsedUser = JSON.parse(rawUserJson) as TelegramWebAppUser;
  } catch {
    return { ok: false, error: 'Telegram user JSON পার্স করা যায়নি' };
  }

  const telegramId = cleanTelegramId(parsedUser.id);
  if (!telegramId) {
    return { ok: false, error: 'অবৈধ Telegram user ID' };
  }

  return {
    ok: true,
    data: {
      telegramId,
      firstName:
        typeof parsedUser.first_name === 'string' ? parsedUser.first_name.trim().slice(0, 40) : '',
      lastName:
        typeof parsedUser.last_name === 'string' ? parsedUser.last_name.trim().slice(0, 40) : '',
      username: cleanTelegramUsername(parsedUser.username),
      startParam: sanitizeReferralCodeInput(params.get('start_param') || ''),
      authDate,
    },
  };
}

