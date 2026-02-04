import { Entity, Column, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { User } from '../../user/entities/user.entity';

@Entity('deposits')
@Unique(['depositronId'])
export class Deposit extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /** Depositron deposit id (unique per deposit). */
  @Column({ type: 'varchar', length: 64 })
  depositronId: string;

  @Column({ type: 'varchar', length: 78 })
  amountOut: string;

  @Column({ type: 'varchar', length: 128, nullable: true })
  txHash: string | null;

  @Column({ type: 'int', nullable: true })
  sourceChainId: number | null;

  @Column({ type: 'timestamp', nullable: true })
  seenAt: Date | null;

  get domain(): string {
    return 'deposit';
  }
}
