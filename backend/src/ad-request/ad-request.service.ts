import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AdRequest, AdRequestStatus } from './entities/ad-request.entity';
import { UserChannel } from '../user-channel/entities/user-channel.entity';
import { Post } from '../post/entities/post.entity';
import { UserService } from '../user/user.service';
import { WithdrawService } from '../withdraw/withdraw.service';
import { TelegbotService } from '../telegbot/telegbot.service';
import { BalanceTransactionService } from '../balance-transaction/balance-transaction.service';

/** Parse channel postPrice string to amount in smallest units (6 decimals). Handles "100", "0.5", "1000000". */
function parsePostPriceToSmallestUnit(postPrice: string | null): bigint {
  if (!postPrice || !postPrice.trim()) return 0n;
  const s = postPrice.trim();
  if (/^\d+$/.test(s)) return BigInt(s);
  const n = parseFloat(s.replace(/[^\d.-]/g, ''));
  if (Number.isNaN(n) || n < 0) return 0n;
  return BigInt(Math.round(n * 1_000_000));
}

/**
 * Build telegbot post payload from Post.content (Telegram message JSON).
 * Accepts Bot API shape (text, caption, photo[]) or GramJS shape (message, media).
 * Telegbot expects: POST /channel/:username/post-content with body { content: { text?, caption?, photo? } }.
 */
function buildPostContent(content: Record<string, unknown>): { text?: string; caption?: string; photo?: string } {
  const text =
    (typeof content?.text === 'string' ? content.text : undefined) ??
    (typeof content?.message === 'string' ? content.message : undefined);
  const caption = typeof content?.caption === 'string' ? content.caption : undefined;
  const photoArr = content?.photo as Array<{ file_id?: string }> | undefined;
  const photo =
    Array.isArray(photoArr) && photoArr.length > 0
      ? photoArr[photoArr.length - 1]?.file_id
      : undefined;
  return {
    text: text ?? caption,
    caption: caption ?? text,
    photo: typeof photo === 'string' ? photo : undefined,
  };
}

/** Build Telegram message payload for telegbot send-message from Post.content. */
function buildMessagePayload(content: Record<string, unknown>): Record<string, unknown> {
  const text =
    (typeof content?.text === 'string' ? content.text : undefined) ??
    (typeof content?.message === 'string' ? content.message : undefined);
  const caption = typeof content?.caption === 'string' ? content.caption : undefined;
  const photoArr = content?.photo as Array<{ file_id?: string; width?: number; height?: number }> | undefined;
  const photo = Array.isArray(photoArr) ? photoArr : undefined;
  return {
    chat: content?.chat ?? {},
    from: content?.from ?? {},
    date: content?.date ?? Math.floor(Date.now() / 1000),
    message_id: content?.message_id ?? 0,
    text: text ?? caption ?? '',
    caption: caption ?? text ?? '',
    photo: photo ?? [],
  };
}

@Injectable()
export class AdRequestService {
  private readonly logger = new Logger(AdRequestService.name);

  constructor(
    @InjectRepository(AdRequest)
    private readonly repo: Repository<AdRequest>,
    @InjectRepository(UserChannel)
    private readonly channelRepo: Repository<UserChannel>,
    @InjectRepository(Post)
    private readonly postRepo: Repository<Post>,
    private readonly userService: UserService,
    private readonly withdrawService: WithdrawService,
    private readonly telegbot: TelegbotService,
    private readonly balanceTransactionService: BalanceTransactionService,
  ) {}

  /** Create ad request (reserve). Deducts channel postPrice from user balance (totalReserved). */
  async create(channelId: string, postId: string, userId: string): Promise<AdRequest> {
    const post = await this.postRepo.findOne({ where: { id: postId, userId } });
    if (!post) throw new NotFoundException('Post not found.');
    const channel = await this.channelRepo.findOne({ where: { id: channelId } });
    if (!channel) throw new NotFoundException('Channel not found.');
    if (channel.userId === userId) {
      throw new BadRequestException('Cannot request your own channel.');
    }
    const existing = await this.repo.findOne({ where: { channelId, postId } });
    if (existing && existing.status === 'selection') {
      return existing;
    }

    const price = parsePostPriceToSmallestUnit(channel.postPrice);
    if (price > 0n) {
      const user = await this.userService.findOne(userId);
      if (!user) throw new NotFoundException('User not found.');
      const available = await this.withdrawService.getAvailableBalance(user);
      if (available < price) {
        throw new BadRequestException(
          'Insufficient balance for this channel. Deposit more or choose a channel with a lower price.',
        );
      }
      const newReserved = (BigInt(user.totalReserved ?? '0') + price).toString();
      await this.userService.update(userId, { totalReserved: newReserved });
    }

    const request = this.repo.create({
      channelId,
      postId,
      status: 'selection' as AdRequestStatus,
    });
    const saved = await this.repo.save(request);
    if (price > 0n) {
      await this.balanceTransactionService.create({
        userId,
        type: 'reserved',
        amount: (-price).toString(),
        adRequestId: saved.id,
      });
    }
    return saved;
  }

