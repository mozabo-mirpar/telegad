import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { User } from '../../user/entities/user.entity';

@Entity('posts')
export class Post extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  /** Telegram message ID (for reference). */
  @Column({ type: 'bigint', nullable: true })
  telegramMessageId: string | null;

  /** Full Telegram message object as JSON. */
  @Column({ type: 'jsonb' })
  content: Record<string, unknown>;

  /** Requested/scheduled publish date and time (for ad request). */
  @Column({ type: 'timestamp', nullable: true })
  scheduledPublishAt: Date | null;

  get domain(): string {
    return 'post';
  }
}
