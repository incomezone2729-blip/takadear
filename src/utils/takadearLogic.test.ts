import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AD_REWARD_BDT,
  AD_WATCH_SECONDS,
  addMoney,
  analyzeLegacyUserAccount,
  buildPasswordResetUrl,
  buildReferralLink,
  buildReferralLinkForUser,
  buildReferralShareMessage,
  buildTelegramBotReferralLink,
  calculateNextStreak,
  calculateUserLevel,
  calculateWithdrawalFee,
  calculateWithdrawalTotal,
  computeNextWalletState,
  computeRewardCreditState,
  countCompletedActivities,
  DEFAULT_REFERRAL_SETTINGS,
  DEFAULT_WITHDRAWAL_SETTINGS,
  deriveDisplayName,
  detectTelegramWebAppContext,
  evaluateReferralTaskProgress,
  extractUserIdFromRefCode,
  formatTelegramDisplayName,
  formatTelegramMaskedLabel,
  filterAccountSubmissionsByPlatform,
  filterAccountSubmissionsByStatus,
  filterAdminTransactions,
  filterUsersByStatusAndQuery,
  filterWithdrawalsByStatus,
  fmtAmount,
  fmtBnReward,
  formatAppErrorMessage,
  FRIEND_REFERRAL_BONUS,
  fromPaisa,
  generateEasyPassword,
  generateRandomRedeemCode,
  generateRandomTkdRefCode,
  generateRefCode,
  getActiveStreakDisplay,
  getReferralDisplayStatus,
  getSuccessfulReferralCount,
  hasRequiredReferralsForWithdrawal,
  isAdminEmail,
  isInternalTelegramAuthEmail,
  isPasswordResetReturnPath,
  isReferralApprovedTaskQualified,
  isReferralQualified,
  isTelegramActorUid,
  isTkdRefCode,
  isUserActiveOnline,
  isValidRedeemCodeFormat,
  maskAccountIdentifier,
  maskEmail,
  maskPhoneNumber,
  MAX_DAILY_ADS,
  mergeDistinctLoginIp,
  MIN_WITHDRAW_REFERRALS,
  normalizeDailyCounters,
  normalizeRedeemCodeInput,
  normalizeReferralDomain,
  parseAuthActionFromUrl,
  parseReferralEntryFromUrl,
  PUBLIC_APP_ORIGIN,
  REFERRAL_BONUS,
  REFERRAL_MIN_TASKS,
  resolveActorUidFromAuthUser,
  roundMoney,
  SIGNUP_BONUS,
  sortSupportThreads,
  STREAK_BONUS,
  subtractMoney,
  toBn,
  toPaisa,
  validateAccountSubmissionInput,
  validateAdminBalanceDelta,
  validateBangladeshMobile,
  validateConfirmPassword,
  validateEmail,
  validateRedeemCodeConfig,
  validateReferralSettings,
  validateSupportMessageText,
  validateTaskSellSettings,
  validateUserName,
  validateWithdrawal,
  validateWithdrawalSettings,
  WITHDRAWAL_FEE_PRESETS,
} from './takadearLogic';
import {
  decryptSensitiveData,
  encryptSensitiveData,
  issueAdWatchSessionToken,
  signTransactionPayload,
  verifyAdWatchSessionToken,
  verifyTransactionSignature,
} from '../server/crypto';
import {
  getCalibratedNowSec,
  parseHttpDateMs,
  TOKEN_CLOCK_LEEWAY_SEC,
  validateDecodedFirebaseClaims,
} from '../server/firebaseAuthVerify';

test('Bengali numeral formatting and amount formatting', () => {
  assert.equal(toBn(1250), '১২৫০');
  assert.equal(fmtAmount(50), '50.00');
  assert.equal(fmtAmount(12.5), '12.50');
  assert.equal(fmtBnReward(0.5), '০.৫০');
  assert.equal(fmtBnReward(0.1), '০.১০');
  assert.equal(fmtBnReward(1.5), '১.৫০');
  assert.equal(fmtBnReward(2), '২');
});

test('Referral code generation (TKD4-digit), referral link format, /register URL parsing, and exclusive admin email checks', () => {
  const code = generateRefCode('rahim@gmail.com', 'abc123xyz9');
  assert.match(code, /^TKD\d{4}$/);
  assert.equal(generateRefCode('rahim@gmail.com', 'abc123xyz9'), code);
  assert.equal(isTkdRefCode(code), true);
  assert.equal(isTkdRefCode('TKRAHXYZ9'), false);
  assert.equal(extractUserIdFromRefCode('TKD4821'), '4821');
  assert.equal(extractUserIdFromRefCode('TKRAHXYZ9'), 'TKRAHXYZ9');

  const randomCode = generateRandomTkdRefCode();
  assert.match(randomCode, /^TKD\d{4}$/);

  assert.equal(PUBLIC_APP_ORIGIN, 'https://takadear.onrender.com');
  assert.equal(normalizeReferralDomain('takadear.onrender.com/'), 'https://takadear.onrender.com');
  assert.equal(normalizeReferralDomain(''), '');
  assert.equal(
    buildReferralLink(code),
    `https://takadear.onrender.com/register?ref=${code}`
  );
  assert.equal(
    buildReferralLink(` ${code.toLowerCase()} `, 'https://custom.example.com/path'),
    `https://custom.example.com/register?ref=${code}`
  );
  assert.equal(
    buildReferralLink('TKD1234', '', 'https://takadear.onrender.com'),
    'https://takadear.onrender.com/register?ref=TKD1234'
  );

  assert.deepEqual(parseReferralEntryFromUrl('/register', '?ref=tkd4821'), {
    initialRefCode: 'TKD4821',
    defaultToSignup: true,
  });
  assert.deepEqual(parseReferralEntryFromUrl('/register', ''), {
    initialRefCode: '',
    defaultToSignup: true,
  });
  assert.deepEqual(parseReferralEntryFromUrl('/', '?ref=TKD1234'), {
    initialRefCode: 'TKD1234',
    defaultToSignup: true,
  });
  assert.deepEqual(parseReferralEntryFromUrl('/', ''), {
    initialRefCode: '',
    defaultToSignup: false,
  });

  const shareMsg = buildReferralShareMessage(code, 2, 1);
  assert.ok(shareMsg.includes(code));
  assert.ok(shareMsg.includes(`https://takadear.onrender.com/register?ref=${code}`));

  assert.equal(
    buildPasswordResetUrl('', PUBLIC_APP_ORIGIN),
    'https://takadear.onrender.com/reset-password'
  );
  assert.equal(
    buildPasswordResetUrl('takadear.onrender.com/extra'),
    'https://takadear.onrender.com/reset-password'
  );
  assert.deepEqual(
    parseAuthActionFromUrl('?mode=resetPassword&oobCode=ABC123xyz&apiKey=test'),
    { mode: 'resetPassword', oobCode: 'ABC123xyz' }
  );
  assert.deepEqual(parseAuthActionFromUrl('?mode=verifyEmail&oobCode=ABC'), {
    mode: null,
    oobCode: '',
  });
  assert.deepEqual(parseAuthActionFromUrl('?mode=resetPassword'), {
    mode: null,
    oobCode: '',
  });
  assert.equal(isPasswordResetReturnPath('/reset-password', ''), true);
  assert.equal(isPasswordResetReturnPath('/reset-password/', '?lang=en'), true);
  assert.equal(
    isPasswordResetReturnPath('/reset-password', '?mode=resetPassword&oobCode=ABC'),
    false
  );
  assert.equal(isPasswordResetReturnPath('/', ''), false);

  assert.equal(isAdminEmail('incomezone2729@gmail.com'), true);
  assert.equal(isAdminEmail('INCOMEZONE2729@GMAIL.COM'), true);
  assert.equal(isAdminEmail('ahtaskpay@gmail.com'), false);
  assert.equal(isAdminEmail('attacker@gmail.com'), false);
});