  /** Requests I sent (as requester). */
  async getMySent(userId: string): Promise<AdRequest[]> {
    return this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.post', 'post')
      .leftJoinAndSelect('r.channel', 'channel')
      .where('post.userId = :userId', { userId })
      .orderBy('r.createdAt', 'DESC')
      .getMany();
  }

  /** Whether the channel has an ongoing ad request (selection, approved, or post_approved not yet paid). Blocks channel info update/refresh. */
  async hasOngoingAdRequest(channelId: string): Promise<boolean> {
    const count = await this.repo
      .createQueryBuilder('r')
      .where('r.channelId = :channelId', { channelId })
      .andWhere(
        "(r.status IN ('selection', 'approved') OR (r.status = 'post_approved' AND r.paidAt IS NULL))",
      )
      .getCount();
    return count > 0;
  }

  /** Incoming requests for channels I own (for channel owner home). */
  async getIncomingForMyChannels(userId: string): Promise<AdRequest[]> {
    return this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.post', 'post')
      .leftJoinAndSelect('r.channel', 'channel')
      .where('channel.userId = :userId', { userId })
      .orderBy('r.createdAt', 'DESC')
      .getMany();
  }

  /** Release reserved amount (refund). Used on disapprove, cancel, or post failure. */
  private async releaseReservedForRequest(request: AdRequest): Promise<void> {
    const price = parsePostPriceToSmallestUnit(request.channel?.postPrice ?? null);
    if (price === 0n) return;
    const requesterId = request.post?.userId;
    if (!requesterId) return;
    const user = await this.userService.findOne(requesterId);
    if (!user) return;
    const current = BigInt(user.totalReserved ?? '0');
    const newReserved = current > price ? current - price : 0n;
    await this.userService.update(requesterId, { totalReserved: newReserved.toString() });
    await this.balanceTransactionService.create({
      userId: requesterId,
      type: 'reserved_refund',
      amount: price.toString(),
      adRequestId: request.id,
    });
  }

  /** When ad is posted: release reserved and add to requester totalSpentOnAds; add to channel owner totalAddsPayment. */
  private async settleAdPayment(requesterId: string, price: bigint): Promise<void> {
    if (price === 0n) return;
    const user = await this.userService.findOne(requesterId);
    if (!user) return;
    const reserved = BigInt(user.totalReserved ?? '0');
    const spentOnAds = BigInt(user.totalSpentOnAds ?? '0');
    const newReserved = reserved > price ? reserved - price : 0n;
    const newSpentOnAds = spentOnAds + price;
    await this.userService.update(requesterId, {
      totalReserved: newReserved.toString(),
      totalSpentOnAds: newSpentOnAds.toString(),
    });
  }

  /** Add post price to channel owner's totalAddsPayment (called when ad is successfully posted). */
  private async creditChannelOwnerForAd(request: AdRequest, price: bigint): Promise<void> {
    if (price === 0n) return;
    const channelOwnerId = request.channel?.userId;
    if (!channelOwnerId) return;
    const channelOwner = await this.userService.findOne(channelOwnerId);
    if (!channelOwner) return;
    const ownerAdds = BigInt(channelOwner.totalAddsPayment ?? '0');
    const newOwnerAdds = ownerAdds + price;
    await this.userService.update(channelOwnerId, { totalAddsPayment: newOwnerAdds.toString() });
  }

  private async notifyPostOwner(request: AdRequest, message: string): Promise<void> {
    const userId = request.post?.userId;
    if (!userId) return;
    const user = await this.userService.findOne(userId);
    if (!user?.telegramId) return;
    await this.telegbot.notifyUser(user.telegramId, message);
  }

  private async notifyChannelOwner(request: AdRequest, message: string): Promise<void> {
    const userId = request.channel?.userId;
    if (!userId) return;
    const user = await this.userService.findOne(userId);
    if (!user?.telegramId) return;
    await this.telegbot.notifyUser(user.telegramId, message);
  }

