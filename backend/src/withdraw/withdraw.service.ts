import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Withdraw, WithdrawStatus } from './entities/withdraw.entity';
import { PlutonService } from '../pluton/pluton.service';
import { EvmService } from '../evm/evm.service';
import { UserService } from '../user/user.service';
import { User } from '../user/entities/user.entity';
import { CreateWithdrawDto } from './dto/create-withdraw.dto';
import { BalanceTransactionService } from '../balance-transaction/balance-transaction.service';

const MAX_RETRY = 10;
const JOB_INTERVAL_MS = 60 * 1000;

@Injectable()
export class WithdrawService implements OnModuleInit {
  private sourceChainId: number;
  private sourceCoinType: number;
  private sourceTokenAddress: string;

  constructor(
    @InjectRepository(Withdraw)
    private withdrawRepository: Repository<Withdraw>,
    private readonly pluton: PlutonService,
    private readonly evm: EvmService,
    private readonly userService: UserService,
    private readonly balanceTransactionService: BalanceTransactionService,
    private readonly config: ConfigService,
  ) {
    this.sourceChainId = Number(this.config.get('SOURCE_CHAIN_ID', this.config.get('DESTINATION_CHAIN_ID', 8453)));
    this.sourceCoinType = Number(this.config.get('SOURCE_COIN_TYPE', this.config.get('DESTINATION_COIN_TYPE', 8453)));
    const addr = this.config.get<string>('SOURCE_TOKEN_ADDRESS') || this.config.get<string>('DESTINATION_TOKEN_ADDRESS');
    if (!addr) throw new Error('SOURCE_TOKEN_ADDRESS or DESTINATION_TOKEN_ADDRESS must be set');
    this.sourceTokenAddress = addr;
  }

  onModuleInit() {
    setInterval(() => this.runPendingJob(), JOB_INTERVAL_MS);
    setInterval(() => this.runQuotedJob(), JOB_INTERVAL_MS);
    setInterval(() => this.runApprovedJob(), JOB_INTERVAL_MS);
  }

  /** Available balance = totalDeposited - totalWithdrawn - sum(pending withdraw amounts). */
  async getPendingWithdrawSum(userId: string): Promise<bigint> {
    const rows = await this.withdrawRepository
      .createQueryBuilder('w')
      .select('SUM(CAST(w.amount AS DECIMAL))', 'sum')
      .where('w.userId = :userId', { userId })
      .andWhere('w.status IN (:...statuses)', { statuses: ['pending', 'quoted', 'approved'] as WithdrawStatus[] })
      .getRawOne<{ sum: string | null }>();
    const sum = rows?.sum ?? '0';
    return BigInt(Math.floor(Number(sum)));
  }

  /** Available = totalDeposited + totalAddsPayment - totalReserved - totalSpentOnAds - totalWithdrawn - pending withdraws. */
  async getAvailableBalance(user: User): Promise<bigint> {
    const deposited = BigInt(user.totalDeposited ?? '0');
    const addsPayment = BigInt(user.totalAddsPayment ?? '0');
    const withdrawn = BigInt(user.totalWithdrawn ?? '0');
    const reserved = BigInt(user.totalReserved ?? '0');
    const spentOnAds = BigInt(user.totalSpentOnAds ?? '0');
    const pending = await this.getPendingWithdrawSum(user.id);
    const available = deposited + addsPayment - withdrawn - reserved - spentOnAds - pending;
    return available < 0n ? 0n : available;
  }

