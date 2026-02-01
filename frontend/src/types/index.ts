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
  createdAt: string;
  updatedAt: string | null;
  isActive: boolean;
  isUpdatable: boolean;
  version: number;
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
