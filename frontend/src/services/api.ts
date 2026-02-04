import axios from 'axios';
import type { User, NetworksResponse, Withdraw, UserChannel, Post, PostsResponse, AvailableChannelsResponse, AdRequest, BalanceTransaction, Deposit } from '../types';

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

  getBalance: (): Promise<{ balance: string }> =>
    api.get('/users/me/balance').then((res) => res.data),

  getTransactions: (limit?: number, offset?: number): Promise<BalanceTransaction[]> =>
    api.get<BalanceTransaction[]>('/users/me/transactions', { params: { limit, offset } }).then((res) => res.data),

  getDeposits: (refresh?: boolean): Promise<{ deposits: Deposit[]; lastUpdated: string | null }> =>
    api.get<{ deposits: Deposit[]; lastUpdated: string | null }>('/users/me/deposits', { params: refresh ? { refresh: 'true' } : {} }).then((res) => res.data),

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

  getChannels: (): Promise<UserChannel[]> =>
    api.get('/users/me/channels').then((res) => res.data),

  addChannel: (channelUsername: string, postPrice?: string | null): Promise<UserChannel> =>
    api.post('/users/me/channels', { channelUsername, postPrice: postPrice || undefined }).then((res) => res.data),

  deleteChannel: (channelId: string): Promise<{ ok: boolean }> =>
    api.delete(`/users/me/channels/${channelId}`).then((res) => res.data),

  updateChannel: (channelId: string, dto: { postPrice?: string | null; adTimeHours?: number }): Promise<UserChannel> =>
    api.patch(`/users/me/channels/${channelId}`, dto).then((res) => res.data),

  refreshChannelStats: (channelId: string): Promise<UserChannel> =>
    api.post(`/users/me/channels/${channelId}/refresh-stats`).then((res) => res.data),

  getMyPosts: (limit?: number, offset?: number): Promise<PostsResponse> =>
    api.get<PostsResponse>('/users/me/posts', { params: { limit, offset } }).then((res) => res.data),

  getPost: (postId: string): Promise<Post> =>
    api.get(`/users/me/posts/${postId}`).then((res) => res.data),

  updatePost: (postId: string, dto: { scheduledPublishAt?: string | null }): Promise<Post> =>
    api.patch(`/users/me/posts/${postId}`, dto).then((res) => res.data),

  deletePost: (postId: string): Promise<{ ok: boolean }> =>
    api.delete(`/users/me/posts/${postId}`).then((res) => res.data),

  getAvailableChannels: (limit?: number, offset?: number): Promise<AvailableChannelsResponse> =>
    api.get('/users/me/channels/available', { params: { limit, offset } }).then((res) => res.data),

  getAvailableChannelDetail: (channelId: string): Promise<UserChannel> =>
    api.get(`/users/me/channels/available/${channelId}`).then((res) => res.data),

  createAdRequest: (channelId: string, postId: string): Promise<AdRequest> =>
    api.post('/users/me/ad-requests', { channelId, postId }).then((res) => res.data),

  getMyAdRequests: (): Promise<AdRequest[]> =>
    api.get('/users/me/ad-requests').then((res) => res.data),

  getIncomingAdRequests: (): Promise<AdRequest[]> =>
    api.get('/users/me/channels/requests').then((res) => res.data),

  approveAdRequest: (requestId: string): Promise<AdRequest> =>
    api.patch(`/users/me/ad-requests/${requestId}/approve`).then((res) => res.data),

  disapproveAdRequest: (requestId: string): Promise<AdRequest> =>
    api.patch(`/users/me/ad-requests/${requestId}/disapprove`).then((res) => res.data),

  cancelAdRequest: (requestId: string): Promise<AdRequest> =>
    api.patch(`/users/me/ad-requests/${requestId}/cancel`).then((res) => res.data),

  deleteAdRequest: (requestId: string): Promise<{ ok: boolean }> =>
    api.delete(`/users/me/ad-requests/${requestId}`).then((res) => res.data),
};

export const networksApi = {
  getNetworks: (): Promise<NetworksResponse> =>
    api.get('/networks').then((res) => res.data),
};