  async getWithdrawsByUserId(userId: string): Promise<Withdraw[]> {
    return this.withdrawRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async createWithdraw(user: User, dto: CreateWithdrawDto): Promise<Withdraw> {
    const amount = BigInt(dto.amount);
    if (amount <= 0n) throw new Error('Amount must be positive');
    const available = await this.getAvailableBalance(user);
    if (available < amount) throw new Error('Insufficient balance');
    const w = this.withdrawRepository.create({
      userId: user.id,
      amount: dto.amount,
      destinationAddress: dto.destinationAddress,
      destinationChainId: dto.destinationChainId,
      destinationCoinType: dto.destinationCoinType,
      destinationTokenAddress: dto.destinationTokenAddress,
      status: 'pending' as WithdrawStatus,
      retry: 0,
    });
    const saved = await this.withdrawRepository.save(w);
    await this.balanceTransactionService.create({
      userId: user.id,
      type: 'withdraw',
      amount: (BigInt(dto.amount) * -1n).toString(),
      withdrawId: saved.id,
    });
    return saved;
  }

  private async incRetry(w: Withdraw, failedStatus: WithdrawStatus): Promise<void> {
    const next = w.retry + 1;
    if (next >= MAX_RETRY) {
      await this.withdrawRepository.update(w.id, { status: failedStatus, retry: 0 });
    } else {
      await this.withdrawRepository.update(w.id, { retry: next });
    }
  }

  private async runPendingJob(): Promise<void> {
    const list = await this.withdrawRepository.find({
      where: { status: 'pending' },
      order: { createdAt: 'ASC' },
      take: 20,
    });
    for (const w of list) {
      try {
        const sameChain =
          w.destinationChainId === this.sourceChainId && w.destinationCoinType === this.sourceCoinType;
        if (sameChain) {
          const hash = await this.evm.transfer(
            this.sourceTokenAddress,
            w.destinationAddress,
            BigInt(w.amount),
          );
          const user = await this.userService.findOne(w.userId);
          if (user) {
            const newWithdrawn = (BigInt(user.totalWithdrawn ?? '0') + BigInt(w.amount)).toString();
            await this.userService.update(w.userId, { totalWithdrawn: newWithdrawn });
          }
          await this.withdrawRepository.update(w.id, { status: 'sent', txHash: hash, retry: 0 });
        } else {
          const estimateRes = await this.pluton.estimate({
            intentType: 'bridge',
            sourceChainId: this.sourceChainId,
            sourceCoinType: this.sourceCoinType,
            sourceTokenAddress: this.sourceTokenAddress,
            destinationChainId: w.destinationChainId,
            destinationCoinType: w.destinationCoinType,
            destinationTokenAddress: w.destinationTokenAddress,
            amount: w.amount,
            slippage: 0.5,
            calcMode: 'exact_in',
          });
          if (!estimateRes.success || !estimateRes.data) {
            await this.incRetry(w, 'failed_at_pending');
            continue;
          }
          const quoteId = estimateRes.data.id;
          const hotWallet = this.evm.getHotWalletAddress();
          const selectRes = await this.pluton.select({
            id: quoteId,
            sourceWalletAddress: hotWallet,
            destinationWalletAddress: w.destinationAddress,
          });
          if (!selectRes.success || !selectRes.data?.transaction?.pluton) {
            await this.incRetry(w, 'failed_at_pending');
            continue;
          }
          const plutonTx = selectRes.data.transaction.pluton;
          await this.withdrawRepository.update(w.id, {
            status: 'quoted',
            retry: 0,
            plutonQuoteId: quoteId,
            plutonTo: plutonTx.to,
            txTo: plutonTx.to,
            txData: plutonTx.data,
            txValue: plutonTx.value ?? '0',
          });
        }
      } catch (e) {
        console.warn('Withdraw pending job error', w.id, e);
        await this.incRetry(w, 'failed_at_pending');
      }
    }
  }

  private async runQuotedJob(): Promise<void> {
    const list = await this.withdrawRepository.find({
      where: { status: 'quoted' },
      order: { createdAt: 'ASC' },
      take: 20,
    });
    const hotWallet = this.evm.getHotWalletAddress();
    for (const w of list) {
      if (!w.plutonTo) {
        await this.incRetry(w, 'failed_at_quoted');
        continue;
      }
      try {
        const allowance = await this.evm.getAllowance(this.sourceTokenAddress, hotWallet, w.plutonTo);
        const amount = BigInt(w.amount);
        if (allowance < amount) {
          await this.evm.approveMax(this.sourceTokenAddress, w.plutonTo);
        }
        await this.withdrawRepository.update(w.id, { status: 'approved', retry: 0 });
      } catch (e) {
        console.warn('Withdraw quoted job error', w.id, e);
        await this.incRetry(w, 'failed_at_quoted');
      }
    }
  }

  private async runApprovedJob(): Promise<void> {
    const list = await this.withdrawRepository.find({
      where: { status: 'approved' },
      order: { createdAt: 'ASC' },
      take: 20,
    });
    for (const w of list) {
      if (!w.txTo || w.txData == null) {
        await this.incRetry(w, 'failed_at_approved');
        continue;
      }
      try {
        const hash = await this.evm.sendTransaction(w.txTo, w.txData, w.txValue ?? '0');
        const user = await this.userService.findOne(w.userId);
        if (user) {
          const newWithdrawn = (BigInt(user.totalWithdrawn ?? '0') + BigInt(w.amount)).toString();
          await this.userService.update(w.userId, { totalWithdrawn: newWithdrawn });
        }
        await this.withdrawRepository.update(w.id, { status: 'sent', txHash: hash, retry: 0 });
      } catch (e) {
        console.warn('Withdraw approved job error', w.id, e);
        await this.incRetry(w, 'failed_at_approved');
      }
    }
  }
}
