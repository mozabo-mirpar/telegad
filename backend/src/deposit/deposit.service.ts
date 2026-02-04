import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Deposit } from './entities/deposit.entity';
import { DepositronService } from '../depositron/depositron.service';
import { UserService } from '../user/user.service';

@Injectable()
export class DepositService {
  constructor(
    @InjectRepository(Deposit)
    private readonly repo: Repository<Deposit>,
    private readonly depositron: DepositronService,
    private readonly userService: UserService,
  ) {}

  async getByUserId(userId: string): Promise<Deposit[]> {
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  /** Fetch from Depositron, save new deposits (unique by depositronId), update user.depositsLastFetchedAt. Returns { deposits, lastUpdated }. */
  async fetchAndSaveDeposits(userId: string): Promise<{ deposits: Deposit[]; lastUpdated: Date | null }> {
    const user = await this.userService.findOne(userId);
    if (!user?.evmAddress) {
      return { deposits: await this.getByUserId(userId), lastUpdated: user?.depositsLastFetchedAt ?? null };
    }
    const now = new Date();
    let status: Awaited<ReturnType<DepositronService['getWalletStatus']>>;
    try {
      status = await this.depositron.getWalletStatus(user.evmAddress, 'EVM');
    } catch {
      return { deposits: await this.getByUserId(userId), lastUpdated: user.depositsLastFetchedAt ?? null };
    }
    const existingIds = new Set(
      (await this.repo.find({ where: { userId }, select: ['depositronId'] })).map((d) => d.depositronId),
    );
    for (const d of status.deposits ?? []) {
      if (!d.id || existingIds.has(d.id)) continue;
      const seenAt = d.seenAt ? new Date(d.seenAt) : null;
      const dep = this.repo.create({
        userId,
        depositronId: d.id,
        amountOut: d.amountOut ?? '0',
        txHash: d.txHash ?? null,
        sourceChainId: d.sourceChainId ?? null,
        seenAt,
      });
      await this.repo.save(dep);
      existingIds.add(d.id);
    }
    await this.userService.update(userId, { depositsLastFetchedAt: now });
    return { deposits: await this.getByUserId(userId), lastUpdated: now };
  }
}