test('Signup and referral reward bounds', () => {
  assert.equal(SIGNUP_BONUS, 0);
  assert.equal(REFERRAL_BONUS, 2);
});

test('Phone, email, and withdrawal validation', () => {
  assert.equal(validateEmail('user@example.com'), null);
  assert.notEqual(validateEmail('bad-email'), null);
  assert.equal(validateBangladeshMobile('01712345678'), true);
  assert.equal(validateBangladeshMobile('01212345678'), false);
  assert.equal(validateWithdrawal('01712345678', 100, 150), null);
  assert.notEqual(validateWithdrawal('01712345678', 50, 150), null);
  assert.notEqual(validateWithdrawal('01712345678', 200, 150), null);
});

test('bKash withdrawal fee calculation, total deduction, and admin fee settings validation', () => {
  assert.deepEqual(DEFAULT_WITHDRAWAL_SETTINGS, { feeType: 'fixed', feeValue: 0 });
  assert.deepEqual([...WITHDRAWAL_FEE_PRESETS.fixed], [0, 5, 10, 15, 20, 30]);
  assert.deepEqual([...WITHDRAWAL_FEE_PRESETS.percent], [0, 1, 2, 5, 10]);

  assert.equal(calculateWithdrawalFee(100, DEFAULT_WITHDRAWAL_SETTINGS), 0);
  assert.deepEqual(calculateWithdrawalTotal(200, { feeType: 'fixed', feeValue: 15 }), {
    payoutAmount: 200,
    fee: 15,
    totalDeducted: 215,
  });
  assert.deepEqual(calculateWithdrawalTotal(250, { feeType: 'percent', feeValue: 2 }), {
    payoutAmount: 250,
    fee: 5,
    totalDeducted: 255,
  });
  assert.deepEqual(calculateWithdrawalTotal(101, { feeType: 'percent', feeValue: 2.5 }), {
    payoutAmount: 101,
    fee: 2.53,
    totalDeducted: 103.53,
  });

  // Fee added to withdrawal amount checks balance against amount + fee
  assert.equal(validateWithdrawal('01712345678', 100, 110, 10), null);
  const insufficientErr = validateWithdrawal('01712345678', 100, 105, 10);
  assert.ok(insufficientErr && insufficientErr.includes('110.00'));

  assert.equal(validateWithdrawalSettings({ feeType: 'fixed', feeValue: 0 }), null);
  assert.equal(validateWithdrawalSettings({ feeType: 'fixed', feeValue: 1000 }), null);
  assert.notEqual(validateWithdrawalSettings({ feeType: 'fixed', feeValue: -1 }), null);
  assert.notEqual(validateWithdrawalSettings({ feeType: 'fixed', feeValue: 1001 }), null);
  assert.equal(validateWithdrawalSettings({ feeType: 'percent', feeValue: 50 }), null);
  assert.notEqual(validateWithdrawalSettings({ feeType: 'percent', feeValue: 55 }), null);
});

test('PII masking utilities hide sensitive middle digits', () => {
  assert.equal(maskPhoneNumber('01712345678'), '017****5678');
  assert.equal(maskEmail('incomezone2729@gmail.com'), 'in***9@gmail.com');
});

