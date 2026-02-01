import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Wallet, JsonRpcProvider, Contract } from 'ethers';

const ERC20_ABI = [
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
];

const MAX_UINT256 = BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff');

@Injectable()
export class EvmService {
  private _wallet: Wallet | null = null;
  private _provider: JsonRpcProvider | null = null;

  constructor(private readonly config: ConfigService) {}

  private getRpcUrl(): string {
    const url = this.config.get<string>('SOURCE_CHAIN_RPC_URL') || this.config.get<string>('BASE_RPC_URL');
    if (!url) throw new Error('SOURCE_CHAIN_RPC_URL or BASE_RPC_URL must be set for EVM operations');
    return url;
  }

  private getProvider(): JsonRpcProvider {
    if (!this._provider) this._provider = new JsonRpcProvider(this.getRpcUrl());
    return this._provider;
  }

  getWallet(): Wallet {
    if (this._wallet) return this._wallet;
    const pk = this.config.get<string>('HOT_WALLET_PRIVATE_KEY');
    if (!pk || pk.trim().length === 0) {
      throw new Error('HOT_WALLET_PRIVATE_KEY must be set');
    }
    const key = pk.trim().startsWith('0x') ? pk.trim() : `0x${pk.trim()}`;
    this._wallet = new Wallet(key, this.getProvider());
    return this._wallet;
  }

  getHotWalletAddress(): string {
    return this.getWallet().address;
  }

  /** Get ERC20 allowance(owner, spender). */
  async getAllowance(tokenAddress: string, owner: string, spender: string): Promise<bigint> {
    const contract = new Contract(tokenAddress, ERC20_ABI, this.getProvider());
    return contract.allowance(owner, spender) as Promise<bigint>;
  }

  /** Approve spender for amount (use MAX_UINT256 for infinite). */
  async approve(tokenAddress: string, spender: string, amount: bigint): Promise<string> {
    const contract = new Contract(tokenAddress, ERC20_ABI, this.getWallet());
    const tx = await contract.approve(spender, amount);
    const receipt = await tx.wait();
    return receipt?.hash ?? tx.hash;
  }

  /** Approve spender to uint256 max. */
  async approveMax(tokenAddress: string, spender: string): Promise<string> {
    return this.approve(tokenAddress, spender, MAX_UINT256);
  }

  /** Send ERC20 transfer(to, amount). */
  async transfer(tokenAddress: string, to: string, amount: bigint): Promise<string> {
    const contract = new Contract(tokenAddress, ERC20_ABI, this.getWallet());
    console.log('transfer', tokenAddress, to, amount);
    const tx = await contract.transfer(to, amount);
    const receipt = await tx.wait();
    return receipt?.hash ?? tx.hash;
  }

  /** Send raw transaction (to, data, value). */
  async sendTransaction(to: string, data: string, value: string = '0'): Promise<string> {
    const wallet = this.getWallet();
    const tx = await wallet.sendTransaction({
      to,
      data,
      value: BigInt(value),
    });
    const receipt = await tx.wait();
    return receipt?.hash ?? tx.hash;
  }
}
