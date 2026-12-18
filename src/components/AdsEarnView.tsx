import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  ListChecks,
  Play,
  ShieldAlert,
  Tv,
} from 'lucide-react';
import type { UserAccount } from '../services/firestoreService';
import { startAdWatchSession } from '../services/secureApi';
import {
  AD_REWARD_BDT,
  AD_WATCH_SECONDS,
  fmtAmount,
  formatAppErrorMessage,
  MAX_DAILY_ADS,
  normalizeDailyCounters,
  roundMoney,
  toBn,
  todayKey,
} from '../utils/takadearLogic';

interface AdsEarnViewProps {
  account: UserAccount;
  busy: boolean;
  onCompleteAdWatch: (sessionToken: string, watchSeconds: number) => Promise<void>;
  onBackHome: () => void;
  onGoTasks: () => void;
  onToast: (msg: string, variant?: 'default' | 'ok' | 'err' | 'gold') => void;
}

type WatchPhase = 'idle' | 'starting' | 'watching' | 'ready' | 'claiming';

export const AdsEarnView: React.FC<AdsEarnViewProps> = ({
  account,
  busy,
  onCompleteAdWatch,
  onBackHome,
  onGoTasks,
  onToast,
}) => {
  const today = todayKey();
  const normalized = normalizeDailyCounters(account, today);
  const dailyAds = Math.max(0, Math.trunc(Number(normalized.dailyAds || 0)));
  const remainingAds = Math.max(0, MAX_DAILY_ADS - dailyAds);
  const limitReached = remainingAds <= 0;
  const todayAdEarn = roundMoney(dailyAds * AD_REWARD_BDT);
  const maxDailyEarn = roundMoney(MAX_DAILY_ADS * AD_REWARD_BDT);
  const progressPct = Math.min(100, Math.round((dailyAds / MAX_DAILY_ADS) * 100));

  const [phase, setPhase] = useState<WatchPhase>('idle');
  const [secondsLeft, setSecondsLeft] = useState<number>(AD_WATCH_SECONDS);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startedAtRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const claimLockRef = useRef(false);

  const clearWatchTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearWatchTimer();
    };
  }, []);

  const triggerMonetagAd = (preferPopup = false) => {
    const sdkFn = window.show_12503989;
    if (typeof sdkFn !== 'function') return;
    try {
      if (preferPopup) {
        void Promise.resolve(sdkFn('pop')).catch(() => {});
        return;
      }
      void Promise.resolve(sdkFn()).catch(() => {
        try {
          void Promise.resolve(sdkFn('pop')).catch(() => {});
        } catch {
          // Non-blocking fallback
        }
      });
    } catch {
      try {
        void Promise.resolve(sdkFn('pop')).catch(() => {});
      } catch {
        // Ignore ad blocker or SDK errors cleanly
      }
    }
  };

  const executeClaim = async (token: string) => {
    if (claimLockRef.current) return;
    claimLockRef.current = true;
    setPhase('claiming');
    setError(null);
    try {
      const elapsedSec = Math.max(
        AD_WATCH_SECONDS,
        Math.round((Date.now() - startedAtRef.current) / 1000)
      );
      await onCompleteAdWatch(token, elapsedSec);
      setSessionToken(null);
      setSecondsLeft(AD_WATCH_SECONDS);
      setPhase('idle');
    } catch (err) {
      setError(formatAppErrorMessage(err, 'অ্যাড বোনাস যোগ করতে সমস্যা হয়েছে'));
      setPhase('ready');
    } finally {
      claimLockRef.current = false;
    }
  };

  const handleStartAd = async () => {
    if (limitReached || busy || phase !== 'idle') return;
    setError(null);
    setPhase('starting');
    try {
      const session = await startAdWatchSession(AD_WATCH_SECONDS);
      const token = session.sessionToken;
      setSessionToken(token);
      startedAtRef.current = Date.now();
      setSecondsLeft(AD_WATCH_SECONDS);
      setPhase('watching');

      triggerMonetagAd(false);

      clearWatchTimer();
      timerRef.current = window.setInterval(() => {
        const elapsedMs = Date.now() - startedAtRef.current;
        const left = Math.max(0, Math.ceil((AD_WATCH_SECONDS * 1000 - elapsedMs) / 1000));
        setSecondsLeft(left);
        if (elapsedMs >= AD_WATCH_SECONDS * 1000) {
          clearWatchTimer();
          setSecondsLeft(0);
          void executeClaim(token);
        }
      }, 250);
    } catch (err) {
      setError(formatAppErrorMessage(err, 'বিজ্ঞাপন সেশন শুরু করা যায়নি'));
      setPhase('idle');
    }
  };

  const handleRetryClaim = () => {
    if (!sessionToken || phase !== 'ready') return;
    void executeClaim(sessionToken);
  };

  const handleManualPopupOpen = () => {
    triggerMonetagAd(true);
    onToast('বিজ্ঞাপন পপ-আপ খোলা হয়েছে', 'default');
  };

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const timerProgress =
    phase === 'watching'
      ? Math.min(1, Math.max(0, (AD_WATCH_SECONDS - secondsLeft) / AD_WATCH_SECONDS))
      : phase === 'ready' || phase === 'claiming'
        ? 1
        : 0;
  const strokeDashoffset = ringCircumference * (1 - timerProgress);

  return (
    <div className="space-y-6">
      {/* Top Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>হোমে ফিরে যান</span>
        </button>

        <button
          type="button"
          onClick={onGoTasks}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ListChecks className="w-4 h-4 text-[var(--primary)]" />
          <span>সকল টাস্ক দেখুন</span>
        </button>
      </div>

      {/* Header & Daily Quota Progress */}
      <section className="rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Tv className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold">Ads Earn · বিজ্ঞাপন দেখে আয়</h1>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-md ${
                    limitReached
                      ? 'bg-emerald-500/15 text-[var(--emerald)]'
                      : 'bg-amber-500/15 text-[var(--gold)]'
                  }`}
                >
                  {limitReached ? 'আজকের কোটা পূর্ণ' : `${toBn(remainingAds)}টি বাকি`}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[var(--muted)] mt-1 leading-relaxed">
                প্রতিটি বিজ্ঞাপন {toBn(AD_WATCH_SECONDS)} সেকেন্ড দেখলে +৳{fmtAmount(AD_REWARD_BDT)} পাবেন · প্রতিদিন সর্বোচ্চ {toBn(MAX_DAILY_ADS)}টি অ্যাড দেখা যাবে
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] px-4 py-2.5 text-right shrink-0">
            <span className="block text-[11px] text-[var(--muted)]">প্রতি অ্যাড</span>
            <span className="text-xl font-bold font-mono-num text-[var(--emerald)]">
              +৳{fmtAmount(AD_REWARD_BDT)}
            </span>
          </div>
        </div>

        {/* Daily Stats Grid & Progress Bar */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-[var(--muted)]">আজকের অ্যাড অগ্রগতি</span>
            <span className="font-mono-num font-bold text-[var(--text)]">
              {toBn(dailyAds)} / {toBn(MAX_DAILY_ADS)}টি ({toBn(progressPct)}%)
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden border border-[var(--border)]">
            <div
              className="h-full bg-gradient-to-r from-[var(--primary)] to-[var(--emerald)] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <div className="grid grid-cols-3 gap-3 pt-1">
            <div className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]">
              <p className="text-[11px] text-[var(--muted)]">আজকের অ্যাড আয়</p>
              <p className="text-base font-bold font-mono-num text-[var(--emerald)] mt-0.5">
                ৳{fmtAmount(todayAdEarn)}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]">
              <p className="text-[11px] text-[var(--muted)]">দৈনিক সর্বোচ্চ</p>
              <p className="text-base font-bold font-mono-num text-[var(--gold)] mt-0.5">
                ৳{fmtAmount(maxDailyEarn)}
              </p>
            </div>
            <div className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]">
              <p className="text-[11px] text-[var(--muted)]">সময়কাল</p>
              <p className="text-base font-bold font-mono-num mt-0.5">
                {toBn(AD_WATCH_SECONDS)} সেকেন্ড
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Main Split: Watch Action Card + Instructions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-6 flex flex-col items-center text-center space-y-5">
          {/* 15s Countdown Visual Ring */}
          <div className="relative w-32 h-32 flex items-center justify-center">
            <svg className="w-32 h-32 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke="var(--surface-2)"
                strokeWidth="8"
              />
              <circle
                cx="56"
                cy="56"
                r={ringRadius}
                fill="none"
                stroke={limitReached ? 'var(--emerald)' : 'var(--primary)'}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={limitReached ? 0 : strokeDashoffset}
                className="transition-all duration-200"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              {limitReached ? (
                <>
                  <CheckCircle2 className="w-8 h-8 text-[var(--emerald)]" />
                  <span className="text-[11px] font-bold text-[var(--emerald)] mt-1">সম্পন্ন</span>
                </>
              ) : phase === 'watching' ? (
                <>
                  <span className="text-3xl font-bold font-mono-num text-[var(--primary)]">
                    {toBn(secondsLeft)}
                  </span>
                  <span className="text-[11px] text-[var(--muted)]">সেকেন্ড</span>
                </>
              ) : (
                <>
                  <span className="text-2xl font-bold font-mono-num text-[var(--emerald)]">
                    +৳{fmtAmount(AD_REWARD_BDT)}
                  </span>
                  <span className="text-[11px] text-[var(--muted)] font-mono-num">
                    {toBn(AD_WATCH_SECONDS)} সেকেন্ড
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1 max-w-md">
            <h2 className="text-base sm:text-lg font-bold">
              {limitReached
                ? 'আজকের ২০টি অ্যাড দেখা সম্পন্ন হয়েছে'
                : phase === 'starting'
                  ? 'বিজ্ঞাপন প্রস্তুত হচ্ছে...'
                  : phase === 'watching'
                    ? `বিজ্ঞাপন দেখুন · আর ${toBn(secondsLeft)} সেকেন্ড বাকি`
                    : phase === 'claiming'
                      ? 'বোনাস যাচাই ও ব্যালেন্সে যোগ হচ্ছে...'
                      : phase === 'ready'
                        ? '১৫ সেকেন্ড সম্পন্ন হয়েছে!'
                        : `বিজ্ঞাপন দেখে +৳${fmtAmount(AD_REWARD_BDT)} আয় করুন`}
            </h2>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {limitReached
                ? 'আজকের সর্বোচ্চ ২০টি অ্যাড দেখে আপনি ৳৪.০০ পর্যন্ত বোনাস নিয়েছেন। আগামীকাল আবার নতুন অ্যাড দেখতে পারবেন।'
                : phase === 'watching'
                  ? 'টাইমার শেষ না হওয়া পর্যন্ত অপেক্ষা করুন — ১৫ সেকেন্ড পূর্ণ হলেই অটোমেটিক টাকা যোগ হবে।'
                  : 'নিচের বাটনে চাপ দিলে অ্যাড ওপেন হবে এবং ১৫ সেকেন্ডের সেশন শুরু হবে।'}
            </p>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[var(--danger)] flex items-center justify-center gap-1.5">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </p>
          )}

          <div className="w-full max-w-sm space-y-2.5">
            {phase === 'ready' ? (
              <button
                type="button"
                disabled={busy}
                onClick={handleRetryClaim}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--emerald)] hover:opacity-95 text-slate-950 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>বোনাস সংগ্রহ করুন (+৳{fmtAmount(AD_REWARD_BDT)})</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={limitReached || busy || phase !== 'idle'}
                onClick={() => void handleStartAd()}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity cursor-pointer whitespace-nowrap disabled:bg-[var(--surface-2)] disabled:text-[var(--muted)] disabled:cursor-not-allowed"
              >
                {phase === 'watching' ? (
                  <>
                    <Clock className="w-4 h-4 shrink-0 animate-pulse" />
                    <span>অপেক্ষা করুন ({toBn(secondsLeft)} সেকেন্ড)</span>
                  </>
                ) : limitReached ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>আজকের লিমিট পূর্ণ ({toBn(MAX_DAILY_ADS)}/{toBn(MAX_DAILY_ADS)})</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 shrink-0" />
                    <span>বিজ্ঞাপন দেখুন (১৫ সেকেন্ড · +৳০.২০)</span>
                  </>
                )}
              </button>
            )}

            {phase === 'watching' && (
              <button
                type="button"
                onClick={handleManualPopupOpen}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>পপ-আপ বিজ্ঞাপন খুলুন</span>
              </button>
            )}
          </div>
        </section>

        {/* Rules & Payout Info */}
        <section className="lg:col-span-5 rounded-3xl bg-[var(--surface)] border border-[var(--border)] p-5 sm:p-6 space-y-4">
          <h2 className="text-base font-bold">নিয়মাবলি ও তথ্য</h2>
          <ol className="space-y-3 text-xs sm:text-sm text-[var(--muted)] leading-relaxed">
            <li className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]">
              <strong className="text-[var(--text)]">১. ১৫ সেকেন্ড দেখুন:</strong> প্রতিটি অ্যাড কমপক্ষে ১৫ সেকেন্ড সম্পূর্ণ দেখতে হবে।
            </li>
            <li className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]">
              <strong className="text-[var(--text)]">২. তাৎক্ষণিক পেমেন্ট:</strong> সময় পূর্ণ হলে স্বয়ংক্রিয়ভাবে মূল ব্যালেন্সে +৳০.২০ যোগ হবে।
            </li>
            <li className="p-3 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)]">
              <strong className="text-[var(--text)]">৩. দৈনিক ২০টি অ্যাড:</strong> প্রতিদিন সর্বোচ্চ ২০টি অ্যাড দেখে মোট ৳৪.০০ পর্যন্ত আয় করা যাবে।
            </li>
          </ol>
        </section>
      </div>
    </div>
  );
};
