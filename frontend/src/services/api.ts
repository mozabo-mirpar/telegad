import axios from 'axios';
import type { User, NetworksResponse, Withdraw } from '../types';

const PRODUCTION_API_URL = 'https://api-telegad.paytopedia.top';

// In production builds, never use localhost so the Mini App always calls the real API
const API_BASE_URL = PRODUCTION_API_URL;
console.log('API_BASE_URL', API_BASE_URL);
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

console.log('raw', api);
api.interceptors.request.use((config) => {
  const initData = localStorage.getItem('telegram_init_data');
  if (initData) {
    config.headers['X-Telegram-Init-Data'] = initData;
  }
  return config;
});

export const userApi = {
  getMe: (initData: string): Promise<User> =>
    api
      .get('/users/me', {
        headers: { 'X-Telegram-Init-Data': initData },
      })
      .then((res) => res.data),

  ensureDepositAddress: (): Promise<{ evmAddress: string; addresses: { type: string; address: string }[] }> =>
    api.post('/users/me/deposit-address').then((res) => res.data),

  /** Fetch balance from Depositron, update user on backend, return updated user. */
  refreshBalance: (): Promise<User> =>
    api.post('/users/me/refresh-balance').then((res) => res.data),

  getWithdraws: (): Promise<Withdraw[]> =>
    api.get('/users/me/withdraws').then((res) => res.data),

  createWithdraw: (dto: {
    amount: string;
    destinationAddress: string;
    destinationChainId: number;
    destinationCoinType: number;
    destinationTokenAddress: string;
  }): Promise<Withdraw> =>
    api.post('/users/me/withdraw', dto).then((res) => res.data),
};

export const networksApi = {
  getNetworks: (): Promise<NetworksResponse> =>
    api.get('/networks').then((res) => res.data),
};
