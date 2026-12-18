import React, { useEffect, useState } from 'react';
import {
  Copy,
  CheckCircle2,
  Clock,
  KeyRound,
  Mail,
  ShieldAlert,
  Tv,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  AccountSubmissionRecord,
  ReferralClaimRecord,
  UserAccount,
} from '../services/firestoreService';
import {
  AD_REWARD_BDT,
  AD_WATCH_SECONDS,
  DEFAULT_REFERRAL_SETTINGS,
  fmtAmount,
  fmtBnReward,
  formatAppErrorMessage,
  MAX_DAILY_ADS,
  normalizeDailyCounters,
  toBn,
  todayKey,
  validateAccountSubmissionInput,
  type AccountPlatform,
  type AccountSellSettingsConfig,
  type ReferralSettingsConfig,
} from '../utils/takadearLogic';
import { Modal } from './Modal';
import { FacebookLogo } from './FacebookLogo';
import { InstagramLogo } from './InstagramLogo';
import { ReferralShareBox } from './ReferralShareBox';

interface TasksViewProps {
  account: UserAccount;
  sellSettings: AccountSellSettingsConfig;
  referralSettings?: ReferralSettingsConfig;
  referrerClaims?: ReferralClaimRecord[];
  submissions: AccountSubmissionRecord[];
  onSubmitAccountSale: (params: {
    platform: AccountPlatform;
    identifier: string;
    password: string;
    twoFactorKey?: string;
    note?: string;
  }) => Promise<void>;
  onOpenAdsEarn?: () => void;
  onToast: (msg: string, variant?: 'default' | 'ok' | 'err' | 'gold') => void;
}

