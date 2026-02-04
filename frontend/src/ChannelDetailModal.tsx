import { useState, useEffect, useCallback } from 'react';
import { userApi } from './services/api';
import type { UserChannel } from './types';
import { postPriceToDisplay } from './utils/usdt';

const TELEGBOT_URL = import.meta.env.VITE_TELEGBOT_URL ?? '';

function formatAdTimeHours(h: number): string {
  return h === 24 ? '24H' : `${h}H`;
}

interface Props {
  open: boolean;
  onClose: () => void;
  channelId: string | null;
  postId: string | null;
  onReserved?: () => void;
}

export default function ChannelDetailModal({ open, onClose, channelId, postId, onReserved }: Props) {
  const [channel, setChannel] = useState<UserChannel | null>(null);
  const [loading, setLoading] = useState(false);
  const [reserving, setReserving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reserved, setReserved] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!channelId) return;
    setLoading(true);
    setError(null);
    try {
      const ch = await userApi.getAvailableChannelDetail(channelId);
      setChannel(ch);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg && typeof msg === 'string' ? msg : 'Failed to load channel');
      setChannel(null);
    } finally {
      setLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    if (open && channelId) {
      loadDetail();
      setReserved(false);
    } else {
      setChannel(null);
      setError(null);
      setReserved(false);
    }
  }, [open, channelId, loadDetail]);

  const handleReserve = async () => {
    if (!channelId || !postId) return;
    setReserving(true);
    setError(null);
    try {
      await userApi.createAdRequest(channelId, postId);
      setReserved(true);
      onReserved?.();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg && typeof msg === 'string' ? msg : 'Failed to reserve');
    } finally {
      setReserving(false);
    }
  };

  if (!open) return null;

  const photoSrc =
    TELEGBOT_URL && channel?.channelPhotoFileId
      ? `${TELEGBOT_URL}/file/${channel.channelPhotoFileId}`
      : null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}
    >
      <div className="w-full max-w-md my-4 overflow-hidden rounded-2xl bg-[var(--tg-theme-bg-color)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--tg-theme-hint-color)]/20 px-4 py-3">
          <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Channel</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--tg-theme-hint-color)] hover:bg-[var(--tg-theme-secondary-bg-color)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <div className="p-4 space-y-4">
          {loading ? (
            <p className="text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
          ) : error ? (
            <p className="text-sm text-red-500">{error}</p>
          ) : channel ? (
            <>
              <div className="flex items-center gap-4 rounded-xl bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15 p-4">
                <div className="shrink-0 w-16 h-16 rounded-xl overflow-hidden bg-[var(--tg-theme-hint-color)]/10">
                  {photoSrc ? (
                    <img src={photoSrc} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--tg-theme-hint-color)] text-2xl">
                      #
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-semibold text-[var(--tg-theme-text-color)] truncate">
                    {channel.channelName || channel.channelUsername}
                  </p>
                  <p className="text-xs text-[var(--tg-theme-hint-color)]">{channel.channelUsername}</p>
                </div>
              </div>

              <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15 p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--tg-theme-hint-color)]">Subscribers</span>
                  <span className="text-[var(--tg-theme-text-color)] font-medium">
                    {channel.subscriberCount != null
                      ? channel.subscriberCount.toLocaleString()
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--tg-theme-hint-color)]">Post price</span>
                  <span className="text-[var(--tg-theme-text-color)]">
                    {(() => {
                      const d = postPriceToDisplay(channel.postPrice);
                      return d ? `${d} USDT` : '—';
                    })()}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--tg-theme-hint-color)]">Ad time</span>
                  <span className="text-[var(--tg-theme-text-color)]">
                    {formatAdTimeHours(channel.adTimeHours ?? 24)}
                  </span>
                </div>
                {channel.statsFetchedAt && (
                  <div className="flex justify-between text-xs pt-1 border-t border-[var(--tg-theme-hint-color)]/15">
                    <span className="text-[var(--tg-theme-hint-color)]">Stats updated</span>
                    <span className="text-[var(--tg-theme-hint-color)]">
                      {new Date(channel.statsFetchedAt).toLocaleString()}
                    </span>
                  </div>
                )}
              </div>

              {postId && (
                <div>
                  {reserved ? (
                    <p className="text-sm text-green-600">Reserved. The channel owner can approve or disapprove.</p>
                  ) : (
                    <button
                      type="button"
                      onClick={handleReserve}
                      disabled={reserving}
                      className="w-full rounded-xl bg-[var(--tg-theme-button-color)] py-3 text-[var(--tg-theme-button-text-color)] font-medium disabled:opacity-50"
                    >
                      {reserving ? '…' : 'Reserve'}
                    </button>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
