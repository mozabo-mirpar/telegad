import { useState } from 'react';
import { userApi } from './services/api';
import { displayToPostPrice } from './utils/usdt';

interface Props {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export default function AddChannelModal({ open, onClose, onSuccess }: Props) {
  const [channelUsername, setChannelUsername] = useState('');
  const [postPrice, setPostPrice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = channelUsername.trim().replace(/^@/, '') || channelUsername.trim();
    if (!username) {
      setError('Enter channel username');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const priceSmallest = displayToPostPrice(postPrice);
      await userApi.addChannel(username, priceSmallest || undefined);
      onSuccess();
      onClose();
      setChannelUsername('');
      setPostPrice('');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err as Error)?.message ??
        'Failed to add channel';
      setError(String(msg));
    } finally {
      setSubmitting(false);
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
          <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Add channel</h2>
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
          <p className="mb-3 text-sm text-[var(--tg-theme-hint-color)]">
            Enter the channel username. You must be the channel owner or an administrator.
          </p>
          <p className="mb-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-[var(--tg-theme-text-color)]">
            Add the bot to the channel as an administrator first. Then come back here and enter the channel username.
          </p>
          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Channel username</label>
            <input
              type="text"
              placeholder="@channel or channel"
              value={channelUsername}
              onChange={(e) => setChannelUsername(e.target.value)}
              className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              autoFocus
              disabled={submitting}
            />
          </div>
          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Post price (optional, USDT)</label>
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
          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2">
              <p className="text-sm font-medium text-red-600 dark:text-red-400">{error}</p>
              {error.toLowerCase().includes('bot') && error.toLowerCase().includes('channel') && (
                <p className="mt-1 text-xs text-[var(--tg-theme-hint-color)]">
                  Add the bot to the channel as an administrator, then try again.
                </p>
              )}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--tg-theme-button-color)] py-2 text-[var(--tg-theme-button-text-color)] disabled:opacity-50"
          >
            {submitting ? 'Checking…' : 'Add channel'}
          </button>
        </form>
      </div>
    </div>
  );
}
