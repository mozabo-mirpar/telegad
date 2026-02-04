import { Entity, Column, ManyToOne, JoinColumn } from 'typeorm';
import { BaseEntity } from '../../common/base.entity';
import { UserChannel } from '../../user-channel/entities/user-channel.entity';
import { Post } from '../../post/entities/post.entity';

export type AdRequestStatus =
  | 'selection'
  | 'approved'
  | 'posted'
  | 'post_approved'
  | 'post_failed'
  | 'approve_failed';

@Entity('ad_requests')
export class AdRequest extends BaseEntity {
  @Column({ type: 'uuid' })
  channelId: string;

  @ManyToOne(() => UserChannel, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'channelId' })
  channel: UserChannel;

  @Column({ type: 'uuid' })
  postId: string;

  @ManyToOne(() => Post, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'postId' })
  post: Post;

  @Column({ type: 'varchar', length: 32, default: 'selection' })
  status: AdRequestStatus;

  /** When the ad was successfully posted to the channel. */
  @Column({ type: 'timestamp', nullable: true })
  postedAt: Date | null;

  /** Telegram message ID in the channel (for verification). */
  @Column({ type: 'int', nullable: true })
  telegramMessageId: number | null;

  /** Snapshot of posted content (text, caption, photo) for verification that post is still there. */
  @Column({ type: 'jsonb', nullable: true })
  postedContentSnapshot: { text?: string; caption?: string; photoFileId?: string } | null;

  /** When the channel owner was paid (after duration check and post verification). */
  @Column({ type: 'timestamp', nullable: true })
  paidAt: Date | null;

  get domain(): string {
    return 'ad_request';
  }
}
