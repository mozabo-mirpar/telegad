import { useEffect, useState } from 'react';
import { userApi, networksApi } from './services/api';
import type { User, NetworksResponse, NetworkItem } from './types';

const USDT_DECIMALS = 6;

function formatBalance(amount: string, decimals: number = 6): string {
  const n = amount || '0';
  if (n === '0') return '0.00';
  const s = n.padStart(decimals + 1, '0');
  const intPart = s.slice(0, -decimals) || '0';
  const fracPart = s.slice(-decimals).replace(/0+$/, '') || '0';
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

interface Props {
  open: boolean;
  onClose: () => void;
  user: User | null;
  onSuccess: () => void;
}

export default function WithdrawModal({ open, onClose, user, onSuccess }: Props) {
  const [networks, setNetworks] = useState<NetworksResponse | null>(null);
  const [selectedChain, setSelectedChain] = useState<NetworkItem | null>(null);
  const [amount, setAmount] = useState('');
  const [destinationAddress, setDestinationAddress] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      networksApi
        .getNetworks()
        .then(setNetworks)
        .catch(() => setNetworks({ success: false, data: [], error: 'Failed to load networks' }));
      setAmount('');
      setDestinationAddress('');
      setError(null);
    }
  }, [open]);

  useEffect(() => {
    if (networks?.data?.length && !selectedChain) {
      setSelectedChain(networks.data[0]);
    }
  }, [networks, selectedChain]);

  const availableFormatted = user
    ? formatBalance(
        (
          BigInt(user.totalDeposited ?? '0') +
          BigInt(user.totalAddsPayment ?? '0') -
          BigInt(user.totalReserved ?? '0') -
          BigInt(user.totalSpentOnAds ?? '0') -
          BigInt(user.totalWithdrawn ?? '0')
        ).toString(),
        USDT_DECIMALS
      )
    : '0.00';

  const usdtToken = selectedChain?.tokens?.find((t) => t.symbol === 'USDT') ?? selectedChain?.tokens?.[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedChain || !usdtToken) return;
    const num = parseFloat(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError('Enter a valid amount');
      return;
    }
    const amountWei = Math.floor(num * 10 ** USDT_DECIMALS).toString();
    const addr = destinationAddress.trim();
    if (!addr || addr.length < 42) {
      setError('Enter a valid destination address (0x...)');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await userApi.createWithdraw({
        amount: amountWei,
        destinationAddress: addr,
        destinationChainId: selectedChain.chainId,
        destinationCoinType: selectedChain.coinType,
        destinationTokenAddress: usdtToken.address,
      });
      onSuccess();
      onClose();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? (err as Error)?.message ?? 'Withdraw request failed';
      setError(String(msg));
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}>
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[var(--tg-theme-bg-color)] shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-[var(--tg-theme-hint-color)]/20 bg-[var(--tg-theme-bg-color)] px-4 py-3">
          <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Withdraw USDT</h2>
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
          <p className="mb-4 text-sm text-[var(--tg-theme-hint-color)]">
            Available: {availableFormatted} USDT
          </p>

          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Chain</label>
            <select
              value={selectedChain?.chainId ?? ''}
              onChange={(e) => {
                const chain = networks?.data?.find((c) => String(c.chainId) === e.target.value);
                if (chain) setSelectedChain(chain);
              }}
              className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              required
            >
              {(networks?.data ?? []).map((c) => (
                <option key={c.chainId} value={c.chainId}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Amount (USDT)</label>
            <input
              type="number"
              step="any"
              min="0"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              required
            />
          </div>

          <div className="mb-4">
            <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Destination address</label>
            <input
              type="text"
              placeholder="0x..."
              value={destinationAddress}
              onChange={(e) => setDestinationAddress(e.target.value)}
              className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 font-mono text-sm text-[var(--tg-theme-text-color)]"
              required
            />
          </div>

          {error && (
            <p className="mb-4 text-sm text-red-500">{error}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--tg-theme-button-color)] py-2 text-[var(--tg-theme-button-text-color)] disabled:opacity-50"
          >
            {submitting ? 'Submitting…' : 'Create withdraw request'}
          </button>
        </form>
      </div>
    </div>
  );
}
