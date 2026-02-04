import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DepositronService } from '../depositron/depositron.service';
import { User } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';

@Injectable()
export class UserService {
  constructor(
    @InjectRepository(User)
    private userRepository: Repository<User>,
    private readonly depositron: DepositronService,
    private readonly config: ConfigService,
  ) {}

  async create(createUserDto: CreateUserDto): Promise<User> {
    const user = this.userRepository.create(createUserDto);
    return this.userRepository.save(user);
  }

  async findByTelegramId(telegramId: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { telegramId } });
  }

  async findOne(id: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  async update(
    id: string,
    updateData: Partial<Pick<User, 'telegramUsername' | 'firstName' | 'lastName' | 'photoUrl' | 'evmAddress' | 'depositWalletId' | 'totalDeposited' | 'totalWithdrawn' | 'totalReserved' | 'totalSpentOnAds' | 'totalAddsPayment' | 'depositsLastFetchedAt'>>,
  ): Promise<User> {
    await this.userRepository.update(id, updateData);
    return this.findOne(id) as Promise<User>;
  }

  /** Ensure user has a deposit address (create via Depositron if not). Returns user with evmAddress set. */
  async ensureDepositAddress(user: User): Promise<{ evmAddress: string; addresses: { type: string; address: string; chains?: unknown[] }[] }> {
    if (user.evmAddress) {
      return {
        evmAddress: user.evmAddress,
        addresses: [{ type: 'EVM', address: user.evmAddress }],
      };
    }
    const receiverAddress = this.depositron.getReceiverAddress();
    const destinationChainId = this.config.get<number>('DESTINATION_CHAIN_ID', 8453);
    const destinationCoinType = this.config.get<number>('DESTINATION_COIN_TYPE', 8453);
    const destinationTokenAddress = this.config.get<string>('DESTINATION_TOKEN_ADDRESS');
    if (!destinationTokenAddress) {
      throw new Error('DESTINATION_TOKEN_ADDRESS must be set');
    }
    const res = await this.depositron.createDepositAccount({
      destinationChainId: Number(destinationChainId),
      destinationCoinType: Number(destinationCoinType),
      destinationTokenAddress,
      receiverAddress,
    });
    const evmEntry = res.addresses?.find((a) => a.type === 'EVM');
    const evmAddress = evmEntry?.address;
    if (!evmAddress) {
      throw new Error('Depositron did not return an EVM address');
    }
    await this.update(user.id, {
      evmAddress,
      depositWalletId: res.depositWalletId,
      totalDeposited: '0',
    });
    return {
      evmAddress,
      addresses: res.addresses ?? [{ type: 'EVM', address: evmAddress, chains: [] }],
    };
  }

  /** Get balance for user's deposit address from Depositron (totalAmountOut). */
  async getBalanceFromDepositron(user: User): Promise<{ balance: string }> {
    if (!user.evmAddress) {
      throw new Error('User has no deposit address. Call POST /users/me/deposit-address first.');
    }
    const status = await this.depositron.getWalletStatus(user.evmAddress, 'EVM');
    return { balance: status.totalAmountOut ?? '0' };
  }

  /** Fetch total deposited from Depositron, update user entity, return updated user. */
  async refreshBalanceFromDepositron(user: User): Promise<User> {
    const { balance } = await this.getBalanceFromDepositron(user);
    return this.update(user.id, { totalDeposited: balance }) as Promise<User>;
  }
}
