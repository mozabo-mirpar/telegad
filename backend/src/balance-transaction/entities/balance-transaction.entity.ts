import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { User } from '../../user/entities/user.entity';

export type BalanceTransactionType =
  | 'reserved'
  | 'reserved_refund'
  | 'adds_payment'
  | 'spent_on_ad'
  | 'withdraw';

@Entity('balance_transactions')
export class BalanceTransaction extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'varchar', length: 32 })
  type: BalanceTransactionType;

  /** Signed amount: positive = credit, negative = debit (smallest units). */
  @Column({ type: 'varchar', length: 78 })
  amount: string;

  @Column({ type: 'uuid', nullable: true })
  adRequestId: string | null;

  @Column({ type: 'uuid', nullable: true })
  withdrawId: string | null;

  get domain(): string {
    return 'balance_transaction';
  }
}
