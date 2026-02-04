import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { userApi } from './services/api';
import type { User, Withdraw, UserChannel, Post, AdRequest, BalanceTransaction, Deposit, BalanceTransactionType } from './types';
import { postPriceToDisplay } from './utils/usdt';

const DepositModal = React.lazy(() => import('./DepositModal'));
const WithdrawModal = React.lazy(() => import('./WithdrawModal'));
const AddChannelModal = React.lazy(() => import('./AddChannelModal'));
const EditChannelModal = React.lazy(() => import('./EditChannelModal'));
const CreatePostModal = React.lazy(() => import('./CreatePostModal'));
const PostDetailModal = React.lazy(() => import('./PostDetailModal'));

type Tab = 'home' | 'funds' | 'profile';

const TELEGBOT_URL = import.meta.env.VITE_TELEGBOT_URL ?? '';

/** Preview label from Telegram message content (text, caption, photo, etc.). */
function getPostPreview(content: Record<string, unknown>): string {
  const text = content?.text as string | undefined;
  if (text && typeof text === 'string') return text.slice(0, 80) + (text.length > 80 ? '…' : '');
  const caption = content?.caption as string | undefined;
  if (caption && typeof caption === 'string') return caption.slice(0, 80) + (caption.length > 80 ? '…' : '');
  if (content?.photo) return 'Photo';
  if (content?.video) return 'Video';
  if (content?.document) return 'Document';
  if (content?.audio) return 'Audio';
  if (content?.voice) return 'Voice';
  if (content?.sticker) return 'Sticker';
  return 'Post';
}

/** Telegram photo is array of sizes; largest is last. Return file_id for image URL. */
function getPostPhotoFileId(content: Record<string, unknown>): string | null {
  const photo = content?.photo as Array<{ file_id?: string }> | undefined;
  if (!Array.isArray(photo) || photo.length === 0) return null;
  const largest = photo[photo.length - 1];
  return largest?.file_id ?? null;
}

function getInitData(): string | null {
  try {
    const hash = window.location.hash.slice(1);
    const params = new URLSearchParams(hash);
    const tgWebAppData = params.get('tgWebAppData');
    if (tgWebAppData) return decodeURIComponent(tgWebAppData);

    if (window.Telegram?.WebApp?.initData) return window.Telegram.WebApp.initData;
    return null;
  } catch {
    return null;
  }
}

function formatName(user: User): string {
  return user.name || [user.firstName, user.lastName].filter(Boolean).join(' ') || (user.telegramUsername ?? `User ${user.telegramId}`);
}