test('Daily check-in streak progressive Day 1-5 rewards, cycle wrap, miss reset, and display state', () => {
  assert.deepEqual([...STREAK_BONUS], [1, 2, 3, 4, 5]);
  assert.equal(roundMoney(0.1 + 0.2), 0.3);

  const day1 = calculateNextStreak(null, 0, '2026-11-12', '2026-11-11');
  assert.deepEqual(day1, { alreadyChecked: false, nextCount: 1, reward: 1 });

  const day2 = calculateNextStreak('2026-11-11', 1, '2026-11-12', '2026-11-11');
  assert.deepEqual(day2, { alreadyChecked: false, nextCount: 2, reward: 2 });

  const day3 = calculateNextStreak('2026-11-11', 2, '2026-11-12', '2026-11-11');
  assert.deepEqual(day3, { alreadyChecked: false, nextCount: 3, reward: 3 });

  const day4 = calculateNextStreak('2026-11-11', 3, '2026-11-12', '2026-11-11');
  assert.deepEqual(day4, { alreadyChecked: false, nextCount: 4, reward: 4 });

  const day5 = calculateNextStreak('2026-11-11', 4, '2026-11-12', '2026-11-11');
  assert.deepEqual(day5, { alreadyChecked: false, nextCount: 5, reward: 5 });

  // Day 6 wraps cleanly to Day 1 reward (1 Taka) of the next 5-day cycle
  const day6 = calculateNextStreak('2026-11-11', 5, '2026-11-12', '2026-11-11');
  assert.deepEqual(day6, { alreadyChecked: false, nextCount: 6, reward: 1 });

  // Missing a day resets streak back to Day 1 (1)
  const missedDay = calculateNextStreak('2026-11-09', 5, '2026-11-12', '2026-11-11');
  assert.deepEqual(missedDay, { alreadyChecked: false, nextCount: 1, reward: 1 });

  const sameDay = calculateNextStreak('2026-11-12', 1, '2026-11-12', '2026-11-11');
  assert.deepEqual(sameDay, { alreadyChecked: true, nextCount: 1, reward: 0 });

  // Display state checks
  assert.deepEqual(getActiveStreakDisplay('2026-11-09', 5, '2026-11-12', '2026-11-11'), {
    checkedToday: false,
    effectiveCount: 0,
    completedInCycle: 0,
    nextIndex: 0,
  });
  assert.deepEqual(getActiveStreakDisplay('2026-11-11', 3, '2026-11-12', '2026-11-11'), {
    checkedToday: false,
    effectiveCount: 3,
    completedInCycle: 3,
    nextIndex: 3,
  });
  assert.deepEqual(getActiveStreakDisplay('2026-11-12', 5, '2026-11-12', '2026-11-11'), {
    checkedToday: true,
    effectiveCount: 5,
    completedInCycle: 5,
    nextIndex: -1,
  });
  assert.deepEqual(getActiveStreakDisplay('2026-11-12', 6, '2026-11-12', '2026-11-11'), {
    checkedToday: true,
    effectiveCount: 6,
    completedInCycle: 1,
    nextIndex: -1,
  });

  const reset = normalizeDailyCounters(
    { dailyDate: '2026-11-11', dailySpins: 5, dailyAds: 10, dailyTodayEarn: 40, dailyTasks: { ad: 10 } },
    '2026-11-12'
  );
  assert.equal(reset.dailySpins, 0);
  assert.equal(reset.dailyAds, 0);
  assert.equal(reset.dailyTodayEarn, 0);
  assert.deepEqual(reset.dailyTasks, {});
});

test('User level calculation', () => {
  assert.equal(calculateUserLevel(0), 1);
  assert.equal(calculateUserLevel(250), 2);
});

test('AES-256-GCM encryption roundtrip and tamper rejection', () => {
  const secretWallet = '01712345678';
  const encrypted = encryptSensitiveData(secretWallet);
  assert.equal(encrypted.algorithm, 'AES-256-GCM');
  assert.ok(!encrypted.packed.includes(secretWallet));
  assert.equal(decryptSensitiveData(encrypted.packed), secretWallet);

  const tampered = encrypted.packed.slice(0, -4) + 'AAAA';
  assert.throws(() => decryptSensitiveData(tampered));

  // Cross-key compatibility: payload encrypted with fallback key still decrypts when ENCRYPTION_SECRET differs
  const prevEncSecret = process.env.ENCRYPTION_SECRET;
  const prevSignSecret = process.env.API_SIGNING_SECRET;
  try {
    delete process.env.ENCRYPTION_SECRET;
    delete process.env.API_SIGNING_SECRET;
    const encryptedWithFallback = encryptSensitiveData('incomezone.test@gmail.com');

    process.env.ENCRYPTION_SECRET = 'render-generated-rotation-secret-123';
    process.env.API_SIGNING_SECRET = 'render-generated-signing-secret-456';
    assert.equal(decryptSensitiveData(encryptedWithFallback.packed), 'incomezone.test@gmail.com');
  } finally {
    if (prevEncSecret === undefined) delete process.env.ENCRYPTION_SECRET;
    else process.env.ENCRYPTION_SECRET = prevEncSecret;
    if (prevSignSecret === undefined) delete process.env.API_SIGNING_SECRET;
    else process.env.API_SIGNING_SECRET = prevSignSecret;
  }
});

test('HMAC-SHA256 transaction receipt signing and verification', () => {
  const payload = { uid: 'user1', action: 'task', amount: 10 };
  const signed = signTransactionPayload(payload);
  assert.equal(
    verifyTransactionSignature(payload, signed.receiptId, signed.verifiedAt, signed.receiptSignature),
    true
  );
  assert.equal(
    verifyTransactionSignature({ ...payload, amount: 1000 }, signed.receiptId, signed.verifiedAt, signed.receiptSignature),
    false
  );
});

test('Admin balance validation and list filtering helpers', () => {
  assert.equal(validateAdminBalanceDelta(200, 50), null);
  assert.equal(validateAdminBalanceDelta(200, -200), null);
  assert.notEqual(validateAdminBalanceDelta(200, 0), null);
  assert.notEqual(validateAdminBalanceDelta(200, -250), null);
  assert.notEqual(validateAdminBalanceDelta(200, 200000), null);

  const withdrawals = [
    { id: '1', status: 'প্রসেসিং' as const },
    { id: '2', status: 'সম্পন্ন' as const },
    { id: '3', status: 'বাতিল' as const },
  ];
  assert.equal(filterWithdrawalsByStatus(withdrawals, 'all').length, 3);
  assert.deepEqual(filterWithdrawalsByStatus(withdrawals, 'প্রসেসিং').map((w) => w.id), ['1']);
  assert.deepEqual(filterWithdrawalsByStatus(withdrawals, 'বাতিল').map((w) => w.id), ['3']);

  const txs = [
    { type: 'in' as const, userName: 'রহিম', title: 'দৈনিক চেক-ইন', receiptId: 'RC-101' },
    { type: 'out' as const, userName: 'করিম', title: 'bKash উত্তোলন', receiptId: 'RC-202' },
  ];
  assert.equal(filterAdminTransactions(txs, 'all', '').length, 2);
  assert.equal(filterAdminTransactions(txs, 'in', '').length, 1);
  assert.equal(filterAdminTransactions(txs, 'out', 'RC-202').length, 1);
  assert.equal(filterAdminTransactions(txs, 'out', 'রহিম').length, 0);
});

