import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BalanceTransaction, BalanceTransactionType } from './entities/balance-transaction.entity';

@Injectable()
export class BalanceTransactionService {
  constructor(
    @InjectRepository(BalanceTransaction)
    private readonly repo: Repository<BalanceTransaction>,
  ) {}

  async create(params: {
    userId: string;
    type: BalanceTransactionType;
    amount: string;
    adRequestId?: string | null;
    withdrawId?: string | null;
  }): Promise<BalanceTransaction> {
    const tx = this.repo.create(params);
    return this.repo.save(tx);
  }

  async getByUserId(userId: string, limit: number = 100, skip: number = 0): Promise<BalanceTransaction[]> {
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip,
    });
  }
}
