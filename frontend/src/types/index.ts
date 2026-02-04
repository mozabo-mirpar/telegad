export interface User {
  id: string;
  telegramId: string;
  telegramUsername: string | null;
  firstName: string | null;
  lastName: string | null;
  photoUrl: string | null;
  name: string;
  evmAddress: string | null;
  depositWalletId: string | null;
  totalDeposited: string;
  totalWithdrawn: string;
  totalReserved: string;
  totalSpentOnAds: string;
  totalAddsPayment: string;
  depositsLastFetchedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  isActive: boolean;
  isUpdatable: boolean;
  version: number;
}

/** Balance = totalDeposited + totalAddsPayment - totalReserved - totalSpentOnAds - totalWithdrawn */
export type BalanceTransactionType =
  | 'reserved'
  | 'reserved_refund'
  | 'adds_payment'
  | 'spent_on_ad'
  | 'withdraw';

export interface BalanceTransaction {
  id: string;
  userId: string;
  type: BalanceTransactionType;
  amount: string;
  adRequestId: string | null;
  withdrawId: string | null;
  createdAt: string;
}

export interface Deposit {
  id: string;
  userId: string;
  depositronId: string;
  amountOut: string;
  txHash: string | null;
  sourceChainId: number | null;
  seenAt: string | null;
  createdAt: string;
}

export type WithdrawStatus =
  | 'pending'
  | 'quoted'
  | 'approved'
  | 'sent'
  | 'failed_at_pending'
  | 'failed_at_quoted'
  | 'failed_at_approved';

export interface Withdraw {
  id: string;
  userId: string;
  amount: string;
  destinationAddress: string;
  destinationChainId: number;
  destinationCoinType: number;
  destinationTokenAddress: string;
  status: WithdrawStatus;
  retry: number;
  txHash: string | null;
  createdAt: string;
  updatedAt: string | null;
}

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

export interface UserChannel {
  id: string;
  userId: string;
  channelUsername: string;
  role: string;
  postPrice: string | null;
  subscriberCount: number | null;
  statsFetchedAt: string | null;
  channelName: string | null;
  channelPhotoFileId: string | null;
  adTimeHours: number;
  createdAt: string;
}

export interface Post {
  id: string;
  userId: string;
  telegramMessageId: string | null;
  content: Record<string, unknown>;
  scheduledPublishAt: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface AvailableChannelsResponse {
  channels: UserChannel[];
  total: number;
}

export interface PostsResponse {
  posts: Post[];
  total: number;
}

export type AdRequestStatus =
  | 'selection'
  | 'approved'
  | 'posted'
  | 'post_approved'
  | 'post_failed'
  | 'approve_failed';

export interface AdRequest {
  id: string;
  channelId: string;
  postId: string;
  status: AdRequestStatus;
  createdAt: string;
  updatedAt: string | null;
  channel?: UserChannel;
  post?: Post;
}
