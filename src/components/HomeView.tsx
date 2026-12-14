import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Flame,
  Gift,
  Landmark,
  Mail,
  MessageCircle,
  Ticket,
  Users,
} from 'lucide-react';
import { FacebookLogo } from './FacebookLogo';
import type { RedeemClaimRecord, TransactionRecord, UserAccount } from '../services/firestoreService';
import {
  DEFAULT_ACCOUNT_SELL_SETTINGS,
  fmtAmount,
  fmtBnReward,
  formatAppErrorMessage,
  getActiveStreakDisplay,
  normalizeDailyCounters,
  normalizeRedeemCodeInput,
  STREAK_BONUS,
  toBn,
  todayKey,
  yesterdayKey,
  type AccountSellSettingsConfig,
} from '../utils/takadearLogic';

export type NavPage =
  | 'home'
  | 'tasks'
  | 'wallet'
  | 'profile'
  | 'gmail-task'
  | 'facebook-task'
  | 'support';

interface HomeViewProps {
  account: UserAccount;
  transactions: TransactionRecord[];
  sellSettings?: AccountSellSettingsConfig;
  redeemClaims?: RedeemClaimRecord[];
  busy: boolean;
  onNavigate: (page: NavPage) => void;
  onCheckin: () => Promise<void>;
  onRedeemCode?: (code: string) => Promise<{ code: string; amount: number }>;
}