test('Gmail and Facebook sell validation, masking, and submission filtering', () => {
  assert.equal(validateAccountSubmissionInput('gmail', 'fresh@gmail.com', 'Pass1234'), null);
  assert.notEqual(validateAccountSubmissionInput('gmail', 'not-an-email', 'Pass1234'), null);
  assert.notEqual(validateAccountSubmissionInput('gmail', 'fresh@gmail.com', '123'), null);

  assert.equal(validateAccountSubmissionInput('facebook', '01712345678', 'FbPass12'), null);
  assert.notEqual(validateAccountSubmissionInput('facebook', 'ab', 'FbPass12'), null);

  assert.equal(maskAccountIdentifier('freshuser@gmail.com'), 'fr***r@gmail.com');
  assert.equal(maskAccountIdentifier('01712345678'), '017****5678');
  assert.equal(maskAccountIdentifier('fb.user.99'), 'fb.***99');

  assert.equal(
    validateTaskSellSettings({
      gmailEnabled: true,
      gmailPrice: 15,
      gmailPassword: 'Pass@123',
      gmailNote: 'note',
      facebookEnabled: true,
      facebookPrice: 25,
      facebookPassword: 'Fb@123',
      facebookNote: 'note',
      instagramEnabled: true,
      instagramPrice: 30,
      instagramPassword: 'Ig@123',
      instagramNote: 'note',
    }),
    null
  );
  assert.notEqual(
    validateTaskSellSettings({
      gmailEnabled: true,
      gmailPrice: 0,
      gmailPassword: 'Pass@123',
      gmailNote: '',
      facebookEnabled: true,
      facebookPrice: 25,
      facebookPassword: '',
      facebookNote: '',
      instagramEnabled: true,
      instagramPrice: 30,
      instagramPassword: 'Ig@123',
      instagramNote: '',
    }),
    null
  );

  const subs = [
    { id: 's1', status: 'পেন্ডিং' as const, platform: 'gmail' as const },
    { id: 's2', status: 'এপ্রুভড' as const, platform: 'facebook' as const },
    { id: 's3', status: 'রিজেক্টেড' as const, platform: 'gmail' as const },
  ];
  assert.equal(filterAccountSubmissionsByStatus(subs, 'all').length, 3);
  assert.deepEqual(filterAccountSubmissionsByStatus(subs, 'পেন্ডিং').map((s) => s.id), ['s1']);
  assert.deepEqual(filterAccountSubmissionsByStatus(subs, 'এপ্রুভড').map((s) => s.id), ['s2']);

  assert.deepEqual(filterAccountSubmissionsByPlatform(subs, 'gmail').map((s) => s.id), ['s1', 's3']);
  assert.deepEqual(filterAccountSubmissionsByPlatform(subs, 'facebook').map((s) => s.id), ['s2']);
  assert.deepEqual(filterAccountSubmissionsByPlatform([], 'gmail'), []);
});

test('Live support message validation, thread sorting, and user suspension filtering', () => {
  assert.notEqual(validateSupportMessageText('   '), null);
  assert.equal(validateSupportMessageText('আমার অ্যাকাউন্ট আনব্লক করুন'), null);
  assert.notEqual(validateSupportMessageText('a'.repeat(1001)), null);

  const threads = [
    { id: 't1', unreadByAdmin: 0, updatedAtMs: 5000 },
    { id: 't2', unreadByAdmin: 2, updatedAtMs: 2000 },
    { id: 't3', unreadByAdmin: 1, updatedAtMs: 4000 },
    { id: 't4', unreadByAdmin: 0, updatedAtMs: 8000 },
  ];
  assert.deepEqual(
    sortSupportThreads(threads).map((t) => t.id),
    ['t3', 't2', 't4', 't1']
  );

  const users = [
    {
      uid: 'u1',
      name: 'রহিম',
      refCode: 'TKRAH1111',
      email: 'rahim.ahmed@gmail.com',
      emailMasked: 'ra***d@gmail.com',
      suspended: false,
    },
    {
      uid: 'u2',
      name: 'করিম',
      refCode: 'TKKAR2222',
      email: 'karim.bd@yahoo.com',
      emailMasked: 'ka***d@yahoo.com',
      suspended: true,
    },
    {
      uid: 'u3',
      name: 'সালমা',
      refCode: 'TKSAL3333',
      emailMasked: 'sa***a@gmail.com',
    },
  ];
  assert.equal(filterUsersByStatusAndQuery(users, 'all', '').length, 3);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'suspended', '').map((u) => u.uid), ['u2']);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'active', '').map((u) => u.uid), ['u1', 'u3']);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'suspended', 'করিম').map((u) => u.uid), ['u2']);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'suspended', 'রহিম'), []);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'all', 'rahim.ahmed@gmail.com').map((u) => u.uid), ['u1']);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'all', 'KARIM.BD@YAHOO.COM').map((u) => u.uid), ['u2']);
  assert.deepEqual(filterUsersByStatusAndQuery(users, 'all', 'sa***a@gmail.com').map((u) => u.uid), ['u3']);
});

test('Quick signup display name derivation and easy password generation', () => {
  assert.equal(deriveDisplayName('rahim.khan@gmail.com', 'রহিম উদ্দিন'), 'রহিম উদ্দিন');
  assert.equal(deriveDisplayName('rahim.khan_99@gmail.com', ''), 'rahim khan 99');
  assert.equal(deriveDisplayName('@gmail.com', '  '), 'ব্যবহারকারী');
  assert.ok(deriveDisplayName('a'.repeat(100) + '@gmail.com').length <= 80);

  const generated = generateEasyPassword();
  assert.equal(generated.length, 8);
  assert.match(generated, /^[a-z0-9]{8}$/);
});

test('Registration name and confirm password validation', () => {
  assert.notEqual(validateUserName(''), null);
  assert.notEqual(validateUserName('ক'), null);
  assert.equal(validateUserName('রহিম উদ্দিন'), null);

  assert.notEqual(validateConfirmPassword('secret12', ''), null);
  assert.notEqual(validateConfirmPassword('secret12', 'secret99'), null);
  assert.equal(validateConfirmPassword('secret12', 'secret12'), null);
});