  /**
   * Approve (channel owner). Keeps requester's totalReserved unchanged until the ad is posted,
   * cancelled, or disapproved. Do NOT call releaseReservedForRequest here.
   */
  async approve(requestId: string, userId: string): Promise<AdRequest> {
    const request = await this.repo.findOne({
      where: { id: requestId },
      relations: ['channel', 'post'],
    });
    if (!request) throw new NotFoundException('Request not found.');
    if (request.channel.userId !== userId) {
      throw new NotFoundException('Not your channel.');
    }
    if (request.status !== 'selection') {
      throw new BadRequestException('Request already processed.');
    }
    // Only update status; do not touch requester's totalReserved (stays reserved until post/cancel/disapprove).
    await this.repo.update(requestId, { status: 'approved' as AdRequestStatus });
    const channelName = request.channel.channelName || request.channel.channelUsername || 'channel';
    const scheduledAt = request.post?.scheduledPublishAt
      ? new Date(request.post.scheduledPublishAt).toLocaleString()
      : 'soon';
    await this.notifyPostOwner(
      request,
      `Your ad was approved by channel ${channelName}. It will be posted at ${scheduledAt}.`,
    );
    return this.repo.findOne({ where: { id: requestId }, relations: ['post', 'channel'] }) as Promise<AdRequest>;
  }

  /** Disapprove (channel owner). Releases requester's reserved amount. */
  async disapprove(requestId: string, userId: string): Promise<AdRequest> {
    const request = await this.repo.findOne({
      where: { id: requestId },
      relations: ['channel', 'post'],
    });
    if (!request) throw new NotFoundException('Request not found.');
    if (request.channel.userId !== userId) {
      throw new NotFoundException('Not your channel.');
    }
    if (request.status !== 'selection') {
      throw new BadRequestException('Request already processed.');
    }
    await this.releaseReservedForRequest(request);
    await this.repo.update(requestId, { status: 'approve_failed' as AdRequestStatus });
    const channelName = request.channel.channelName || request.channel.channelUsername || 'channel';
    await this.notifyPostOwner(request, `Your ad was rejected by channel ${channelName}.`);
    return this.repo.findOne({ where: { id: requestId }, relations: ['post', 'channel'] }) as Promise<AdRequest>;
  }

  /** Cancel approved ad (channel owner). Releases reserved and notifies post owner. */
  async cancelAdRequest(requestId: string, userId: string): Promise<AdRequest> {
    const request = await this.repo.findOne({
      where: { id: requestId },
      relations: ['channel', 'post'],
    });
    if (!request) throw new NotFoundException('Request not found.');
    if (request.channel.userId !== userId) {
      throw new NotFoundException('Not your channel.');
    }
    if (request.status !== 'approved') {
      throw new BadRequestException('Only approved ads can be cancelled.');
    }
    await this.releaseReservedForRequest(request);
    await this.repo.update(requestId, { status: 'approve_failed' as AdRequestStatus });
    const channelName = request.channel.channelName || request.channel.channelUsername || 'channel';
    await this.notifyPostOwner(request, `Your ad was cancelled by channel ${channelName}.`);
    return this.repo.findOne({ where: { id: requestId }, relations: ['post', 'channel'] }) as Promise<AdRequest>;
  }

  /** Delete request (requester only; only selection). Refunds totalReserved by channel postPrice. */
  async deleteRequest(requestId: string, userId: string): Promise<void> {
    const request = await this.repo.findOne({
      where: { id: requestId },
      relations: ['post', 'channel'],
    });
    if (!request) throw new NotFoundException('Request not found.');
    if (request.post.userId !== userId) {
      throw new NotFoundException('Not your request.');
    }
    if (request.status !== 'selection') {
      throw new BadRequestException('Cannot delete a processed request.');
    }

    const price = parsePostPriceToSmallestUnit(request.channel?.postPrice ?? null);
    if (price > 0n) {
      const user = await this.userService.findOne(userId);
      if (user) {
        const current = BigInt(user.totalReserved ?? '0');
        const newReserved = current > price ? current - price : 0n;
        await this.userService.update(userId, { totalReserved: newReserved.toString() });
      }
    }

    await this.repo.remove(request);
  }