export const HomeView: React.FC<HomeViewProps> = ({
  account,
  transactions,
  sellSettings = DEFAULT_ACCOUNT_SELL_SETTINGS,
  redeemClaims = [],
  busy,
  onNavigate,
  onCheckin,
  onRedeemCode,
}) => {
  const [promoCode, setPromoCode] = useState('');
  const [redeemSubmitting, setRedeemSubmitting] = useState(false);
  const [redeemError, setRedeemError] = useState<string | null>(null);
  const [showRedeemHistory, setShowRedeemHistory] = useState(false);

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRedeemCode || redeemSubmitting || busy) return;
    const cleanCode = normalizeRedeemCodeInput(promoCode);
    if (!cleanCode || cleanCode.length < 3) {
      setRedeemError('সঠিক রিডিম কোড লিখুন (কমপক্ষে ৩ অক্ষর)');
      return;
    }
    setRedeemError(null);
    setRedeemSubmitting(true);
    try {
      await onRedeemCode(cleanCode);
      setPromoCode('');
    } catch (err) {
      setRedeemError(formatAppErrorMessage(err, 'রিডিম কোডটি ব্যবহার করা যায়নি'));
    } finally {
      setRedeemSubmitting(false);
    }
  };
  const today = todayKey();
  const yesterday = yesterdayKey();
  const streakDisplay = getActiveStreakDisplay(
    account.streakLast,
    account.streakCount,
    today,
    yesterday
  );
  const checkedToday = streakDisplay.checkedToday;
  const normalized = normalizeDailyCounters(account, today);

  return (
    <div className="space-y-6">
      {/* Top 2-column split on desktop: Hero Balance + Daily Check-in */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-7 rounded-3xl p-6 sm:p-7 bg-gradient-to-br from-[#5b4cdb] via-[#6c5ce7] to-[#2e86de] text-white flex flex-col justify-between shadow-lg">
          <div>
            <p className="text-sm text-white/85 font-medium">মোট বর্তমান ব্যালেন্স</p>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className="text-2xl font-semibold text-white/85">৳</span>
              <span className="text-4xl sm:text-5xl font-bold font-mono-num tracking-tight">
                {fmtAmount(account.balance)}
              </span>
            </div>
          </div>

          <div className="mt-7 pt-5 border-t border-white/20 grid grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-white/80">মোট আয়</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">৳{fmtAmount(account.totalEarned)}</p>
            </div>
            <div>
              <p className="text-xs text-white/80">রেফারেল</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">{toBn(account.referrals)} জন</p>
            </div>
            <div>
              <p className="text-xs text-white/80">চেক-ইন স্ট্রিক</p>
              <p className="text-lg font-bold font-mono-num mt-0.5">{toBn(streakDisplay.effectiveCount)} দিন</p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--gold)]" />
                <span>দৈনিক চেক-ইন বোনাস</span>
              </h2>
              <span className="text-xs text-[var(--muted)]">
                {checkedToday ? 'আজ সম্পন্ন' : 'আজ বাকি'}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {STREAK_BONUS.map((bonus, idx) => {
                const done = idx < streakDisplay.completedInCycle;
                const isNext = !checkedToday && idx === streakDisplay.nextIndex;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl py-2.5 px-0.5 sm:px-1 text-center border text-[10px] sm:text-[11px] flex flex-col items-center justify-center gap-0.5 ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-[var(--emerald)] font-semibold'
                        : isNext
                          ? 'bg-amber-500/15 border-amber-500/60 text-[var(--gold)] font-semibold'
                          : 'bg-[var(--surface-2)] border-transparent text-[var(--muted)]'
                    }`}
                  >
                    <span className="font-mono-num">{toBn(idx + 1)}</span>
                    <span className="font-mono-num">৳{fmtBnReward(bonus)}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-2.5">
              টানা ৭ দিন চেক-ইন করুন; একদিন মিস করলে আবার Day ১ (৳০.০৫) থেকে শুরু হবে।
            </p>
          </div>

          <button
            type="button"
            disabled={checkedToday || busy}
            onClick={onCheckin}
            className="mt-5 w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {checkedToday ? (
              <>
                <Check className="w-4 h-4" />
                <span>আজকের বোনাস নেওয়া হয়েছে</span>
              </>
            ) : (
              <>
                <Gift className="w-4 h-4" />
                <span>আজকের বোনাস সংগ্রহ করুন</span>
              </>
            )}
          </button>
        </section>
      </div>

      {/* Quick Actions */}
      <section aria-label="দ্রুত কাজ" className="space-y-3">
        <h2 className="text-base font-bold">দ্রুত কাজ</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('gmail-task')}
            className="min-h-[90px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Mail className="w-6 h-6 text-rose-400" />
            <span className="text-xs font-semibold">জিমেইল কাজ</span>
            <span
              className={`text-[11px] font-bold font-mono-num ${
                sellSettings.gmailEnabled ? 'text-[var(--emerald)]' : 'text-[var(--muted)]'
              }`}
            >
              {sellSettings.gmailEnabled ? `+৳${toBn(sellSettings.gmailPrice)}` : 'শীঘ্রই আসছে'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('facebook-task')}
            className="min-h-[90px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <FacebookLogo className="w-7 h-7" />
            <span className="text-xs font-semibold">ফেসবুক কাজ</span>
            <span
              className={`text-[11px] font-bold font-mono-num ${
                sellSettings.facebookEnabled ? 'text-[var(--emerald)]' : 'text-[var(--muted)]'
              }`}
            >
              {sellSettings.facebookEnabled ? `+৳${toBn(sellSettings.facebookPrice)}` : 'শীঘ্রই আসছে'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="min-h-[90px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Landmark className="w-6 h-6 text-[var(--emerald)]" />
            <span className="text-xs font-semibold">টাকা উত্তোলন</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="min-h-[90px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Users className="w-6 h-6 text-[var(--gold)]" />
            <span className="text-xs font-semibold">রেফার ও বোনাস</span>
          </button>
        </div>
      </section>

      {/* Redeem Code + Live Support Quick Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section
          aria-label="রিডিম কোড"
          className="lg:col-span-7 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 space-y-3 flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-[var(--gold)] flex items-center justify-center shrink-0">
                <Ticket className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold">রিডিম কোড (Redeem Code)</h2>
                <p className="text-xs text-[var(--muted)]">
                  অ্যাডমিনের দেওয়া রিডিম কোড ব্যবহার করে ইনস্ট্যান্ট বোনাস নিন (প্রতি কোড ১ বার)
                </p>
              </div>
            </div>
            {redeemClaims.length > 0 && (
              <button
                type="button"
                onClick={() => setShowRedeemHistory((prev) => !prev)}
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] text-[11px] font-semibold text-[var(--text)] flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>ক্লেইম ({toBn(redeemClaims.length)})</span>
                {showRedeemHistory ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>

          <form onSubmit={handlePromoSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              maxLength={32}
              value={promoCode}
              onChange={(e) => {
                setPromoCode(e.target.value.toUpperCase());
                if (redeemError) setRedeemError(null);
              }}
              placeholder="রিডিম কোড লিখুন (যেমন: TKD-BONUS10)"
              aria-label="রিডিম কোড লিখুন"
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-mono-num uppercase tracking-wider focus:outline-none focus:border-[var(--primary)]"
            />
            <button
              type="submit"
              disabled={!onRedeemCode || redeemSubmitting || busy}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              {redeemSubmitting ? 'যাচাই হচ্ছে...' : 'রিডিম করুন'}
            </button>
          </form>

          {redeemError && (
            <p className="text-xs text-[var(--danger)] font-medium">{redeemError}</p>
          )}

          {showRedeemHistory && redeemClaims.length > 0 && (
            <div className="pt-2 border-t border-[var(--border)] divide-y divide-[var(--border)] max-h-40 overflow-y-auto">
              {redeemClaims.map((claim) => (
                <div
                  key={claim.id}
                  className="py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono-num font-bold text-[var(--text)]">
                      {claim.code}
                    </span>
                    <span className="text-[var(--muted)] ml-2">{claim.dateLabel}</span>
                  </div>
                  <span className="font-mono-num font-bold text-[var(--emerald)] shrink-0">
                    +৳{fmtAmount(claim.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold">লাইভ সাপোর্ট</h2>
              <p className="text-xs text-[var(--muted)]">
                যেকোনো সমস্যা বা সাহায্যের জন্য সরাসরি অ্যাডমিনকে মেসেজ করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('support')}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[var(--surface-2)] hover:border-[var(--primary)] border border-[var(--border)] text-[var(--text)] text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            মেসেজ করুন
          </button>
        </section>
      </div>

      {/* Today's Stats + Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5">
          <h2 className="text-base font-bold mb-3">আজকের পরিসংখ্যান</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <p className="text-xs text-[var(--muted)]">আজকের আয়</p>
              <p className="text-xl font-bold font-mono-num mt-1 text-[var(--emerald)]">
                ৳{fmtAmount(normalized.dailyTodayEarn)}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <p className="text-xs text-[var(--muted)]">চেক-ইন স্ট্রিক</p>
              <p className="text-xl font-bold font-mono-num mt-1 text-[var(--gold)]">
                {toBn(streakDisplay.effectiveCount)} দিন
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <p className="text-xs text-[var(--muted)]">মোট রেফারেল</p>
              <p className="text-xl font-bold font-mono-num mt-1 text-[var(--primary)]">
                {toBn(account.referrals)} জন
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4">
              <p className="text-xs text-[var(--muted)]">রেফারেল আয়</p>
              <p className="text-xl font-bold font-mono-num mt-1">
                ৳{fmtAmount(account.refEarned)}
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7">
          <h2 className="text-base font-bold mb-3">সাম্প্রতিক লেনদেন</h2>
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)]">
            {transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-[var(--muted)]">
                কোনো লেনদেন এখনো রেকর্ড হয়নি
              </div>
            ) : (
              transactions.slice(0, 5).map((tx) => (
                <div key={tx.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-lg shrink-0">
                      {tx.icon}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{tx.title}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {tx.dateLabel} · {tx.receiptId ? `রসিদ ${tx.receiptId.slice(0, 10)}` : 'যাচাইকৃত'}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-sm font-bold font-mono-num whitespace-nowrap ${
                      tx.type === 'in' ? 'text-[var(--emerald)]' : 'text-[var(--danger)]'
                    }`}
                  >
                    {tx.type === 'in' ? '+' : '-'}৳{fmtAmount(tx.amount)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