test('Wallet balance arithmetic remains exact without floating-point glitches', () => {
  assert.equal(toPaisa(0.05), 5);
  assert.equal(toPaisa(0.1), 10);
  assert.equal(toPaisa(19.99), 1999);
  assert.equal(fromPaisa(355), 3.55);
  assert.equal(addMoney(0.1, 0.2), 0.3);
  assert.equal(subtractMoney(100.3, 100), 0.3);

  let wallet = computeNextWalletState(0, 0, 0);
  for (const r of STREAK_BONUS) {
    wallet = computeNextWalletState(wallet.balance, wallet.totalEarned, r);
  }
  assert.equal(wallet.balance, 15);
  assert.equal(wallet.totalEarned, 15);

  // 200 sequential small earnings of 0.05 and 0.15 must stay exact to the paisa
  let many = computeNextWalletState(0, 0, 0);
  for (let i = 0; i < 100; i++) {
    many = computeNextWalletState(many.balance, many.totalEarned, 0.05);
    many = computeNextWalletState(many.balance, many.totalEarned, 0.15);
  }
  assert.equal(many.balance, 20);
  assert.equal(many.totalEarned, 20);

  // Midnight daily counter rollover must preserve exact balance & totalEarned untouched
  const beforeRollover = {
    balance: many.balance,
    totalEarned: many.totalEarned,
    dailyDate: '2026-11-11',
    dailySpins: 5,
    dailyAds: 20,
    dailyTodayEarn: 20,
    dailyTasks: { ad: 20 },
  };
  const rolled = normalizeDailyCounters(beforeRollover, '2026-11-12');
  assert.equal(rolled.balance, 20);
  assert.equal(rolled.totalEarned, 20);
  assert.equal(rolled.dailyTodayEarn, 0);

  const afterWithdraw = computeNextWalletState(100.3, 100.3, -100);
  assert.equal(afterWithdraw.balance, 0.3);
  assert.equal(afterWithdraw.totalEarned, 100.3);

  assert.throws(() => computeNextWalletState(50, 50, -51));
  assert.throws(() => computeNextWalletState(NaN, 0, 1));
  assert.throws(() => computeNextWalletState(10, 10, Infinity));
  assert.equal(roundMoney(-0), 0);
  assert.equal(Object.is(roundMoney(-0), -0), false);
});

test('Referral bonus configuration, condition validation, and approved-task qualification', () => {
  assert.equal(REFERRAL_BONUS, 2);
  assert.equal(FRIEND_REFERRAL_BONUS, 1);
  assert.equal(REFERRAL_MIN_TASKS, 1);
  assert.equal(validateReferralSettings(DEFAULT_REFERRAL_SETTINGS), null);
  assert.equal(
    validateReferralSettings({
      ...DEFAULT_REFERRAL_SETTINGS,
      referrerBonus: 15,
      friendBonus: 5,
      minTasks: 3,
    }),
    null
  );

  assert.notEqual(
    validateReferralSettings({ ...DEFAULT_REFERRAL_SETTINGS, referrerBonus: 0.2 }),
    null
  );
  assert.notEqual(
    validateReferralSettings({ ...DEFAULT_REFERRAL_SETTINGS, referrerBonus: 501 }),
    null
  );
  assert.notEqual(
    validateReferralSettings({ ...DEFAULT_REFERRAL_SETTINGS, friendBonus: -1 }),
    null
  );
  assert.notEqual(
    validateReferralSettings({ ...DEFAULT_REFERRAL_SETTINGS, minTasks: 0 }),
    null
  );
  assert.notEqual(
    validateReferralSettings({ ...DEFAULT_REFERRAL_SETTINGS, minTasks: 55 }),
    null
  );

  assert.equal(countCompletedActivities({ streakCount: 0, dailySpins: 0, dailyTasks: {} }), 0);
  assert.equal(countCompletedActivities({ streakCount: 1, dailySpins: 0, dailyTasks: {} }), 1);
  assert.equal(countCompletedActivities({ streakCount: 1, dailySpins: 2, dailyTasks: { ad: 3, quiz: 1 } }), 7);
  assert.equal(isReferralQualified(0, 1), false);
  assert.equal(isReferralQualified(1, 1), true);
  assert.equal(isReferralQualified(0, 0), true);

  assert.equal(isReferralApprovedTaskQualified(0, 1), false);
  assert.equal(isReferralApprovedTaskQualified(1, 2), false);
  assert.equal(isReferralApprovedTaskQualified(2, 2), true);
  assert.deepEqual(evaluateReferralTaskProgress(0, 3), {
    nextCount: 1,
    requiredTasks: 3,
    justQualified: false,
  });
  assert.deepEqual(evaluateReferralTaskProgress(2, 3), {
    nextCount: 3,
    requiredTasks: 3,
    justQualified: true,
  });
  assert.equal(getReferralDisplayStatus({ qualified: false, status: 'pending' }), 'পেন্ডিং');
  assert.equal(getReferralDisplayStatus({ qualified: true, status: 'pending' }), 'এক্টিভ');
  assert.equal(getReferralDisplayStatus({ qualified: true, status: 'claimed' }), 'এক্টিভ');

  assert.equal(MIN_WITHDRAW_REFERRALS, 5);
  assert.equal(getSuccessfulReferralCount(2), 2);
  assert.equal(
    getSuccessfulReferralCount(1, [
      { displayStatus: 'এক্টিভ' },
      { displayStatus: 'পেন্ডিং' },
      { displayStatus: 'এক্টিভ' },
      { displayStatus: 'এক্টিভ' },
    ]),
    3
  );
  assert.equal(hasRequiredReferralsForWithdrawal(4), false);
  assert.equal(hasRequiredReferralsForWithdrawal(5), true);
  assert.equal(hasRequiredReferralsForWithdrawal(7), true);
});

