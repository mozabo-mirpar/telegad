import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface PlutonEstimateRequest {
  intentType: 'bridge';
  sourceChainId: number;
  sourceCoinType: number;
  sourceTokenAddress: string;
  destinationChainId: number;
  destinationCoinType: number;
  destinationTokenAddress: string;
  amount: string;
  slippage?: number;
  calcMode?: 'exact_in' | 'exact_out';
}

export interface PlutonEstimateTxData {
  type: string;
  estimateGas?: string;
  estimateGasUsd?: string;
  gasLimit?: string;
  gasPrice?: string;
}

export interface PlutonEstimateData {
  id: string;
  initiationExpiry: string;
  redeemExpiry: string;
  solveTimeInMilliseconds?: number;
  protocolFee?: string | null;
  txData?: PlutonEstimateTxData | null;
  amount: string;
}

export interface PlutonEstimateResponse {
  success: boolean;
  data: PlutonEstimateData | null;
  error: string | null;
}

export interface PlutonSelectRequest {
  id: string;
  sourceWalletAddress: string;
  destinationWalletAddress: string;
}

export interface PlutonSelectTx {
  to: string;
  data: string;
  value: string;
}

export interface PlutonSelectData {
  transaction: {
    pluton?: PlutonSelectTx;
    [key: string]: unknown;
  };
}

export interface PlutonSelectResponse {
  success: boolean;
  data: PlutonSelectData | null;
  error: string | null;
}

@Injectable()
export class PlutonService {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string {
    return this.config.get('PLUTON_QUOTE_URL', 'https://api.plutonlabs.xyz').replace(/\/$/, '');
  }

  private get apiKey(): string {
    return this.config.get<string>('PLUTON_API_KEY', '');
  }

  private async request<T>(path: string, body: object): Promise<T> {
    const url = `${this.baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (this.apiKey) headers['x-api-key'] = this.apiKey;
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Pluton ${path} ${res.status}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  async estimate(body: PlutonEstimateRequest): Promise<PlutonEstimateResponse> {
    const payload = {
      intentType: body.intentType ?? 'bridge',
      sourceChainId: body.sourceChainId,
      sourceCoinType: body.sourceCoinType,
      sourceTokenAddress: body.sourceTokenAddress,
      destinationChainId: body.destinationChainId,
      destinationCoinType: body.destinationCoinType,
      destinationTokenAddress: body.destinationTokenAddress,
      amount: body.amount,
      slippage: body.slippage ?? 0.5,
      calcMode: body.calcMode ?? 'exact_in',
    };
    return this.request<PlutonEstimateResponse>('/quote/estimate', payload);
  }

  async select(body: PlutonSelectRequest): Promise<PlutonSelectResponse> {
    return this.request<PlutonSelectResponse>('/quote/select', body);
  }
}
