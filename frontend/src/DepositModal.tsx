import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { networksApi } from './services/api';
import type { User, NetworksResponse, NetworkItem, NetworkToken } from './types';

interface Props {
  open: boolean;
  onClose: () => void;
  user: User | null;
  balanceFormatted: string;
  onCopyAddress: () => void;
}

export default function DepositModal({ open, onClose, user, balanceFormatted, onCopyAddress }: Props) {
  const [networks, setNetworks] = useState<NetworksResponse | null>(null);
  const [selectedChain, setSelectedChain] = useState<NetworkItem | null>(null);
  const [selectedToken, setSelectedToken] = useState<NetworkToken | null>(null);

  useEffect(() => {
    if (open) {
      networksApi
        .getNetworks()
        .then(setNetworks)
        .catch(() => setNetworks({ success: false, data: [], error: 'Failed to load networks' }));
    }
  }, [open]);

  useEffect(() => {
    if (networks?.data?.length && !selectedChain) {
      setSelectedChain(networks.data[0]);
    }
  }, [networks, selectedChain]);

  useEffect(() => {
    if (selectedChain?.tokens?.length && !selectedToken) {
      const usdc = selectedChain.tokens.find((t) => t.symbol === 'USDC') ?? selectedChain.tokens[0];
      setSelectedToken(usdc);
    }
  }, [selectedChain, selectedToken]);

  const tokensForChain = selectedChain?.tokens ?? [];

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[var(--tg-theme-bg-color)] shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-[var(--tg-theme-hint-color)]/20 bg-[var(--tg-theme-bg-color)] px-4 py-3">
          <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Transfer Crypto</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--tg-theme-hint-color)] hover:bg-[var(--tg-theme-secondary-bg-color)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="p-4">
          <p className="mb-4 text-sm text-[var(--tg-theme-hint-color)]">Telegad Balance: {balanceFormatted}</p>

          <div className="mb-4 grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Supported chain</label>
              <select
                value={selectedChain?.chainId ?? ''}
                onChange={(e) => {
                  const chain = networks?.data?.find((c) => String(c.chainId) === e.target.value);
                  if (chain) {
                    setSelectedChain(chain);
                    setSelectedToken(chain.tokens?.find((t) => t.symbol === 'USDC') ?? chain.tokens?.[0] ?? null);
                  }
                }}
                className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              >
                {(networks?.data ?? []).map((c) => (
                  <option key={c.chainId} value={c.chainId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[var(--tg-theme-hint-color)]">Supported token</label>
              <select
                value={selectedToken?.address ?? ''}
                onChange={(e) => {
                  const token = tokensForChain.find((t) => t.address === e.target.value);
                  if (token) setSelectedToken(token);
                }}
                className="w-full rounded-lg border border-[var(--tg-theme-hint-color)]/30 bg-[var(--tg-theme-secondary-bg-color)] px-3 py-2 text-[var(--tg-theme-text-color)]"
              >
                {tokensForChain.map((t) => (
                  <option key={t.address} value={t.address}>
                    {t.symbol}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {user?.evmAddress && (
            <>
              <div className="mb-4 flex justify-center rounded-xl bg-white p-4">
                <QRCodeSVG value={user.evmAddress} size={180} level="M" />
              </div>
              <p className="mb-1 text-sm font-medium text-[var(--tg-theme-text-color)]">Your deposit address</p>
              <p className="mb-2 break-all font-mono text-xs text-[var(--tg-theme-hint-color)]">{user.evmAddress}</p>
              <button
                type="button"
                onClick={onCopyAddress}
                className="w-full rounded-lg bg-[var(--tg-theme-button-color)] py-2 text-[var(--tg-theme-button-text-color)]"
              >
                Copy address
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
