import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AD_REWARD_BDT,
  addMoney,
  analyzeLegacyUserAccount,
  calculateNextStreak,
  calculateWithdrawalTotal,
  cleanTelegramId,
  cleanTelegramUsername,
  computeNextWalletState,
  computeRewardCreditState,
  DEFAULT_ACCOUNT_SELL_SETTINGS,
  DEFAULT_REFERRAL_SETTINGS,
  DEFAULT_WITHDRAWAL_SETTINGS,
  deriveDisplayName,
  evaluateReferralTaskProgress,
  fmtAmount,
  formatBnDate,
  formatTelegramMaskedLabel,
  generateRandomTkdRefCode,
  generateRefCode,
  getReferralDisplayStatus,
  isInternalTelegramAuthEmail,
  isReferralApprovedTaskQualified,
  isTelegramActorUid,
  isTkdRefCode,
  isValidRedeemCodeFormat,
  maskAccountIdentifier,
  maskEmail,
  MAX_DAILY_ADS,
  mergeDistinctLoginIp,
  MIN_WITHDRAW_REFERRALS,
  normalizeDailyCounters,
  normalizeRedeemCodeInput,
  normalizeReferralDomain,
  REFERRAL_BONUS,
  resolveActorUidFromAuthUser,
  roundMoney,
  sortSupportThreads,
  toBn,
  todayKey,
  validateRedeemCodeConfig,
  validateWithdrawal,
  yesterdayKey,
  type AccountPlatform,
  type AccountSellSettingsConfig,
  type AccountSubmissionStatus,
  type AuthType,
  type PaymentMethod,
  type ReferralDisplayStatus,
  type ReferralSettingsConfig,
  type TelegramWebAppContext,
  type ThemeMode,
  type WithdrawalSettingsConfig,
  type WithdrawalStatus,
} from '../utils/takadearLogic';
import {
  decryptBatchOnServer,
  decryptFieldOnServer,
  encryptFieldOnServer,
  fetchClientNetworkInfo,
  notifyTelegramEvent,
  signRewardReceipt,
} from './secureApi';

export interface UserAccount {
  uid: string;
  name: string;
  authType?: AuthType;
  telegramId?: string | null;
  username?: string | null;
  refCode: string;
  referralCode?: string;
  referredBy: string | null;
  balance: number;
  totalEarned: number;
  todayEarning?: number;
  referrals: number;
  referralCount?: number;
  refEarned: number;
  streakCount: number;
  streakLast: string | null;
  dailyDate: string;
  dailySpins: number;
  dailyAds: number;
  dailyTodayEarn: number;
  dailyTasks: Record<string, number>;
  theme: ThemeMode;
  role: 'user' | 'admin';
  suspended?: boolean;
  suspensionReason?: string | null;
  suspendedAt?: Timestamp | null;
  lastSpinAt?: Timestamp | null;
  lastBigSpinAt?: Timestamp | null;
  isOnline?: boolean;
  lastActiveAt?: Timestamp | null;
  lastActive?: Timestamp | null;
  lastRedeemCode?: string | null;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
  // Runtime-hydrated display fields for verified Admin Dashboard only (stored isolated in private/vault)
  email?: string | null;
  emailMasked?: string | null;
  phone?: string | null;
  registrationIp?: string | null;
  currentIp?: string | null;
  loginIps?: string[];
  lastIpUpdatedAtMs?: number;
  lastIpUpdatedAtLabel?: string;
  lastActiveAtMs?: number;
  createdAtMs?: number;
  updatedAtMs?: number;
  createdAtLabel?: string;
  updatedAtLabel?: string;
}

export interface UserPrivateVault {
  userId: string;
  email?: string | null;
  phone?: string | null;
  emailMasked: string;
  encryptedEmail: string;
  encryptedPhone?: string | null;
  encryptionAlgorithm: 'AES-256-GCM';
  keyVersion: string;
  registrationIp?: string | null;
  currentIp?: string | null;
  loginIps?: string[];
  lastIpUpdatedAt?: Timestamp | null;
}

export interface RedeemCodeRecord {
  id: string;
  code: string;
  amount: number;
  maxUses: number;
  claimedCount: number;
  active: boolean;
  note: string | null;
  createdBy: string;
  createdAtMs: number;
  dateLabel: string;
}

export interface RedeemClaimRecord {
  id: string;
  code: string;
  userId: string;
  userName: string;
  amount: number;
  receiptId: string;
  receiptSignature: string;
  createdAtMs: number;
  dateLabel: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: 'in' | 'out';
  amount: number;
  title: string;
  icon: string;
  receiptId: string;
  receiptSignature: string;
  createdAtMs: number;
  dateLabel: string;
}

export interface WithdrawalRecord {
  id: string;
  userId: string;
  userName: string;
  method: PaymentMethod;
  accountNumber?: string | null;
  maskedNumber: string;
  encryptedAccount: string;
  amount: number;
  fee?: number;
  totalAmount?: number;
  status: WithdrawalStatus;
  receiptId: string;
  receiptSignature: string;
  createdAtMs: number;
  dateLabel: string;
}

export interface AccountSubmissionRecord {
  id: string;
  userId: string;
  userName: string;
  platform: AccountPlatform;
  identifier?: string | null;
  password?: string | null;
  twoFactorKey?: string | null;
  note?: string | null;
  maskedIdentifier: string;
  encryptedCredentials: string;
  amount: number;
  status: AccountSubmissionStatus;
  adminNote: string | null;
  receiptId: string;
  receiptSignature: string;
  createdAtMs: number;
  dateLabel: string;
}

export interface ReferralClaimRecord {
  id: string;
  referredUid: string;
  referrerUid: string;
  refCode: string;
  referredName: string;
  referredEmailMasked: string;
  approvedTasksCount: number;
  amount: number;
  friendAmount: number;
  minTasks: number;
  qualified: boolean;
  friendClaimed: boolean;
  status: 'pending' | 'claimed';
  displayStatus: ReferralDisplayStatus;
  createdAtMs: number;
  dateLabel: string;
}

export interface SupportThreadRecord {
  id: string;
  userId: string;
  userName: string;
  userRefCode: string;
  userSuspended: boolean;
  lastMessage: string;
  lastSender: 'user' | 'admin';
  unreadByAdmin: number;
  unreadByUser: number;
  updatedAtMs: number;
  dateLabel: string;
}

export interface SupportMessageRecord {
  id: string;
  threadId: string;
  senderId: string;
  senderRole: 'user' | 'admin';
  senderName: string;
  text: string;
  createdAtMs: number;
  dateLabel: string;
}

function isCurrentAuthActor(uid: string): boolean {
  if (isTelegramActorUid(uid)) return true;
  const current = auth.currentUser;
  if (!current) return false;
  return current.uid === uid || resolveActorUidFromAuthUser(current) === uid;
}

let docSeq = 0;

