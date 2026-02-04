import { useState, useEffect, useCallback } from 'react';
import { userApi } from './services/api';
import type { Post, UserChannel } from './types';
import ChannelDetailModal from './ChannelDetailModal';
import { postPriceToDisplay } from './utils/usdt';

const TELEGBOT_URL = import.meta.env.VITE_TELEGBOT_URL ?? '';

function getPostPreview(content: Record<string, unknown>): string {
  const text = content?.text as string | undefined;
  if (text && typeof text === 'string') return text;
  const caption = content?.caption as string | undefined;
  if (caption && typeof caption === 'string') return caption;
  if (content?.photo) return 'Photo';
  if (content?.video) return 'Video';
  return 'Post';
}

function getPostPhotoFileId(content: Record<string, unknown>): string | null {
  const photo = content?.photo as Array<{ file_id?: string }> | undefined;
  if (!Array.isArray(photo) || photo.length === 0) return null;
  return photo[photo.length - 1]?.file_id ?? null;
}

function formatAdTimeHours(h: number): string {
  return h === 24 ? '24H' : `${h}H`;
}

interface Props {
  open?: boolean;
  onClose?: () => void;
  post: Post | null;
  onSuccess: () => void;
  /** When true, render as full page with Back button (no modal overlay). */
  asPage?: boolean;
  onBack?: () => void;
  /** Called after user reserves a channel (e.g. to refresh user balance and my requests). */
  onReserved?: () => void;
}

