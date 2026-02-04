import { useState, useEffect } from 'react';
import { userApi } from './services/api';
import type { UserChannel } from './types';
import { postPriceToDisplay, displayToPostPrice } from './utils/usdt';

interface Props {
  open: boolean;
  onClose: () => void;
  channel: UserChannel | null;
  onSuccess: () => void;
}

const AD_TIME_OPTIONS = [1, 3, 6, 12, 24] as const;

export default function EditChannelModal({ open, onClose, channel, onSuccess }: Props) {
  const [postPrice, setPostPrice] = useState('');
  const [adTimeHours, setAdTimeHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (channel) {
      setPostPrice(postPriceToDisplay(channel.postPrice));
      setAdTimeHours(channel.adTimeHours ?? 24);
    }
  }, [channel]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!channel) return;
    setSubmitting(true);
    setError(null);
    try {
      const priceSmallest = displayToPostPrice(postPrice);
      await userApi.updateChannel(channel.id, {
        postPrice: priceSmallest || null,
        adTimeHours,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err as Error)?.message ??
        'Failed to update channel';
      setError(String(msg));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshStats = async () => {
    if (!channel) return;
    setRefreshing(true);
    setError(null);
    try {
      await userApi.refreshChannelStats(channel.id);
      onSuccess();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err as Error)?.message ??
        'Failed to refresh stats';
      setError(String(msg));
    } finally {
      setRefreshing(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-[var(--tg-theme-bg-color)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--tg-theme-hint-color)]/20 px-4 py-3">
          <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Edit channel</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--tg-theme-hint-color)] hover:bg-[var(--tg-theme-secondary-bg-color)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-4">
          {channel && (
            <p className="mb-3 text-sm text-[var(--tg-theme-hint-color)]">
              {channel.channelUsername} · {channel.role}
              {channel.subscriberCount != null && (
                <> · {channel.subscriberCount.toLocaleString()} subscribers</>
              )}
            </p>
          )}
          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Post price (USDT)</label>
            <input
              type="text"
              inputMode="decimal"
              placeholder="e.g. 1 or 0.5 USDT (6 decimals)"
              value={postPrice}
              onChange={(e) => setPostPrice(e.target.value)}
              className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              disabled={submitting}
            />
          </div>
          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Ad time</label>
            <select
              value={adTimeHours}
              onChange={(e) => setAdTimeHours(Number(e.target.value))}
              className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              disabled={submitting}
            >
              {AD_TIME_OPTIONS.map((h) => (
                <option key={h} value={h}>
                  {h === 24 ? '24H' : `${h}H`}
                </option>
              ))}
            </select>
          </div>
          <div className="mb-4 flex gap-2">
            <button
              type="button"
              onClick={handleRefreshStats}
              disabled={refreshing || submitting}
              className="flex-1 rounded-lg border border-[var(--tg-theme-hint-color)]/30 py-2 text-sm text-[var(--tg-theme-text-color)] disabled:opacity-50"
            >
              {refreshing ? 'Refreshing…' : 'Refresh subscriber count'}
            </button>
          </div>
          {error && <p className="mb-4 text-sm text-red-500">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--tg-theme-button-color)] py-2 text-[var(--tg-theme-button-text-color)] disabled:opacity-50"
          >
            {submitting ? 'Saving…' : 'Save'}
          </button>
        </form>
      </div>
    </div>
  );
}