function makeDocId(prefix: string): string {
  docSeq = (docSeq + 1) % 1000000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${docSeq.toString(36)}_${rand}`;
}

function timestampToMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function mapReferralClaim(id: string, data: Record<string, unknown>): ReferralClaimRecord {
  const ms = timestampToMs(data.createdAt);
  const rawMinTasks = Number(data.minTasks);
  const minTasks = Number.isInteger(rawMinTasks) && rawMinTasks >= 1 ? rawMinTasks : 1;
  const qualified = Boolean(data.qualified);
  const status: 'pending' | 'claimed' = data.status === 'claimed' ? 'claimed' : 'pending';
  const rawApproved = Number(data.approvedTasksCount);
  const approvedTasksCount = Number.isInteger(rawApproved) && rawApproved >= 0
    ? rawApproved
    : qualified || status === 'claimed'
      ? minTasks
      : 0;
  const rawName = typeof data.referredName === 'string' ? data.referredName.trim() : '';
  const rawMasked = typeof data.referredEmailMasked === 'string' ? data.referredEmailMasked.trim() : '';

  return {
    id,
    referredUid: String(data.referredUid || id),
    referrerUid: String(data.referrerUid || ''),
    refCode: String(data.refCode || ''),
    referredName: rawName || 'আমন্ত্রিত বন্ধু',
    referredEmailMasked: rawMasked || '***',
    approvedTasksCount,
    amount: roundMoney(Number(data.amount || REFERRAL_BONUS)),
    friendAmount: roundMoney(Number(data.friendAmount || 0)),
    minTasks,
    qualified,
    friendClaimed: Boolean(data.friendClaimed),
    status,
    displayStatus: getReferralDisplayStatus({ qualified, status }),
    createdAtMs: ms,
    dateLabel: formatBnDate(new Date(ms)),
  };
}

const walletQueues = new Map<string, Promise<unknown>>();

function enqueueWalletOp<T>(uid: string, fn: () => Promise<T>): Promise<T> {
  const prev = walletQueues.get(uid) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(fn);
  const marker = next.catch(() => undefined);
  walletQueues.set(uid, marker);
  marker.finally(() => {
    if (walletQueues.get(uid) === marker) {
      walletQueues.delete(uid);
    }
  });
  return next;
}

async function getUserDocPreferServer(
  userRef: ReturnType<typeof doc>,
  options?: { allowEmptyCache?: boolean }
) {
  try {
    return await getDocFromServer(userRef);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      throw err;
    }
    const cached = await getDoc(userRef);
    if (cached.exists() || options?.allowEmptyCache) {
      return cached;
    }
    throw err;
  }
}

export async function fetchUserAccountSnapshot(uid: string): Promise<UserAccount | null> {
  try {
    const snap = await getUserDocPreferServer(doc(db, 'users', uid), { allowEmptyCache: true });
    return snap.exists() ? (snap.data() as UserAccount) : null;
  } catch {
    return null;
  }
}

function isFirestoreSdkTimestamp(value: unknown): boolean {
  return (
    value instanceof Timestamp ||
    (value !== null &&
      typeof value === 'object' &&
      typeof (value as { toMillis?: unknown }).toMillis === 'function')
  );
}

function sanitizeRawTimestampsForRepair(raw: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = { ...raw };
  for (const key of ['createdAt', 'updatedAt', 'lastSpinAt', 'lastBigSpinAt', 'lastActiveAt', 'suspendedAt'] as const) {
    const val = copy[key];
    if (val !== undefined && val !== null && !isFirestoreSdkTimestamp(val)) {
      copy[key] = '__invalid_non_timestamp__';
    }
  }
  return copy;
}

function isPermissionDeniedError(err: unknown): boolean {
  const code = (err as { code?: unknown })?.code;
  if (code === 'permission-denied') return true;
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.toLowerCase().includes('missing or insufficient permissions');
}

function logUserRuleDiagnostic(
  action: string,
  uid: string,
  raw: Record<string, unknown> | null,
  extra?: Record<string, unknown>
): void {
  try {
    const keys = raw ? Object.keys(raw).sort() : [];
    console.error('[FirestoreRuleDiagnostic]', {
      action,
      uid,
      keys,
      role: raw?.role ?? null,
      suspended: raw?.suspended ?? null,
      balanceType: raw ? typeof raw.balance : null,
      totalEarnedType: raw ? typeof raw.totalEarned : null,
      referralsInt: raw ? Number.isInteger(raw.referrals) : null,
      streakInt: raw ? Number.isInteger(raw.streakCount) : null,
      dailySpinsInt: raw ? Number.isInteger(raw.dailySpins) : null,
      dailyAdsInt: raw ? Number.isInteger(raw.dailyAds) : null,
      dailyTodayEarnType: raw ? typeof raw.dailyTodayEarn : null,
      createdAtValidTs: raw ? isFirestoreSdkTimestamp(raw.createdAt) : false,
      updatedAtValidTs: raw ? isFirestoreSdkTimestamp(raw.updatedAt) : false,
      lastSpinAtNullOrTs: raw ? raw.lastSpinAt == null || isFirestoreSdkTimestamp(raw.lastSpinAt) : true,
      lastBigSpinAtNullOrTs: raw
        ? raw.lastBigSpinAt == null || isFirestoreSdkTimestamp(raw.lastBigSpinAt)
        : true,
      ...(extra || {}),
    });
  } catch {
    // Non-fatal diagnostic logger
  }
}

async function repairLegacyUserDocIfNeeded(
  userRef: ReturnType<typeof doc>,
  uid: string,
  email: string,
  today: string,
  fallbackDisplayName?: string
): Promise<UserAccount | null> {
  const snap = await getUserDocPreferServer(userRef);
  if (!snap.exists()) return null;
  const raw = snap.data() as Record<string, unknown>;
  if (raw.suspended === true) {
    return raw as unknown as UserAccount;
  }

  const repairPlan = analyzeLegacyUserAccount(
    sanitizeRawTimestampsForRepair(raw),
    uid,
    email,
    today,
    fallbackDisplayName
  );
  if (!repairPlan.needsRepair) {
    return raw as unknown as UserAccount;
  }

  let repairedAccount = raw as unknown as UserAccount;
  try {
    await runTransaction(db, async (tx) => {
      const latestSnap = await tx.get(userRef);
      if (!latestSnap.exists()) return;
      const latestRaw = latestSnap.data() as Record<string, unknown>;
      if (latestRaw.suspended === true) {
        repairedAccount = latestRaw as unknown as UserAccount;
        return;
      }
      const livePlan = analyzeLegacyUserAccount(
        sanitizeRawTimestampsForRepair(latestRaw),
        uid,
        email,
        today,
        fallbackDisplayName
      );
      if (!livePlan.needsRepair) {
        repairedAccount = latestRaw as unknown as UserAccount;
        return;
      }
      const updatePayload: Record<string, unknown> = {
        ...livePlan.patch,
        referrals: Math.trunc(
          Number(
            'referrals' in livePlan.patch
              ? livePlan.patch.referrals
              : Number.isInteger(latestRaw.referrals)
                ? latestRaw.referrals
                : 0
          )
        ),
        streakCount: Math.trunc(
          Number(
            'streakCount' in livePlan.patch
              ? livePlan.patch.streakCount
              : Number.isInteger(latestRaw.streakCount)
                ? latestRaw.streakCount
                : 0
          )
        ),
        dailySpins: Math.trunc(
          Number(
            'dailySpins' in livePlan.patch
              ? livePlan.patch.dailySpins
              : Number.isInteger(latestRaw.dailySpins)
                ? latestRaw.dailySpins
                : 0
          )
        ),
        dailyAds: Math.trunc(
          Number(
            'dailyAds' in livePlan.patch
              ? livePlan.patch.dailyAds
              : Number.isInteger(latestRaw.dailyAds)
                ? latestRaw.dailyAds
                : 0
          )
        ),
        updatedAt: serverTimestamp(),
      };
      if (livePlan.needsCreatedAt) {
        updatePayload.createdAt = serverTimestamp();
      }
      for (const delKey of livePlan.keysToDelete) {
        updatePayload[delKey] = deleteField();
      }
      tx.update(userRef, updatePayload);
    });
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      logUserRuleDiagnostic('repairLegacyUserDocIfNeeded', uid, raw, {
        repairKeys: Object.keys(repairPlan.patch),
        keysToDelete: repairPlan.keysToDelete,
        needsCreatedAt: repairPlan.needsCreatedAt,
      });
    }
    throw err;
  }

  const refreshedSnap = await getUserDocPreferServer(userRef);
  if (refreshedSnap.exists()) {
    repairedAccount = refreshedSnap.data() as UserAccount;
  }
  return repairedAccount;
}

async function allocateUniqueTkdRefCode(
  uid: string,
  email: string
): Promise<{ refCode: string; shouldCreateRefCodeDoc: boolean }> {
  const initialCandidate = generateRefCode(email, uid);
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = attempt === 0 ? initialCandidate : generateRandomTkdRefCode();
    try {
      const existingCodeSnap = await getDocFromServer(doc(db, 'referralCodes', candidate));
      if (!existingCodeSnap.exists()) {
        return { refCode: candidate, shouldCreateRefCodeDoc: true };
      }
      const existingOwner = (existingCodeSnap.data() as { ownerId?: string })?.ownerId;
      if (existingOwner === uid) {
        return { refCode: candidate, shouldCreateRefCodeDoc: false };
      }
    } catch {
      continue;
    }
  }
  throw new Error('রেফারেল কোড যাচাই করতে সমস্যা হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন');
}

export async function ensureTelegramUserAccount(
  tgContext: TelegramWebAppContext
): Promise<{ account: UserAccount; vault: UserPrivateVault | null; isNewUser: boolean; bonusAwarded: number }> {
  return ensureActorUserAccountInternal({
    actorUid: tgContext.actorUid,
    authType: 'telegram',
    telegramId: tgContext.telegramId,
    username: tgContext.username,
    displayName: tgContext.displayName,
    referredBy: tgContext.startParam,
    realAuthEmail: null,
  });
}

export async function ensureUserAccount(
  user: User,
  options?: {
    displayName?: string;
    referredBy?: string;
    actorUid?: string;
    authType?: AuthType;
    telegramId?: string | null;
    username?: string | null;
  }
): Promise<{ account: UserAccount; vault: UserPrivateVault | null; isNewUser: boolean; bonusAwarded: number }> {
  const actorUid = options?.actorUid || resolveActorUidFromAuthUser(user) || user.uid;
  const isTelegramActor =
    options?.authType === 'telegram' ||
    isInternalTelegramAuthEmail(user.email) ||
    isTelegramActorUid(actorUid);

  return ensureActorUserAccountInternal({
    actorUid,
    authType: isTelegramActor ? 'telegram' : 'email',
    telegramId: options?.telegramId ?? null,
    username: options?.username ?? null,
    displayName: options?.displayName || user.displayName || undefined,
    referredBy: options?.referredBy,
    realAuthEmail: isTelegramActor ? null : user.email || null,
  });
}

async function ensureActorUserAccountInternal(params: {
  actorUid: string;
  authType: AuthType;
  telegramId?: string | null;
  username?: string | null;
  displayName?: string;
  referredBy?: string;
  realAuthEmail: string | null;
}): Promise<{ account: UserAccount; vault: UserPrivateVault | null; isNewUser: boolean; bonusAwarded: number }> {
  const actorUid = params.actorUid;
  const isTelegramActor = params.authType === 'telegram' || isTelegramActorUid(actorUid);
  const resolvedAuthType: AuthType = isTelegramActor ? 'telegram' : 'email';
  const resolvedTelegramId = isTelegramActor
    ? cleanTelegramId(params.telegramId) || actorUid.replace(/^tg_/, '')
    : null;
  const resolvedUsername = isTelegramActor ? cleanTelegramUsername(params.username) : null;
  const realAuthEmail = isTelegramActor ? null : params.realAuthEmail;
  const telegramMaskedLabel = isTelegramActor
    ? formatTelegramMaskedLabel(resolvedTelegramId, resolvedUsername)
    : null;

  return enqueueWalletOp(actorUid, async () => {
    const userRef = doc(db, 'users', actorUid);
    const vaultRef = doc(db, 'users', actorUid, 'private', 'vault');
    let snap;
    try {
      snap = await getUserDocPreferServer(userRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `users/${actorUid}`);
    }

    const today = todayKey();
    const resolvedEmail = realAuthEmail || `${actorUid}@takadear.app`;
    const fallbackName = params.displayName || undefined;

    if (snap.exists()) {
      let currentAccount = snap.data() as UserAccount;

      try {
        const repaired = await repairLegacyUserDocIfNeeded(
          userRef,
          actorUid,
          resolvedEmail,
          today,
          fallbackName
        );
        if (repaired) {
          currentAccount = repaired;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${actorUid}`);
      }

      if (!isTkdRefCode(currentAccount.refCode) && !currentAccount.suspended) {
        try {
          const allocated = await allocateUniqueTkdRefCode(actorUid, resolvedEmail);
          const upgradeBatch = writeBatch(db);
          upgradeBatch.update(userRef, {
            refCode: allocated.refCode,
            referralCode: allocated.refCode,
            updatedAt: serverTimestamp(),
          });
          if (allocated.shouldCreateRefCodeDoc) {
            upgradeBatch.set(doc(db, 'referralCodes', allocated.refCode), {
              refCode: allocated.refCode,
              ownerId: actorUid,
              createdAt: serverTimestamp(),
            });
          }
          await upgradeBatch.commit();
          currentAccount = {
            ...currentAccount,
            refCode: allocated.refCode,
            referralCode: allocated.refCode,
          };
        } catch {
          // Keep existing account usable if TKD upgrade encounters transient connectivity issues
        }
      } else if (currentAccount.refCode && !currentAccount.suspended) {
        // Ensure referralCodes/{refCode} lookup doc exists for legacy/existing users too
        try {
          const codeRef = doc(db, 'referralCodes', currentAccount.refCode);
          const codeSnap = await getDocFromServer(codeRef);
          if (!codeSnap.exists()) {
            await setDoc(codeRef, {
              refCode: currentAccount.refCode,
              ownerId: actorUid,
              createdAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal if code doc already claimed or offline
        }
      }

      if (currentAccount.dailyDate !== today) {
        try {
          await runTransaction(db, async (tx) => {
            const latestSnap = await tx.get(userRef);
            if (!latestSnap.exists()) return;
            const latest = latestSnap.data() as UserAccount;
            if (latest.dailyDate === today) {
              currentAccount = latest;
              return;
            }
            tx.update(userRef, {
              dailyDate: today,
              dailySpins: 0,
              dailyAds: 0,
              dailyTodayEarn: 0,
              todayEarning: 0,
              dailyTasks: {},
              updatedAt: serverTimestamp(),
            });
            currentAccount = {
              ...normalizeDailyCounters(latest, today),
              todayEarning: 0,
            };
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `users/${actorUid}`);
        }
      }

      if (
        !currentAccount.suspended &&
        isTelegramActor &&
        (currentAccount.authType !== 'telegram' ||
          currentAccount.telegramId !== resolvedTelegramId ||
          (resolvedUsername && currentAccount.username !== resolvedUsername) ||
          (fallbackName && currentAccount.name !== fallbackName.slice(0, 80)))
      ) {
        try {
          const nextName = fallbackName ? fallbackName.slice(0, 80) : currentAccount.name;
          const nextUsername = resolvedUsername ?? currentAccount.username ?? null;
          await updateDoc(userRef, {
            name: nextName,
            authType: 'telegram',
            telegramId: resolvedTelegramId,
            username: nextUsername,
            updatedAt: serverTimestamp(),
          });
          currentAccount = {
            ...currentAccount,
            name: nextName,
            authType: 'telegram',
            telegramId: resolvedTelegramId,
            username: nextUsername,
          };
        } catch {
          // Non-fatal metadata sync
        }
      }

      let vault: UserPrivateVault | null = null;
      try {
        const vSnap = await getDoc(vaultRef);
        if (vSnap.exists()) {
          vault = vSnap.data() as UserPrivateVault;
          if (!isTelegramActor && realAuthEmail && vault.email !== realAuthEmail) {
            try {
              await updateDoc(vaultRef, {
                email: realAuthEmail,
                updatedAt: serverTimestamp(),
              });
              vault = { ...vault, email: realAuthEmail };
            } catch {
              // Non-fatal if offline
            }
          } else if (
            isTelegramActor &&
            (vault.email != null || (telegramMaskedLabel && vault.emailMasked !== telegramMaskedLabel))
          ) {
            try {
              const nextMasked = telegramMaskedLabel || vault.emailMasked;
              await updateDoc(vaultRef, {
                email: null,
                emailMasked: nextMasked,
                updatedAt: serverTimestamp(),
              });
              vault = { ...vault, email: null, emailMasked: nextMasked };
            } catch {
              // Non-fatal if offline
            }
          }
        } else if (realAuthEmail || isTelegramActor) {
          const seedForEnc = realAuthEmail || telegramMaskedLabel || actorUid;
          const enc = await encryptFieldOnServer('email', seedForEnc);
          const newVault: UserPrivateVault = {
            userId: actorUid,
            email: realAuthEmail,
            emailMasked: telegramMaskedLabel || enc.masked,
            encryptedEmail: enc.encrypted,
            encryptionAlgorithm: 'AES-256-GCM',
            keyVersion: enc.keyVersion,
          };
          await setDoc(vaultRef, { ...newVault, updatedAt: serverTimestamp() });
          vault = newVault;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${actorUid}/private/vault`);
      }

      // Backfill missing referralClaims/{uid} for existing users who signed up with referredBy
      if (currentAccount.referredBy && !currentAccount.suspended) {
        try {
          const enteredRef = currentAccount.referredBy.trim().toUpperCase();
          const claimRef = doc(db, 'referralClaims', actorUid);
          const [claimSnap, refCodeSnap, refSettingsSnap] = await Promise.all([
            getDocFromServer(claimRef),
            getDocFromServer(doc(db, 'referralCodes', enteredRef)),
            getDocFromServer(doc(db, 'taskSettings', 'referral_settings')).catch(() => null),
          ]);
          if (!claimSnap.exists() && refCodeSnap.exists()) {
            const refOwnerId = String((refCodeSnap.data() as { ownerId?: string })?.ownerId || '');
            if (refOwnerId && refOwnerId !== actorUid) {
              const cfg =
                refSettingsSnap && refSettingsSnap.exists()
                  ? parseReferralSettings(refSettingsSnap.data() as Record<string, unknown>)
                  : { ...DEFAULT_REFERRAL_SETTINGS };
              const maskedMail = vault?.emailMasked || telegramMaskedLabel || maskEmail(resolvedEmail);
                await setDoc(claimRef, {
                  referredUid: actorUid,
                  referrerUid: refOwnerId,
                  refCode: enteredRef,
                  referredName: currentAccount.name || deriveDisplayName(resolvedEmail, fallbackName),
                  referredEmailMasked: maskedMail,
                  approvedTasksCount: 0,
                  amount: roundMoney(cfg.referrerBonus),
                  friendAmount: roundMoney(cfg.friendBonus),
                  minTasks: Math.max(1, Math.round(cfg.minTasks)),
                  qualified: false,
                  friendClaimed: false,
                  status: 'pending',
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
                await setDoc(doc(db, 'users', refOwnerId, 'referralClaims', actorUid), {
                  referredUid: actorUid,
                  referrerUid: refOwnerId,
                  createdAt: serverTimestamp(),
                }).catch(() => {});
              }
            }
          } catch {
            // Non-fatal if referral backfill conditions not met
          }
        }

      return { account: currentAccount, vault, isNewUser: false, bonusAwarded: 0 };
    }

    // Create new account cleanly (moved inside queued init)
    const email = resolvedEmail;
    const cleanName = deriveDisplayName(email, fallbackName);
    const { refCode, shouldCreateRefCodeDoc } = await allocateUniqueTkdRefCode(actorUid, email);

    const enteredRef = params.referredBy?.trim().toUpperCase() || null;

    let validReferrerUid: string | null = null;
    if (enteredRef && enteredRef !== refCode) {
      try {
        const refSnap = await getDocFromServer(doc(db, 'referralCodes', enteredRef));
        if (refSnap.exists()) {
          const data = refSnap.data() as { ownerId?: string };
          if (data.ownerId && data.ownerId !== actorUid) {
            validReferrerUid = data.ownerId;
          }
        }
      } catch {
        // Invalid or unreadable ref code ignored safely
      }
    }

    let existingVault: UserPrivateVault | null = null;
    try {
      const existingVaultSnap = await getDocFromServer(vaultRef);
      if (existingVaultSnap.exists()) {
        existingVault = existingVaultSnap.data() as UserPrivateVault;
      }
    } catch {
      existingVault = null;
    }

    const [encEmail, netInfo] = await Promise.all([
      encryptFieldOnServer('email', realAuthEmail || telegramMaskedLabel || actorUid).catch(() => null),
      fetchClientNetworkInfo().catch(() => null),
    ]);
    const initialIp = netInfo?.ip && netInfo.ip !== 'unknown' ? netInfo.ip : null;

    const accountPayload = {
      uid: actorUid,
      name: cleanName,
      authType: resolvedAuthType,
      telegramId: resolvedTelegramId,
      username: resolvedUsername,
      refCode,
      referralCode: refCode,
      referredBy: validReferrerUid ? enteredRef : null,
      balance: 0,
      totalEarned: 0,
      todayEarning: 0,
      referrals: 0,
      referralCount: 0,
      refEarned: 0,
      streakCount: 0,
      streakLast: null,
      dailyDate: today,
      dailySpins: 0,
      dailyAds: 0,
      dailyTodayEarn: 0,
      dailyTasks: {},
      theme: 'dark' as ThemeMode,
      role: 'user' as const,
      isOnline: true,
      lastActiveAt: serverTimestamp(),
      lastActive: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const vaultPayload: UserPrivateVault | null = existingVault
      ? existingVault
      : encEmail
        ? {
            userId: actorUid,
            email: realAuthEmail,
            emailMasked: telegramMaskedLabel || encEmail.masked || maskEmail(email),
            encryptedEmail: encEmail.encrypted,
            encryptionAlgorithm: 'AES-256-GCM',
            keyVersion: encEmail.keyVersion,
            ...(initialIp
              ? {
                  registrationIp: initialIp,
                  currentIp: initialIp,
                  loginIps: [initialIp],
                }
              : {}),
          }
        : null;

    let refCfg: ReferralSettingsConfig | null = null;
    let shouldCreateReferralClaim = false;
    if (validReferrerUid && enteredRef) {
      try {
        const refSettingsSnap = await getDocFromServer(doc(db, 'taskSettings', 'referral_settings'));
        refCfg = refSettingsSnap.exists()
          ? parseReferralSettings(refSettingsSnap.data() as Record<string, unknown>)
          : { ...DEFAULT_REFERRAL_SETTINGS };
      } catch {
        refCfg = { ...DEFAULT_REFERRAL_SETTINGS };
      }
      try {
        const existingClaimSnap = await getDocFromServer(doc(db, 'referralClaims', actorUid));
        shouldCreateReferralClaim = !existingClaimSnap.exists();
      } catch {
        shouldCreateReferralClaim = true;
      }
    }

    const batch = writeBatch(db);
    batch.set(userRef, accountPayload);
    if (!existingVault && vaultPayload) {
      batch.set(vaultRef, {
        ...vaultPayload,
        ...(initialIp ? { lastIpUpdatedAt: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    if (shouldCreateRefCodeDoc) {
      batch.set(doc(db, 'referralCodes', refCode), {
        refCode,
        ownerId: actorUid,
        createdAt: serverTimestamp(),
      });
    }

    if (validReferrerUid && enteredRef && refCfg && shouldCreateReferralClaim) {
      const claimMasked = vaultPayload?.emailMasked || telegramMaskedLabel || maskEmail(email);
      batch.set(doc(db, 'referralClaims', actorUid), {
        referredUid: actorUid,
        referrerUid: validReferrerUid,
        refCode: enteredRef,
        referredName: cleanName,
        referredEmailMasked: claimMasked,
        approvedTasksCount: 0,
        amount: roundMoney(refCfg.referrerBonus),
        friendAmount: roundMoney(refCfg.friendBonus),
        minTasks: Math.max(1, Math.round(refCfg.minTasks)),
        qualified: false,
        friendClaimed: false,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', validReferrerUid, 'referralClaims', actorUid), {
        referredUid: actorUid,
        referrerUid: validReferrerUid,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `users/${actorUid}`);
    }

    await notifyTelegramEvent({
      type: 'account_created',
      userName: cleanName,
      refCode,
      referredBy: validReferrerUid && enteredRef ? enteredRef : undefined,
    });

    const createdSnap = await getUserDocPreferServer(userRef);
    return {
      account: createdSnap.data() as UserAccount,
      vault: vaultPayload,
      isNewUser: true,
      bonusAwarded: 0,
    };
  });
}

// (New user creation moved cleanly inside serialized ensureUserAccount above)

export interface InviteeReferralStatus {
  refCode: string;
  friendAmount: number;
  minTasks: number;
  qualified: boolean;
  friendClaimed: boolean;
  approvedTasksCount: number;
  displayStatus: ReferralDisplayStatus;
}

export function subscribeReferrerClaims(
  uid: string,
  onClaims: (claims: ReferralClaimRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  if (isTelegramActorUid(uid)) {
    return onSnapshot(
      query(collection(db, 'users', uid, 'referralClaims'), limit(100)),
      (snap) => {
        void Promise.all(
          snap.docs.map(async (idxDoc) => {
            try {
              const claimSnap = await getDoc(doc(db, 'referralClaims', idxDoc.id));
              if (!claimSnap.exists()) return null;
              return mapReferralClaim(claimSnap.id, claimSnap.data() as Record<string, unknown>);
            } catch {
              return null;
            }
          })
        ).then((items) => {
          const mapped = items
            .filter((item): item is ReferralClaimRecord => item !== null)
            .sort((a, b) => b.createdAtMs - a.createdAtMs);
          onClaims(mapped);
        });
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  }

  return onSnapshot(
    query(collection(db, 'referralClaims'), where('referrerUid', '==', uid), limit(100)),
    (snap) => {
      const mapped = snap.docs
        .map((d) => mapReferralClaim(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onClaims(mapped);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeInviteeReferralClaim(
  uid: string,
  onStatus: (status: InviteeReferralStatus | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'referralClaims', uid),
    (d) => {
      if (!d.exists()) {
        onStatus(null);
        return;
      }
      const mapped = mapReferralClaim(d.id, d.data() as Record<string, unknown>);
      onStatus({
        refCode: mapped.refCode,
        friendAmount: mapped.friendAmount,
        minTasks: mapped.minTasks,
        qualified: mapped.qualified,
        friendClaimed: mapped.friendClaimed,
        approvedTasksCount: mapped.approvedTasksCount,
        displayStatus: mapped.displayStatus,
      });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function evaluateAndClaimInviteeReferral(
  uid: string
): Promise<{ unlockedBonus: number; status: InviteeReferralStatus | null }> {
  return enqueueWalletOp(uid, async () => {
    const claimRef = doc(db, 'referralClaims', uid);
    const userRef = doc(db, 'users', uid);

    let claimSnap;
    let userSnap;
    try {
      [claimSnap, userSnap] = await Promise.all([getDoc(claimRef), getUserDocPreferServer(userRef)]);
    } catch {
      return { unlockedBonus: 0, status: null };
    }

    if (!claimSnap.exists() || !userSnap.exists()) {
      return { unlockedBonus: 0, status: null };
    }

    const mapped = mapReferralClaim(claimSnap.id, claimSnap.data() as Record<string, unknown>);
    const userAccount = userSnap.data() as UserAccount;
    const isAdminApprovedQualified =
      mapped.qualified && isReferralApprovedTaskQualified(mapped.approvedTasksCount, mapped.minTasks);

    if (!isAdminApprovedQualified || mapped.friendClaimed || mapped.friendAmount <= 0 || userAccount.suspended) {
      return {
        unlockedBonus: 0,
        status: {
          refCode: mapped.refCode,
          friendAmount: mapped.friendAmount,
          minTasks: mapped.minTasks,
          qualified: mapped.qualified,
          friendClaimed: mapped.friendClaimed,
          approvedTasksCount: mapped.approvedTasksCount,
          displayStatus: mapped.displayStatus,
        },
      };
    }

    const receipt = await signRewardReceipt({
      action: 'referral_friend',
      amount: mapped.friendAmount,
    });
    const txRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));

    try {
      const txRes = await runTransaction(db, async (tx) => {
        const [freshClaim, freshUser] = await Promise.all([tx.get(claimRef), tx.get(userRef)]);
        if (!freshClaim.exists() || !freshUser.exists()) return { unlocked: 0, nextBalance: userAccount.balance };

        const fc = freshClaim.data() as {
          qualified?: boolean;
          friendClaimed?: boolean;
          friendAmount?: number;
        };
        const fu = freshUser.data() as UserAccount;
        if (fc.qualified !== true) {
          return { unlocked: 0, nextBalance: fu.balance };
        }

        const amt = roundMoney(Number(fc.friendAmount ?? 0));
        const canCredit = !fc.friendClaimed && amt > 0 && !fu.suspended;

        if (!canCredit) {
          return { unlocked: 0, nextBalance: fu.balance };
        }

        tx.update(claimRef, {
          friendClaimed: true,
          updatedAt: serverTimestamp(),
        });

        const nextWallet = computeNextWalletState(fu.balance, fu.totalEarned, amt);
        tx.update(userRef, {
          balance: nextWallet.balance,
          totalEarned: nextWallet.totalEarned,
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: uid,
          type: 'in',
          amount: amt,
          title: 'রেফারেল স্বাগত বোনাস',
          icon: '🎁',
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
        });
        return { unlocked: amt, nextBalance: nextWallet.balance };
      });

      if (txRes.unlocked > 0) {
        void notifyTelegramEvent({
          type: 'referral_friend_bonus',
          userName: userAccount.name,
          refCode: userAccount.refCode || mapped.refCode,
          amount: txRes.unlocked,
          balance: txRes.nextBalance,
        });
      }

      return {
        unlockedBonus: txRes.unlocked,
        status: {
          refCode: mapped.refCode,
          friendAmount: mapped.friendAmount,
          minTasks: mapped.minTasks,
          qualified: true,
          friendClaimed: txRes.unlocked > 0 ? true : mapped.friendClaimed,
          approvedTasksCount: mapped.approvedTasksCount,
          displayStatus: 'এক্টিভ',
        },
      };
    } catch {
      return {
        unlockedBonus: 0,
        status: {
          refCode: mapped.refCode,
          friendAmount: mapped.friendAmount,
          minTasks: mapped.minTasks,
          qualified: mapped.qualified,
          friendClaimed: mapped.friendClaimed,
          approvedTasksCount: mapped.approvedTasksCount,
          displayStatus: mapped.displayStatus,
        },
      };
    }
  });
}

export async function claimPendingReferrals(uid: string, _account?: UserAccount): Promise<number> {
  return enqueueWalletOp(uid, async () => {
    let claimDocsList;
    try {
      if (isTelegramActorUid(uid)) {
        const idxSnap = await getDocs(query(collection(db, 'users', uid, 'referralClaims'), limit(20)));
        const fetched = await Promise.all(
          idxSnap.docs.map((d) => getDoc(doc(db, 'referralClaims', d.id)).catch(() => null))
        );
        claimDocsList = fetched.filter(
          (d): d is QueryDocumentSnapshot<DocumentData> => d !== null && d.exists()
        );
      } else {
        const claimsSnap = await getDocs(
          query(collection(db, 'referralClaims'), where('referrerUid', '==', uid), limit(10))
        );
        claimDocsList = claimsSnap.docs;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'referralClaims');
    }

    const pendingDocs = claimDocsList.filter((d) => {
      const data = d.data();
      return data.status === 'pending' && data.qualified !== false;
    });
    if (pendingDocs.length === 0) return 0;

    let claimedCount = 0;
    let totalPayout = 0;
    let lastBalance = _account?.balance ?? 0;
    let userName = _account?.name ?? '';
    let refCode = _account?.refCode ?? '';
    const userRef = doc(db, 'users', uid);

    for (const claimDoc of pendingDocs) {
      const claimAmount = roundMoney(Number(claimDoc.data().amount || REFERRAL_BONUS));
      const receipt = await signRewardReceipt({ action: 'referral', amount: claimAmount });
      const txRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));
      try {
        const res = await runTransaction(db, async (tx) => {
          const [freshClaim, freshUser] = await Promise.all([tx.get(claimDoc.ref), tx.get(userRef)]);
          if (!freshClaim.exists()) return null;
          const fc = freshClaim.data();
          if (fc.status !== 'pending' || fc.qualified === false) return null;
          if (!freshUser.exists()) return null;

          const u = freshUser.data() as UserAccount;
          if (u.suspended) return null;
          const payout = roundMoney(Number(fc.amount || claimAmount));
          const nextWallet = computeNextWalletState(u.balance, u.totalEarned, payout);

          tx.update(claimDoc.ref, {
            status: 'claimed',
            updatedAt: serverTimestamp(),
          });
          const nextRefCount = Number(u.referrals || 0) + 1;
          tx.update(userRef, {
            balance: nextWallet.balance,
            totalEarned: nextWallet.totalEarned,
            referrals: nextRefCount,
            referralCount: nextRefCount,
            refEarned: addMoney(u.refEarned || 0, payout),
            updatedAt: serverTimestamp(),
          });
          tx.set(txRef, {
            userId: uid,
            type: 'in',
            amount: payout,
            title: 'রেফারেল বোনাস',
            icon: '🤝',
            receiptId: receipt.receiptId,
            receiptSignature: receipt.receiptSignature,
            createdAt: serverTimestamp(),
          });
          return {
            payout,
            balance: nextWallet.balance,
            name: u.name,
            refCode: u.refCode,
          };
        });
        if (res) {
          claimedCount += 1;
          totalPayout = addMoney(totalPayout, res.payout);
          lastBalance = res.balance;
          userName = res.name;
          refCode = res.refCode;
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `referralClaims/${claimDoc.id}`);
      }
    }

    if (claimedCount > 0) {
      void notifyTelegramEvent({
        type: 'referral_bonus',
        userName: userName || undefined,
        refCode: refCode || undefined,
        count: claimedCount,
        amount: totalPayout,
        balance: lastBalance,
      });
    }

    return claimedCount;
  });
}

export async function fetchUserActivity(uid: string): Promise<{
  transactions: TransactionRecord[];
  withdrawals: WithdrawalRecord[];
}> {
  try {
    const txPromise = getDocs(query(collection(db, 'users', uid, 'transactions'), limit(30)));
    const wdDocsPromise = isTelegramActorUid(uid)
      ? getDocs(query(collection(db, 'users', uid, 'withdrawals'), limit(30))).then(async (idxSnap) => {
          const docs = await Promise.all(
            idxSnap.docs.map((d) => getDoc(doc(db, 'withdrawals', d.id)).catch(() => null))
          );
          return docs.filter((d): d is QueryDocumentSnapshot<DocumentData> => d !== null && d.exists());
        })
      : getDocs(query(collection(db, 'withdrawals'), where('userId', '==', uid), limit(30))).then(
          (snap) => snap.docs
        );

    const [txSnap, wdDocs] = await Promise.all([txPromise, wdDocsPromise]);

    const transactions: TransactionRecord[] = txSnap.docs
      .map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        return {
          id: d.id,
          userId: data.userId,
          type: data.type,
          amount: Number(data.amount || 0),
          title: String(data.title || ''),
          icon: String(data.icon || '💰'),
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const withdrawals: WithdrawalRecord[] = wdDocs
      .map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        const amount = Number(data.amount || 0);
        const fee = data.fee !== undefined ? Number(data.fee || 0) : 0;
        const totalAmount =
          data.totalAmount !== undefined ? Number(data.totalAmount || amount) : roundMoney(amount + fee);
        return {
          id: d.id,
          userId: data.userId,
          userName: String(data.userName || ''),
          method: data.method as PaymentMethod,
          accountNumber: typeof data.accountNumber === 'string' ? data.accountNumber : null,
          maskedNumber: String(data.maskedNumber || '***'),
          encryptedAccount: String(data.encryptedAccount || ''),
          amount,
          fee,
          totalAmount,
          status: data.status as WithdrawalStatus,
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    return { transactions, withdrawals };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/activity`);
  }
}

export async function performDailyCheckin(uid: string, account: UserAccount): Promise<number> {
  return enqueueWalletOp(uid, async () => {
    const userRef = doc(db, 'users', uid);
    const today = todayKey();
    const yest = yesterdayKey();
    const fallbackEmail = auth.currentUser?.email || `${uid}@takadear.app`;
    let freshAccount = account;
    try {
      const repaired = await repairLegacyUserDocIfNeeded(
        userRef,
        uid,
        fallbackEmail,
        today,
        account.name || auth.currentUser?.displayName || undefined
      );
      if (repaired) {
        freshAccount = repaired;
      }
    } catch (repairErr) {
      if (isPermissionDeniedError(repairErr)) {
        handleFirestoreError(repairErr, OperationType.UPDATE, `users/${uid}`);
      }
    }
    const preview = calculateNextStreak(
      freshAccount.streakLast ?? null,
      Math.trunc(Number(freshAccount.streakCount || 0)),
      today,
      yest
    );
    if (preview.alreadyChecked) {
      throw new Error('আজকের চেক-ইন ইতিমধ্যেই সম্পন্ন হয়েছে');
    }

    const receipt = await signRewardReceipt({
      action: 'checkin',
      amount: preview.reward,
      streakDay: preview.nextCount,
    });

    const txRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));
    let lastCheckedRaw: Record<string, unknown> | null = null;

    try {
      const txRes = await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('ব্যবহারকারী পাওয়া যায়নি');
        lastCheckedRaw = snap.data() as Record<string, unknown>;
        const u = lastCheckedRaw as unknown as UserAccount;
        if (u.suspended) throw new Error('আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে');

        const result = calculateNextStreak(
          u.streakLast ?? null,
          Math.trunc(Number(u.streakCount || 0)),
          today,
          yest
        );
        if (result.alreadyChecked) {
          throw new Error('আজকের চেক-ইন ইতিমধ্যেই সম্পন্ন হয়েছে');
        }
        if (result.reward !== preview.reward) {
          throw new Error('চেক-ইন তথ্য আপডেট হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন');
        }

        const base = normalizeDailyCounters(u, today);
        const nextWallet = computeRewardCreditState(
          Number(base.balance || 0),
          Number(base.totalEarned || 0),
          Number(base.dailyTodayEarn || 0),
          result.reward
        );

        tx.update(userRef, {
          streakLast: today,
          streakCount: Math.trunc(result.nextCount),
          balance: nextWallet.balance,
          totalEarned: nextWallet.totalEarned,
          dailyTodayEarn: nextWallet.dailyTodayEarn,
          todayEarning: nextWallet.dailyTodayEarn,
          dailyDate: today,
          ...(u.dailyDate !== today
            ? {
                dailySpins: 0,
                dailyAds: 0,
                dailyTasks: {},
              }
            : {}),
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: uid,
          type: 'in',
          amount: result.reward,
          title: `দৈনিক চেক-ইন (দিন ${result.nextCount})`,
          icon: '📅',
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
        });
        return {
          reward: result.reward,
          streakDay: result.nextCount,
          balance: nextWallet.balance,
          userName: u.name,
          refCode: u.refCode,
        };
      });
      void notifyTelegramEvent({
        type: 'checkin',
        userName: txRes.userName,
        refCode: txRes.refCode,
        streakDay: txRes.streakDay,
        amount: txRes.reward,
        balance: txRes.balance,
      });
      return txRes.reward;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('ইতিমধ্যেই সম্পন্ন') ||
          err.message.includes('সাসপেন্ড') ||
          err.message.includes('পাওয়া যায়নি') ||
          err.message.includes('চেক-ইন তথ্য'))
      ) {
        throw err;
      }
      if (isPermissionDeniedError(err)) {
        logUserRuleDiagnostic('performDailyCheckin', uid, lastCheckedRaw, {
          reward: preview.reward,
          today,
        });
      }
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  });
}