export default function PostDetailModal({ open = true, onClose, post, onSuccess, asPage, onBack, onReserved }: Props) {
  const [fullPost, setFullPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [publishDate, setPublishDate] = useState(''); // YYYY-MM-DD
  const [publishHour, setPublishHour] = useState<number>(0); // 0-23
  const [savingPublish, setSavingPublish] = useState(false);
  const [channels, setChannels] = useState<UserChannel[]>([]);
  const [channelsTotal, setChannelsTotal] = useState(0);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [channelsOffset, setChannelsOffset] = useState(0);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const setPublishFromPost = useCallback((p: Post) => {
    if (p.scheduledPublishAt) {
      const d = new Date(p.scheduledPublishAt);
      setPublishDate(d.toISOString().slice(0, 10));
      setPublishHour(d.getUTCHours());
    } else {
      setPublishDate('');
      setPublishHour(0);
    }
  }, []);

  const loadPost = useCallback(async () => {
    if (!post) return;
    setLoading(true);
    setError(null);
    try {
      const p = await userApi.getPost(post.id);
      setFullPost(p);
      setPublishFromPost(p);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg && typeof msg === 'string' ? msg : 'Failed to load post');
      setFullPost(post);
      setPublishFromPost(post);
    } finally {
      setLoading(false);
    }
  }, [post, setPublishFromPost]);

  const loadChannels = useCallback((offset: number = 0) => {
    const fn = userApi.getAvailableChannels;
    if (typeof fn !== 'function') {
      setChannelsLoading(false);
      return;
    }
    const isAppend = offset > 0;
    if (!isAppend) setChannelsLoading(true);
    fn(10, offset)
      .then(({ channels: list, total }) => {
        if (isAppend) setChannels((prev) => [...prev, ...list]);
        else setChannels(list);
        setChannelsTotal(total);
        setChannelsOffset(offset + list.length);
      })
      .catch(() => {
        if (!isAppend) setChannels([]);
      })
      .finally(() => setChannelsLoading(false));
  }, []);

  useEffect(() => {
    if ((open || asPage) && post) {
      loadPost();
      setChannelsOffset(0);
      loadChannels(0);
    }
  }, [open, asPage, post?.id, loadPost, loadChannels]);

  const handleDelete = async () => {
    if (!post) return;
    setDeleting(true);
    setError(null);
    try {
      await userApi.deletePost(post.id);
      onSuccess();
      onClose();
    } catch {
      setError('Failed to delete');
    } finally {
      setDeleting(false);
    }
  };

  const handleSavePublishTime = async () => {
    if (!post) return;
    setSavingPublish(true);
    setError(null);
    try {
      const value =
        publishDate && publishDate.trim()
          ? new Date(`${publishDate.trim()}T${String(publishHour).padStart(2, '0')}:00:00.000Z`).toISOString()
          : null;
      const updated = await userApi.updatePost(post.id, { scheduledPublishAt: value });
      setFullPost(updated);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      setError(msg && typeof msg === 'string' ? msg : 'Failed to save publish time');
    } finally {
      setSavingPublish(false);
    }
  };

  const hasMoreChannels = channelsOffset < channelsTotal;

  if (!asPage && !open) return null;

  const content = fullPost?.content ?? post?.content ?? {};
  const fileId = getPostPhotoFileId(content);
  const imgSrc = TELEGBOT_URL && fileId ? `${TELEGBOT_URL}/file/${fileId}` : null;
  const preview = getPostPreview(content);

  const header = (
    <div className="flex items-center justify-between border-b border-[var(--tg-theme-hint-color)]/20 px-4 py-3">
      <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Post</h2>
      {asPage && onBack ? (
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg px-3 py-1.5 text-sm text-[var(--tg-theme-button-color)] hover:bg-[var(--tg-theme-secondary-bg-color)]"
        >
          ← Back
        </button>
      ) : onClose ? (
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-2 text-[var(--tg-theme-hint-color)] hover:bg-[var(--tg-theme-secondary-bg-color)]"
          aria-label="Close"
        >
          ✕
        </button>
      ) : null}
    </div>
  );

  const mainContent = (
    <>
      <div className="w-full max-w-md my-4 overflow-hidden rounded-2xl bg-[var(--tg-theme-bg-color)] shadow-xl">
        {header}

        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          {loading ? (
            <p className="text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
          ) : (
            <>
              <div className="rounded-xl overflow-hidden bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15">
                {imgSrc && (
                  <img
                    src={imgSrc}
                    alt=""
                    className="w-full max-h-64 object-cover"
                  />
                )}
                <div className="p-3">
                  <p className="text-sm text-[var(--tg-theme-text-color)] whitespace-pre-wrap break-words">
                    {preview}
                  </p>
                  {fullPost && (
                    <p className="mt-1 text-xs text-[var(--tg-theme-hint-color)]">
                      Added {new Date(fullPost.createdAt).toLocaleString()}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Publish time (date & hour)</label>
                <div className="flex flex-wrap gap-2 items-end">
                  <input
                    type="date"
                    value={publishDate}
                    onChange={(e) => setPublishDate(e.target.value)}
                    className="flex-1 min-w-[120px] rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-sm text-[var(--tg-theme-text-color)]"
                  />
                  <select
                    value={publishHour}
                    onChange={(e) => setPublishHour(Number(e.target.value))}
                    className="w-20 rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-2 py-2 text-sm text-[var(--tg-theme-text-color)]"
                    aria-label="Hour"
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>
                        {String(i).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleSavePublishTime}
                    disabled={savingPublish}
                    className="rounded-lg bg-[var(--tg-theme-button-color)] px-3 py-2 text-sm text-[var(--tg-theme-button-text-color)] disabled:opacity-50"
                  >
                    {savingPublish ? '…' : 'Save'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="w-full rounded-lg border border-red-500/50 py-2 text-sm font-medium text-red-500 disabled:opacity-50"
              >
                {deleting ? 'Deleting…' : 'Delete post'}
              </button>

              {error && <p className="text-sm text-red-500">{error}</p>}

              <div>
                <h3 className="mb-2 text-sm font-medium text-[var(--tg-theme-hint-color)]">Request a channel to post</h3>
                <p className="mb-2 text-xs text-[var(--tg-theme-hint-color)]">
                  Select a channel to request posting this ad. (Request flow will be added next.)
                </p>
                {channelsLoading && channels.length === 0 ? (
                  <p className="text-xs text-[var(--tg-theme-hint-color)]">Loading channels…</p>
                ) : channels.length === 0 ? (
                  <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-4 text-center text-xs text-[var(--tg-theme-hint-color)]">
                    No channels available yet.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-48 overflow-y-auto">
                    {channels.map((ch) => {
                      const chPhotoSrc =
                        TELEGBOT_URL && ch.channelPhotoFileId
                          ? `${TELEGBOT_URL}/file/${ch.channelPhotoFileId}`
                          : null;
                      return (
                        <li key={ch.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedChannelId(ch.id)}
                            className="w-full flex items-center gap-3 rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-2 border border-[var(--tg-theme-hint-color)]/15 text-left hover:border-[var(--tg-theme-hint-color)]/30"
                          >
                            <div className="shrink-0 w-10 h-10 rounded-lg overflow-hidden bg-[var(--tg-theme-hint-color)]/10">
                              {chPhotoSrc ? (
                                <img src={chPhotoSrc} alt="" className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-[var(--tg-theme-hint-color)] text-lg">
                                  #
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[var(--tg-theme-text-color)] truncate">
                                {ch.channelName || ch.channelUsername}
                              </p>
                              <p className="text-xs text-[var(--tg-theme-hint-color)]">
                                {ch.subscriberCount != null
                                  ? `${ch.subscriberCount.toLocaleString()} subscribers`
                                  : '—'}{' '}
                                · {postPriceToDisplay(ch.postPrice) || '—'}{postPriceToDisplay(ch.postPrice) ? ' USDT' : ''} · {formatAdTimeHours(ch.adTimeHours ?? 24)}
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                {hasMoreChannels && (
                  <button
                    type="button"
                    onClick={() => loadChannels(channelsOffset)}
                    disabled={channelsLoading}
                    className="mt-2 w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 py-2 text-xs text-[var(--tg-theme-text-color)] disabled:opacity-50"
                  >
                    {channelsLoading ? 'Loading…' : 'Load more channels'}
                  </button>
                )}
              </div>

              <ChannelDetailModal
                open={!!selectedChannelId}
                onClose={() => setSelectedChannelId(null)}
                channelId={selectedChannelId}
                postId={post?.id ?? null}
                onReserved={() => {
                  setSelectedChannelId(null);
                  onReserved?.();
                }}
              />
            </>
          )}
        </div>
      </div>
    </>
  );

  if (asPage) {
    return <div className="space-y-4">{mainContent}</div>;
  }
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-y-auto"
      style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}
    >
      {mainContent}
    </div>
  );
}