  /** Runs every minute: post approved ads whose scheduledPublishAt has passed. Once time has passed, we settle (no refund) even if posting fails. */
  @Cron('* * * * *')
  async processDueApprovedAds(): Promise<void> {
    const now = new Date();
    const requests = await this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.post', 'post')
      .leftJoinAndSelect('r.channel', 'channel')
      .where('r.status = :status', { status: 'approved' })
      .andWhere('post.scheduledPublishAt IS NOT NULL')
      .andWhere('post.scheduledPublishAt <= :now', { now })
      .getMany();

    if (requests.length > 0) {
      this.logger.log(`[processDueApprovedAds] now=${now.toISOString()} found ${requests.length} due request(s)`);
    }

    for (const request of requests) {
      const channel = request.channel;
      const post = request.post;
      if (!channel || !post?.content) {
        this.logger.warn(`[processDueApprovedAds] request ${request.id} skipped: missing channel or post.content`);
        continue;
      }

      const price = parsePostPriceToSmallestUnit(channel.postPrice ?? null);
      const channelLabel = channel.channelName || channel.channelUsername || 'channel';
      const content = buildPostContent(post.content as Record<string, unknown>);

      this.logger.log(
        `[processDueApprovedAds] request ${request.id} channel=${channel.channelUsername} postId=${post.id} ` +
          `hasText=${!!content.text} hasPhoto=${!!content.photo} textLen=${(content.text ?? '').length}`,
      );

      if (!content.text && !content.photo) {
        this.logger.warn(`[processDueApprovedAds] request ${request.id} post_failed: no text or photo in content`);
        await this.releaseReservedForRequest(request);
        await this.repo.update(request.id, { status: 'post_failed' as AdRequestStatus });
        await this.notifyPostOwner(request, `Ad failed: post has no text or photo. Channel: ${channelLabel}. Your reserved amount was refunded.`);
        await this.notifyChannelOwner(request, `An ad failed to post to your channel (no content).`);
        continue;
      }

      const messagePayload = buildMessagePayload(post.content as Record<string, unknown>);
      this.logger.log(`[processDueApprovedAds] request ${request.id} calling telegbot.sendMessageToChannel(${channel.channelUsername}, ...)`);
      const result = await this.telegbot.sendMessageToChannel(channel.channelUsername, messagePayload);
      this.logger.log(
        `[processDueApprovedAds] request ${request.id} telegbot result: ok=${result.ok}${result.ok ? ` messageId=${result.messageId}` : ` error=${result.error}`}`,
      );

      if (result.ok) {
        const postedAt = new Date();
        const telegramMessageId = result.messageId ?? null;
        const postedContentSnapshot = {
          text: content.text ?? undefined,
          caption: content.caption ?? undefined,
          photoFileId: content.photo ?? undefined,
        };
        await this.settleAdPayment(post.userId, price);
        await this.creditChannelOwnerForAd(request, price);
        await this.repo.update(request.id, {
          status: 'post_approved' as AdRequestStatus,
          postedAt,
          telegramMessageId,
          postedContentSnapshot,
        });
        this.logger.log(`[processDueApprovedAds] request ${request.id} -> post_approved messageId=${telegramMessageId}`);
        await this.notifyPostOwner(request, `Your ad was posted to ${channelLabel}.`);
        await this.notifyChannelOwner(request, `An ad was posted to your channel ${channelLabel}.`);
      } else {
        this.logger.warn(`[processDueApprovedAds] request ${request.id} -> post_failed: ${result.error ?? 'Unknown'}`);
        await this.releaseReservedForRequest(request);
        await this.repo.update(request.id, { status: 'post_failed' as AdRequestStatus });
        await this.notifyPostOwner(request, `Your ad failed to post to ${channelLabel}. Reason: ${result.error ?? 'Unknown'}. Your reserved amount was refunded.`);
        await this.notifyChannelOwner(request, `An ad failed to post to your channel ${channelLabel}.`);
      }
    }
  }

  /** Runs every minute: for post_approved ads past channel adTimeHours, verify post still in channel and set paidAt (channel owner was already credited at post time). */
  @Cron('* * * * *')
  async processAdPaymentsToChannelOwners(): Promise<void> {
    const now = new Date();
    const requests = await this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.channel', 'channel')
      .leftJoinAndSelect('r.post', 'post')
      .where('r.status = :status', { status: 'post_approved' })
      .andWhere('r.paidAt IS NULL')
      .andWhere('r.postedAt IS NOT NULL')
      .andWhere('r.telegramMessageId IS NOT NULL')
      .getMany();

    for (const request of requests) {
      const channel = request.channel;
      if (!channel) continue;
      const postedAt = request.postedAt!;
      const adTimeHours = channel.adTimeHours ?? 24;
      const dueAt = new Date(postedAt.getTime() + adTimeHours * 60 * 60 * 1000);
      if (now < dueAt) continue;

      const check = await this.telegbot.getChannelMessage(channel.channelUsername, request.telegramMessageId!);
      if (!check.ok) {
        this.logger.warn(
          `[processAdPaymentsToChannelOwners] request ${request.id} post no longer in channel (${check.error}), skipping pay`,
        );
        continue;
      }

      const snapshot = request.postedContentSnapshot;
      const expectedText = (snapshot?.text ?? snapshot?.caption ?? '').trim();
      const actualText = (check.text ?? '').trim();
      if (expectedText !== actualText) {
        this.logger.warn(
          `[processAdPaymentsToChannelOwners] request ${request.id} post content mismatch (expected length ${expectedText.length}, actual ${actualText.length}), skipping pay`,
        );
        continue;
      }
      if (snapshot?.photoFileId && !check.hasPhoto) {
        this.logger.warn(
          `[processAdPaymentsToChannelOwners] request ${request.id} post missing photo (snapshot had photo), skipping pay`,
        );
        continue;
      }

      await this.repo.update(request.id, { paidAt: now });
      this.logger.log(`[processAdPaymentsToChannelOwners] request ${request.id} verified and marked paid`);
    }
  }
}