test('Legacy user schema analyzer detects extra legacy fields, missing counters, and role normalization', () => {
  const validDoc = {
    uid: '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    name: 'Test User',
    refCode: 'TKAHTBNZ2',
    referredBy: null,
    balance: 12.5,
    totalEarned: 12.5,
    referrals: 1,
    refEarned: 2,
    streakCount: 1,
    streakLast: '2026-11-14',
    dailyDate: '2026-11-14',
    dailySpins: 0,
    dailyAds: 0,
    dailyTodayEarn: 0.05,
    dailyTasks: {},
    theme: 'dark',
    role: 'user',
    createdAt: { seconds: 1700000000, nanoseconds: 0 },
    updatedAt: { seconds: 1700000000, nanoseconds: 0 },
  };
  const cleanPlan = analyzeLegacyUserAccount(
    validDoc,
    '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    'ahtaskpay@gmail.com',
    '2026-11-14'
  );
  assert.equal(cleanPlan.needsRepair, false);
  assert.deepEqual(cleanPlan.keysToDelete, []);
  assert.deepEqual(cleanPlan.patch, {});

  const legacyDoc = {
    uid: '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    name: 'AH Task',
    email: 'ahtaskpay@gmail.com',
    refCode: 'TKAHTBNZ2',
    balance: 50,
    totalEarned: 50,
    referrals: 0,
    refEarned: 0,
    streakCount: 0,
    dailyDate: '2026-11-14',
    dailySpins: 0,
    dailyAds: 0,
    theme: 'dark',
    role: 'admin',
    suspended: null,
    lastSpinAt: 'bad-string-ts',
    lastBigSpinAt: 12345,
    createdAt: { seconds: 1700000000, nanoseconds: 0 },
    updatedAt: { seconds: 1700000000, nanoseconds: 0 },
  };
  const repairPlan = analyzeLegacyUserAccount(
    legacyDoc,
    '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    'ahtaskpay@gmail.com',
    '2026-11-14'
  );
  assert.equal(repairPlan.needsRepair, true);
  assert.deepEqual(repairPlan.keysToDelete, ['email']);
  assert.equal(repairPlan.patch.dailyTodayEarn, 0);
  assert.deepEqual(repairPlan.patch.dailyTasks, {});
  assert.equal(repairPlan.patch.role, 'user');
  assert.equal(repairPlan.patch.suspended, false);
  assert.equal(repairPlan.patch.lastSpinAt, null);
  assert.equal(repairPlan.patch.lastBigSpinAt, null);
  assert.equal('balance' in repairPlan.patch, false);

  const validWithSpinTs = {
    ...validDoc,
    lastSpinAt: { seconds: 1700000100, nanoseconds: 0 },
    lastBigSpinAt: { seconds: 1700000000, nanoseconds: 0 },
  };
  const spinTsPlan = analyzeLegacyUserAccount(
    validWithSpinTs,
    '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    'ahtaskpay@gmail.com',
    '2026-11-14'
  );
  assert.equal(spinTsPlan.needsRepair, false);
});

test('computeRewardCreditState handles exact paisa math and preserves >2-decimal legacy deltas', () => {
  const normal = computeRewardCreditState(10.1, 10.1, 0.2, 0.5);
  assert.deepEqual(normal, {
    balance: 10.6,
    totalEarned: 10.6,
    dailyTodayEarn: 0.7,
  });

  // Legacy doc with 3 decimal digits: delta must stay exact (0.5) without rounding the base off
  const legacy = computeRewardCreditState(12.345, 22.345, 1.005, 0.5);
  assert.equal(legacy.balance, 12.845);
  assert.equal(legacy.totalEarned, 22.845);
  assert.equal(legacy.dailyTodayEarn, 1.505);
  assert.ok(Math.abs((legacy.balance - 12.345) - 0.5) < 0.0001);

  // IEEE-754 boundary cases (e.g., 0.47 + 2 === 2.4699999999999998 < 2.47) stay within 0.001 rule ULP epsilon
  for (const [base, reward, expected] of [
    [0.47, 2, 2.47],
    [0.36, 1, 1.36],
    [0.72, 2, 2.72],
    [0.18, 0.5, 0.68],
  ] as const) {
    const res = computeRewardCreditState(base, base, 0, reward);
    assert.equal(res.balance, expected);
    assert.equal(res.totalEarned, expected);
    assert.equal(res.dailyTodayEarn, reward);
    assert.ok(res.balance <= base + reward + 0.001);
  }

  assert.throws(() => computeRewardCreditState(10, 10, 0, 0));
  assert.throws(() => computeRewardCreditState(10, 10, 0, -1));
  assert.throws(() => computeRewardCreditState(NaN, 10, 0, 0.5));
});

test('formatAppErrorMessage translates JSON Firestore, network, and token errors cleanly', () => {
  const fallback = 'কাজ সম্পন্ন করতে সমস্যা হয়েছে';
  assert.equal(formatAppErrorMessage(new Error(''), fallback), fallback);

  const permissionJson = JSON.stringify({
    error: 'Missing or insufficient permissions.',
    operationType: 'write',
    path: 'users/123',
  });
  const formattedPerm = formatAppErrorMessage(new Error(permissionJson), fallback);
  assert.ok(formattedPerm.includes('অনুমতি বা তথ্য যাচাই ব্যর্থ হয়েছে'));
  assert.equal(formattedPerm.includes('{'), false);

  const offlineJson = JSON.stringify({ error: 'Failed to get document because the client is offline.' });
  assert.ok(formatAppErrorMessage(new Error(offlineJson), fallback).includes('ইন্টারনেট সংযোগে'));

  assert.ok(formatAppErrorMessage(new Error('Token expired'), fallback).includes('সেশন মেয়াদোত্তীর্ণ'));
  assert.ok(formatAppErrorMessage(new Error('Failed to fetch'), fallback).includes('সার্ভার সংযোগ ব্যর্থ'));
  assert.ok(
    formatAppErrorMessage(new Error('Failed to decrypt or authenticate the payload'), fallback).includes('ডিক্রিপ্ট')
  );
  assert.equal(formatAppErrorMessage(new Error('আজকের লিমিট শেষ!'), fallback), 'আজকের লিমিট শেষ!');
});