function formatBalance(amount: string, decimals: number = 6): string {
  const n = amount || '0';
  if (n === '0') return '0.00';
  const s = n.padStart(decimals + 1, '0');
  const intPart = s.slice(0, -decimals) || '0';
  const fracPart = s.slice(-decimals).replace(/0+$/, '') || '0';
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

function formatWithdrawStatus(status: Withdraw['status']): string {
  const map: Record<Withdraw['status'], string> = {
    pending: 'Pending',
    quoted: 'Quoted',
    approved: 'Approved',
    sent: 'Sent',
    failed_at_pending: 'Failed (pending)',
    failed_at_quoted: 'Failed (quoted)',
    failed_at_approved: 'Failed (approved)',
  };
  return map[status] ?? status;
}

function transactionTypeLabel(type: BalanceTransactionType): string {
  const map: Record<BalanceTransactionType, string> = {
    reserved: 'Reserved',
    reserved_refund: 'Reserved refund',
    adds_payment: 'Ads payment',
    spent_on_ad: 'Spent on ad',
    withdraw: 'Withdraw',
  };
  return map[type] ?? type;
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('home');
  const [depositOpen, setDepositOpen] = useState(false);
  const [balanceRefreshing, setBalanceRefreshing] = useState(false);
  const [withdraws, setWithdraws] = useState<Withdraw[] | null>(null);
  const [withdrawsLoading, setWithdrawsLoading] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [channels, setChannels] = useState<UserChannel[] | null>(null);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [addChannelOpen, setAddChannelOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<UserChannel | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [createPostOpen, setCreatePostOpen] = useState(false);
  const [selectedPost, setSelectedPost] = useState<Post | null>(null);
  const [homePosts, setHomePosts] = useState<Post[] | null>(null);
  const [homePostsTotal, setHomePostsTotal] = useState(0);
  const [homePostsLoading, setHomePostsLoading] = useState(false);
  const [allPosts, setAllPosts] = useState<Post[]>([]);
  const [allPostsTotal, setAllPostsTotal] = useState(0);
  const [allPostsLoading, setAllPostsLoading] = useState(false);
  const [allPostsOffset, setAllPostsOffset] = useState(0);
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const [showAllPostsView, setShowAllPostsView] = useState(false);
  const [showFundsView, setShowFundsView] = useState(false);
  const [incomingAdRequests, setIncomingAdRequests] = useState<AdRequest[]>([]);
  const [incomingAdRequestsLoading, setIncomingAdRequestsLoading] = useState(false);
  const [myAdRequests, setMyAdRequests] = useState<AdRequest[]>([]);
  const [myAdRequestsLoading, setMyAdRequestsLoading] = useState(false);
  const [transactions, setTransactions] = useState<BalanceTransaction[]>([]);
  const [transactionsLoading, setTransactionsLoading] = useState(false);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [depositsLastUpdated, setDepositsLastUpdated] = useState<string | null>(null);
  const [depositsLoading, setDepositsLoading] = useState(false);

  const loadUser = useCallback((initData: string) => {
    return userApi
      .getMe(initData)
      .then((u) => setUser(u))
      .catch((err) => setError(err?.response?.data?.message ?? 'Authentication failed'));
  }, []);

  useEffect(() => {
    const initData = getInitData();

    if (!initData) {
      setError('Open this app from Telegram to use it.');
      setLoading(false);
      return;
    }

    localStorage.setItem('telegram_init_data', initData);

    window.Telegram?.WebApp?.ready?.();
    window.Telegram?.WebApp?.expand?.();

    loadUser(initData).finally(() => setLoading(false));
  }, [loadUser]);

  const ensureAddressAndOpenDeposit = async () => {
    const initData = localStorage.getItem('telegram_init_data');
    if (!initData || !user) return;
    try {
      if (!user.evmAddress) {
        await userApi.ensureDepositAddress();
        await loadUser(initData);
      }
      setDepositOpen(true);
    } catch (e) {
      setError((e as Error)?.message ?? 'Could not get deposit address');
    }
  };

  const copyAddress = () => {
    if (!user?.evmAddress) return;
    navigator.clipboard.writeText(user.evmAddress);
    (window.Telegram?.WebApp as { showPopup?: (opts: { title: string; message: string }) => void })?.showPopup?.({ title: 'Copied', message: 'Address copied to clipboard' });
  };

  const refreshBalance = useCallback(() => {
    if (!user) return;
    setBalanceRefreshing(true);
    userApi
      .refreshBalance()
      .then((updated) => setUser(updated))
      .catch(() => {})
      .finally(() => setBalanceRefreshing(false));
  }, [user]);

  const loadWithdraws = useCallback(() => {
    setWithdrawsLoading(true);
    userApi
      .getWithdraws()
      .then(setWithdraws)
      .catch(() => setWithdraws([]))
      .finally(() => setWithdrawsLoading(false));
  }, []);

  const loadChannels = useCallback(() => {
    setChannelsLoading(true);
    userApi
      .getChannels()
      .then(setChannels)
      .catch(() => setChannels([]))
      .finally(() => setChannelsLoading(false));
  }, []);

  const loadHomePosts = useCallback(() => {
    setHomePostsLoading(true);
    userApi
      .getMyPosts(9, 0)
      .then(({ posts, total }) => {
        setHomePosts(posts);
        setHomePostsTotal(total);
      })
      .catch(() => {
        setHomePosts([]);
        setHomePostsTotal(0);
      })
      .finally(() => setHomePostsLoading(false));
  }, []);

  const loadAllPosts = useCallback((offset: number = 0) => {
    const isAppend = offset > 0;
    if (!isAppend) setAllPostsLoading(true);
    userApi
      .getMyPosts(20, offset)
      .then(({ posts, total }) => {
        if (isAppend) setAllPosts((prev) => [...prev, ...posts]);
        else setAllPosts(posts);
        setAllPostsTotal(total);
        setAllPostsOffset(offset + posts.length);
        setHasMorePosts(offset + posts.length < total);
      })
      .catch(() => {
        if (!isAppend) setAllPosts([]);
      })
      .finally(() => setAllPostsLoading(false));
  }, []);

  const loadMoreAllPosts = useCallback(() => {
    loadAllPosts(allPostsOffset);
  }, [loadAllPosts, allPostsOffset]);

  const loadIncomingAdRequests = useCallback(() => {
    setIncomingAdRequestsLoading(true);
    userApi
      .getIncomingAdRequests()
      .then(setIncomingAdRequests)
      .catch(() => setIncomingAdRequests([]))
      .finally(() => setIncomingAdRequestsLoading(false));
  }, []);

  const loadMyAdRequests = useCallback(() => {
    setMyAdRequestsLoading(true);
    userApi
      .getMyAdRequests()
      .then(setMyAdRequests)
      .catch(() => setMyAdRequests([]))
      .finally(() => setMyAdRequestsLoading(false));
  }, []);

  const loadTransactions = useCallback(() => {
    setTransactionsLoading(true);
    userApi
      .getTransactions(50, 0)
      .then(setTransactions)
      .catch(() => setTransactions([]))
      .finally(() => setTransactionsLoading(false));
  }, []);

  const loadDeposits = useCallback((refresh?: boolean) => {
    setDepositsLoading(true);
    userApi
      .getDeposits(refresh)
      .then(({ deposits: d, lastUpdated }) => {
        setDeposits(d);
        setDepositsLastUpdated(lastUpdated);
      })
      .catch(() => {})
      .finally(() => setDepositsLoading(false));
  }, []);

  useEffect(() => {
    if (tab === 'profile') {
      loadChannels();
      loadHomePosts();
    }
    if (tab === 'home') {
      loadHomePosts();
      loadIncomingAdRequests();
      loadMyAdRequests();
    }
  }, [tab, loadWithdraws, loadTransactions, loadDeposits, loadChannels, loadHomePosts, loadAllPosts, loadIncomingAdRequests, loadMyAdRequests]);

  useEffect(() => {
    if (showAllPostsView) {
      setAllPostsOffset(0);
      setHasMorePosts(true);
      loadAllPosts(0);
    }
  }, [showAllPostsView, loadAllPosts]);

  useEffect(() => {
    if (showFundsView) {
      loadWithdraws();
      loadTransactions();
      loadDeposits();
    }
  }, [showFundsView, loadWithdraws, loadTransactions, loadDeposits]);

  const reservedFormatted = user ? formatBalance(user.totalReserved ?? '0', 6) : '0.00';
  const balance =
    user
      ? (
          BigInt(user.totalDeposited ?? '0') +
          BigInt(user.totalAddsPayment ?? '0') -
          BigInt(user.totalReserved ?? '0') -
          BigInt(user.totalSpentOnAds ?? '0') -
          BigInt(user.totalWithdrawn ?? '0')
        ).toString()
      : '0';
  const balanceFormatted = user ? formatBalance(balance, 6) : '0.00';
  const accountBalanceFormatted = balanceFormatted;

  const onWithdrawSuccess = useCallback(() => {
    const initData = localStorage.getItem('telegram_init_data');
    if (initData) loadUser(initData);
    loadWithdraws();
    loadTransactions();
  }, [loadUser, loadWithdraws, loadTransactions]);

  const onAddChannelSuccess = useCallback(() => {
    loadChannels();
    setAddChannelOpen(false);
  }, [loadChannels]);

  const onEditChannelSuccess = useCallback(() => {
    loadChannels();
    setEditingChannel(null);
  }, [loadChannels]);

  const refreshUser = useCallback(() => {
    const initData = localStorage.getItem('telegram_init_data');
    if (initData) loadUser(initData);
  }, [loadUser]);

  const handleDeleteChannel = useCallback(
    async (channelId: string) => {
      setDeletingId(channelId);
      try {
        await userApi.deleteChannel(channelId);
        loadChannels();
      } catch {
        // keep list as is; could show toast
      } finally {
        setDeletingId(null);
      }
    },
    [loadChannels],
  );

  if (loading) {
    return (
      <div
        className="flex min-h-screen items-center justify-center bg-[var(--tg-theme-bg-color)]"
        style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}
      >
        <p className="text-[var(--tg-theme-text-color)]">Loading…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--tg-theme-bg-color)] p-6"
        style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}
      >
        <p className="text-center text-[var(--tg-theme-hint-color)]">{error}</p>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-[var(--tg-theme-bg-color)]"
      style={{
        paddingTop: 'var(--safe-area-inset-top)',
        paddingBottom: 'calc(var(--safe-area-inset-bottom) + 1rem)',
        paddingLeft: 'var(--safe-area-inset-left)',
        paddingRight: 'var(--safe-area-inset-right)',
      }}
    >
      {/* Tab bar */}
      <div className="sticky top-0 z-10 flex border-b border-[var(--tg-theme-hint-color)]/20 bg-[var(--tg-theme-bg-color)]">
        <button
          type="button"
          onClick={() => setTab('home')}
          className={`flex-1 py-3 text-sm font-medium ${tab === 'home' ? 'border-b-2 border-[var(--tg-theme-button-color)] text-[var(--tg-theme-button-color)]' : 'text-[var(--tg-theme-hint-color)]'}`}
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`flex-1 py-3 text-sm font-medium ${tab === 'profile' ? 'border-b-2 border-[var(--tg-theme-button-color)] text-[var(--tg-theme-button-color)]' : 'text-[var(--tg-theme-hint-color)]'}`}
        >
          Profile
        </button>
      </div>

      <div className="mx-auto max-w-md p-4">
        {selectedPost ? (
          <Suspense fallback={<p className="text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>}>
            <PostDetailModal
              post={selectedPost}
              asPage
              onBack={() => setSelectedPost(null)}
              onSuccess={() => {
                setSelectedPost(null);
                loadHomePosts();
                setAllPostsOffset(0);
                loadAllPosts(0);
              }}
              onReserved={() => {
                refreshUser();
                loadMyAdRequests();
              }}
            />
          </Suspense>
        ) : showFundsView ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowFundsView(false)}
                className="rounded-lg py-2 pr-2 text-sm font-medium text-[var(--tg-theme-button-color)]"
              >
                ← Back
              </button>
              <h1 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Balance &amp; funds</h1>
            </div>
            <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <p className="text-sm text-[var(--tg-theme-hint-color)]">Balance</p>
              <p className="text-lg font-semibold text-[var(--tg-theme-text-color)]">{balanceFormatted} USDT</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setWithdrawOpen(true)}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl border border-[var(--tg-theme-hint-color)]/30 py-3 text-[var(--tg-theme-text-color)] font-medium"
              >
                <span aria-hidden>↗</span> Withdraw
              </button>
              <button
                type="button"
                onClick={ensureAddressAndOpenDeposit}
                className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-[var(--tg-theme-button-color)] py-3 text-[var(--tg-theme-button-text-color)] font-medium"
              >
                + Deposit
              </button>
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--tg-theme-hint-color)]">Transaction history</h2>
                <button
                  type="button"
                  onClick={loadTransactions}
                  disabled={transactionsLoading}
                  className="text-xs text-[var(--tg-theme-button-color)] disabled:opacity-50"
                >
                  {transactionsLoading ? 'Loading…' : 'Refresh'}
                </button>
              </div>
              {transactionsLoading && !transactions.length ? (
                <p className="py-4 text-center text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : transactions.length === 0 ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-6 text-center text-sm text-[var(--tg-theme-hint-color)]">No transactions yet.</p>
              ) : (
                <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--tg-theme-hint-color)]/20 text-[var(--tg-theme-hint-color)]">
                        <th className="p-2 font-medium">Type</th>
                        <th className="p-2 font-medium text-right">Amount</th>
                        <th className="p-2 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.map((tx) => {
                        const amt = BigInt(tx.amount);
                        const isCredit = amt > 0n;
                        return (
                          <tr key={tx.id} className="border-b border-[var(--tg-theme-hint-color)]/10 last:border-0">
                            <td className="p-2 text-[var(--tg-theme-text-color)]">{transactionTypeLabel(tx.type)}</td>
                            <td className={`p-2 text-right ${isCredit ? 'text-green-600' : 'text-[var(--tg-theme-text-color)]'}`}>
                              {isCredit ? '+' : ''}{formatBalance(amt < 0n ? (-amt).toString() : tx.amount, 6)} USDT
                            </td>
                            <td className="p-2 text-xs text-[var(--tg-theme-hint-color)]">{new Date(tx.createdAt).toLocaleString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--tg-theme-hint-color)]">Withdraw requests</h2>
                <button
                  type="button"
                  onClick={loadWithdraws}
                  disabled={withdrawsLoading}
                  className="text-xs text-[var(--tg-theme-button-color)] disabled:opacity-50"
                >
                  {withdrawsLoading ? 'Loading…' : 'Refresh'}
                </button>
              </div>
              {withdrawsLoading && !withdraws?.length ? (
                <p className="py-4 text-center text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : withdraws === null || withdraws.length === 0 ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-6 text-center text-sm text-[var(--tg-theme-hint-color)]">No withdraw requests yet.</p>
              ) : (
                <ul className="space-y-2">
                  {withdraws.map((w) => (
                    <li
                      key={w.id}
                      className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[var(--tg-theme-text-color)]">{formatBalance(w.amount, 6)} USDT</span>
                        <span className={`text-xs ${w.status === 'sent' ? 'text-green-600' : w.status.startsWith('failed') ? 'text-red-600' : 'text-[var(--tg-theme-hint-color)]'}`}>
                          {formatWithdrawStatus(w.status)}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-[var(--tg-theme-hint-color)]">
                        To {w.destinationAddress.slice(0, 6)}…{w.destinationAddress.slice(-4)}
                      </p>
                      {w.txHash && (
                        <p className="mt-1 text-xs text-[var(--tg-theme-hint-color)]">
                          Tx: {w.txHash.slice(0, 10)}…{w.txHash.slice(-8)}
                        </p>
                      )}
                      <p className="mt-0.5 text-xs text-[var(--tg-theme-hint-color)]">
                        {new Date(w.createdAt).toLocaleString()}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--tg-theme-hint-color)]">Deposits</h2>
                <div className="flex items-center gap-2">
                  {depositsLastUpdated && (
                    <span className="text-xs text-[var(--tg-theme-hint-color)]">
                      Updated {new Date(depositsLastUpdated).toLocaleString()}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => loadDeposits(true)}
                    disabled={depositsLoading}
                    className="text-xs text-[var(--tg-theme-button-color)] disabled:opacity-50"
                  >
                    {depositsLoading ? 'Loading…' : 'Refresh from Depositron'}
                  </button>
                </div>
              </div>
              {depositsLoading && !deposits.length ? (
                <p className="py-4 text-center text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : deposits.length === 0 ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-6 text-center text-sm text-[var(--tg-theme-hint-color)]">No deposits yet. Deposit USDT to your address or refresh to fetch from chain.</p>
              ) : (
                <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] overflow-hidden">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--tg-theme-hint-color)]/20 text-[var(--tg-theme-hint-color)]">
                        <th className="p-2 font-medium">Amount</th>
                        <th className="p-2 font-medium">Tx</th>
                        <th className="p-2 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deposits.map((d) => (
                        <tr key={d.id} className="border-b border-[var(--tg-theme-hint-color)]/10 last:border-0">
                          <td className="p-2 text-[var(--tg-theme-text-color)]">+{formatBalance(d.amountOut, 6)} USDT</td>
                          <td className="p-2 text-xs text-[var(--tg-theme-hint-color)] truncate max-w-[100px]" title={d.txHash ?? ''}>
                            {d.txHash ? `${d.txHash.slice(0, 6)}…${d.txHash.slice(-4)}` : '—'}
                          </td>
                          <td className="p-2 text-xs text-[var(--tg-theme-hint-color)]">{new Date(d.seenAt ?? d.createdAt).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : showAllPostsView ? (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAllPostsView(false)}
                className="rounded-lg py-2 pr-2 text-sm font-medium text-[var(--tg-theme-button-color)]"
              >
                ← Back
              </button>
              <h1 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">All posts</h1>
            </div>
            {allPostsLoading && allPosts.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
            ) : allPosts.length === 0 ? (
              <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-8 text-center text-sm text-[var(--tg-theme-hint-color)]">
                No posts yet. Send or forward a message to the bot to add one.
              </p>
            ) : (
              <>
                <p className="text-xs text-[var(--tg-theme-hint-color)]">{allPostsTotal} post{allPostsTotal !== 1 ? 's' : ''}</p>
                <ul className="space-y-3 max-h-[60vh] overflow-y-auto pb-4" style={{ scrollbarWidth: 'thin' }}>
                  {allPosts.map((post) => {
                    const fileId = getPostPhotoFileId(post.content);
                    const imgSrc = TELEGBOT_URL && fileId ? `${TELEGBOT_URL}/file/${fileId}` : null;
                    return (
                      <li key={post.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedPost(post)}
                          className="w-full flex gap-3 rounded-2xl overflow-hidden bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15 shadow-sm p-0 text-left"
                        >
                          <div className="shrink-0 w-20 h-20 rounded-l-2xl overflow-hidden bg-[var(--tg-theme-hint-color)]/10">
                            {imgSrc ? (
                              <img
                                src={imgSrc}
                                alt=""
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--tg-theme-hint-color)] text-xs p-2 text-center">
                                {(() => {
                                  const p = getPostPreview(post.content);
                                  return p.length > 18 ? `${p.slice(0, 18)}…` : p;
                                })()}
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1 py-2 pr-3 flex flex-col justify-center">
                            <p className="text-sm text-[var(--tg-theme-text-color)] break-words line-clamp-2">
                              {getPostPreview(post.content)}
                            </p>
                            <p className="mt-0.5 text-xs text-[var(--tg-theme-hint-color)]">
                              {new Date(post.createdAt).toLocaleString()}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {hasMorePosts && (
                  <button
                    type="button"
                    onClick={loadMoreAllPosts}
                    disabled={allPostsLoading}
                    className="w-full rounded-xl border border-[var(--tg-theme-hint-color)]/30 py-2 text-sm font-medium text-[var(--tg-theme-text-color)] disabled:opacity-50"
                  >
                    {allPostsLoading ? 'Loading…' : 'Load more'}
                  </button>
                )}
              </>
            )}
          </div>
        ) : tab === 'home' ? (
          <>
            <p className="text-lg text-[var(--tg-theme-text-color)]">
              Hello, <strong>{formatName(user!)}</strong>!
            </p>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <div>
                <p className="text-sm text-[var(--tg-theme-hint-color)]">Balance</p>
                <p className="text-xl font-semibold text-[var(--tg-theme-text-color)]">{balanceFormatted} USDT</p>
                <button
                  type="button"
                  onClick={() => setShowFundsView(true)}
                  className="mt-1 text-xs font-medium text-[var(--tg-theme-button-color)]"
                >
                  Click for details
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={refreshBalance}
                  disabled={balanceRefreshing}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--tg-theme-secondary-bg-color)] text-[var(--tg-theme-text-color)] border border-[var(--tg-theme-hint-color)]/30"
                  aria-label="Refresh balance"
                  title="Refresh balance"
                >
                  {balanceRefreshing ? (
                    <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-[var(--tg-theme-hint-color)] border-t-transparent" aria-hidden />
                  ) : (
                    '↻'
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setWithdrawOpen(true)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--tg-theme-hint-color)]/30 text-[var(--tg-theme-text-color)]"
                  aria-label="Withdraw"
                  title="Withdraw"
                >
                  <span aria-hidden>↗</span>
                </button>
                <button
                  type="button"
                  onClick={ensureAddressAndOpenDeposit}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--tg-theme-button-color)] text-[var(--tg-theme-button-text-color)]"
                  aria-label="Deposit"
                >
                  +
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <div>
                <p className="text-sm text-[var(--tg-theme-hint-color)]">Create post</p>
                <p className="text-sm text-[var(--tg-theme-text-color)]">Send or forward a message to the bot</p>
              </div>
              <button
                type="button"
                onClick={() => setCreatePostOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--tg-theme-button-color)] text-[var(--tg-theme-button-text-color)]"
                aria-label="Create post"
              >
                +
              </button>
            </div>

            {/* Requests for your channels (channel owner) – selection (approve/disapprove) and approved (cancel) */}
            <div className="mt-4">
              <h2 className="mb-2 text-sm font-medium text-[var(--tg-theme-hint-color)]">Requests for your channels</h2>
              {incomingAdRequestsLoading && incomingAdRequests.length === 0 ? (
                <p className="py-3 text-center text-xs text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : incomingAdRequests.filter((r) => r.status === 'selection' || r.status === 'approved').length === 0 ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-4 text-center text-xs text-[var(--tg-theme-hint-color)]">
                  No requests yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {incomingAdRequests
                    .filter((r) => r.status === 'selection' || r.status === 'approved')
                    .map((req) => (
                      <li
                        key={req.id}
                        className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15 p-3"
                      >
                        <p className="text-xs text-[var(--tg-theme-hint-color)]">
                          {new Date(req.createdAt).toLocaleString()} · {req.channel?.channelName || req.channel?.channelUsername || 'Channel'}
                          {req.status === 'approved' && req.post?.scheduledPublishAt && (
                            <> · Scheduled: {new Date(req.post.scheduledPublishAt).toLocaleString()}</>
                          )}
                        </p>
                        <p className="mt-1 text-sm text-[var(--tg-theme-text-color)] line-clamp-2">
                          {req.post?.content && getPostPreview(req.post.content as Record<string, unknown>)}
                        </p>
                        {req.status === 'selection' && (
                          <div className="mt-2 flex gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await userApi.approveAdRequest(req.id);
                                  loadIncomingAdRequests();
                                } catch {
                                  // could show toast
                                }
                              }}
                              className="rounded-lg bg-green-600 px-3 py-1.5 text-xs text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await userApi.disapproveAdRequest(req.id);
                                  loadIncomingAdRequests();
                                } catch {
                                  // could show toast
                                }
                              }}
                              className="rounded-lg border border-red-500/50 px-3 py-1.5 text-xs text-red-500"
                            >
                              Disapprove
                            </button>
                          </div>
                        )}
                        {req.status === 'approved' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await userApi.cancelAdRequest(req.id);
                                loadIncomingAdRequests();
                              } catch {
                                // could show toast
                              }
                            }}
                            className="mt-2 rounded-lg border border-amber-500/50 px-3 py-1.5 text-xs text-amber-600 dark:text-amber-400"
                          >
                            Cancel advertisement
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              )}
            </div>

            {/* Your requests (sent) */}
            <div className="mt-4">
              <h2 className="mb-2 text-sm font-medium text-[var(--tg-theme-hint-color)]">Your requests</h2>
              {myAdRequestsLoading && myAdRequests.length === 0 ? (
                <p className="py-3 text-center text-xs text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : myAdRequests.length === 0 ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-4 text-center text-xs text-[var(--tg-theme-hint-color)]">
                  No requests sent yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {myAdRequests.map((req) => (
                    <li
                      key={req.id}
                      className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15 p-3"
                    >
                      <p className="text-xs text-[var(--tg-theme-hint-color)]">
                        {new Date(req.createdAt).toLocaleString()} · {req.channel?.channelName || req.channel?.channelUsername || 'Channel'} · {req.status}
                      </p>
                      <p className="mt-1 text-sm text-[var(--tg-theme-text-color)] line-clamp-2">
                        {req.post?.content && getPostPreview(req.post.content as Record<string, unknown>)}
                      </p>
                      {req.status === 'selection' && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await userApi.deleteAdRequest(req.id);
                              refreshUser();
                              loadMyAdRequests();
                            } catch {
                              // could show toast
                            }
                          }}
                          className="mt-2 rounded-lg border border-red-500/50 px-3 py-1.5 text-xs text-red-500"
                        >
                          Delete request
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-4">
            {/* <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <p className="text-xs text-[var(--tg-theme-hint-color)]">Name</p>
              <p className="text-[var(--tg-theme-text-color)] font-medium">{formatName(user!)}</p>
            </div>
            <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <p className="text-xs text-[var(--tg-theme-hint-color)]">Username</p>
              <p className="text-[var(--tg-theme-text-color)] font-medium">
                {user!.telegramUsername ? `@${user!.telegramUsername}` : '—'}
              </p>
            </div> */}
            <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <p className="text-xs text-[var(--tg-theme-hint-color)]">Account balance</p>
              <p className="text-lg font-semibold text-[var(--tg-theme-text-color)]">{accountBalanceFormatted} USDT</p>
              <p className="text-xs text-[var(--tg-theme-hint-color)]">Deposited + Ads payment − Reserved − Spent on ads − Withdrawn</p>
              {(user?.totalReserved ?? '0') !== '0' && (
                <p className="mt-1 text-xs text-[var(--tg-theme-hint-color)]">Reserved: {reservedFormatted} USDT</p>
              )}
              <button
                type="button"
                onClick={() => setShowFundsView(true)}
                className="mt-2 text-xs font-medium text-[var(--tg-theme-button-color)]"
              >
                Click for details
              </button>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--tg-theme-hint-color)]">My channels</h2>
                <button
                  type="button"
                  onClick={() => setAddChannelOpen(true)}
                  className="text-sm font-medium text-[var(--tg-theme-button-color)]"
                >
                  Add channel
                </button>
              </div>
              {channelsLoading && !channels?.length ? (
                <p className="py-4 text-center text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : channels === null || channels.length === 0 ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-6 text-center text-sm text-[var(--tg-theme-hint-color)]">
                  No channels added. Add a channel where you are owner or admin.
                </p>
              ) : (
                <ul className="space-y-2">
                  {channels.map((c) => (
                    <li
                      key={c.id}
                      className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <span className="font-medium text-[var(--tg-theme-text-color)]">{c.channelUsername}</span>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--tg-theme-hint-color)]">
                            <span className="capitalize">{c.role}</span>
                            {c.subscriberCount != null && (
                              <span>{c.subscriberCount.toLocaleString()} subscribers</span>
                            )}
                            {c.postPrice != null && c.postPrice !== '' && (
                              <span>Post: {postPriceToDisplay(c.postPrice)} USDT</span>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingChannel(c)}
                            className="rounded-lg px-2 py-1 text-xs font-medium text-[var(--tg-theme-button-color)]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChannel(c.id)}
                            disabled={deletingId === c.id}
                            className="rounded-lg px-2 py-1 text-xs font-medium text-red-500 disabled:opacity-50"
                          >
                            {deletingId === c.id ? '…' : 'Delete'}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-4">
              <h2 className="mb-2 text-sm font-medium text-[var(--tg-theme-hint-color)]">My posts</h2>
              {homePostsLoading && !homePosts?.length ? (
                <p className="py-4 text-center text-sm text-[var(--tg-theme-hint-color)]">Loading…</p>
              ) : !homePosts?.length ? (
                <p className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] py-6 text-center text-sm text-[var(--tg-theme-hint-color)]">
                  No posts yet. Send or forward a message to the bot to add one.
                </p>
              ) : (
                <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1" style={{ scrollbarWidth: 'thin' }}>
                  {homePosts.slice(0, 9).map((post) => {
                    const fileId = getPostPhotoFileId(post.content);
                    const imgSrc = TELEGBOT_URL && fileId ? `${TELEGBOT_URL}/file/${fileId}` : null;
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => setSelectedPost(post)}
                        className="relative flex shrink-0 w-28 h-28 rounded-2xl overflow-hidden bg-[var(--tg-theme-secondary-bg-color)] border border-[var(--tg-theme-hint-color)]/15 shadow-sm text-left"
                      >
                        {imgSrc ? (
                          <>
                            <img
                              src={imgSrc}
                              alt=""
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                            <div className="absolute bottom-0 left-0 right-0 py-1 px-1.5 bg-black/50 text-[10px] text-white/95 text-center">
                              {new Date(post.createdAt).toLocaleDateString()}
                            </div>
                          </>
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
                            <p className="line-clamp-3 text-xs text-[var(--tg-theme-text-color)] break-words flex-1 min-h-0">
                              {getPostPreview(post.content)}
                            </p>
                            <p className="text-[10px] text-[var(--tg-theme-hint-color)] mt-auto">
                              {new Date(post.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                        )}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowAllPostsView(true)}
                    className="flex shrink-0 w-28 h-28 rounded-2xl overflow-hidden relative items-center justify-center border border-[var(--tg-theme-hint-color)]/15 shadow-sm bg-[var(--tg-theme-secondary-bg-color)]"
                  >
                    <span className="absolute inset-0 bg-black/50 backdrop-blur-sm" aria-hidden />
                    <span className="relative z-10 text-center px-2 text-white">
                      {homePostsTotal > 9 ? (
                        <>
                          <span className="block text-lg font-semibold drop-shadow">+{homePostsTotal - 9}</span>
                          <span className="block text-xs opacity-90 drop-shadow">more</span>
                        </>
                      ) : (
                        <span className="block text-xs font-medium drop-shadow">{homePostsTotal} post{homePostsTotal !== 1 ? 's' : ''}</span>
                      )}
                      <span className="block text-xs font-medium mt-1 drop-shadow">Tap to see all posts</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {depositOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"><p className="text-[var(--tg-theme-text-color)]">Loading…</p></div>}>
          <DepositModal
            open={depositOpen}
            onClose={() => setDepositOpen(false)}
            user={user}
            balanceFormatted={balanceFormatted}
            onCopyAddress={copyAddress}
          />
        </Suspense>
      )}

      {withdrawOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"><p className="text-[var(--tg-theme-text-color)]">Loading…</p></div>}>
          <WithdrawModal
            open={withdrawOpen}
            onClose={() => setWithdrawOpen(false)}
            user={user}
            onSuccess={onWithdrawSuccess}
          />
        </Suspense>
      )}

      {addChannelOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"><p className="text-[var(--tg-theme-text-color)]">Loading…</p></div>}>
          <AddChannelModal
            open={addChannelOpen}
            onClose={() => setAddChannelOpen(false)}
            onSuccess={onAddChannelSuccess}
          />
        </Suspense>
      )}

      {editingChannel && (
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"><p className="text-[var(--tg-theme-text-color)]">Loading…</p></div>}>
          <EditChannelModal
            open={!!editingChannel}
            onClose={() => setEditingChannel(null)}
            channel={editingChannel}
            onSuccess={onEditChannelSuccess}
          />
        </Suspense>
      )}

      {createPostOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"><p className="text-[var(--tg-theme-text-color)]">Loading…</p></div>}>
          <CreatePostModal open={createPostOpen} onClose={() => setCreatePostOpen(false)} />
        </Suspense>
      )}

    </div>
  );
}

export default App;
