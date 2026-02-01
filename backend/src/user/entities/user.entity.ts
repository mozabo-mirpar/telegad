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

  get domain(): string {
    return 'user';
  }
}