test('Firebase JWT claim validation and Google HTTP Date clock-skew calibration', () => {
  const serverMs = parseHttpDateMs('Mon, 17 Nov 2026 00:38:56 GMT');
  assert.ok(serverMs !== null);
  assert.equal(parseHttpDateMs('invalid-date'), null);

  // Simulate container clock running 56s fast ahead of Google UTC
  const skewedLocalMs = serverMs + 56_000;
  const offsetMs = serverMs - skewedLocalMs; // -56_000
  const calibratedSec = getCalibratedNowSec(skewedLocalMs, offsetMs);
  assert.equal(calibratedSec, Math.floor(serverMs / 1000));

  const projectId = 'takadear-1e124';
  const validClaims = {
    iss: `https://securetoken.google.com/${projectId}`,
    aud: projectId,
    sub: 'user-uid-123',
    iat: calibratedSec - 10,
    exp: calibratedSec + 3590,
  };
  assert.doesNotThrow(() => validateDecodedFirebaseClaims(validClaims, projectId, calibratedSec));

  // Token within leeway window still passes; past leeway fails
  assert.doesNotThrow(() =>
    validateDecodedFirebaseClaims(
      { ...validClaims, exp: calibratedSec - (TOKEN_CLOCK_LEEWAY_SEC - 5) },
      projectId,
      calibratedSec
    )
  );
  assert.throws(
    () =>
      validateDecodedFirebaseClaims(
        { ...validClaims, exp: calibratedSec - TOKEN_CLOCK_LEEWAY_SEC },
        projectId,
        calibratedSec
      ),
    /Token expired/
  );

  assert.throws(
    () => validateDecodedFirebaseClaims({ ...validClaims, iat: calibratedSec + 301 }, projectId, calibratedSec),
    /Invalid token issued-at time/
  );
  assert.throws(
    () => validateDecodedFirebaseClaims({ ...validClaims, iss: 'https://evil.example.com' }, projectId, calibratedSec),
    /Invalid token issuer/
  );
  assert.throws(
    () => validateDecodedFirebaseClaims({ ...validClaims, aud: 'wrong-project' }, projectId, calibratedSec),
    /Invalid token audience/
  );
  assert.throws(
    () => validateDecodedFirebaseClaims({ ...validClaims, sub: '' }, projectId, calibratedSec),
    /Invalid token subject/
  );
});

test('Presence active window, login IP deduplication, and promo redeem code validation', () => {
  const now = 1_700_000_100_000;
  assert.equal(isUserActiveOnline(true, now - 30_000, now), true);
  assert.equal(isUserActiveOnline(true, now - 90_000, now), true);
  assert.equal(isUserActiveOnline(true, now - 91_000, now), false);
  assert.equal(isUserActiveOnline(false, now - 1_000, now), false);
  assert.equal(isUserActiveOnline(true, null, now), false);

  assert.deepEqual(mergeDistinctLoginIp(undefined, '103.10.20.1'), ['103.10.20.1']);
  assert.deepEqual(
    mergeDistinctLoginIp(['103.10.20.1', '103.10.20.2'], '103.10.20.1'),
    ['103.10.20.2', '103.10.20.1']
  );
  assert.deepEqual(mergeDistinctLoginIp(['103.10.20.1'], 'unknown'), ['103.10.20.1']);

  assert.equal(normalizeRedeemCodeInput('  tkd - eid50 '), 'TKD-EID50');
  assert.equal(isValidRedeemCodeFormat('TKD-EID50'), true);
  assert.equal(isValidRedeemCodeFormat('AB'), false);
  assert.equal(isValidRedeemCodeFormat('BAD CODE!'), false);

  const generatedCode = generateRandomRedeemCode();
  assert.match(generatedCode, /^TKD-[A-Z0-9]{6}$/);

  assert.equal(
    validateRedeemCodeConfig({ code: 'TKD-EID50', amount: 25, maxUses: 100, note: 'Eid bonus' }),
    null
  );
  assert.notEqual(
    validateRedeemCodeConfig({ code: 'X', amount: 25, maxUses: 100 }),
    null
  );
  assert.notEqual(
    validateRedeemCodeConfig({ code: 'TKD-EID50', amount: 0, maxUses: 100 }),
    null
  );
  assert.notEqual(
    validateRedeemCodeConfig({ code: 'TKD-EID50', amount: 10, maxUses: 0 }),
    null
  );

  // Presence & lastRedeemCode fields must NOT be stripped by legacy schema analyzer
  const userWithPresence = {
    uid: '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    name: 'Active User',
    refCode: 'TKD4821',
    referredBy: null,
    balance: 20,
    totalEarned: 20,
    referrals: 0,
    refEarned: 0,
    streakCount: 1,
    streakLast: '2026-12-13',
    dailyDate: '2026-12-13',
    dailySpins: 0,
    dailyAds: 0,
    dailyTodayEarn: 10,
    dailyTasks: {},
    theme: 'dark',
    role: 'user',
    isOnline: true,
    lastActiveAt: { seconds: 1700000100, nanoseconds: 0 },
    lastRedeemCode: 'TKD-EID50',
    createdAt: { seconds: 1700000000, nanoseconds: 0 },
    updatedAt: { seconds: 1700000100, nanoseconds: 0 },
  };
  const plan = analyzeLegacyUserAccount(
    userWithPresence,
    '6CMVTWvMxrNybyqG7PeBoQG7bNz2',
    'active.user@gmail.com',
    '2026-12-13'
  );
  assert.equal(plan.needsRepair, false);
  assert.deepEqual(plan.keysToDelete, []);
});

