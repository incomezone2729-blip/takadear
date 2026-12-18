import React from 'react';
import {
  Check,
  Flame,
  Gift,
  Landmark,
  Mail,
  MessageCircle,
  Tv,
  Users,
} from 'lucide-react';
import { FacebookLogo } from './FacebookLogo';
import { InstagramLogo } from './InstagramLogo';
import type { TransactionRecord, UserAccount } from '../services/firestoreService';
import {
  AD_REWARD_BDT,
  DEFAULT_ACCOUNT_SELL_SETTINGS,
  fmtAmount,
  fmtBnReward,
  getActiveStreakDisplay,
  MAX_DAILY_ADS,
  normalizeDailyCounters,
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
  | 'instagram-task'
  | 'ads-earn'
  | 'support';

interface HomeViewProps {
  account: UserAccount;
  transactions: TransactionRecord[];
  sellSettings?: AccountSellSettingsConfig;
  busy: boolean;
  onNavigate: (page: NavPage) => void;
  onCheckin: () => Promise<void>;
}

export const HomeView: React.FC<HomeViewProps> = ({
  account,
  transactions,
  sellSettings = DEFAULT_ACCOUNT_SELL_SETTINGS,
  busy,
  onNavigate,
  onCheckin,
}) => {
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

            <div className="grid grid-cols-5 gap-2">
              {STREAK_BONUS.map((bonus, idx) => {
                const done = idx < streakDisplay.completedInCycle;
                const isNext = !checkedToday && idx === streakDisplay.nextIndex;
                return (
                  <div
                    key={idx}
                    className={`rounded-xl py-2.5 px-1 text-center border text-[11px] flex flex-col items-center justify-center gap-0.5 ${
                      done
                        ? 'bg-emerald-500/15 border-emerald-500/40 text-[var(--emerald)] font-semibold'
                        : isNext
                          ? 'bg-amber-500/15 border-amber-500/60 text-[var(--gold)] font-semibold'
                          : 'bg-[var(--surface-2)] border-transparent text-[var(--muted)]'
                    }`}
                  >
                    <span className="font-mono-num">দিন {toBn(idx + 1)}</span>
                    <span className="font-mono-num">৳{fmtBnReward(bonus)}</span>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--muted)] mt-2.5">
              টানা ৫ দিন চেক-ইন করুন (১ থেকে ৫ টাকা); একদিন মিস করলে আবার দিন ১ (৳১) থেকে শুরু হবে।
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
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            type="button"
            onClick={() => onNavigate('gmail-task')}
            className="min-h-[96px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
            className="min-h-[96px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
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
            onClick={() => onNavigate('instagram-task')}
            className="min-h-[96px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <InstagramLogo className="w-7 h-7" />
            <span className="text-xs font-semibold">ইনস্টাগ্রাম কাজ</span>
            <span
              className={`text-[11px] font-bold font-mono-num ${
                sellSettings.instagramEnabled ? 'text-[var(--emerald)]' : 'text-[var(--muted)]'
              }`}
            >
              {sellSettings.instagramEnabled ? `+৳${toBn(sellSettings.instagramPrice)}` : 'শীঘ্রই আসছে'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ads-earn')}
            className="min-h-[96px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Tv className="w-6 h-6 text-[var(--primary)]" />
            <span className="text-xs font-semibold">Ads Earn</span>
            <span className="text-[11px] font-bold font-mono-num text-[var(--emerald)]">
              +৳{fmtAmount(AD_REWARD_BDT)} · {toBn(normalized.dailyAds)}/{toBn(MAX_DAILY_ADS)}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('wallet')}
            className="min-h-[96px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Landmark className="w-6 h-6 text-[var(--emerald)]" />
            <span className="text-xs font-semibold">টাকা উত্তোলন</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="min-h-[96px] rounded-2xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] p-3.5 flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Users className="w-6 h-6 text-[var(--gold)]" />
            <span className="text-xs font-semibold">রেফার ও বোনাস</span>
          </button>
        </div>
      </section>

      {/* Live Support Quick Card */}
      <section className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0">
            <MessageCircle className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold">লাইভ সাপোর্ট ও সাহায্য</h2>
            <p className="text-xs text-[var(--muted)]">
              যেকোনো সমস্যা, পেমেন্ট সংক্রান্ত তথ্য বা সাহায্যের জন্য সরাসরি অ্যাডমিনকে মেসেজ করুন
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('support')}
          className="min-h-[44px] px-6 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer shrink-0"
        >
          মেসেজ করুন
        </button>
      </section>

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
