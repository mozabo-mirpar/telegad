import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserChannel } from './entities/user-channel.entity';
import { TelegbotService } from '../telegbot/telegbot.service';
import { User } from '../user/entities/user.entity';
import { AdRequestService } from '../ad-request/ad-request.service';

/** Only refresh channel stats (subscribers, name) if last fetch was older than this. */
const CHANNEL_STATS_REFRESH_THRESHOLD_MS = 10 * 60 * 1000; // 10 minutes

@Injectable()
export class UserChannelService {
  constructor(
    @InjectRepository(UserChannel)
    private readonly repo: Repository<UserChannel>,
    private readonly telegbot: TelegbotService,
    private readonly adRequestService: AdRequestService,
  ) {}

  async getChannelsByUserId(userId: string): Promise<UserChannel[]> {
    return this.repo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
  }

  async getChannelByIdAndUser(channelId: string, userId: string): Promise<UserChannel | null> {
    return this.repo.findOne({ where: { id: channelId, userId } });
  }

  async deleteChannel(userId: string, channelId: string): Promise<void> {
    const channel = await this.getChannelByIdAndUser(channelId, userId);
    if (!channel) throw new Error('Channel not found or access denied.');
    await this.repo.remove(channel);
  }

  async updateChannel(
    userId: string,
    channelId: string,
    updates: { postPrice?: string | null; adTimeHours?: number },
  ): Promise<UserChannel> {
    const channel = await this.getChannelByIdAndUser(channelId, userId);
    if (!channel) throw new Error('Channel not found or access denied.');
    const ongoing = await this.adRequestService.hasOngoingAdRequest(channelId);
    if (ongoing) {
      throw new BadRequestException(
        'Cannot update channel while there is an ongoing advertisement request (selection, approved, or posted).',
      );
    }
    const toUpdate: Partial<UserChannel> = {};
    if (updates.postPrice !== undefined) toUpdate.postPrice = updates.postPrice || null;
    if (updates.adTimeHours !== undefined) toUpdate.adTimeHours = updates.adTimeHours;
    if (Object.keys(toUpdate).length > 0) await this.repo.update(channelId, toUpdate);
    return this.repo.findOne({ where: { id: channelId } }) as Promise<UserChannel>;
  }

  /** Fetch subscriber count and name from telegbot and update channel. */
  async refreshChannelStats(userId: string, channelId: string): Promise<UserChannel> {
    const channel = await this.getChannelByIdAndUser(channelId, userId);
    if (!channel) throw new Error('Channel not found or access denied.');
    const ongoing = await this.adRequestService.hasOngoingAdRequest(channelId);
    if (ongoing) {
      throw new BadRequestException(
        'Cannot refresh channel stats while there is an ongoing advertisement request (selection, approved, or posted).',
      );
    }
    const info = await this.telegbot.getChannelInfo(channel.channelUsername);
    if (info.ok) {
      const toUpdate: Partial<UserChannel> = {
        statsFetchedAt: new Date(),
      };
      if (typeof info.membersCount === 'number') toUpdate.subscriberCount = info.membersCount;
      if (info.channelName != null) toUpdate.channelName = info.channelName;
      if (info.photoFileId != null) toUpdate.channelPhotoFileId = info.photoFileId;
      await this.repo.update(channelId, toUpdate);
    }
    return this.repo.findOne({ where: { id: channelId } }) as Promise<UserChannel>;
  }

  /** Channels from other users (for requesting to post ads). Paginated. */
  async getAvailableChannelsForUser(
    excludeUserId: string,
    limit: number = 20,
    offset: number = 0,
  ): Promise<{ channels: UserChannel[]; total: number }> {
    const qb = this.repo
      .createQueryBuilder('c')
      .where('c.userId != :userId', { userId: excludeUserId })
      .orderBy('c.subscriberCount', 'DESC', 'NULLS LAST');
    const total = await qb.getCount();
    const channels = await qb.take(limit).skip(offset).getMany();
    return { channels, total };
  }

  /**
   * Get a single available channel (owned by another user) by id.
   * If stats are stale (last fetch > 10 mins ago) or never fetched, refresh from Telegram and log.
   */
  async getAvailableChannelDetail(channelId: string, currentUserId: string): Promise<UserChannel> {
    const channel = await this.repo.findOne({ where: { id: channelId } });
    if (!channel) throw new NotFoundException('Channel not found.');
    if (channel.userId === currentUserId) {
      throw new NotFoundException('This is your own channel. Use Profile to view it.');
    }

    const now = Date.now();
    const lastFetched = channel.statsFetchedAt ? channel.statsFetchedAt.getTime() : 0;
    const isStale =
      !channel.statsFetchedAt ||
      now - lastFetched > CHANNEL_STATS_REFRESH_THRESHOLD_MS;

    if (isStale) {
      await this.refreshChannelStatsByChannelId(channelId);
      const updated = await this.repo.findOne({ where: { id: channelId } });
      return updated as UserChannel;
    }

    return channel;
  }

  /**
   * Refresh subscriber count and name from telegbot for a channel by id.
   * Used for "available" channels when user views detail and stats are stale.
   */
  private async refreshChannelStatsByChannelId(channelId: string): Promise<void> {
    const channel = await this.repo.findOne({ where: { id: channelId } });
    if (!channel) return;

    // eslint-disable-next-line no-console
    console.log(`[UserChannelService] Updating channel stats for channel id ${channelId} (stale or never fetched).`);

    const info = await this.telegbot.getChannelInfo(channel.channelUsername);
    if (info.ok) {
      const toUpdate: Partial<UserChannel> = {
        statsFetchedAt: new Date(),
      };
      if (typeof info.membersCount === 'number') toUpdate.subscriberCount = info.membersCount;
      if (info.channelName != null) toUpdate.channelName = info.channelName;
      if (info.photoFileId != null) toUpdate.channelPhotoFileId = info.photoFileId;
      await this.repo.update(channelId, toUpdate);
    }
  }

  async addChannel(user: User, channelUsername: string, postPrice?: string | null): Promise<UserChannel> {
    const normalized = channelUsername.replace(/^@/, '').trim().toLowerCase();
    if (!normalized) {
      throw new BadRequestException('Channel username is required.');
    }
    const withAt = `@${normalized}`;

    const result = await this.telegbot.getChatMember(withAt, user.telegramId);
    if (!result.ok || !result.status) {
      throw new BadRequestException(result.error ?? 'Could not check channel membership.');
    }
    if (!this.telegbot.isAdminOrOwner(result.status)) {
      throw new BadRequestException('You must be the channel owner or an administrator to add this channel.');
    }

    const existing = await this.repo.findOne({
      where: { userId: user.id, channelUsername: withAt },
    });
    if (existing) {
      await this.repo.update(existing.id, { role: result.status, ...(postPrice !== undefined && { postPrice: postPrice || null }) });
      const updated = await this.repo.findOne({ where: { id: existing.id } }) as UserChannel;
      await this.refreshChannelStats(user.id, updated.id).catch(() => {});
      return this.repo.findOne({ where: { id: existing.id } }) as Promise<UserChannel>;
    }

    const channel = this.repo.create({
      userId: user.id,
      channelUsername: withAt,
      role: result.status,
      postPrice: postPrice || null,
    });
    const saved = await this.repo.save(channel);
    await this.refreshChannelStats(user.id, saved.id).catch(() => {});
    return this.repo.findOne({ where: { id: saved.id } }) as Promise<UserChannel>;
  }
}