test('Hybrid Telegram Mini App detection, actor UID resolution, and bot vs browser referral links', () => {
  // Normal browser URL with ?start= or ?ref=
  assert.deepEqual(parseReferralEntryFromUrl('/', '?start=tkd7788'), {
    initialRefCode: 'TKD7788',
    defaultToSignup: true,
  });
  assert.deepEqual(parseReferralEntryFromUrl('/register', '?ref=tkd1234'), {
    initialRefCode: 'TKD1234',
    defaultToSignup: true,
  });

  // Normal browser context returns null from Telegram detector
  assert.equal(detectTelegramWebAppContext({ location: { search: '?ref=TKD1234' } }), null);

  // Telegram Mini App context detection
  const tgCtx = detectTelegramWebAppContext({
    Telegram: {
      WebApp: {
        initData: 'auth_date=1700000000&user=%7B%22id%22%3A987654321%7D&hash=abc',
        initDataUnsafe: {
          user: { id: 987654321, first_name: 'Karim', last_name: 'Mia', username: '@karim_dev' },
          start_param: 'tkd4321',
        },
      },
    },
    location: { search: '' },
  });
  assert.ok(tgCtx);
  assert.equal(tgCtx?.isTelegramMiniApp, true);
  assert.equal(tgCtx?.telegramId, '987654321');
  assert.equal(tgCtx?.actorUid, 'tg_987654321');
  assert.equal(tgCtx?.displayName, 'Karim Mia');
  assert.equal(tgCtx?.username, 'karim_dev');
  assert.equal(tgCtx?.startParam, 'TKD4321');

  // Actor UID & internal Telegram email resolution
  assert.equal(isInternalTelegramAuthEmail('tg_987654321-a1b2c3d4e5f6@tg.takadear.app'), true);
  assert.equal(isInternalTelegramAuthEmail('user@gmail.com'), false);
  assert.equal(
    resolveActorUidFromAuthUser({ uid: 'firebaseUid1', email: 'tg_987654321-a1b2c3d4e5f6@tg.takadear.app' }),
    'tg_987654321'
  );
  assert.equal(resolveActorUidFromAuthUser({ uid: 'firebaseUid1', email: 'user@gmail.com' }), 'firebaseUid1');
  assert.equal(isTelegramActorUid('tg_987654321'), true);
  assert.equal(isTelegramActorUid('tg_0123'), false);
  assert.equal(isTelegramActorUid('firebaseUid1'), false);
  assert.equal(isTelegramActorUid(null), false);

  // Masked label & display name formatting
  assert.equal(formatTelegramDisplayName({ id: '987654321', username: 'karim_dev' }), '@karim_dev');
  assert.equal(formatTelegramMaskedLabel('987654321', 'karim_dev'), '@karim_dev');
  assert.equal(formatTelegramMaskedLabel('987654321', null), 'TG ***4321');

  // Bot vs Browser referral link generation
  assert.equal(buildTelegramBotReferralLink('tkd9900'), 'https://t.me/takadear_bot?start=TKD9900');
  assert.equal(
    buildReferralLinkForUser({ refCode: 'TKD9900', authType: 'telegram' }),
    'https://t.me/takadear_bot?start=TKD9900'
  );
  assert.equal(
    buildReferralLinkForUser({ refCode: 'TKD9900', authType: 'email' }),
    'https://takadear.onrender.com/register?ref=TKD9900'
  );
  assert.match(
    buildReferralShareMessage('TKD9900', 2, 1, '', 'telegram'),
    /https:\/\/t\.me\/takadear_bot\?start=TKD9900/
  );
  assert.match(
    buildReferralShareMessage('TKD9900', 2, 1, '', 'email'),
    /https:\/\/takadear\.onrender\.com\/register\?ref=TKD9900/
  );
});

test('Instagram account sell validation, settings, masking, and 15s Ads Earn verification', () => {
  assert.equal(AD_REWARD_BDT, 0.2);
  assert.equal(AD_WATCH_SECONDS, 15);
  assert.equal(MAX_DAILY_ADS, 20);

  // Instagram submission validation requires username (no spaces), password, and 2FA key (>= 4 chars)
  assert.equal(
    validateAccountSubmissionInput('instagram', '@insta_user_01', 'IgPass@123', 'ABCD-EFGH-1234'),
    null
  );
  assert.notEqual(
    validateAccountSubmissionInput('instagram', 'bad user', 'IgPass@123', 'ABCD-EFGH-1234'),
    null
  );
  assert.notEqual(
    validateAccountSubmissionInput('instagram', '@insta_user_01', 'IgPass@123', '12'),
    null
  );
  assert.notEqual(
    validateAccountSubmissionInput('instagram', '@insta_user_01', 'IgPass@123'),
    null
  );

  // Masking Instagram handle
  assert.equal(maskAccountIdentifier('@insta_user'), '@in***er');

  // Task sell settings validation with Instagram fields
  assert.equal(
    validateTaskSellSettings({
      gmailEnabled: true,
      gmailPrice: 15,
      gmailPassword: 'Pass@123',
      gmailNote: 'note',
      facebookEnabled: true,
      facebookPrice: 25,
      facebookPassword: 'Fb@123',
      facebookNote: 'note',
      instagramEnabled: true,
      instagramPrice: 30,
      instagramPassword: 'Ig@123',
      instagramNote: '2FA key din',
    }),
    null
  );
  assert.notEqual(
    validateTaskSellSettings({
      gmailEnabled: true,
      gmailPrice: 15,
      gmailPassword: 'Pass@123',
      gmailNote: 'note',
      facebookEnabled: true,
      facebookPrice: 25,
      facebookPassword: 'Fb@123',
      facebookNote: 'note',
      instagramEnabled: true,
      instagramPrice: 0,
      instagramPassword: 'Ig@123',
      instagramNote: '',
    }),
    null
  );
  assert.notEqual(
    validateTaskSellSettings({
      gmailEnabled: true,
      gmailPrice: 15,
      gmailPassword: 'Pass@123',
      gmailNote: 'note',
      facebookEnabled: true,
      facebookPrice: 25,
      facebookPassword: 'Fb@123',
      facebookNote: 'note',
      instagramEnabled: true,
      instagramPrice: 30,
      instagramPassword: 'x'.repeat(121),
      instagramNote: '',
    }),
    null
  );

  // Ad watch 15s session token issuance, premature rejection, valid acceptance, and replay protection
  const baseMs = 1_750_000_000_000;
  const session = issueAdWatchSessionToken('tg_9988776601', AD_WATCH_SECONDS, baseMs);
  assert.equal(session.minSeconds, 15);

  const tooEarly = verifyAdWatchSessionToken(
    session.sessionToken,
    'tg_9988776601',
    AD_WATCH_SECONDS,
    baseMs + 10_000,
    { consume: false }
  );
  assert.equal(tooEarly.ok, false);

  const validClaim = verifyAdWatchSessionToken(
    session.sessionToken,
    'tg_9988776601',
    AD_WATCH_SECONDS,
    baseMs + 15_200,
    { consume: true }
  );
  assert.equal(validClaim.ok, true);

  const replay = verifyAdWatchSessionToken(
    session.sessionToken,
    'tg_9988776601',
    AD_WATCH_SECONDS,
    baseMs + 16_000,
    { consume: true }
  );
  assert.equal(replay.ok, false);
});





