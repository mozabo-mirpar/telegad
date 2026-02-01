import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { userApi } from './services/api';
import type { User, Withdraw } from './types';

const DepositModal = React.lazy(() => import('./DepositModal'));
const WithdrawModal = React.lazy(() => import('./WithdrawModal'));

type Tab = 'home' | 'funds';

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

  useEffect(() => {
    if (tab === 'funds') loadWithdraws();
  }, [tab, loadWithdraws]);

  const balanceFormatted = user ? formatBalance(user.totalDeposited, 6) : '0.00';
  const withdrawnFormatted = user ? formatBalance(user.totalWithdrawn ?? '0', 6) : '0.00';

  const onWithdrawSuccess = useCallback(() => {
    const initData = localStorage.getItem('telegram_init_data');
    if (initData) loadUser(initData);
    loadWithdraws();
  }, [loadUser, loadWithdraws]);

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
          onClick={() => setTab('funds')}
          className={`flex-1 py-3 text-sm font-medium ${tab === 'funds' ? 'border-b-2 border-[var(--tg-theme-button-color)] text-[var(--tg-theme-button-color)]' : 'text-[var(--tg-theme-hint-color)]'}`}
        >
          Funds
        </button>
      </div>

      <div className="mx-auto max-w-md p-4">
        {tab === 'home' && (
          <>
            <p className="text-lg text-[var(--tg-theme-text-color)]">
              Hello, <strong>{formatName(user!)}</strong>!
            </p>

            <div className="mt-4 flex items-center justify-between rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
              <div>
                <p className="text-sm text-[var(--tg-theme-hint-color)]">Total deposited</p>
                <p className="text-xl font-semibold text-[var(--tg-theme-text-color)]">{balanceFormatted}</p>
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
                  onClick={ensureAddressAndOpenDeposit}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--tg-theme-button-color)] text-[var(--tg-theme-button-text-color)]"
                  aria-label="Deposit"
                >
                  +
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'funds' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
                <p className="text-sm text-[var(--tg-theme-hint-color)]">Total deposited</p>
                <p className="text-lg font-semibold text-[var(--tg-theme-text-color)]">{balanceFormatted}</p>
              </div>
              <div className="rounded-xl bg-[var(--tg-theme-secondary-bg-color)] p-4">
                <p className="text-sm text-[var(--tg-theme-hint-color)]">Total withdrawn</p>
                <p className="text-lg font-semibold text-[var(--tg-theme-text-color)]">{withdrawnFormatted}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setWithdrawOpen(true)}
              className="w-full rounded-xl bg-[var(--tg-theme-button-color)] py-3 text-[var(--tg-theme-button-text-color)] font-medium"
            >
              Withdraw USDT
            </button>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-medium text-[var(--tg-theme-hint-color)]">Withdraw request history</h2>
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
    </div>
  );
}

export default App;
