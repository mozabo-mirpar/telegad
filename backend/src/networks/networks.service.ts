import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface NetworkToken {
  name: string;
  symbol: string;
  img: string;
  address: string;
  decimals: number;
  isNative: boolean;
  isPopular: boolean;
  isImportant: boolean;
}

export interface NetworkItem {
  name: string;
  img: string;
  coinType: number;
  chainId: number;
  proxyContractAddress: string;
  input: string;
  output: string;
  tokens: NetworkToken[];
}

export interface NetworksResponse {
  success: boolean;
  data: NetworkItem[];
  error: string | null;
}

@Injectable()
export class NetworksService implements OnModuleInit {
  private cached: NetworksResponse | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.fetchAndCache().catch((e) => console.warn('Networks initial fetch:', e));
    const twelveHoursMs = 12 * 60 * 60 * 1000;
    setInterval(() => {
      this.fetchAndCache().catch((e) => console.warn('Networks refresh:', e));
    }, twelveHoursMs);
  }

  get baseUrl(): string {
    return this.config.get('PLUTON_NETWORKS_URL', 'https://api.plutonlabs.xyz');
  }

  get apiKey(): string {
    return this.config.get<string>('PLUTON_API_KEY', '');
  }

  async fetchAndCache(): Promise<NetworksResponse> {
    const key = this.apiKey;
    if (!key) {
      this.cached = { success: true, data: [], error: 'PLUTON_API_KEY not set' };
      return this.cached;
    }
    try {
      const res = await fetch(`${this.baseUrl.replace(/\/$/, '')}/networks`, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'x-api-key': key,
        },
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(`Networks API ${res.status}: ${text}`);
      }
      const json = (await res.json()) as NetworksResponse;
      this.cached = json;
      return json;
    } catch (err) {
      console.warn('Networks fetch failed:', err);
      if (this.cached) return this.cached;
      return { success: false, data: [], error: String(err) };
    }
  }

  getCached(): NetworksResponse | null {
    return this.cached;
  }

  getNetworks(): NetworksResponse {
    if (this.cached) return this.cached;
    return { success: true, data: [], error: 'Networks not loaded yet' };
  }
}