export async function performAdWatchReward(
  uid: string,
  account: UserAccount,
  adSessionToken: string,
  watchSeconds: number
): Promise<{ reward: number; dailyAds: number }> {
  return enqueueWalletOp(uid, async () => {
    const userRef = doc(db, 'users', uid);
    const today = todayKey();
    const fallbackEmail = auth.currentUser?.email || `${uid}@takadear.app`;
    let freshAccount = account;
    try {
      const repaired = await repairLegacyUserDocIfNeeded(
        userRef,
        uid,
        fallbackEmail,
        today,
        account.name || auth.currentUser?.displayName || undefined
      );
      if (repaired) {
        freshAccount = repaired;
      }
    } catch (repairErr) {
      if (isPermissionDeniedError(repairErr)) {
        handleFirestoreError(repairErr, OperationType.UPDATE, `users/${uid}`);
      }
    }

    if (freshAccount.suspended) {
      throw new Error('আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে');
    }
    const previewBase = normalizeDailyCounters(freshAccount, today);
    if (Number(previewBase.dailyAds || 0) >= MAX_DAILY_ADS) {
      throw new Error(`আজকের সর্বোচ্চ ${toBn(MAX_DAILY_ADS)}টি অ্যাড দেখা সম্পন্ন হয়েছে`);
    }

    const receipt = await signRewardReceipt({
      action: 'ad_watch',
      amount: AD_REWARD_BDT,
      adSessionToken,
      watchSeconds,
    });

    const txRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));
    let lastCheckedRaw: Record<string, unknown> | null = null;

    try {
      const txRes = await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('ব্যবহারকারী পাওয়া যায়নি');
        lastCheckedRaw = snap.data() as Record<string, unknown>;
        const u = lastCheckedRaw as unknown as UserAccount;
        if (u.suspended) throw new Error('আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে');

        const base = normalizeDailyCounters(u, today);
        const currentAds = Math.trunc(Number(base.dailyAds || 0));
        if (currentAds >= MAX_DAILY_ADS) {
          throw new Error(`আজকের সর্বোচ্চ ${toBn(MAX_DAILY_ADS)}টি অ্যাড দেখা সম্পন্ন হয়েছে`);
        }

        const nextDailyAds = currentAds + 1;
        const nextWallet = computeRewardCreditState(
          Number(base.balance || 0),
          Number(base.totalEarned || 0),
          Number(base.dailyTodayEarn || 0),
          AD_REWARD_BDT
        );

        tx.update(userRef, {
          balance: nextWallet.balance,
          totalEarned: nextWallet.totalEarned,
          dailyDate: today,
          dailyAds: nextDailyAds,
          dailyTodayEarn: nextWallet.dailyTodayEarn,
          todayEarning: nextWallet.dailyTodayEarn,
          ...(u.dailyDate !== today
            ? {
                dailySpins: 0,
                dailyTasks: {},
              }
            : {}),
          updatedAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: uid,
          type: 'in',
          amount: AD_REWARD_BDT,
          title: `অ্যাড দেখে আয় (#${toBn(nextDailyAds)})`,
          icon: '📺',
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
        });

        return {
          reward: AD_REWARD_BDT,
          dailyAds: nextDailyAds,
          balance: nextWallet.balance,
          userName: u.name,
          refCode: u.refCode,
        };
      });

      void notifyTelegramEvent({
        type: 'ad_watch',
        userName: txRes.userName,
        refCode: txRes.refCode,
        count: txRes.dailyAds,
        amount: txRes.reward,
        balance: txRes.balance,
      });

      return {
        reward: txRes.reward,
        dailyAds: txRes.dailyAds,
      };
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('সর্বোচ্চ') ||
          err.message.includes('সাসপেন্ড') ||
          err.message.includes('পাওয়া যায়নি'))
      ) {
        throw err;
      }
      if (isPermissionDeniedError(err)) {
        logUserRuleDiagnostic('performAdWatchReward', uid, lastCheckedRaw, {
          reward: AD_REWARD_BDT,
          today,
        });
      }
      handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
    }
  });
}

