import React, { useEffect, useState, useCallback, Suspense } from 'react';
import { userApi } from './services/api';
import type { User } from './types';

const DepositModal = React.lazy(() => import('./DepositModal'));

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

function formatBalance(totalDeposited: string, decimals: number = 6): string {
  const n = totalDeposited || '0';
  if (n === '0') return '0.00';
  const s = n.padStart(decimals + 1, '0');
  const intPart = s.slice(0, -decimals) || '0';
  const fracPart = s.slice(-decimals).replace(/0+$/, '') || '0';
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

function App() {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [depositOpen, setDepositOpen] = useState(false);
  const [balanceRefreshing, setBalanceRefreshing] = useState(false);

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

  const balanceFormatted = user ? formatBalance(user.totalDeposited, 6) : '0.00';

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--tg-theme-bg-color)]">
        <p className="text-[var(--tg-theme-text-color)]">Loading…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--tg-theme-bg-color)] p-6">
        <p className="text-center text-[var(--tg-theme-hint-color)]">{error}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--tg-theme-bg-color)] p-4">
      <div className="mx-auto max-w-md">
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
    </div>
  );
}

export default App;