export const TasksView: React.FC<TasksViewProps> = ({
  account,
  sellSettings,
  referralSettings = DEFAULT_REFERRAL_SETTINGS,
  referrerClaims = [],
  submissions,
  onSubmitAccountSale,
  onOpenAdsEarn,
  onToast,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);

  const [sellModal, setSellModal] = useState<AccountPlatform | null>(null);
  const [sellIdentifier, setSellIdentifier] = useState('');
  const [sellPassword, setSellPassword] = useState('');
  const [sellTwoFactorKey, setSellTwoFactorKey] = useState('');
  const [sellNote, setSellNote] = useState('');
  const [sellError, setSellError] = useState<string | null>(null);

  const today = todayKey();
  const normalized = normalizeDailyCounters(account, today);
  const dailyAds = Math.max(0, Math.trunc(Number(normalized.dailyAds || 0)));

  useEffect(() => {
    if (!sellModal) return;
    const isEnabled =
      sellModal === 'gmail'
        ? sellSettings.gmailEnabled
        : sellModal === 'facebook'
          ? sellSettings.facebookEnabled
          : sellSettings.instagramEnabled;
    if (!isEnabled) {
      setSellModal(null);
      onToast('এই কাজটি বর্তমানে বন্ধ — শীঘ্রই আসছে', 'gold');
    }
  }, [sellModal, sellSettings, onToast]);

  const openSellModal = (platform: AccountPlatform) => {
    const enabled =
      platform === 'gmail'
        ? sellSettings.gmailEnabled
        : platform === 'facebook'
          ? sellSettings.facebookEnabled
          : sellSettings.instagramEnabled;
    if (!enabled) {
      onToast('এই কাজটি শীঘ্রই আসছে', 'gold');
      return;
    }
    const presetPassword =
      platform === 'gmail'
        ? sellSettings.gmailPassword
        : platform === 'facebook'
          ? sellSettings.facebookPassword
          : sellSettings.instagramPassword;
    setSellModal(platform);
    setSellIdentifier('');
    setSellPassword(presetPassword || '');
    setSellTwoFactorKey('');
    setSellNote('');
    setSellError(null);
  };

  const handleSellSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sellModal) return;
    setSellError(null);
    const err = validateAccountSubmissionInput(
      sellModal,
      sellIdentifier,
      sellPassword,
      sellTwoFactorKey
    );
    if (err) {
      setSellError(err);
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitAccountSale({
        platform: sellModal,
        identifier: sellIdentifier.trim(),
        password: sellPassword.trim(),
        twoFactorKey: sellModal === 'instagram' ? sellTwoFactorKey.trim() : undefined,
        note: sellModal === 'facebook' ? sellNote.trim() : undefined,
      });
      setSellModal(null);
    } catch (submitErr) {
      setSellError(formatAppErrorMessage(submitErr, 'সাবমিট করতে সমস্যা হয়েছে'));
    } finally {
      setSubmitting(false);
    }
  };

  const copyText = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      onToast(`${label} কপি হয়েছে`, 'ok');
    } catch {
      onToast('কপি করা যায়নি', 'err');
    }
  };

  const accountSellCards: Array<{
    platform: AccountPlatform;
    title: string;
    shortName: string;
    icon: string;
    enabled: boolean;
    price: number;
    password: string;
    note: string;
  }> = [
    {
      platform: 'gmail',
      title: 'জিমেইল সেল (Gmail Sell)',
      shortName: 'জিমেইল',
      icon: '📧',
      enabled: sellSettings.gmailEnabled,
      price: sellSettings.gmailPrice,
      password: sellSettings.gmailPassword,
      note: sellSettings.gmailNote,
    },
    {
      platform: 'facebook',
      title: 'ফেসবুক সেল (Facebook Sell)',
      shortName: 'ফেসবুক',
      icon: '📘',
      enabled: sellSettings.facebookEnabled,
      price: sellSettings.facebookPrice,
      password: sellSettings.facebookPassword,
      note: sellSettings.facebookNote,
    },
    {
      platform: 'instagram',
      title: 'ইনস্টাগ্রাম সেল (Instagram Sell)',
      shortName: 'ইনস্টাগ্রাম',
      icon: '📸',
      enabled: sellSettings.instagramEnabled,
      price: sellSettings.instagramPrice,
      password: sellSettings.instagramPassword,
      note: sellSettings.instagramNote,
    },
  ];

  const activeSellPrice =
    sellModal === 'gmail'
      ? sellSettings.gmailPrice
      : sellModal === 'facebook'
        ? sellSettings.facebookPrice
        : sellSettings.instagramPrice;
  const activeSellAdminPass =
    sellModal === 'gmail'
      ? sellSettings.gmailPassword
      : sellModal === 'facebook'
        ? sellSettings.facebookPassword
        : sellSettings.instagramPassword;

  return (
    <div className="space-y-6">
      {/* Ads Earn Highlight Card */}
      {onOpenAdsEarn && (
        <section className="rounded-2xl bg-[var(--surface)] border border-[var(--primary)]/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Tv className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold">Ads Earn — বিজ্ঞাপন দেখে আয়</h2>
                <span className="text-xs font-bold font-mono-num text-[var(--emerald)]">
                  +৳{fmtAmount(AD_REWARD_BDT)} / {toBn(AD_WATCH_SECONDS)} সেকেন্ড
                </span>
              </div>
              <p className="text-xs text-[var(--muted)] mt-0.5 font-mono-num">
                আজকের অ্যাড: {toBn(dailyAds)} / {toBn(MAX_DAILY_ADS)}টি · প্রতিদিন সর্বোচ্চ ৳৪.০০ পর্যন্ত আয় করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAdsEarn}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs sm:text-sm font-semibold transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            Ads Earn খুলুন
          </button>
        </section>
      )}

      {/* Featured Account Sell Tasks */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-lg font-bold">জিমেইল, ফেসবুক ও ইনস্টাগ্রাম সেল টাস্ক</h2>
          <p className="text-xs text-[var(--muted)]">
            অ্যাডমিন যাচাই করে এপ্রুভ করলে টাকা ব্যালেন্সে যোগ হবে, রিজেক্ট করলে টাকা যোগ হবে না
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {accountSellCards.map((card) => (
            <div
              key={card.platform}
              className={`rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 flex flex-col justify-between gap-4 ${
                !card.enabled ? 'opacity-80' : ''
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-2xl shrink-0">
                      {card.platform === 'gmail' ? (
                        card.icon
                      ) : card.platform === 'facebook' ? (
                        <FacebookLogo className="w-7 h-7" />
                      ) : (
                        <InstagramLogo className="w-7 h-7" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold truncate">{card.title}</h3>
                      <p className="text-xs text-[var(--muted)] mt-0.5 line-clamp-2">
                        {card.enabled
                          ? card.note || 'অ্যাকাউন্টের তথ্য সাবমিট করুন'
                          : 'এই কাজটি শীঘ্রই আসছে'}
                      </p>
                    </div>
                  </div>
                  {card.enabled && (
                    <span className="text-sm font-bold font-mono-num text-[var(--emerald)] shrink-0">
                      +৳{toBn(card.price)}
                    </span>
                  )}
                </div>

                {card.enabled && card.password && (
                  <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[var(--muted)]">অ্যাডমিনের নির্ধারিত পাসওয়ার্ড</p>
                      <p className="text-xs font-bold font-mono-num text-[var(--text)] truncate">
                        {card.password}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(card.password, 'পাসওয়ার্ড')}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>কপি</span>
                    </button>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={!card.enabled || submitting}
                onClick={() => openSellModal(card.platform)}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs font-semibold transition-opacity cursor-pointer disabled:bg-[var(--surface-2)] disabled:text-[var(--muted)] disabled:cursor-not-allowed"
              >
                {card.enabled ? `${card.shortName} সাবমিট করুন` : 'শীঘ্রই আসছে'}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* User's Account Sell Submissions Status */}
      {submissions.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-base font-bold">আপনার সাবমিট করা অ্যাকাউন্টসমূহ</h3>
          <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] divide-y divide-[var(--border)]">
            {submissions.slice(0, 10).map((sub) => (
              <div key={sub.id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-lg shrink-0">
                    {sub.platform === 'gmail' ? (
                      '📧'
                    ) : sub.platform === 'facebook' ? (
                      <FacebookLogo className="w-6 h-6" />
                    ) : (
                      <InstagramLogo className="w-6 h-6" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">
                      {sub.platform === 'gmail'
                        ? 'জিমেইল সেল'
                        : sub.platform === 'facebook'
                          ? 'ফেসবুক সেল'
                          : 'ইনস্টাগ্রাম সেল'}{' '}
                      · <span className="font-mono-num text-[var(--muted)]">{sub.maskedIdentifier}</span>
                    </p>
                    <p className="text-xs text-[var(--muted)] mt-0.5">
                      {sub.dateLabel}
                      {sub.twoFactorKey ? ' · 2FA যুক্ত' : ''}
                      {sub.adminNote ? ` · নোট: ${sub.adminNote}` : ''}
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold font-mono-num">৳{fmtAmount(sub.amount)}</p>
                  <p
                    className={`text-xs font-bold flex items-center justify-end gap-1 ${
                      sub.status === 'এপ্রুভড'
                        ? 'text-[var(--emerald)]'
                        : sub.status === 'রিজেক্টেড'
                          ? 'text-[var(--danger)]'
                          : 'text-[var(--gold)]'
                    }`}
                  >
                    {sub.status === 'এপ্রুভড' ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : sub.status === 'রিজেক্টেড' ? (
                      <XCircle className="w-3.5 h-3.5" />
                    ) : (
                      <Clock className="w-3.5 h-3.5" />
                    )}
                    <span>{sub.status}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Referral Invite Card */}
      <section className="rounded-2xl bg-[var(--surface)] border border-[var(--border)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--gold)] shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold">বন্ধু আমন্ত্রণ ও রেফারেল বোনাস</h3>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              প্রতি সফল রেফারে আপনি{' '}
              <span className="font-bold font-mono-num text-[var(--emerald)]">
                +৳{fmtBnReward(referralSettings.referrerBonus)}
              </span>{' '}
              এবং বন্ধু{' '}
              <span className="font-bold font-mono-num text-[var(--primary)]">
                +৳{fmtBnReward(referralSettings.friendBonus)}
              </span>{' '}
              পাবেন · শর্ত: {toBn(Math.max(1, referralSettings.minTasks))}টি এপ্রুভড টাস্ক
            </p>
            {referrerClaims.length > 0 && (
              <p className="text-[11px] text-[var(--muted)] font-mono-num mt-1">
                আমন্ত্রিত: {toBn(referrerClaims.length)} জন · এক্টিভ:{' '}
                <span className="text-[var(--emerald)] font-semibold">
                  {toBn(referrerClaims.filter((c) => c.displayStatus === 'এক্টিভ').length)}
                </span>{' '}
                · পেন্ডিং:{' '}
                <span className="text-[var(--gold)] font-semibold">
                  {toBn(referrerClaims.filter((c) => c.displayStatus === 'পেন্ডিং').length)}
                </span>
              </p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setInviteOpen(true)}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[var(--primary)] hover:opacity-95 text-white text-xs font-semibold transition-opacity cursor-pointer whitespace-nowrap shrink-0"
        >
          রেফার লিংক ও তালিকা দেখুন
        </button>
      </section>

      {/* Gmail / Facebook / Instagram Sell Submission Modal */}
      <Modal
        open={sellModal !== null}
        onClose={() => setSellModal(null)}
        title={
          sellModal === 'gmail'
            ? 'জিমেইল সেল সাবমিট করুন'
            : sellModal === 'facebook'
              ? 'ফেসবুক সেল সাবমিট করুন'
              : 'ইনস্টাগ্রাম সেল সাবমিট করুন'
        }
      >
        {sellModal && (
          <form onSubmit={handleSellSubmit} className="space-y-4">
            <div className="p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">অ্যাপ্রুভাল রিওয়ার্ড</span>
                <span className="font-bold font-mono-num text-[var(--emerald)]">
                  +৳{toBn(activeSellPrice)}
                </span>
              </div>
              {activeSellAdminPass && (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[var(--border)]">
                  <span className="text-[var(--muted)]">অ্যাডমিন পাসওয়ার্ড:</span>
                  <span className="font-bold font-mono-num text-[var(--text)]">
                    {activeSellAdminPass}
                  </span>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="sell-identifier" className="block text-xs font-medium text-[var(--muted)] mb-1">
                {sellModal === 'gmail'
                  ? 'জিমেইল ঠিকানা'
                  : sellModal === 'instagram'
                    ? 'ইনস্টাগ্রাম ইউজারনেম'
                    : 'ফেসবুক আইডি / মোবাইল নম্বর / ইমেইল'}
              </label>
              <input
                id="sell-identifier"
                type={sellModal === 'gmail' ? 'email' : 'text'}
                value={sellIdentifier}
                onChange={(e) => setSellIdentifier(e.target.value)}
                placeholder={
                  sellModal === 'gmail'
                    ? 'example@gmail.com'
                    : sellModal === 'instagram'
                      ? '@username বা username'
                      : '017XXXXXXXX বা ইমেইল'
                }
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div>
              <label htmlFor="sell-password" className="block text-xs font-medium text-[var(--muted)] mb-1">
                {sellModal === 'instagram' ? 'অ্যাডমিনের পাসওয়ার্ড' : 'অ্যাকাউন্টের পাসওয়ার্ড'}
              </label>
              <input
                id="sell-password"
                type="text"
                value={sellPassword}
                onChange={(e) => setSellPassword(e.target.value)}
                placeholder="কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-mono-num focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            {sellModal === 'instagram' && (
              <div>
                <label
                  htmlFor="sell-2fa-key"
                  className="block text-xs font-medium text-[var(--muted)] mb-1 flex items-center gap-1"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>টু ফ্যাক্টর কি (2FA Key)</span>
                </label>
                <input
                  id="sell-2fa-key"
                  type="text"
                  maxLength={200}
                  value={sellTwoFactorKey}
                  onChange={(e) => setSellTwoFactorKey(e.target.value)}
                  placeholder="যেমন: JBSW Y3DP EHPK 3PXP বা 2FA সিক্রেট কি"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-mono-num focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            )}

            {sellModal === 'facebook' && (
              <div>
                <label htmlFor="sell-note" className="block text-xs font-medium text-[var(--muted)] mb-1">
                  কুকিজ (ঐচ্ছিক)
                </label>
                <textarea
                  id="sell-note"
                  rows={2}
                  maxLength={600}
                  value={sellNote}
                  onChange={(e) => setSellNote(e.target.value)}
                  placeholder="ফেসবুক কুকিজ এখানে পেস্ট করুন (যেমন: c_user=...; xs=...)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-mono-num focus:outline-none focus:border-[var(--primary)] resize-y"
                />
              </div>
            )}

            {sellError && (
              <p role="alert" className="text-xs text-[var(--danger)] flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{sellError}</span>
              </p>
            )}

            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              সাবমিট করার পর এটি পেন্ডিং অবস্থায় চলে যাবে। অ্যাডমিন চেক করে ঠিক পেলে এপ্রুভ করবেন এবং আপনার ব্যালেন্সে টাকা যোগ হবে।
            </p>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] rounded-xl bg-[var(--primary)] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Mail className="w-4 h-4" />
              <span>{submitting ? 'সাবমিট হচ্ছে...' : 'পেন্ডিং হিসেবে সাবমিট করুন'}</span>
            </button>
          </form>
        )}
      </Modal>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="বন্ধুকে আমন্ত্রণ জানান"
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-[var(--text)]">
            বন্ধুকে আমন্ত্রণ জানালে আপনি{' '}
            <strong className="text-[var(--emerald)] font-mono-num">
              ৳{fmtBnReward(referralSettings.referrerBonus)}
            </strong>{' '}
            পাবেন এবং আপনার বন্ধু{' '}
            <strong className="text-[var(--primary)] font-mono-num">
              ৳{fmtBnReward(referralSettings.friendBonus)}
            </strong>{' '}
            বোনাস পাবে!
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-center">
              <p className="text-[11px] text-[var(--muted)]">আপনি পাবেন</p>
              <p className="text-base font-bold font-mono-num text-[var(--emerald)]">
                +৳{fmtBnReward(referralSettings.referrerBonus)}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/30 text-center">
              <p className="text-[11px] text-[var(--muted)]">আপনার বন্ধু পাবে</p>
              <p className="text-base font-bold font-mono-num text-[var(--primary)]">
                +৳{fmtBnReward(referralSettings.friendBonus)}
              </p>
            </div>
          </div>

          <ReferralShareBox
            refCode={account.refCode}
            authType={account.authType}
            referrerBonus={referralSettings.referrerBonus}
            friendBonus={referralSettings.friendBonus}
            referralDomain={referralSettings.referralDomain}
            onToast={onToast}
          />

          <div className="p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] space-y-1.5">
            <p className="text-xs font-bold text-[var(--text)]">রেফারেলের শর্তাবলি:</p>
            <ol className="list-decimal list-inside space-y-1 text-xs text-[var(--muted)] leading-relaxed">
              <li>
                আপনার বন্ধুকে আপনার রেফার লিংক থেকে অথবা রেফার কোড{' '}
                <strong className="font-mono-num text-[var(--text)]">{account.refCode}</strong> ব্যবহার করে অ্যাকাউন্ট খুলতে হবে।
              </li>
              <li>
                বন্ধু কমপক্ষে{' '}
                <strong className="font-mono-num text-[var(--text)]">
                  {toBn(Math.max(1, referralSettings.minTasks))}টি
                </strong>{' '}
                টাস্ক সাবমিট করে অ্যাডমিন এপ্রুভাল পেলে রেফার পেন্ডিং থেকে এক্টিভ হবে এবং বোনাস ব্যালেন্সে যোগ হবে।
              </li>
              {referralSettings.conditionNote && <li>{referralSettings.conditionNote}</li>}
            </ol>
          </div>

          {referrerClaims.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--text)]">
                আমন্ত্রিত বন্ধুরা ({toBn(referrerClaims.length)})
              </p>
              <div className="max-h-48 overflow-y-auto rounded-xl bg-[var(--surface-2)] border border-[var(--border)] divide-y divide-[var(--border)]">
                {referrerClaims.slice(0, 8).map((claim) => {
                  const isActive = claim.displayStatus === 'এক্টিভ';
                  return (
                    <div key={claim.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold truncate text-[var(--text)]">{claim.referredName}</p>
                        <p className="text-[11px] font-mono-num text-[var(--muted)] truncate">
                          {claim.referredEmailMasked} · টাস্ক {toBn(Math.min(claim.approvedTasksCount, claim.minTasks))}/
                          {toBn(claim.minTasks)}
                        </p>
                      </div>
                      <span
                        className={`font-bold flex items-center gap-1 shrink-0 ${
                          isActive ? 'text-[var(--emerald)]' : 'text-[var(--gold)]'
                        }`}
                      >
                        {isActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                        <span>{claim.displayStatus}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