export async function submitEncryptedWithdrawal(
  uid: string,
  account: UserAccount,
  method: PaymentMethod,
  accountNumber: string,
  amount: number
): Promise<WithdrawalRecord> {
  return enqueueWalletOp(uid, async () => {
    if (method !== 'bKash') {
      throw new Error('বর্তমানে শুধুমাত্র বিকাশ (bKash) এর মাধ্যমে উত্তোলন করা যাবে');
    }

    const liveWithdrawalSettings = await fetchWithdrawalSettings();
    const { payoutAmount, fee, totalDeducted } = calculateWithdrawalTotal(amount, liveWithdrawalSettings);
    const preErr = validateWithdrawal(accountNumber, payoutAmount, account.balance, fee);
    if (preErr) {
      throw new Error(preErr);
    }
    if (Math.trunc(Number(account.referrals || 0)) < MIN_WITHDRAW_REFERRALS) {
      throw new Error(
        `উইথড্র করার জন্য কমপক্ষে ${toBn(MIN_WITHDRAW_REFERRALS)}টি সফল রেফার প্রয়োজন (বর্তমান: ${toBn(Math.max(0, Math.trunc(Number(account.referrals || 0))))}টি)`
      );
    }

    const encryptedRes = await encryptFieldOnServer('wallet_number', accountNumber);
    const receipt = await signRewardReceipt({
      action: 'withdrawal',
      amount: totalDeducted,
      method: 'bKash',
    });

    const withdrawalId = makeDocId('wd');
    const userRef = doc(db, 'users', uid);
    const wdRef = doc(db, 'withdrawals', withdrawalId);
    const txRef = doc(db, 'users', uid, 'transactions', makeDocId('tx'));

    let resolvedName = account.name;
    let resolvedRefCode = account.refCode;
    let resolvedBalance = account.balance;

    try {
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(userRef);
        if (!snap.exists()) throw new Error('ব্যবহারকারী পাওয়া যায়নি');
        const u = snap.data() as UserAccount;
        if (u.suspended) throw new Error('আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে');

        const serverErr = validateWithdrawal(accountNumber, payoutAmount, u.balance, fee);
        if (serverErr) {
          throw new Error(serverErr);
        }
        const activeReferrals = Math.max(0, Math.trunc(Number(u.referrals || 0)));
        if (activeReferrals < MIN_WITHDRAW_REFERRALS) {
          throw new Error(
            `উইথড্র করার জন্য কমপক্ষে ${toBn(MIN_WITHDRAW_REFERRALS)}টি সফল রেফার প্রয়োজন (বর্তমান: ${toBn(activeReferrals)}টি)`
          );
        }

        const nextWallet = computeNextWalletState(u.balance, u.totalEarned, -totalDeducted);
        resolvedName = u.name;
        resolvedRefCode = u.refCode;
        resolvedBalance = nextWallet.balance;

        tx.update(userRef, {
          balance: nextWallet.balance,
          updatedAt: serverTimestamp(),
        });
        tx.set(wdRef, {
          userId: uid,
          userName: u.name,
          method: 'bKash',
          accountNumber: accountNumber.trim(),
          maskedNumber: encryptedRes.masked,
          encryptedAccount: encryptedRes.encrypted,
          amount: payoutAmount,
          fee,
          totalAmount: totalDeducted,
          status: 'প্রসেসিং',
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', uid, 'withdrawals', withdrawalId), {
          withdrawalId,
          userId: uid,
          createdAt: serverTimestamp(),
        });
        tx.set(txRef, {
          userId: uid,
          type: 'out',
          amount: totalDeducted,
          title:
            fee > 0
              ? `bKash উত্তোলন (৳${fmtAmount(payoutAmount)} + ফি ৳${fmtAmount(fee)})`
              : `bKash উত্তোলন (${encryptedRes.masked})`,
          icon: '🏦',
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
        });
      });
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('ব্যালেন্স') ||
          err.message.includes('উত্তোলন') ||
          err.message.includes('সফল রেফার') ||
          err.message.includes('বিকাশ') ||
          err.message.includes('মোবাইল') ||
          err.message.includes('সাসপেন্ড') ||
          err.message.includes('পাওয়া যায়নি'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `withdrawals/${withdrawalId}`);
    }

    void notifyTelegramEvent({
      type: 'withdrawal_request',
      userName: resolvedName,
      refCode: resolvedRefCode,
      method: 'bKash',
      maskedNumber: encryptedRes.masked,
      amount: payoutAmount,
      balance: resolvedBalance,
      receiptId: receipt.receiptId,
    });

    return {
      id: withdrawalId,
      userId: uid,
      userName: resolvedName,
      method: 'bKash',
      accountNumber: accountNumber.trim(),
      maskedNumber: encryptedRes.masked,
      encryptedAccount: encryptedRes.encrypted,
      amount: payoutAmount,
      fee,
      totalAmount: totalDeducted,
      status: 'প্রসেসিং',
      receiptId: receipt.receiptId,
      receiptSignature: receipt.receiptSignature,
      createdAtMs: Date.now(),
      dateLabel: formatBnDate(new Date()),
    };
  });
}

export async function updateUserTheme(uid: string, theme: ThemeMode): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// ===== Gmail, Facebook & Instagram Account Sell Tasks =====
function parseAccountSellSettings(d?: Record<string, unknown> | null): AccountSellSettingsConfig {
  if (!d) return { ...DEFAULT_ACCOUNT_SELL_SETTINGS };
  return {
    gmailEnabled: typeof d.gmailEnabled === 'boolean' ? d.gmailEnabled : true,
    gmailPrice: Number(d.gmailPrice || DEFAULT_ACCOUNT_SELL_SETTINGS.gmailPrice),
    gmailPassword: String(d.gmailPassword || ''),
    gmailNote: String(d.gmailNote || DEFAULT_ACCOUNT_SELL_SETTINGS.gmailNote),
    facebookEnabled: typeof d.facebookEnabled === 'boolean' ? d.facebookEnabled : true,
    facebookPrice: Number(d.facebookPrice || DEFAULT_ACCOUNT_SELL_SETTINGS.facebookPrice),
    facebookPassword: String(d.facebookPassword || ''),
    facebookNote: String(d.facebookNote || DEFAULT_ACCOUNT_SELL_SETTINGS.facebookNote),
    instagramEnabled: typeof d.instagramEnabled === 'boolean' ? d.instagramEnabled : true,
    instagramPrice: Number(d.instagramPrice || DEFAULT_ACCOUNT_SELL_SETTINGS.instagramPrice),
    instagramPassword: String(d.instagramPassword || ''),
    instagramNote: String(d.instagramNote || DEFAULT_ACCOUNT_SELL_SETTINGS.instagramNote),
  };
}

export async function fetchAccountSellSettings(): Promise<AccountSellSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, 'taskSettings', 'account_sell'));
    if (!snap.exists()) {
      return { ...DEFAULT_ACCOUNT_SELL_SETTINGS };
    }
    return parseAccountSellSettings(snap.data() as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_ACCOUNT_SELL_SETTINGS };
  }
}

export function subscribeAccountSellSettings(
  onSettings: (settings: AccountSellSettingsConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'taskSettings', 'account_sell'),
    (snap) => {
      if (!snap.exists()) {
        onSettings({ ...DEFAULT_ACCOUNT_SELL_SETTINGS });
        return;
      }
      onSettings(parseAccountSellSettings(snap.data() as Record<string, unknown>));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function adminSaveAccountSellSettings(
  settings: AccountSellSettingsConfig
): Promise<void> {
  try {
    await setDoc(doc(db, 'taskSettings', 'account_sell'), {
      gmailEnabled: Boolean(settings.gmailEnabled),
      gmailPrice: Number(settings.gmailPrice),
      gmailPassword: settings.gmailPassword.trim().slice(0, 120),
      gmailNote: settings.gmailNote.trim().slice(0, 240),
      facebookEnabled: Boolean(settings.facebookEnabled),
      facebookPrice: Number(settings.facebookPrice),
      facebookPassword: settings.facebookPassword.trim().slice(0, 120),
      facebookNote: settings.facebookNote.trim().slice(0, 240),
      instagramEnabled: Boolean(settings.instagramEnabled),
      instagramPrice: Number(settings.instagramPrice),
      instagramPassword: settings.instagramPassword.trim().slice(0, 120),
      instagramNote: settings.instagramNote.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'taskSettings/account_sell');
  }
}

// ===== Referral Settings & Conditions =====
function parseReferralSettings(d?: Record<string, unknown> | null): ReferralSettingsConfig {
  if (!d) return { ...DEFAULT_REFERRAL_SETTINGS };
  const rawReferrer = Number(d.referrerBonus);
  const rawFriend = Number(d.friendBonus);
  const rawMinTasks = Number(d.minTasks);
  return {
    referrerBonus:
      Number.isFinite(rawReferrer) && rawReferrer >= 0.5 && rawReferrer <= 500
        ? roundMoney(rawReferrer)
        : DEFAULT_REFERRAL_SETTINGS.referrerBonus,
    friendBonus:
      Number.isFinite(rawFriend) && rawFriend >= 0 && rawFriend <= 500
        ? roundMoney(rawFriend)
        : DEFAULT_REFERRAL_SETTINGS.friendBonus,
    minTasks:
      Number.isInteger(rawMinTasks) && rawMinTasks >= 1 && rawMinTasks <= 50
        ? rawMinTasks
        : DEFAULT_REFERRAL_SETTINGS.minTasks,
    conditionNote:
      typeof d.conditionNote === 'string' && d.conditionNote.trim()
        ? d.conditionNote.trim().slice(0, 300)
        : DEFAULT_REFERRAL_SETTINGS.conditionNote,
    referralDomain:
      typeof d.referralDomain === 'string'
        ? normalizeReferralDomain(d.referralDomain).slice(0, 200)
        : '',
  };
}

export async function fetchReferralSettings(): Promise<ReferralSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, 'taskSettings', 'referral_settings'));
    if (!snap.exists()) {
      return { ...DEFAULT_REFERRAL_SETTINGS };
    }
    return parseReferralSettings(snap.data() as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_REFERRAL_SETTINGS };
  }
}

