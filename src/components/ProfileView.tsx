import React, { useState } from 'react';
import { Moon, Sun, Shield, LogOut, Lock, CheckCircle2, Clock, Users } from 'lucide-react';
import type {
  InviteeReferralStatus,
  ReferralClaimRecord,
  UserAccount,
  UserPrivateVault,
} from '../services/firestoreService';
import type { ReferralDisplayStatus, ReferralSettingsConfig, ThemeMode } from '../utils/takadearLogic';
import {
  DEFAULT_REFERRAL_SETTINGS,
  fmtAmount,
  fmtBnReward,
  toBn,
} from '../utils/takadearLogic';
import { Modal } from './Modal';
import { ReferralShareBox } from './ReferralShareBox';

interface ProfileViewProps {
  account: UserAccount;
  vault: UserPrivateVault | null;
  userEmail: string;
  isAdmin: boolean;
  theme: ThemeMode;
  referralSettings?: ReferralSettingsConfig;
  inviteeStatus?: InviteeReferralStatus | null;
  referrerClaims?: ReferralClaimRecord[];
  onToggleTheme: () => Promise<void>;
  onOpenAdmin?: () => void;
  onLogout: () => Promise<void>;
  onToast: (msg: string, variant?: 'default' | 'ok' | 'err' | 'gold') => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  account,
  vault,
  userEmail,
  isAdmin,
  theme,
  referralSettings = DEFAULT_REFERRAL_SETTINGS,
  inviteeStatus = null,
  referrerClaims = [],
  onToggleTheme,
  onOpenAdmin,
  onLogout,
  onToast,
}) => {
  const [logoutModal, setLogoutModal] = useState(false);
  const [refFilter, setRefFilter] = useState<'all' | ReferralDisplayStatus>('all');

  const activeClaimsCount = referrerClaims.filter((c) => c.displayStatus === 'এক্টিভ').length;
  const pendingClaimsCount = referrerClaims.filter((c) => c.displayStatus === 'পেন্ডিং').length;
  const filteredClaims =
    refFilter === 'all'
      ? referrerClaims
      : referrerClaims.filter((c) => c.displayStatus === refFilter);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <section className="lg:col-span-5 rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 text-center">
        <div className="w-20 h-20 rounded-3xl bg-[var(--primary)] text-white text-3xl font-bold flex items-center justify-center mx-auto mb-4 shadow-md">
          {account.name.charAt(0)}
        </div>
        <h2 className="text-xl font-bold">{account.name}</h2>
        <p className="text-xs text-[var(--muted)] mt-1">{userEmail}</p>

        <div className="mt-6 p-4 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] text-left space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--muted)] flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[var(--emerald)]" />
              <span>প্রাইভেট ভল্ট</span>
            </span>
            <span className="font-mono-num font-semibold text-[var(--emerald)]">
              {vault?.encryptionAlgorithm || 'AES-256-GCM'}
            </span>
          </div>
          <p className="text-xs text-[var(--muted)] font-mono-num">
            {account.authType === 'telegram' ? 'টেলিগ্রাম অ্যাকাউন্ট:' : 'মাস্কড ইমেইল:'}{' '}
            {vault?.emailMasked || userEmail}
          </p>
        </div>
      </section>

      <div className="lg:col-span-7 space-y-5">
        <section className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold">রেফারেল কোড, লিংক ও বোনাস</h3>
            <p className="text-xs sm:text-sm text-[var(--text)] mt-1.5 leading-relaxed">
              বন্ধুকে আমন্ত্রণ জানালে আপনি{' '}
              <strong className="text-[var(--emerald)] font-mono-num">
                ৳{fmtBnReward(referralSettings.referrerBonus)}
              </strong>{' '}
              পাবেন এবং আপনার বন্ধু{' '}
              <strong className="text-[var(--primary)] font-mono-num">
                ৳{fmtBnReward(referralSettings.friendBonus)}
              </strong>{' '}
              বোনাস পাবে।
            </p>
          </div>

          <ReferralShareBox
            refCode={account.refCode}
            authType={account.authType}
            referrerBonus={referralSettings.referrerBonus}
            friendBonus={referralSettings.friendBonus}
            referralDomain={referralSettings.referralDomain}
            onToast={onToast}
          />

          <div className="p-3.5 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] space-y-1.5">
            <p className="text-xs font-bold text-[var(--text)]">রেফারেলের শর্তাবলি:</p>
            <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--muted)] leading-relaxed">
              <li>
                বন্ধুকে আপনার রেফার লিংকে গিয়ে অথবা রেফার কোড (
                <strong className="font-mono-num text-[var(--text)]">{account.refCode}</strong>) ব্যবহার করে অ্যাকাউন্ট খুলতে হবে।
              </li>
              <li>
                অ্যাকাউন্ট খোলার পর রেফার অবস্থা <strong className="text-[var(--gold)]">পেন্ডিং</strong> থাকবে। বন্ধুকে কমপক্ষে{' '}
                <strong className="font-mono-num text-[var(--text)]">
                  {toBn(Math.max(1, referralSettings.minTasks))}টি
                </strong>{' '}
                টাস্ক সাবমিট করে অ্যাডমিন এপ্রুভাল পেতে হবে, তবেই রেফার <strong className="text-[var(--emerald)]">এক্টিভ</strong> হয়ে বোনাস ব্যালেন্সে যোগ হবে।
              </li>
              {referralSettings.conditionNote && <li>{referralSettings.conditionNote}</li>}
            </ol>
          </div>

          {inviteeStatus && (
            <div
              className={`p-3.5 rounded-2xl border text-xs leading-relaxed ${
                inviteeStatus.qualified
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-[var(--emerald)]'
                  : 'bg-amber-500/10 border-amber-500/30 text-[var(--gold)]'
              }`}
            >
              {inviteeStatus.qualified ? (
                <span>
                  আপনার রেফার অবস্থা: <strong>এক্টিভ</strong> ({toBn(Math.min(inviteeStatus.approvedTasksCount, inviteeStatus.minTasks))}/
                  {toBn(inviteeStatus.minTasks)} টাস্ক এপ্রুভড)
                  {inviteeStatus.friendAmount > 0
                    ? ` · স্বাগত বোনাস (+৳${fmtBnReward(inviteeStatus.friendAmount)}) ব্যালেন্সে যোগ হয়েছে।`
                    : '।'}
                </span>
              ) : (
                <span>
                  আপনার রেফার অবস্থা: <strong>পেন্ডিং</strong> · এপ্রুভড টাস্ক (
                  {toBn(Math.min(inviteeStatus.approvedTasksCount, inviteeStatus.minTasks))}/
                  {toBn(inviteeStatus.minTasks)})
                  {inviteeStatus.friendAmount > 0
                    ? ` · কমপক্ষে ${toBn(inviteeStatus.minTasks)}টি টাস্ক অ্যাডমিন এপ্রুভ করলে +৳${fmtBnReward(inviteeStatus.friendAmount)} স্বাগত বোনাস পাবেন।`
                    : ` · কমপক্ষে ${toBn(inviteeStatus.minTasks)}টি টাস্ক অ্যাডমিন এপ্রুভ করলে আপনার রেফারেল এক্টিভ হবে।`}
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[var(--surface-2)] p-3.5 text-center">
              <p className="text-lg font-bold font-mono-num text-[var(--text)]">
                {toBn(Math.max(referrerClaims.length, account.referrals))}
              </p>
              <p className="text-xs text-[var(--muted)]">মোট আমন্ত্রিত</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-2)] p-3.5 text-center">
              <p className="text-lg font-bold font-mono-num text-[var(--emerald)]">
                {toBn(Math.max(activeClaimsCount, account.referrals))}
              </p>
              <p className="text-xs text-[var(--muted)]">এক্টিভ রেফার</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-2)] p-3.5 text-center">
              <p className="text-lg font-bold font-mono-num text-[var(--gold)]">
                {toBn(pendingClaimsCount)}
              </p>
              <p className="text-xs text-[var(--muted)]">পেন্ডিং রেফার</p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-2)] p-3.5 text-center">
              <p className="text-lg font-bold font-mono-num text-[var(--primary)]">
                ৳{fmtAmount(account.refEarned)}
              </p>
              <p className="text-xs text-[var(--muted)]">রেফারেল আয়</p>
            </div>
          </div>
        </section>

        {/* Referred Friends List */}
        <section
          aria-labelledby="referred-friends-heading"
          className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)] shrink-0">
                <Users className="w-4 h-4" />
              </div>
              <div>
                <h3 id="referred-friends-heading" className="text-base font-bold">
                  আমন্ত্রিত বন্ধুদের তালিকা
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  নাম, মাস্কড ইমেইল ও টাস্ক এপ্রুভাল অনুযায়ী পেন্ডিং বা এক্টিভ অবস্থা
                </p>
              </div>
            </div>

            {referrerClaims.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] shrink-0">
                {(
                  [
                    ['all', `সব (${toBn(referrerClaims.length)})`],
                    ['এক্টিভ', `এক্টিভ (${toBn(activeClaimsCount)})`],
                    ['পেন্ডিং', `পেন্ডিং (${toBn(pendingClaimsCount)})`],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setRefFilter(id)}
                    className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      refFilter === id
                        ? 'bg-[var(--primary)] text-white'
                        : 'text-[var(--muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredClaims.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[var(--surface-2)] border border-dashed border-[var(--border)] text-center text-xs text-[var(--muted)] leading-relaxed">
              {referrerClaims.length === 0
                ? 'এখনো কেউ আপনার রেফারেল কোড বা লিংকে অ্যাকাউন্ট খোলেনি। আপনার রেফার লিংক শেয়ার করে আয় শুরু করুন!'
                : 'এই ফিল্টারে কোনো রেফারেল পাওয়া যায়নি।'}
            </div>
          ) : (
            <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] divide-y divide-[var(--border)]">
              {filteredClaims.map((claim) => {
                const isActive = claim.displayStatus === 'এক্টিভ';
                const completedDisplay = Math.min(claim.approvedTasksCount, claim.minTasks);
                return (
                  <div
                    key={claim.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--text)] truncate">
                        {claim.referredName}
                      </p>
                      <p className="text-xs text-[var(--primary)] font-mono-num truncate mt-0.5">
                        {claim.referredEmailMasked}
                      </p>
                      <p className="text-[11px] text-[var(--muted)] mt-1 font-mono-num">
                        টাস্ক এপ্রুভ: {toBn(completedDisplay)}/{toBn(claim.minTasks)} · যোগদান: {claim.dateLabel}
                      </p>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                      <p
                        className={`text-xs font-bold flex items-center gap-1 ${
                          isActive ? 'text-[var(--emerald)]' : 'text-[var(--gold)]'
                        }`}
                      >
                        {isActive ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>{claim.displayStatus}</span>
                      </p>
                      <p className="text-xs font-bold font-mono-num text-[var(--muted)]">
                        {isActive ? (
                          <span className="text-[var(--emerald)]">+৳{fmtBnReward(claim.amount)}</span>
                        ) : (
                          <span>অপেক্ষমাণ ৳{fmtBnReward(claim.amount)}</span>
                        )}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)]">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between text-sm font-medium hover:bg-[var(--surface-2)] transition-colors cursor-pointer rounded-t-3xl"
          >
            <span className="flex items-center gap-3">
              {theme === 'dark' ? <Moon className="w-4 h-4 text-[var(--primary)]" /> : <Sun className="w-4 h-4 text-[var(--gold)]" />}
              <span>থিম পরিবর্তন ({theme === 'dark' ? 'ডার্ক মোড' : 'লাইট মোড'})</span>
            </span>
            <span className="text-xs text-[var(--muted)]">পরিবর্তন করুন ›</span>
          </button>

          {isAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between text-sm font-medium hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-3">
                <Shield className="w-4 h-4 text-[var(--gold)]" />
                <span>অ্যাডমিন কন্ট্রোল প্যানেল</span>
              </span>
              <span className="text-xs font-semibold text-[var(--gold)]">
                খুলুন ›
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setLogoutModal(true)}
            className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between text-sm font-medium text-[var(--danger)] hover:bg-rose-500/10 transition-colors cursor-pointer rounded-b-3xl"
          >
            <span className="flex items-center gap-3">
              <LogOut className="w-4 h-4" />
              <span>লগআউট</span>
            </span>
            <span>›</span>
          </button>
        </section>
      </div>

      <Modal open={logoutModal} onClose={() => setLogoutModal(false)} title="লগআউট করবেন?">
        <p className="text-sm text-[var(--muted)] mb-5">
          আপনার সকল তথ্য নিরাপদে সংরক্ষিত আছে। আপনি পুনরায় লগইন করে ফিরে আসতে পারবেন।
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => setLogoutModal(false)}
            className="flex-1 min-h-[44px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-semibold cursor-pointer"
          >
            না
          </button>
          <button
            type="button"
            onClick={async () => {
              setLogoutModal(false);
              await onLogout();
            }}
            className="flex-1 min-h-[44px] rounded-xl bg-[var(--danger)] text-white text-sm font-semibold cursor-pointer"
          >
            লগআউট
          </button>
        </div>
      </Modal>
    </div>
  );
};
