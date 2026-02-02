import { Entity, Column, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { User } from '../../user/entities/user.entity';

@Entity('user_channels')
@Unique(['userId', 'channelUsername'])
export class UserChannel extends BaseEntity {
  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user: User;

  @Column({ type: 'varchar', length: 256 })
  channelUsername: string;

  /** creator = channel owner, administrator = admin */
  @Column({ type: 'varchar', length: 32 })
  role: string;

  /** Price for post ad format (free-form string, e.g. "100" or "0.5 USDT"). MVP: post only. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  postPrice: string | null;

  /** Cached subscriber count from Telegram (via telegbot getChannelInfo). */
  @Column({ type: 'int', nullable: true })
  subscriberCount: number | null;

  /** When subscriberCount was last fetched. */
  @Column({ type: 'timestamp', nullable: true })
  statsFetchedAt: Date | null;

  /** Cached channel display name from Telegram. */
  @Column({ type: 'varchar', length: 256, nullable: true })
  channelName: string | null;

  /** Telegram file_id of channel photo (for /file/:fileId URL). */
  @Column({ type: 'varchar', length: 128, nullable: true })
  channelPhotoFileId: string | null;

  /** Ad duration option: 1, 3, 6, 12, or 24 hours. Default 24. */
  @Column({ type: 'int', default: 24 })
  adTimeHours: number;

  get domain(): string {
    return 'user_channel';
  }
}