export function subscribeReferralSettings(
  onSettings: (settings: ReferralSettingsConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'taskSettings', 'referral_settings'),
    (snap) => {
      if (!snap.exists()) {
        onSettings({ ...DEFAULT_REFERRAL_SETTINGS });
      } else {
        onSettings(parseReferralSettings(snap.data() as Record<string, unknown>));
      }
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function adminSaveReferralSettings(
  settings: ReferralSettingsConfig
): Promise<void> {
  try {
    await setDoc(doc(db, 'taskSettings', 'referral_settings'), {
      referrerBonus: roundMoney(Number(settings.referrerBonus)),
      friendBonus: roundMoney(Number(settings.friendBonus)),
      minTasks: Math.round(Number(settings.minTasks)),
      conditionNote: (settings.conditionNote || '').trim().slice(0, 300),
      referralDomain: normalizeReferralDomain(settings.referralDomain).slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'taskSettings/referral_settings');
  }
}

// ===== Withdrawal Fee Settings =====
function parseWithdrawalSettings(d?: Record<string, unknown> | null): WithdrawalSettingsConfig {
  if (!d) return { ...DEFAULT_WITHDRAWAL_SETTINGS };
  const feeType = d.feeType === 'percent' ? 'percent' : 'fixed';
  const rawVal = Number(d.feeValue);
  const maxVal = feeType === 'percent' ? 50 : 1000;
  return {
    feeType,
    feeValue:
      Number.isFinite(rawVal) && rawVal >= 0 && rawVal <= maxVal
        ? roundMoney(rawVal)
        : DEFAULT_WITHDRAWAL_SETTINGS.feeValue,
  };
}

export async function fetchWithdrawalSettings(): Promise<WithdrawalSettingsConfig> {
  try {
    const snap = await getDoc(doc(db, 'taskSettings', 'withdrawal_settings'));
    if (!snap.exists()) {
      return { ...DEFAULT_WITHDRAWAL_SETTINGS };
    }
    return parseWithdrawalSettings(snap.data() as Record<string, unknown>);
  } catch {
    return { ...DEFAULT_WITHDRAWAL_SETTINGS };
  }
}

export function subscribeWithdrawalSettings(
  onSettings: (settings: WithdrawalSettingsConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'taskSettings', 'withdrawal_settings'),
    (snap) => {
      if (!snap.exists()) {
        onSettings({ ...DEFAULT_WITHDRAWAL_SETTINGS });
      } else {
        onSettings(parseWithdrawalSettings(snap.data() as Record<string, unknown>));
      }
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function adminSaveWithdrawalSettings(
  settings: WithdrawalSettingsConfig
): Promise<void> {
  try {
    await setDoc(doc(db, 'taskSettings', 'withdrawal_settings'), {
      feeType: settings.feeType === 'percent' ? 'percent' : 'fixed',
      feeValue: roundMoney(Math.max(0, Number(settings.feeValue || 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'taskSettings/withdrawal_settings');
  }
}

export async function submitAccountForSale(params: {
  uid: string;
  account: UserAccount;
  platform: AccountPlatform;
  identifier: string;
  password: string;
  twoFactorKey?: string;
  note?: string;
}): Promise<AccountSubmissionRecord> {
  const { uid, account, platform, identifier, password, twoFactorKey, note } = params;
  const liveSellCfg = await fetchAccountSellSettings();
  const isEnabled =
    platform === 'gmail'
      ? liveSellCfg.gmailEnabled
      : platform === 'facebook'
        ? liveSellCfg.facebookEnabled
        : liveSellCfg.instagramEnabled;
  if (!isEnabled) {
    throw new Error('এই কাজটি বর্তমানে বন্ধ আছে — শীঘ্রই আসছে');
  }
  const officialPrice = roundMoney(
    platform === 'gmail'
      ? liveSellCfg.gmailPrice
      : platform === 'facebook'
        ? liveSellCfg.facebookPrice
        : liveSellCfg.instagramPrice
  );

  const cleanTwoFactorKey = twoFactorKey?.trim() ? twoFactorKey.trim().slice(0, 200) : null;
  const payloadJson = JSON.stringify({
    identifier: identifier.trim(),
    password: password.trim(),
    ...(cleanTwoFactorKey ? { twoFactorKey: cleanTwoFactorKey } : {}),
    note: note?.trim() || '',
  });
  const encryptedRes = await encryptFieldOnServer('credentials', payloadJson);
  const receipt = await signRewardReceipt({
    action: 'account_submit',
    amount: officialPrice,
    platform,
  });

  const subId = makeDocId('sub');
  const cleanIdentifier = identifier.trim().slice(0, 120);
  const cleanPassword = password.trim().slice(0, 120);
  const cleanSubNote = note?.trim() ? note.trim().slice(0, 1000) : null;
  const maskedIdentifier = maskAccountIdentifier(cleanIdentifier);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'accountSubmissions', subId), {
      userId: uid,
      userName: account.name,
      platform,
      identifier: cleanIdentifier,
      password: cleanPassword,
      twoFactorKey: cleanTwoFactorKey,
      note: cleanSubNote,
      maskedIdentifier,
      encryptedCredentials: encryptedRes.encrypted,
      amount: officialPrice,
      status: 'পেন্ডিং',
      adminNote: null,
      receiptId: receipt.receiptId,
      receiptSignature: receipt.receiptSignature,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', uid, 'accountSubmissions', subId), {
      submissionId: subId,
      userId: uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `accountSubmissions/${subId}`);
  }

  void notifyTelegramEvent({
    type: 'account_submission',
    userName: account.name,
    refCode: account.refCode,
    platform,
    maskedIdentifier,
    amount: officialPrice,
  });

  return {
    id: subId,
    userId: uid,
    userName: account.name,
    platform,
    identifier: cleanIdentifier,
    password: cleanPassword,
    twoFactorKey: cleanTwoFactorKey,
    note: cleanSubNote,
    maskedIdentifier,
    encryptedCredentials: encryptedRes.encrypted,
    amount: officialPrice,
    status: 'পেন্ডিং',
    adminNote: null,
    receiptId: receipt.receiptId,
    receiptSignature: receipt.receiptSignature,
    createdAtMs: Date.now(),
    dateLabel: formatBnDate(new Date()),
  };
}

export async function fetchUserAccountSubmissions(uid: string): Promise<AccountSubmissionRecord[]> {
  try {
    const subDocs = isTelegramActorUid(uid)
      ? await getDocs(query(collection(db, 'users', uid, 'accountSubmissions'), limit(50))).then(
          async (idxSnap) => {
            const docs = await Promise.all(
              idxSnap.docs.map((d) => getDoc(doc(db, 'accountSubmissions', d.id)).catch(() => null))
            );
            return docs.filter((d): d is QueryDocumentSnapshot<DocumentData> => d !== null && d.exists());
          }
        )
      : await getDocs(
          query(collection(db, 'accountSubmissions'), where('userId', '==', uid), limit(50))
        ).then((snap) => snap.docs);
    return subDocs
      .map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        return {
          id: d.id,
          userId: String(data.userId || ''),
          userName: String(data.userName || ''),
          platform: data.platform as AccountPlatform,
          identifier: typeof data.identifier === 'string' ? data.identifier : null,
          password: typeof data.password === 'string' ? data.password : null,
          twoFactorKey: typeof data.twoFactorKey === 'string' ? data.twoFactorKey : null,
          note: typeof data.note === 'string' ? data.note : null,
          maskedIdentifier: String(data.maskedIdentifier || '***'),
          encryptedCredentials: String(data.encryptedCredentials || ''),
          amount: Number(data.amount || 0),
          status: data.status as AccountSubmissionStatus,
          adminNote: data.adminNote ? String(data.adminNote) : null,
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'accountSubmissions');
  }
}

// ===== Admin Operations =====
export interface AdminDashboardData {
  users: UserAccount[];
  withdrawals: WithdrawalRecord[];
  recentTransactions: Array<TransactionRecord & { userName: string }>;
  submissions: AccountSubmissionRecord[];
  referralClaims: ReferralClaimRecord[];
  redeemCodes: RedeemCodeRecord[];
  redeemClaims: RedeemClaimRecord[];
  accountSellSettings: AccountSellSettingsConfig;
  referralSettings: ReferralSettingsConfig;
  withdrawalSettings: WithdrawalSettingsConfig;
}

export async function fetchAdminDashboardData(): Promise<AdminDashboardData> {
  try {
    const [
      usersSnap,
      wdSnap,
      subSnap,
      claimsSnap,
      accountSellSettings,
      referralSettings,
      withdrawalSettings,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(300))),
      getDocs(query(collection(db, 'withdrawals'), limit(150))),
      getDocs(query(collection(db, 'accountSubmissions'), limit(150))),
      getDocs(query(collection(db, 'referralClaims'), limit(200))),
      fetchAccountSellSettings(),
      fetchReferralSettings(),
      fetchWithdrawalSettings(),
    ]);

    const rawUsers = usersSnap.docs.map((d) => d.data() as UserAccount);
    const vaultResults = await Promise.allSettled(
      rawUsers.map((u) => getDoc(doc(db, 'users', u.uid, 'private', 'vault')))
    );

    const maskedByUid = new Map<string, string>();
    const emailByUid = new Map<string, string>();
    const phoneByUid = new Map<string, string>();
    const vaultMetaByUid = new Map<
      string,
      {
        registrationIp: string | null;
        currentIp: string | null;
        loginIps: string[];
        lastIpUpdatedAtMs: number;
      }
    >();
    const decryptQueue: Array<{ id: string; encrypted: string }> = [];
    vaultResults.forEach((res, idx) => {
      const uid = rawUsers[idx]?.uid;
      if (!uid || res.status !== 'fulfilled' || !res.value.exists()) return;
      const v = res.value.data() as Partial<UserPrivateVault>;
      if (v.emailMasked) {
        maskedByUid.set(uid, String(v.emailMasked));
      }
      if (typeof v.email === 'string' && v.email.trim() && !isInternalTelegramAuthEmail(v.email)) {
        emailByUid.set(uid, v.email.trim());
      } else if (v.encryptedEmail && !isInternalTelegramAuthEmail(v.email)) {
        decryptQueue.push({ id: uid, encrypted: String(v.encryptedEmail) });
      }
      if (typeof v.phone === 'string' && v.phone.trim()) {
        phoneByUid.set(uid, v.phone.trim());
      } else if (v.encryptedPhone) {
        decryptQueue.push({ id: `phone:${uid}`, encrypted: String(v.encryptedPhone) });
      }
      const loginIps = Array.isArray(v.loginIps)
        ? v.loginIps.filter((ip): ip is string => typeof ip === 'string' && ip.trim().length > 0)
        : [];
      const regIp = typeof v.registrationIp === 'string' && v.registrationIp.trim() ? v.registrationIp.trim() : null;
      const curIp = typeof v.currentIp === 'string' && v.currentIp.trim() ? v.currentIp.trim() : null;
      const ipMs = v.lastIpUpdatedAt ? timestampToMs(v.lastIpUpdatedAt) : 0;
      vaultMetaByUid.set(uid, {
        registrationIp: regIp,
        currentIp: curIp,
        loginIps,
        lastIpUpdatedAtMs: ipMs,
      });
    });

    for (const d of wdSnap.docs) {
      const wdData = d.data();
      if (
        (typeof wdData.accountNumber !== 'string' || !wdData.accountNumber.trim()) &&
        typeof wdData.encryptedAccount === 'string' &&
        wdData.encryptedAccount.trim()
      ) {
        decryptQueue.push({ id: `wd:${d.id}`, encrypted: wdData.encryptedAccount });
      }
    }

    for (const d of subSnap.docs) {
      const subData = d.data();
      if (
        (typeof subData.identifier !== 'string' || !subData.identifier.trim()) &&
        typeof subData.encryptedCredentials === 'string' &&
        subData.encryptedCredentials.trim()
      ) {
        decryptQueue.push({ id: `sub:${d.id}`, encrypted: subData.encryptedCredentials });
      }
    }

    const decryptedMap: Record<string, string | null> = {};
    if (decryptQueue.length > 0) {
      for (let i = 0; i < decryptQueue.length; i += 400) {
        const chunk = decryptQueue.slice(i, i + 400);
        try {
          const chunkResults = await decryptBatchOnServer(chunk);
          Object.assign(decryptedMap, chunkResults);
        } catch {
          // Preserve partial results if a batch fails
        }
      }
    }

    const users: UserAccount[] = rawUsers
      .map((u) => {
        const createdAtMs = u.createdAt ? timestampToMs(u.createdAt) : 0;
        const updatedAtMs = u.updatedAt ? timestampToMs(u.updatedAt) : 0;
        const lastActiveAtMs = u.lastActiveAt ? timestampToMs(u.lastActiveAt) : 0;
        const vaultMeta = vaultMetaByUid.get(u.uid);
        const rawDecryptedEmail = emailByUid.get(u.uid) || decryptedMap[u.uid] || null;
        const isTgUser =
          u.authType === 'telegram' ||
          u.uid.startsWith('tg_') ||
          isInternalTelegramAuthEmail(rawDecryptedEmail);
        const cleanEmail =
          isTgUser || isInternalTelegramAuthEmail(rawDecryptedEmail) ? null : rawDecryptedEmail;
        const rawMasked = maskedByUid.get(u.uid) || null;
        const cleanMasked = isTgUser
          ? (rawMasked && !isInternalTelegramAuthEmail(rawMasked)
              ? rawMasked
              : formatTelegramMaskedLabel(u.telegramId || u.uid.replace(/^tg_/, ''), u.username))
          : rawMasked;
        return {
          ...u,
          authType: isTgUser ? ('telegram' as const) : (u.authType || 'email'),
          email: cleanEmail,
          emailMasked: cleanMasked,
          phone: phoneByUid.get(u.uid) || decryptedMap[`phone:${u.uid}`] || null,
          registrationIp: vaultMeta?.registrationIp || null,
          currentIp: vaultMeta?.currentIp || null,
          loginIps: vaultMeta?.loginIps || [],
          lastIpUpdatedAtMs: vaultMeta?.lastIpUpdatedAtMs || 0,
          lastIpUpdatedAtLabel: vaultMeta?.lastIpUpdatedAtMs
            ? formatBnDate(new Date(vaultMeta.lastIpUpdatedAtMs))
            : undefined,
          lastActiveAtMs,
          createdAtMs,
          updatedAtMs,
          createdAtLabel: createdAtMs ? formatBnDate(new Date(createdAtMs)) : 'অজানা',
          updatedAtLabel: updatedAtMs ? formatBnDate(new Date(updatedAtMs)) : 'অজানা',
        };
      })
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));

    const redeemCodes: RedeemCodeRecord[] = [];
    const redeemClaims: RedeemClaimRecord[] = [];

    const userLookup = new Map<string, UserAccount>();
    const userLookupByRefCode = new Map<string, UserAccount>();
    for (const u of users) {
      userLookup.set(u.uid, u);
      if (u.refCode) {
        userLookupByRefCode.set(u.refCode.trim().toUpperCase(), u);
      }
    }

    const referralClaimsByUid = new Map<string, ReferralClaimRecord>();
    for (const d of claimsSnap.docs) {
      const mapped = mapReferralClaim(d.id, d.data() as Record<string, unknown>);
      const referredUser = userLookup.get(mapped.referredUid);
      referralClaimsByUid.set(mapped.referredUid, {
        ...mapped,
        referredName:
          mapped.referredName !== 'আমন্ত্রিত বন্ধু'
            ? mapped.referredName
            : referredUser?.name || mapped.referredName,
        referredEmailMasked:
          mapped.referredEmailMasked !== '***'
            ? mapped.referredEmailMasked
            : referredUser?.emailMasked || '***',
      });
    }

    // Backfill display & missing Firestore referralClaims docs for legacy referredBy users
    const missingClaimUsers = users.filter(
      (u) => Boolean(u.referredBy) && !referralClaimsByUid.has(u.uid)
    );
    if (missingClaimUsers.length > 0) {
      await Promise.allSettled(
        missingClaimUsers.slice(0, 20).map(async (u) => {
          const code = String(u.referredBy || '').trim().toUpperCase();
          if (!code) return;
          const refOwner = userLookupByRefCode.get(code);
          let referrerUid = refOwner && refOwner.uid !== u.uid ? refOwner.uid : '';
          let codeExistsInDb = false;
          try {
            const codeSnap = await getDoc(doc(db, 'referralCodes', code));
            if (codeSnap.exists()) {
              codeExistsInDb = true;
              const ownerId = String((codeSnap.data() as { ownerId?: string })?.ownerId || '');
              if (ownerId && ownerId !== u.uid) {
                referrerUid = ownerId;
              }
            }
          } catch {
            // Fall back to userLookupByRefCode
          }
          if (!referrerUid) return;

          const maskedMail =
            u.emailMasked || (u.email ? maskEmail(u.email) : '***');
          const createdMs = u.createdAtMs || Date.now();
          const minTasks = Math.max(1, Math.round(referralSettings.minTasks));
          const displayItem: ReferralClaimRecord = {
            id: u.uid,
            referredUid: u.uid,
            referrerUid,
            refCode: code,
            referredName: u.name || 'আমন্ত্রিত বন্ধু',
            referredEmailMasked: maskedMail,
            approvedTasksCount: 0,
            amount: roundMoney(referralSettings.referrerBonus),
            friendAmount: roundMoney(referralSettings.friendBonus),
            minTasks,
            qualified: false,
            friendClaimed: false,
            status: 'pending',
            displayStatus: 'পেন্ডিং',
            createdAtMs: createdMs,
            dateLabel: formatBnDate(new Date(createdMs)),
          };
          referralClaimsByUid.set(u.uid, displayItem);

          if (codeExistsInDb) {
            try {
              await setDoc(doc(db, 'referralClaims', u.uid), {
                referredUid: u.uid,
                referrerUid,
                refCode: code,
                referredName: displayItem.referredName,
                referredEmailMasked: displayItem.referredEmailMasked,
                approvedTasksCount: 0,
                amount: displayItem.amount,
                friendAmount: displayItem.friendAmount,
                minTasks: displayItem.minTasks,
                qualified: false,
                friendClaimed: false,
                status: 'pending',
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await setDoc(doc(db, 'users', referrerUid, 'referralClaims', u.uid), {
                referredUid: u.uid,
                referrerUid,
                createdAt: serverTimestamp(),
              }).catch(() => {});
            } catch {
              // Keep synthetic display even if backfill write is skipped
            }
          }
        })
      );
    }

    const referralClaims: ReferralClaimRecord[] = Array.from(referralClaimsByUid.values()).sort(
      (a, b) => b.createdAtMs - a.createdAtMs
    );

    const withdrawals: WithdrawalRecord[] = wdSnap.docs
      .map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        const amount = Number(data.amount || 0);
        const fee = data.fee !== undefined ? Number(data.fee || 0) : 0;
        const totalAmount =
          data.totalAmount !== undefined ? Number(data.totalAmount || amount) : roundMoney(amount + fee);
        const directNumber =
          typeof data.accountNumber === 'string' && data.accountNumber.trim()
            ? data.accountNumber.trim()
            : decryptedMap[`wd:${d.id}`] || null;
        return {
          id: d.id,
          userId: data.userId,
          userName: String(data.userName || ''),
          method: data.method as PaymentMethod,
          accountNumber: directNumber,
          maskedNumber: String(data.maskedNumber || '***'),
          encryptedAccount: String(data.encryptedAccount || ''),
          amount,
          fee,
          totalAmount,
          status: data.status as WithdrawalStatus,
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const submissions: AccountSubmissionRecord[] = subSnap.docs
      .map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        let resolvedIdentifier =
          typeof data.identifier === 'string' && data.identifier.trim() ? data.identifier.trim() : null;
        let resolvedPassword =
          typeof data.password === 'string' && data.password.trim() ? data.password.trim() : null;
        let resolvedTwoFactorKey =
          typeof data.twoFactorKey === 'string' && data.twoFactorKey.trim()
            ? data.twoFactorKey.trim()
            : null;
        let resolvedNote = typeof data.note === 'string' && data.note.trim() ? data.note.trim() : null;

        if (!resolvedIdentifier) {
          const decryptedRaw = decryptedMap[`sub:${d.id}`];
          if (decryptedRaw) {
            try {
              const parsed = JSON.parse(decryptedRaw) as {
                identifier?: string;
                password?: string;
                twoFactorKey?: string;
                note?: string;
              };
              resolvedIdentifier = parsed.identifier ? String(parsed.identifier) : null;
              resolvedPassword = parsed.password ? String(parsed.password) : null;
              resolvedTwoFactorKey = parsed.twoFactorKey ? String(parsed.twoFactorKey) : resolvedTwoFactorKey;
              resolvedNote = parsed.note ? String(parsed.note) : null;
            } catch {
              resolvedIdentifier = decryptedRaw;
            }
          }
        }

        return {
          id: d.id,
          userId: String(data.userId || ''),
          userName: String(data.userName || ''),
          platform: data.platform as AccountPlatform,
          identifier: resolvedIdentifier,
          password: resolvedPassword,
          twoFactorKey: resolvedTwoFactorKey,
          note: resolvedNote,
          maskedIdentifier: String(data.maskedIdentifier || '***'),
          encryptedCredentials: String(data.encryptedCredentials || ''),
          amount: Number(data.amount || 0),
          status: data.status as AccountSubmissionStatus,
          adminNote: data.adminNote ? String(data.adminNote) : null,
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);

    const txPromises = users.slice(0, 20).map(async (u) => {
      const tSnap = await getDocs(
        query(collection(db, 'users', u.uid, 'transactions'), orderBy('createdAt', 'desc'), limit(5))
      );
      return tSnap.docs.map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        return {
          id: d.id,
          userId: data.userId,
          userName: u.name,
          type: data.type as 'in' | 'out',
          amount: Number(data.amount || 0),
          title: String(data.title || ''),
          icon: String(data.icon || '💰'),
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      });
    });

    const recentTransactions = (await Promise.all(txPromises))
      .flat()
      .sort((a, b) => b.createdAtMs - a.createdAtMs)
      .slice(0, 30);

    return {
      users,
      withdrawals,
      recentTransactions,
      submissions,
      referralClaims,
      redeemCodes,
      redeemClaims,
      accountSellSettings,
      referralSettings,
      withdrawalSettings,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin/dashboard');
  }
}


export async function adminAdjustUserBalance(
  targetUid: string,
  delta: number,
  customNote?: string
): Promise<void> {
  const cleanDelta = roundMoney(delta);
  if (!Number.isFinite(cleanDelta) || cleanDelta === 0) {
    throw new Error('সঠিক টাকার পরিমাণ লিখুন');
  }

  const receipt = await signRewardReceipt({
    action: 'admin_adjust',
    amount: Math.abs(cleanDelta),
  });

  const userRef = doc(db, 'users', targetUid);
  const txRef = doc(db, 'users', targetUid, 'transactions', makeDocId('tx'));

  try {
    const txRes = await runTransaction(db, async (tx) => {
      const snap = await tx.get(userRef);
      if (!snap.exists()) throw new Error('ব্যবহারকারী পাওয়া যায়নি');

      const u = snap.data() as UserAccount;
      const nextWallet = computeNextWalletState(u.balance, u.totalEarned, cleanDelta);

      tx.update(userRef, {
        balance: nextWallet.balance,
        totalEarned: nextWallet.totalEarned,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: targetUid,
        type: cleanDelta >= 0 ? 'in' : 'out',
        amount: Math.abs(cleanDelta),
        title: customNote?.trim()
          ? customNote.trim().slice(0, 120)
          : cleanDelta >= 0
            ? 'অ্যাডমিন ক্রেডিট'
            : 'অ্যাডমিন ডেবিট',
        icon: '🛡️',
        receiptId: receipt.receiptId,
        receiptSignature: receipt.receiptSignature,
        createdAt: serverTimestamp(),
      });
      return {
        userName: u.name,
        nextBalance: nextWallet.balance,
      };
    });
    void notifyTelegramEvent({
      type: 'admin_adjust',
      targetUid,
      userName: txRes.userName,
      delta: cleanDelta,
      balance: txRes.nextBalance,
      note: customNote?.trim() || undefined,
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('পাওয়া যায়নি') || err.message.includes('শূন্যের নিচে'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function adminUpdateWithdrawalStatus(
  withdrawal: WithdrawalRecord,
  status: 'সম্পন্ন' | 'বাতিল'
): Promise<void> {
  const wdRef = doc(db, 'withdrawals', withdrawal.id);
  const userRef = doc(db, 'users', withdrawal.userId);
  const expectedRefund = roundMoney(
    Number(withdrawal.totalAmount ?? addMoney(withdrawal.amount, withdrawal.fee || 0))
  );
  const refundReceipt =
    status === 'বাতিল'
      ? await signRewardReceipt({
          action: 'admin_adjust',
          amount: expectedRefund,
        })
      : null;

  try {
    await runTransaction(db, async (tx) => {
      const wdSnap = await tx.get(wdRef);
      if (!wdSnap.exists()) throw new Error('উত্তোলন অনুরোধ পাওয়া যায়নি');
      const currentWd = wdSnap.data() as {
        status?: string;
        amount?: number;
        totalAmount?: number;
        method?: string;
      };
      if (currentWd.status !== 'প্রসেসিং') {
        throw new Error('এই উত্তোলন অনুরোধটি ইতিমধ্যেই প্রসেস করা হয়েছে');
      }

      if (status === 'সম্পন্ন') {
        tx.update(wdRef, {
          status: 'সম্পন্ন',
          updatedAt: serverTimestamp(),
        });
        return;
      }

      const refundAmount = roundMoney(
        Number(currentWd.totalAmount ?? currentWd.amount ?? expectedRefund)
      );
      const userSnap = await tx.get(userRef);

      tx.update(wdRef, {
        status: 'বাতিল',
        updatedAt: serverTimestamp(),
      });

      if (userSnap.exists() && refundReceipt) {
        const u = userSnap.data() as UserAccount;
        const nextBalance = addMoney(u.balance || 0, refundAmount);
        tx.update(userRef, {
          balance: nextBalance,
          updatedAt: serverTimestamp(),
        });
        tx.set(doc(db, 'users', withdrawal.userId, 'transactions', makeDocId('tx')), {
          userId: withdrawal.userId,
          type: 'in',
          amount: refundAmount,
          title: `উত্তোলন বাতিল ও রিফান্ড (${currentWd.method || withdrawal.method})`,
          icon: '↩️',
          receiptId: refundReceipt.receiptId,
          receiptSignature: refundReceipt.receiptSignature,
          createdAt: serverTimestamp(),
        });
      }
    });
    void notifyTelegramEvent({
      type: 'withdrawal_status',
      targetUid: withdrawal.userId,
      userName: withdrawal.userName,
      method: withdrawal.method,
      amount: roundMoney(withdrawal.amount),
      status,
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('ইতিমধ্যেই প্রসেস') || err.message.includes('পাওয়া যায়নি'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `withdrawals/${withdrawal.id}`);
  }
}


export async function adminDecryptWithdrawalNumber(
  encryptedAccount: string,
  ownerUid: string
): Promise<string> {
  return decryptFieldOnServer(encryptedAccount, ownerUid);
}

export async function adminDecryptSubmissionCredentials(
  encryptedCredentials: string,
  ownerUid: string
): Promise<{ identifier: string; password: string; twoFactorKey?: string; note?: string }> {
  const plain = await decryptFieldOnServer(encryptedCredentials, ownerUid);
  try {
    const parsed = JSON.parse(plain) as {
      identifier?: string;
      password?: string;
      twoFactorKey?: string;
      note?: string;
    };
    return {
      identifier: String(parsed.identifier || ''),
      password: String(parsed.password || ''),
      twoFactorKey: parsed.twoFactorKey ? String(parsed.twoFactorKey) : '',
      note: parsed.note ? String(parsed.note) : '',
    };
  } catch {
    return { identifier: plain, password: '' };
  }
}

export async function adminReviewAccountSubmission(
  submission: AccountSubmissionRecord,
  decision: 'এপ্রুভড' | 'রিজেক্টেড',
  adminNote?: string
): Promise<{ referralActivated: boolean; referrerBonusPaid: number; friendBonusPaid: number }> {
  const cleanNote = adminNote?.trim() ? adminNote.trim().slice(0, 200) : null;
  const subRef = doc(db, 'accountSubmissions', submission.id);
  const userRef = doc(db, 'users', submission.userId);
  const claimRef = doc(db, 'referralClaims', submission.userId);
  const refSettingsRef = doc(db, 'taskSettings', 'referral_settings');

  if (decision === 'রিজেক্টেড') {
    try {
      await runTransaction(db, async (tx) => {
        const subSnap = await tx.get(subRef);
        if (!subSnap.exists()) throw new Error('সাবমিশন পাওয়া যায়নি');
        const currentSub = subSnap.data() as { status?: string };
        if (currentSub.status !== 'পেন্ডিং') {
          throw new Error('এই সাবমিশনটি ইতিমধ্যেই রিভিউ করা হয়েছে');
        }
        tx.update(subRef, {
          status: 'রিজেক্টেড',
          adminNote: cleanNote,
          updatedAt: serverTimestamp(),
        });
      });
      void notifyTelegramEvent({
        type: 'account_approved',
        targetUid: submission.userId,
        userName: submission.userName,
        platform: submission.platform,
        maskedIdentifier: submission.maskedIdentifier,
        amount: roundMoney(submission.amount),
        status: decision,
        note: cleanNote || undefined,
      });
      return { referralActivated: false, referrerBonusPaid: 0, friendBonusPaid: 0 };
    } catch (err) {
      if (err instanceof Error && (err.message.includes('ইতিমধ্যেই রিভিউ') || err.message.includes('পাওয়া যায়নি'))) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, `accountSubmissions/${submission.id}`);
    }
  }

  const [approveReceipt, claimPreSnap, userPreSnap, liveRefCfg] = await Promise.all([
    signRewardReceipt({
      action: 'account_approve',
      amount: roundMoney(submission.amount),
      platform: submission.platform,
    }),
    getDoc(claimRef).catch(() => null),
    getDoc(userRef).catch(() => null),
    fetchReferralSettings(),
  ]);

  let preSignedRefAmount = 0;
  let preSignedFriendAmount = 0;
  let referrerReceipt: Awaited<ReturnType<typeof signRewardReceipt>> | null = null;
  let friendReceipt: Awaited<ReturnType<typeof signRewardReceipt>> | null = null;

  let preExistingClaimData: Record<string, unknown> | null =
    claimPreSnap && claimPreSnap.exists() ? (claimPreSnap.data() as Record<string, unknown>) : null;
  let backfillRefCode: string | null = null;

  if (!preExistingClaimData && userPreSnap && userPreSnap.exists()) {
    const uPre = userPreSnap.data() as Partial<UserAccount>;
    const rawRef = uPre.referredBy ? String(uPre.referredBy).trim().toUpperCase() : '';
    if (rawRef) {
      backfillRefCode = rawRef;
      preExistingClaimData = {
        referredUid: submission.userId,
        approvedTasksCount: 0,
        status: 'pending',
        qualified: false,
      };
    }
  }

  if (preExistingClaimData) {
    const preClaim = mapReferralClaim(submission.userId, preExistingClaimData);
    if (preClaim.status === 'pending' && !preClaim.qualified) {
      const preProgress = evaluateReferralTaskProgress(preClaim.approvedTasksCount, liveRefCfg.minTasks);
      if (preProgress.justQualified) {
        preSignedRefAmount = roundMoney(liveRefCfg.referrerBonus);
        preSignedFriendAmount = roundMoney(liveRefCfg.friendBonus);
        const [rRec, fRec] = await Promise.all([
          signRewardReceipt({ action: 'referral', amount: preSignedRefAmount }),
          preSignedFriendAmount > 0
            ? signRewardReceipt({ action: 'referral_friend', amount: preSignedFriendAmount })
            : Promise.resolve(null),
        ]);
        referrerReceipt = rRec;
        friendReceipt = fRec;
      }
    }
  }

  try {
    const reviewResult = await runTransaction(db, async (tx) => {
      const [subSnap, userSnap, claimSnap, refCfgSnap] = await Promise.all([
        tx.get(subRef),
        tx.get(userRef),
        tx.get(claimRef),
        tx.get(refSettingsRef),
      ]);
      if (!subSnap.exists()) throw new Error('সাবমিশন পাওয়া যায়নি');
      const currentSub = subSnap.data() as {
        status?: string;
        amount?: number;
        platform?: AccountPlatform;
        maskedIdentifier?: string;
      };
      if (currentSub.status !== 'পেন্ডিং') {
        throw new Error('এই সাবমিশনটি ইতিমধ্যেই রিভিউ করা হয়েছে');
      }

      const userAccount = userSnap.exists() ? (userSnap.data() as UserAccount) : null;
      let rawClaim = claimSnap.exists() ? (claimSnap.data() as Record<string, unknown>) : null;
      let needsClaimCreate = false;

      if (!rawClaim && (backfillRefCode || userAccount?.referredBy)) {
        const lookupRefCode = String(userAccount?.referredBy || backfillRefCode || '')
          .trim()
          .toUpperCase();
        if (lookupRefCode) {
          const codeSnap = await tx.get(doc(db, 'referralCodes', lookupRefCode));
          const vaultSnap = await tx.get(doc(db, 'users', submission.userId, 'private', 'vault')).catch(() => null);
          if (codeSnap.exists()) {
            const ownerId = String((codeSnap.data() as { ownerId?: string })?.ownerId || '');
            if (ownerId && ownerId !== submission.userId) {
              const maskedEmail =
                vaultSnap && vaultSnap.exists()
                  ? String((vaultSnap.data() as Partial<UserPrivateVault>).emailMasked || '***')
                  : '***';
              needsClaimCreate = true;
              rawClaim = {
                referredUid: submission.userId,
                referrerUid: ownerId,
                refCode: lookupRefCode,
                referredName: userAccount?.name || submission.userName,
                referredEmailMasked: maskedEmail,
                approvedTasksCount: 0,
                qualified: false,
                friendClaimed: false,
                status: 'pending',
              };
            }
          }
        }
      }

      const referrerUid = rawClaim ? String(rawClaim.referrerUid || '') : '';
      const referrerRef = referrerUid && referrerUid !== submission.userId ? doc(db, 'users', referrerUid) : null;
      const referrerSnap = referrerRef ? await tx.get(referrerRef) : null;

      const liveCfg = refCfgSnap.exists()
        ? parseReferralSettings(refCfgSnap.data() as Record<string, unknown>)
        : { ...DEFAULT_REFERRAL_SETTINGS };

      const creditAmount = roundMoney(Number(currentSub.amount || submission.amount));
      const today = todayKey();
      const hasPendingClaim =
        Boolean(rawClaim) && rawClaim?.status === 'pending' && rawClaim?.qualified !== true;

      let progress: ReturnType<typeof evaluateReferralTaskProgress> | null = null;
      let activatesNow = false;
      let refBonus = 0;
      let friendBonus = 0;

      if (hasPendingClaim && rawClaim) {
        progress = evaluateReferralTaskProgress(
          Number(rawClaim.approvedTasksCount || 0),
          liveCfg.minTasks
        );
        activatesNow = progress.justQualified;
        refBonus = roundMoney(liveCfg.referrerBonus);
        friendBonus = roundMoney(liveCfg.friendBonus);

        if (activatesNow) {
          if (!referrerReceipt || preSignedRefAmount !== refBonus) {
            throw new Error('রেফারেল সেটিংস আপডেট হয়েছে, অনুগ্রহ করে পুনরায় চেষ্টা করুন');
          }
          if (friendBonus > 0 && (!friendReceipt || preSignedFriendAmount !== friendBonus)) {
            throw new Error('রেফারেল সেটিংস আপডেট হয়েছে, অনুগ্রহ করে পুনরায় চেষ্টা করুন');
          }
        }
      }

      tx.update(subRef, {
        status: 'এপ্রুভড',
        adminNote: cleanNote,
        updatedAt: serverTimestamp(),
      });

      const friendCredit =
        activatesNow &&
        friendBonus > 0 &&
        !rawClaim?.friendClaimed &&
        friendReceipt &&
        userAccount &&
        !userAccount.suspended
          ? friendBonus
          : 0;

      if (userAccount) {
        const totalUserCredit = addMoney(creditAmount, friendCredit);
        const nextWallet = computeNextWalletState(
          userAccount.balance,
          userAccount.totalEarned,
          totalUserCredit
        );
        const dailyEarn = addMoney(
          userAccount.dailyDate === today ? Number(userAccount.dailyTodayEarn || 0) : 0,
          creditAmount
        );
        tx.update(userRef, {
          balance: nextWallet.balance,
          totalEarned: nextWallet.totalEarned,
          dailyDate: today,
          dailyTodayEarn: dailyEarn,
          todayEarning: dailyEarn,
          updatedAt: serverTimestamp(),
        });
        const platform = currentSub.platform || submission.platform;
        const platformLabel =
          platform === 'gmail'
            ? 'জিমেইল সেল'
            : platform === 'facebook'
              ? 'ফেসবুক সেল'
              : 'ইনস্টাগ্রাম সেল';
        const platformIcon = platform === 'gmail' ? '📧' : platform === 'facebook' ? '📘' : '📸';
        tx.set(doc(db, 'users', submission.userId, 'transactions', makeDocId('tx')), {
          userId: submission.userId,
          type: 'in',
          amount: creditAmount,
          title: `${platformLabel} এপ্রুভড (${currentSub.maskedIdentifier || submission.maskedIdentifier})`,
          icon: platformIcon,
          receiptId: approveReceipt.receiptId,
          receiptSignature: approveReceipt.receiptSignature,
          createdAt: serverTimestamp(),
        });
        if (friendCredit > 0 && friendReceipt) {
          tx.set(doc(db, 'users', submission.userId, 'transactions', makeDocId('tx')), {
            userId: submission.userId,
            type: 'in',
            amount: friendCredit,
            title: 'রেফারেল স্বাগত বোনাস',
            icon: '🎁',
            receiptId: friendReceipt.receiptId,
            receiptSignature: friendReceipt.receiptSignature,
            createdAt: serverTimestamp(),
          });
        }
      }

      let referrerBonusPaid = 0;
      let referrerMeta: { name: string; refCode: string; balance: number } | null = null;

      if (hasPendingClaim && progress && rawClaim) {
        if (activatesNow && referrerReceipt) {
          const refAccount =
            referrerSnap && referrerSnap.exists() ? (referrerSnap.data() as UserAccount) : null;
          const canPayReferrer = Boolean(referrerRef && refAccount && !refAccount.suspended);
          if (needsClaimCreate) {
            tx.set(claimRef, {
              referredUid: submission.userId,
              referrerUid,
              refCode: String(rawClaim.refCode || ''),
              referredName: String(rawClaim.referredName || submission.userName),
              referredEmailMasked: String(rawClaim.referredEmailMasked || '***'),
              approvedTasksCount: progress.nextCount,
              minTasks: progress.requiredTasks,
              amount: refBonus,
              friendAmount: friendBonus,
              qualified: true,
              friendClaimed: friendCredit > 0,
              status: canPayReferrer ? 'claimed' : 'pending',
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.update(claimRef, {
              approvedTasksCount: progress.nextCount,
              minTasks: progress.requiredTasks,
              amount: refBonus,
              friendAmount: friendBonus,
              qualified: true,
              friendClaimed: friendCredit > 0,
              status: canPayReferrer ? 'claimed' : 'pending',
              updatedAt: serverTimestamp(),
            });
          }

          if (canPayReferrer && referrerRef && refAccount) {
            const nextRefWallet = computeNextWalletState(
              refAccount.balance,
              refAccount.totalEarned,
              refBonus
            );
            const nextRefCount = Number(refAccount.referrals || 0) + 1;
            tx.update(referrerRef, {
              balance: nextRefWallet.balance,
              totalEarned: nextRefWallet.totalEarned,
              referrals: nextRefCount,
              referralCount: nextRefCount,
              refEarned: addMoney(refAccount.refEarned || 0, refBonus),
              updatedAt: serverTimestamp(),
            });
            const referredLabel = String(rawClaim.referredName || submission.userName || 'বন্ধু');
            tx.set(doc(db, 'users', referrerUid, 'transactions', makeDocId('tx')), {
              userId: referrerUid,
              type: 'in',
              amount: refBonus,
              title: `রেফারেল বোনাস (${referredLabel})`.slice(0, 120),
              icon: '🤝',
              receiptId: referrerReceipt.receiptId,
              receiptSignature: referrerReceipt.receiptSignature,
              createdAt: serverTimestamp(),
            });
            referrerBonusPaid = refBonus;
            referrerMeta = {
              name: refAccount.name,
              refCode: refAccount.refCode,
              balance: nextRefWallet.balance,
            };
          }
        } else if (needsClaimCreate) {
          tx.set(claimRef, {
            referredUid: submission.userId,
            referrerUid,
            refCode: String(rawClaim.refCode || ''),
            referredName: String(rawClaim.referredName || submission.userName),
            referredEmailMasked: String(rawClaim.referredEmailMasked || '***'),
            approvedTasksCount: progress.nextCount,
            minTasks: progress.requiredTasks,
            amount: refBonus,
            friendAmount: friendBonus,
            qualified: false,
            friendClaimed: false,
            status: 'pending',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.update(claimRef, {
            approvedTasksCount: progress.nextCount,
            minTasks: progress.requiredTasks,
            amount: refBonus,
            friendAmount: friendBonus,
            updatedAt: serverTimestamp(),
          });
        }
      }

      return {
        referralActivated: activatesNow,
        referrerBonusPaid,
        friendBonusPaid: friendCredit,
        referrerMeta,
      };
    });

    void notifyTelegramEvent({
      type: 'account_approved',
      targetUid: submission.userId,
      userName: submission.userName,
      platform: submission.platform,
      maskedIdentifier: submission.maskedIdentifier,
      amount: roundMoney(submission.amount),
      status: decision,
      note: cleanNote || undefined,
    });

    if (reviewResult.referrerBonusPaid > 0 && reviewResult.referrerMeta) {
      void notifyTelegramEvent({
        type: 'referral_bonus',
        userName: reviewResult.referrerMeta.name,
        refCode: reviewResult.referrerMeta.refCode,
        count: 1,
        amount: reviewResult.referrerBonusPaid,
        balance: reviewResult.referrerMeta.balance,
      });
    }

    return {
      referralActivated: reviewResult.referralActivated,
      referrerBonusPaid: reviewResult.referrerBonusPaid,
      friendBonusPaid: reviewResult.friendBonusPaid,
    };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('ইতিমধ্যেই রিভিউ') ||
        err.message.includes('পাওয়া যায়নি') ||
        err.message.includes('সেটিংস আপডেট হয়েছে'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `accountSubmissions/${submission.id}`);
  }
}

export function subscribeUserAccount(
  uid: string,
  onAccount: (account: UserAccount) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (snap.exists()) {
        onAccount(snap.data() as UserAccount);
      }
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function adminSetUserSuspension(
  targetUid: string,
  suspended: boolean,
  reason?: string
): Promise<void> {
  const cleanReason = suspended && reason?.trim() ? reason.trim().slice(0, 240) : null;
  const userRef = doc(db, 'users', targetUid);

  try {
    await updateDoc(userRef, {
      suspended,
      suspensionReason: cleanReason,
      suspendedAt: suspended ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
  }

  // Keep existing support thread suspension flag synced if a thread exists
  try {
    const threadRef = doc(db, 'supportThreads', targetUid);
    const threadSnap = await getDoc(threadRef);
    if (threadSnap.exists()) {
      const existingData = threadSnap.data();
      await updateDoc(threadRef, {
        userSuspended: suspended,
        unreadByAdmin: Number(existingData.unreadByAdmin || 0),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal if thread doesn't exist
  }
}

function mapSupportThread(id: string, data: Record<string, unknown>): SupportThreadRecord {
  const ms = timestampToMs(data.updatedAt);
  return {
    id,
    userId: String(data.userId || id),
    userName: String(data.userName || 'ব্যবহারকারী'),
    userRefCode: String(data.userRefCode || 'TK0000'),
    userSuspended: Boolean(data.userSuspended),
    lastMessage: String(data.lastMessage || ''),
    lastSender: data.lastSender === 'admin' ? 'admin' : 'user',
    unreadByAdmin: Number(data.unreadByAdmin || 0),
    unreadByUser: Number(data.unreadByUser || 0),
    updatedAtMs: ms,
    dateLabel: formatBnDate(new Date(ms)),
  };
}

export function subscribeUserSupportThread(
  uid: string,
  onThread: (thread: SupportThreadRecord | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'supportThreads', uid),
    (snap) => {
      if (!snap.exists()) {
        onThread(null);
      } else {
        onThread(mapSupportThread(snap.id, snap.data() as Record<string, unknown>));
      }
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeAdminSupportThreads(
  onThreads: (threads: SupportThreadRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'supportThreads'), limit(100)),
    (snap) => {
      const mapped = snap.docs.map((d) =>
        mapSupportThread(d.id, d.data() as Record<string, unknown>)
      );
      onThreads(sortSupportThreads(mapped));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeSupportMessages(
  threadUid: string,
  onMessages: (messages: SupportMessageRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(
      collection(db, 'supportThreads', threadUid, 'messages'),
      where('threadId', '==', threadUid),
      limit(150)
    ),
    (snap) => {
      const list: SupportMessageRecord[] = snap.docs
        .map((d) => {
          const data = d.data();
          const ms = timestampToMs(data.createdAt);
          return {
            id: d.id,
            threadId: String(data.threadId || threadUid),
            senderId: String(data.senderId || ''),
            senderRole: data.senderRole === 'admin' ? ('admin' as const) : ('user' as const),
            senderName: String(data.senderName || ''),
            text: String(data.text || ''),
            createdAtMs: ms,
            dateLabel: formatBnDate(new Date(ms)),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onMessages(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function sendSupportMessage(params: {
  threadUid: string;
  userName: string;
  userRefCode: string;
  userSuspended: boolean;
  senderUid: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1000);
  if (!cleanText) throw new Error('মেসেজ লিখুন');

  const threadRef = doc(db, 'supportThreads', params.threadUid);
  const msgId = makeDocId('msg');
  const msgRef = doc(db, 'supportThreads', params.threadUid, 'messages', msgId);

  let existingSnap;
  try {
    existingSnap = await getDoc(threadRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `supportThreads/${params.threadUid}`);
  }

  const batch = writeBatch(db);
  const preview = cleanText.slice(0, 500);
  const safeUserName = (params.userName || 'ব্যবহারকারী').trim().slice(0, 80) || 'ব্যবহারকারী';
  const safeSenderName = (params.senderName || 'সাপোর্ট').trim().slice(0, 80) || 'সাপোর্ট';
  const safeRefCode =
    params.userRefCode && /^[A-Z0-9_-]{4,24}$/.test(params.userRefCode)
      ? params.userRefCode
      : 'TKUSER00';

  if (!existingSnap.exists()) {
    batch.set(threadRef, {
      userId: params.threadUid,
      userName: safeUserName,
      userRefCode: safeRefCode,
      userSuspended: Boolean(params.userSuspended),
      lastMessage: preview,
      lastSender: params.senderRole,
      unreadByAdmin: params.senderRole === 'user' ? 1 : 0,
      unreadByUser: params.senderRole === 'admin' ? 1 : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    const prev = existingSnap.data();
    if (params.senderRole === 'user') {
      batch.update(threadRef, {
        userName: safeUserName,
        userSuspended: Boolean(params.userSuspended),
        lastMessage: preview,
        lastSender: 'user',
        unreadByAdmin: Number(prev.unreadByAdmin || 0) + 1,
        unreadByUser: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        userSuspended: Boolean(params.userSuspended),
        lastMessage: preview,
        lastSender: 'admin',
        unreadByAdmin: 0,
        unreadByUser: Number(prev.unreadByUser || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.set(msgRef, {
    threadId: params.threadUid,
    senderId: params.senderUid,
    senderRole: params.senderRole,
    senderName: safeSenderName,
    text: cleanText,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `supportThreads/${params.threadUid}/messages/${msgId}`);
  }

  if (params.senderRole === 'user') {
    await notifyTelegramEvent({
      type: 'support_message',
      userName: safeUserName,
      refCode: safeRefCode,
      userSuspended: Boolean(params.userSuspended),
      text: cleanText,
    });
  }
}

export async function markSupportThreadRead(
  threadUid: string,
  readerRole: 'user' | 'admin'
): Promise<void> {
  const threadRef = doc(db, 'supportThreads', threadUid);
  try {
    const snap = await getDoc(threadRef);
    if (!snap.exists()) return;
    if (readerRole === 'user') {
      if (Number(snap.data().unreadByUser || 0) === 0) return;
      await updateDoc(threadRef, {
        unreadByUser: 0,
        updatedAt: serverTimestamp(),
      });
    } else {
      if (Number(snap.data().unreadByAdmin || 0) === 0) return;
      await updateDoc(threadRef, {
        unreadByAdmin: 0,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Silent read-receipt error ignored
  }
}

// ===== Presence Heartbeat & Client IP Tracking =====

export async function syncUserPresence(uid: string, isOnline: boolean): Promise<void> {
  try {
    if (!isCurrentAuthActor(uid)) return;
    await updateDoc(doc(db, 'users', uid), {
      isOnline,
      lastActiveAt: serverTimestamp(),
      lastActive: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Strictly non-blocking presence heartbeat
  }
}

export async function syncUserNetworkIp(uid: string): Promise<string | null> {
  try {
    if (!isCurrentAuthActor(uid)) return null;
    const net = await fetchClientNetworkInfo();
    const resolvedIp = net?.ip && net.ip !== 'unknown' ? net.ip.trim().slice(0, 64) : null;
    if (!resolvedIp) return null;

    const vaultRef = doc(db, 'users', uid, 'private', 'vault');
    const vSnap = await getDoc(vaultRef);
    if (!vSnap.exists()) return resolvedIp;

    const existingVault = vSnap.data() as Partial<UserPrivateVault>;
    const existingIps = Array.isArray(existingVault.loginIps) ? existingVault.loginIps : [];
    const nextIps = mergeDistinctLoginIp(existingIps, resolvedIp, 30);
    const sameList =
      nextIps.length === existingIps.length &&
      nextIps.every((val, idx) => val === existingIps[idx]);

    if (existingVault.currentIp === resolvedIp && sameList) {
      return resolvedIp;
    }

    await updateDoc(vaultRef, {
      currentIp: resolvedIp,
      loginIps: nextIps,
      lastIpUpdatedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return resolvedIp;
  } catch {
    return null;
  }
}

export function subscribeAdminUsersLive(
  onUsers: (liveByUid: Map<string, { isOnline: boolean; lastActiveAtMs: number; balance?: number; totalEarned?: number; referrals?: number; suspended?: boolean }>) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'users'), limit(300)),
    (snap) => {
      const map = new Map<
        string,
        {
          isOnline: boolean;
          lastActiveAtMs: number;
          balance?: number;
          totalEarned?: number;
          referrals?: number;
          suspended?: boolean;
        }
      >();
      snap.docs.forEach((d) => {
        const data = d.data();
        const uid = String(data.uid || d.id);
        map.set(uid, {
          isOnline: data.isOnline !== false,
          lastActiveAtMs: data.lastActiveAt ? timestampToMs(data.lastActiveAt) : 0,
          balance: typeof data.balance === 'number' ? data.balance : undefined,
          totalEarned: typeof data.totalEarned === 'number' ? data.totalEarned : undefined,
          referrals: typeof data.referrals === 'number' ? data.referrals : undefined,
          suspended: typeof data.suspended === 'boolean' ? data.suspended : undefined,
        });
      });
      onUsers(map);
    },
    () => {
      // Ignore transient listener errors
    }
  );
}

export function subscribeUserPrivateVault(
  uid: string,
  onVault: (vault: {
    registrationIp: string | null;
    currentIp: string | null;
    loginIps: string[];
    lastIpUpdatedAtLabel?: string;
    email?: string | null;
    phone?: string | null;
  }) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid, 'private', 'vault'),
    (snap) => {
      if (!snap.exists()) return;
      const v = snap.data() as Partial<UserPrivateVault>;
      const ipMs = v.lastIpUpdatedAt ? timestampToMs(v.lastIpUpdatedAt) : 0;
      onVault({
        registrationIp: typeof v.registrationIp === 'string' && v.registrationIp.trim() ? v.registrationIp.trim() : null,
        currentIp: typeof v.currentIp === 'string' && v.currentIp.trim() ? v.currentIp.trim() : null,
        loginIps: Array.isArray(v.loginIps)
          ? v.loginIps.filter((ip): ip is string => typeof ip === 'string' && ip.trim().length > 0)
          : [],
        lastIpUpdatedAtLabel: ipMs ? formatBnDate(new Date(ipMs)) : undefined,
        email: typeof v.email === 'string' ? v.email : null,
        phone: typeof v.phone === 'string' ? v.phone : null,
      });
    },
    () => {
      // Non-fatal
    }
  );
}

// ===== Redeem Codes (User Claim & Admin Management) =====

export async function fetchUserRedeemClaims(uid: string): Promise<RedeemClaimRecord[]> {
  if (isTelegramActorUid(uid)) {
    return [];
  }
  try {
    const snap = await getDocs(
      query(collection(db, 'redeemClaims'), where('userId', '==', uid), limit(50))
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const ms = timestampToMs(data.createdAt);
        return {
          id: d.id,
          code: String(data.code || ''),
          userId: String(data.userId || uid),
          userName: String(data.userName || ''),
          amount: roundMoney(Number(data.amount || 0)),
          receiptId: String(data.receiptId || ''),
          receiptSignature: String(data.receiptSignature || ''),
          createdAtMs: ms,
          dateLabel: formatBnDate(new Date(ms)),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'redeemClaims');
  }
}

export async function redeemPromoCode(
  uid: string,
  account: UserAccount,
  rawCode: string
): Promise<{ code: string; amount: number }> {
  const code = normalizeRedeemCodeInput(rawCode);
  if (!isValidRedeemCodeFormat(code)) {
    throw new Error('সঠিক রিডিম কোড লিখুন (কমপক্ষে ৩ অক্ষর)');
  }

  return enqueueWalletOp(uid, async () => {
    const codeRef = doc(db, 'redeemCodes', code);
    const claimId = `${code}_${uid}`;
    const claimRef = doc(db, 'redeemClaims', claimId);
    const userRef = doc(db, 'users', uid);

    let preCodeSnap;
    let preClaimSnap;
    try {
      preCodeSnap = await getDocFromServer(codeRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `redeemCodes/${code}`);
    }
    try {
      preClaimSnap = await getDocFromServer(claimRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `redeemClaims/${claimId}`);
    }

    if (!preCodeSnap.exists()) {
      throw new Error('রিডিম কোডটি সঠিক নয় বা মেয়াদ শেষ হয়ে গেছে');
    }
    const preData = preCodeSnap.data() as {
      amount?: number;
      maxUses?: number;
      claimedCount?: number;
      active?: boolean;
    };
    if (preData.active === false) {
      throw new Error('এই রিডিম কোডটি বর্তমানে বন্ধ রাখা হয়েছে');
    }
    if (preClaimSnap.exists()) {
      throw new Error('আপনি ইতিমধ্যেই এই রিডিম কোডটি একবার ক্লেইম করেছেন');
    }
    if (Number(preData.claimedCount || 0) >= Number(preData.maxUses || 0)) {
      throw new Error('দুঃখিত, এই রিডিম কোডের ক্লেইম লিমিট পূর্ণ হয়ে গেছে');
    }

    const expectedAmount = roundMoney(Number(preData.amount || 0));
    if (!Number.isFinite(expectedAmount) || expectedAmount < 0.05) {
      throw new Error('রিডিম কোডের বোনাস তথ্য সঠিক নয়');
    }

    const today = todayKey();
    const resolvedEmail =
      !isInternalTelegramAuthEmail(auth.currentUser?.email)
        ? auth.currentUser?.email || account.email || `${uid}@takadear.app`
        : `${uid}@takadear.app`;
    try {
      await repairLegacyUserDocIfNeeded(userRef, uid, resolvedEmail, today, account.name);
    } catch (err) {
      if (isPermissionDeniedError(err)) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
      }
    }

    const receipt = await signRewardReceipt({
      action: 'redeem_code',
      amount: expectedAmount,
    });

    let lastLiveUserRaw: Record<string, unknown> | null = null;
    try {
      const txResult = await runTransaction(db, async (tx) => {
        const [liveCodeSnap, liveClaimSnap, liveUserSnap] = await Promise.all([
          tx.get(codeRef),
          tx.get(claimRef),
          tx.get(userRef),
        ]);

        if (!liveCodeSnap.exists()) {
          throw new Error('রিডিম কোডটি সঠিক নয় বা মুছে ফেলা হয়েছে');
        }
        const liveCode = liveCodeSnap.data() as {
          amount?: number;
          maxUses?: number;
          claimedCount?: number;
          active?: boolean;
        };
        if (liveCode.active === false) {
          throw new Error('এই রিডিম কোডটি বর্তমানে বন্ধ রাখা হয়েছে');
        }
        if (liveClaimSnap.exists()) {
          throw new Error('আপনি ইতিমধ্যেই এই রিডিম কোডটি একবার ক্লেইম করেছেন');
        }
        const currentClaimed = Math.trunc(Number(liveCode.claimedCount || 0));
        const maxUses = Math.trunc(Number(liveCode.maxUses || 0));
        if (currentClaimed >= maxUses) {
          throw new Error('দুঃখিত, এই রিডিম কোডের ক্লেইম লিমিট পূর্ণ হয়ে গেছে');
        }
        if (!liveUserSnap.exists()) {
          throw new Error('ব্যবহারকারীর অ্যাকাউন্ট পাওয়া যায়নি');
        }

        lastLiveUserRaw = liveUserSnap.data() as Record<string, unknown>;
        const liveUser = lastLiveUserRaw as unknown as UserAccount;
        if (liveUser.suspended) {
          throw new Error('সাসপেন্ডেড অ্যাকাউন্টে রিডিম কোড ব্যবহার করা যাবে না');
        }

        const liveAmount = roundMoney(Number(liveCode.amount || expectedAmount));
        if (liveAmount !== expectedAmount) {
          throw new Error('রিডিম কোডের বোনাস আপডেট হয়েছে, অনুগ্রহ করে আবার চেষ্টা করুন');
        }

        const baseDailyTodayEarn =
          liveUser.dailyDate === today ? Number(liveUser.dailyTodayEarn || 0) : 0;
        const creditState = computeRewardCreditState(
          liveUser.balance,
          liveUser.totalEarned,
          baseDailyTodayEarn,
          liveAmount
        );

        tx.update(codeRef, {
          claimedCount: currentClaimed + 1,
          updatedAt: serverTimestamp(),
        });

        tx.set(claimRef, {
          code,
          userId: uid,
          userName: (liveUser.name || account.name || 'ব্যবহারকারী').trim().slice(0, 80) || 'ব্যবহারকারী',
          amount: liveAmount,
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
        });

        tx.update(userRef, {
          balance: creditState.balance,
          totalEarned: creditState.totalEarned,
          dailyDate: today,
          dailyTodayEarn: creditState.dailyTodayEarn,
          todayEarning: creditState.dailyTodayEarn,
          lastRedeemCode: code,
          updatedAt: serverTimestamp(),
        });

        tx.set(doc(db, 'users', uid, 'transactions', makeDocId('tx')), {
          userId: uid,
          type: 'in',
          amount: liveAmount,
          title: `রিডিম কোড বোনাস (${code})`.slice(0, 120),
          icon: '🎟️',
          receiptId: receipt.receiptId,
          receiptSignature: receipt.receiptSignature,
          createdAt: serverTimestamp(),
        });

        return { code, amount: liveAmount };
      });

      return txResult;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('রিডিম কোড') ||
          err.message.includes('ক্লেইম') ||
          err.message.includes('সাসপেন্ডেড') ||
          err.message.includes('পাওয়া যায়নি'))
      ) {
        throw err;
      }
      if (isPermissionDeniedError(err)) {
        logUserRuleDiagnostic('redeemPromoCode', uid, lastLiveUserRaw, {
          code,
          claimId,
          expectedAmount,
        });
      }
      handleFirestoreError(err, OperationType.WRITE, `redeemClaims/${claimId}`);
    }
  });
}

export async function adminCreateRedeemCode(params: {
  adminUid: string;
  code: string;
  amount: number;
  maxUses: number;
  note?: string;
}): Promise<RedeemCodeRecord> {
  const errMsg = validateRedeemCodeConfig(params);
  if (errMsg) {
    throw new Error(errMsg);
  }
  const code = normalizeRedeemCodeInput(params.code);
  const amount = roundMoney(Number(params.amount));
  const maxUses = Math.trunc(Number(params.maxUses));
  const note = params.note?.trim() ? params.note.trim().slice(0, 200) : null;

  const codeRef = doc(db, 'redeemCodes', code);
  try {
    const existingSnap = await getDocFromServer(codeRef);
    if (existingSnap.exists()) {
      throw new Error('এই রিডিম কোডটি ইতিমধ্যেই তৈরি করা আছে, অন্য কোড ব্যবহার করুন');
    }
    await setDoc(codeRef, {
      code,
      amount,
      maxUses,
      claimedCount: 0,
      active: true,
      note,
      createdBy: params.adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      id: code,
      code,
      amount,
      maxUses,
      claimedCount: 0,
      active: true,
      note,
      createdBy: params.adminUid,
      createdAtMs: now,
      dateLabel: formatBnDate(new Date(now)),
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('ইতিমধ্যেই তৈরি')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `redeemCodes/${code}`);
  }
}

export async function adminUpdateRedeemCode(
  codeId: string,
  patch: { amount: number; maxUses: number; active: boolean; note?: string | null }
): Promise<void> {
  const cleanAmount = roundMoney(Number(patch.amount));
  const cleanMaxUses = Math.trunc(Number(patch.maxUses));
  const cleanNote = patch.note?.trim() ? patch.note.trim().slice(0, 200) : null;
  if (!Number.isFinite(cleanAmount) || cleanAmount < 0.05 || cleanAmount > 100000) {
    throw new Error('সঠিক বোনাস অ্যামাউন্ট লিখুন');
  }
  if (!Number.isInteger(cleanMaxUses) || cleanMaxUses < 1 || cleanMaxUses > 100000) {
    throw new Error('সঠিক ক্লেইম লিমিট লিখুন');
  }
  try {
    await updateDoc(doc(db, 'redeemCodes', codeId), {
      amount: cleanAmount,
      maxUses: cleanMaxUses,
      active: Boolean(patch.active),
      note: cleanNote,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `redeemCodes/${codeId}`);
  }
}

export async function adminDeleteRedeemCode(codeId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'redeemCodes', codeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `redeemCodes/${codeId}`);
  }
}

export { generateRandomRedeemCode } from '../utils/takadearLogic';

