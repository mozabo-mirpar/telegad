import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Wallet } from 'ethers';

export interface CreateDepositAccountParams {
  destinationChainId: number;
  destinationCoinType: number;
  destinationTokenAddress: string;
  receiverAddress: string;
  policyType?: string;
}

export interface DepositronAddress {
  type: string;
  address: string;
  derivationPath?: string;
  status?: string;
  chains?: Array<{ chainId: number; coinType: number; active: boolean }>;
}

export interface CreateDepositAccountResponse {
  depositWalletId: string;
  hdWalletId: string;
  index: number;
  policy: Record<string, unknown>;
  addresses: DepositronAddress[];
}

export interface DepositronDeposit {
  id: string;
  amount: string;
  amountOut: string;
  status: string;
  txHash?: string;
  sourceChainId?: number;
  seenAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface WalletStatusResponse {
  depositWalletId: string;
  address: string;
  type: string;
  totalAmountOut: string;
  deposits: DepositronDeposit[];
}

@Injectable()
export class DepositronService {
  private _receiverAddress: string | null = null;

  constructor(private readonly config: ConfigService) {}

  /** Hot wallet address derived from HOT_WALLET_PRIVATE_KEY. Cached after first use. */
  getReceiverAddress(): string {
    if (this._receiverAddress) return this._receiverAddress;
    const pk = this.config.get<string>('HOT_WALLET_PRIVATE_KEY');
    if (!pk || pk.trim().length === 0) {
      throw new Error('HOT_WALLET_PRIVATE_KEY must be set (hex string, optionally with 0x prefix)');
    }
    const key = pk.trim().startsWith('0x') ? pk.trim() : `0x${pk.trim()}`;
    const wallet = new Wallet(key);
    this._receiverAddress = wallet.address;
    return this._receiverAddress;
  }

  private get baseUrl(): string {
    return this.config.get('DEPOSITRON_BASE_URL', 'https://depositron.plutonlabs.xyz').replace(/\/$/, '');
  }

  async createDepositAccount(
    params: CreateDepositAccountParams,
  ): Promise<CreateDepositAccountResponse> {
    const policyType = params.policyType ?? 'bridge_via_pluton';
    const body = {
      destinationChainId: params.destinationChainId,
      destinationCoinType: params.destinationCoinType,
      destinationTokenAddress: params.destinationTokenAddress,
      policyType,
      receiverAddress: params.receiverAddress,
    };
    const res = await fetch(
      `${this.baseUrl}/v1/deposit-accounts?addressTypes=EVM`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      },
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Depositron createDepositAccount failed: ${res.status} ${text}`);
    }
    return res.json() as Promise<CreateDepositAccountResponse>;
  }

  async getWalletStatus(
    address: string,
    type: string = 'EVM',
  ): Promise<WalletStatusResponse> {
    const url = new URL(`${this.baseUrl}/v1/wallets/status`);
    url.searchParams.set('address', address);
    url.searchParams.set('type', type);
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Depositron getWalletStatus failed: ${res.status} ${text}`);
    }
    return res.json() as Promise<WalletStatusResponse>;
  }
}
