import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { User } from '../../user/entities/user.entity';

export type WithdrawStatus =
  | 'pending'
  | 'quoted'
  | 'approved'
  | 'sent'
  | 'failed_at_pending'
  | 'failed_at_quoted'
  | 'failed_at_approved';

@Entity('withdraws')
export class Withdraw extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /** Amount in token smallest units (e.g. 6 decimals for USDT). */
  @Column({ type: 'varchar', length: 78 })
  amount: string;

  @Column({ type: 'varchar', length: 42 })
  destinationAddress: string;

  @Column({ type: 'int' })
  destinationChainId: number;

  @Column({ type: 'int' })
  destinationCoinType: number;

  @Column({ type: 'varchar', length: 42 })
  destinationTokenAddress: string;

  @Column({ type: 'varchar', length: 32 })
  status: WithdrawStatus;

  @Column({ type: 'int', default: 0 })
  retry: number;

  @Column({ type: 'varchar', nullable: true })
  plutonQuoteId: string | null;

  /** Pluton contract to approve (for bridge). */
  @Column({ type: 'varchar', length: 42, nullable: true })
  plutonTo: string | null;

  /** From quote/select: tx target. */
  @Column({ type: 'varchar', length: 42, nullable: true })
  txTo: string | null;

  @Column({ type: 'text', nullable: true })
  txData: string | null;

  @Column({ type: 'varchar', length: 78, nullable: true })
  txValue: string | null;

  @Column({ type: 'varchar', length: 66, nullable: true })
  txHash: string | null;

  get domain(): string {
    return 'withdraw';
  }
}
