import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('Firestore rules enforce default-deny safety net and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write:\s*if false;\s*\}/);
});

test('Firestore rules enforce exclusive verified admin email and no blanket reads', () => {
  assert.match(rulesContent, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesContent, /function isAdmin\(\)\s*\{\s*return isVerifiedAdmin\(\)\s*&&\s*request\.auth\.token\.email\s*==\s*'incomezone2729@gmail\.com';/);
  assert.doesNotMatch(rulesContent, /ahtaskpay@gmail\.com/);
  assert.doesNotMatch(rulesContent, /allow\s+(read|get|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);
});

test('Every blueprint collection has an explicit match block in firestore.rules', () => {
  const paths = Object.keys(blueprint.firestore);
  const requiredSegments = [
    'match /users/{userId}',
    'match /private/{docId}',
    'match /transactions/{txId}',
    'match /spins/{spinId}',
    'match /withdrawals/{withdrawalId}',
    'match /referralCodes/{refCode}',
    'match /referralClaims/{claimId}',
    'match /admins/{adminId}',
    'match /taskSettings/{settingId}',
    'match /accountSubmissions/{submissionId}',
    'match /supportThreads/{userId}',
    'match /messages/{messageId}',
    'match /redeemCodes/{codeId}',
    'match /redeemClaims/{claimId}',
    'match /test/{docId}',
  ];
  assert.ok(paths.length >= requiredSegments.length);
  for (const seg of requiredSegments) {
    assert.ok(rulesContent.includes(seg), `Missing rule block for ${seg}`);
  }
});

test('Dirty Dozen security invariants and tightened reward bounds are guarded in firestore.rules', () => {
  // 1. Self-privilege escalation & self-unsuspend blocked
  assert.match(rulesContent, /incoming\(\)\.role\s*==\s*'user'/);
  assert.match(rulesContent, /function isNotSuspendedExisting\(\)/);
  // 2. Shadow updates blocked via hasOnly
  assert.match(rulesContent, /affectedKeys\(\)\.hasOnly\(/);
  // 3. Email spoofing blocked via isVerifiedAdmin() in isAdmin()
  assert.match(rulesContent, /function isAdmin\(\)\s*\{\s*return isVerifiedAdmin\(\)/);
  // 4. ID poisoning blocked via isValidId
  assert.match(rulesContent, /function isValidId\(id\)/);
  // 5. Timestamp forgery blocked via request.time
  assert.match(rulesContent, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
  // 6. Terminal state locking on withdrawals and account submissions
  assert.match(rulesContent, /existing\(\)\.status\s*==\s*'প্রসেসিং'/);
  assert.match(rulesContent, /existing\(\)\.status\s*==\s*'পেন্ডিং'/);
  // 7. Tightened referral (2) and signup (0) limits, spin creation disabled
  assert.match(rulesContent, /incoming\(\)\.amount\s*==\s*2/);
  assert.match(rulesContent, /incoming\(\)\.balance\s*==\s*0/);
  assert.doesNotMatch(rulesContent, /incoming\(\)\.balance\s*==\s*4/);
  assert.doesNotMatch(rulesContent, /isTaskEarningAction/);
  assert.doesNotMatch(rulesContent, /isSpinEarningAction/);
  assert.doesNotMatch(rulesContent, /isValidRegularTaskSettings/);
  assert.match(rulesContent, /match \/spins\/\{spinId\}[\s\S]*allow create, update, delete:\s*if false;/);
  // 8. Admin-controlled referral settings and sell enablement enforcement
  assert.match(rulesContent, /function isValidReferralSettings\(data\)/);
  assert.match(rulesContent, /'referralDomain'/);
  assert.match(rulesContent, /function isFriendReferralBonusAction\(userId\)/);
  assert.match(rulesContent, /settingId\s*==\s*'referral_settings'/);
  assert.match(rulesContent, /gmailEnabled\s*==\s*true/);
  assert.match(rulesContent, /facebookEnabled\s*==\s*true/);
  // 9. Strict wallet delta parity & work-counter causality (no free balance shifts)
  assert.match(rulesContent, /function sameMoneyDelta\(aNew, aOld, bNew, bOld\)/);
  assert.match(rulesContent, /function sameLastSpinAt\(\)/);
  assert.match(rulesContent, /function sameLastBigSpinAt\(\)/);
  assert.match(rulesContent, /function isDailyCounterRolloverAction\(\)/);
  assert.match(rulesContent, /function isDailyCheckinAction\(\)/);
  assert.match(rulesContent, /'lastSpinAt',\s*'lastBigSpinAt'/);
  assert.match(rulesContent, /getAfter\(\/databases\/\$\(database\)\/documents\/referralClaims\/\$\(userId\)\)/);
  assert.match(rulesContent, /\(toFloat\(existing\(\)\.balance\) - toFloat\(incoming\(\)\.balance\)\) <= 150000\.001/);
  assert.match(rulesContent, /\(toFloat\(existing\(\)\.balance\) - toFloat\(incoming\(\)\.balance\)\) >= 99\.999/);
  assert.match(rulesContent, /\(incoming\(\)\.balance - existing\(\)\.balance\) <= 5\.001/);
  assert.match(rulesContent, /function isLegacySchemaRepairAction\(userId\)/);
  assert.match(rulesContent, /function isRefCodeUpgradeToTkdAction\(userId\)/);
  assert.match(rulesContent, /\^TKD\[0-9\]\{4\}\$/);
  // 10. bKash-only new withdrawals and admin-controlled withdrawal fee enforcement
  assert.match(rulesContent, /function isValidWithdrawalSettings\(data\)/);
  assert.match(rulesContent, /function isMatchingWithdrawalFee\(wd\)/);
  assert.match(rulesContent, /settingId\s*==\s*'withdrawal_settings'/);
  assert.match(rulesContent, /incoming\(\)\.method\s*==\s*'bKash'/);
  assert.match(rulesContent, /sameMoneyDelta\(incoming\(\)\.totalAmount,\s*incoming\(\)\.amount,\s*incoming\(\)\.fee,\s*0\)/);
  // 11. Immutable transactions and support messages
  assert.match(rulesContent, /allow update, delete:\s*if false;/);
  // 12. Referral tracking privacy (masked email + name), safe non-existent doc get, admin-approved task activation, and 5-referral withdrawal rule
  assert.match(rulesContent, /'referredName'/);
  assert.match(rulesContent, /'referredEmailMasked'/);
  assert.match(rulesContent, /'approvedTasksCount'/);
  assert.match(rulesContent, /isOwner\(claimId\)/);
  assert.match(rulesContent, /incoming\(\)\.approvedTasksCount\s*==\s*0/);
  assert.match(rulesContent, /incoming\(\)\.qualified\s*==\s*false/);
  assert.match(rulesContent, /data\.minTasks\s*>=\s*1\s*&&\s*data\.minTasks\s*<=\s*50/);
  assert.match(rulesContent, /existing\(\)\.referrals\s*>=\s*5/);
  assert.match(rulesContent, /users\/\$\(incoming\(\)\.userId\)\)\.data\.referrals\s*>=\s*5/);
  // 13. Admin-readable unmasked fields on strictly isolated docs (owner || admin)
  assert.match(rulesContent, /isValidPrivateVault\(data\)[\s\S]*'email', 'phone'/);
  assert.match(rulesContent, /isValidPrivateVault\(data\)[\s\S]*'registrationIp', 'currentIp', 'loginIps'/);
  assert.match(rulesContent, /isValidWithdrawal\(data\)[\s\S]*'accountNumber'/);
  assert.match(rulesContent, /isValidAccountSubmission\(data\)[\s\S]*'identifier', 'password', 'twoFactorKey', 'note'/);
  // 14. Redeem codes (1-claim per user, admin-managed limits) and presence heartbeat
  assert.match(rulesContent, /function isValidRedeemCode\(data\)/);
  assert.match(rulesContent, /function isValidRedeemClaim\(data\)/);
  assert.match(rulesContent, /function isRedeemCodeAction\(userId\)/);
  assert.match(rulesContent, /function isPresenceHeartbeatAction\(\)/);
  assert.match(rulesContent, /claimId\s*==\s*incoming\(\)\.code\s*\+\s*'_'\s*\+\s*request\.auth\.uid/);
  assert.match(rulesContent, /allow list:\s*if isAdmin\(\);/);
  // 15. Direct Telegram Mini App tg_<id> Firestore ownership without Firebase Auth, plus user subcollection indexes
  assert.match(rulesContent, /function isTelegramActorId\(id\)/);
  assert.match(rulesContent, /function isOwner\(userId\)/);
  assert.match(rulesContent, /incoming\(\)\.withdrawalId\s*==\s*withdrawalId/);
  assert.match(rulesContent, /incoming\(\)\.submissionId\s*==\s*submissionId/);
  assert.match(rulesContent, /incoming\(\)\.referrerUid\s*==\s*userId/);
  assert.match(rulesContent, /'tg_'\s*\+\s*incoming\(\)\.telegramId\)\s*==\s*userId/);
  assert.match(rulesContent, /'authType',\s*'telegramId',\s*'username',\s*'todayEarning',\s*'referralCode',\s*'referralCount',\s*'lastActive'/);
  assert.doesNotMatch(rulesContent, /match \/redeemCodes\/\{codeId\}[\s\S]*existsAfter\([^)]*redeemClaims/);
  // 16. Instagram Sell (with required 2FA key) & Ads Earn (+0.20 BDT, max 20 ads/day)
  assert.match(rulesContent, /data\.platform in \['gmail', 'facebook', 'instagram'\]/);
  assert.match(rulesContent, /'twoFactorKey'/);
  assert.match(rulesContent, /instagram/);
  assert.match(rulesContent, /function isAdWatchEarningAction\(\)/);
  assert.match(rulesContent, /incoming\(\)\.dailyAds\s*<=\s*20/);
});


