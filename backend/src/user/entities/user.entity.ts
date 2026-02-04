import { Entity, Column } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';

@Entity('users')
export class User extends BaseEntity {
  @Column({ type: 'varchar', unique: true })
  telegramId: string;

  @Column({ type: 'varchar', nullable: true })
  telegramUsername: string | null;

  @Column({ type: 'varchar', nullable: true })
  firstName: string | null;

  @Column({ type: 'varchar', nullable: true })
  lastName: string | null;

  @Column({ type: 'text', nullable: true })
  photoUrl: string | null;

  @Column({ type: 'varchar', length: 42, nullable: true })
  evmAddress: string | null;

  @Column({ type: 'varchar', nullable: true })
  depositWalletId: string | null;

  @Column({ type: 'varchar', length: 78, nullable: true, default: '0' })
  totalDeposited: string | null;

  @Column({ type: 'varchar', length: 78, nullable: true, default: '0' })
  totalWithdrawn: string | null;

  /** Sum of channel post prices for ad requests in status selection (reserved, not yet approved/posted). */
  @Column({ type: 'varchar', length: 78, nullable: true, default: '0' })
  totalReserved: string | null;

  /** Sum spent on posted ads (not yet paid to channel owners). Deducted from available until job confirms and pays channel owner. */
  @Column({ type: 'varchar', length: 78, nullable: true, default: '0' })
  totalSpentOnAds: string | null;

  /** Sum received from ads posted on this user's channels (income from totalAddsPayment). */
  @Column({ type: 'varchar', length: 78, nullable: true, default: '0' })
  totalAddsPayment: string | null;

  /** When deposits list was last fetched from Depositron (for Funds page). */
  @Column({ type: 'timestamp', nullable: true })
  depositsLastFetchedAt: Date | null;

  get domain(): string {
    return 'user';
  }
}
