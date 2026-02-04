import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { TelegramAuthGuard } from '../auth/guards/telegram-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserService } from './user.service';
import { User } from './entities/user.entity';
import { WithdrawService } from '../withdraw/withdraw.service';
import { CreateWithdrawDto } from '../withdraw/dto/create-withdraw.dto';
import { UserChannelService } from '../user-channel/user-channel.service';
import { AddChannelDto, UpdateChannelDto } from '../user-channel/dto/add-channel.dto';
import { PostService } from '../post/post.service';
import { UpdatePostDto } from '../post/dto/update-post.dto';
import { AdRequestService } from '../ad-request/ad-request.service';
import { DepositService } from '../deposit/deposit.service';
import { BalanceTransactionService } from '../balance-transaction/balance-transaction.service';

function toMeResponse(user: User) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.telegramUsername || user.telegramId;
  return {
    ...user,
    name,
    evmAddress: user.evmAddress ?? null,
    depositWalletId: user.depositWalletId ?? null,
    totalDeposited: user.totalDeposited ?? '0',
    totalWithdrawn: user.totalWithdrawn ?? '0',
    totalReserved: user.totalReserved ?? '0',
    totalSpentOnAds: user.totalSpentOnAds ?? '0',
    totalAddsPayment: user.totalAddsPayment ?? '0',
  };
}

@Controller('users')
@UseGuards(TelegramAuthGuard)
export class UserController {
  constructor(
    private readonly userService: UserService,
    private readonly withdrawService: WithdrawService,
    private readonly userChannelService: UserChannelService,
    private readonly postService: PostService,
    private readonly adRequestService: AdRequestService,
    private readonly depositService: DepositService,
    private readonly balanceTransactionService: BalanceTransactionService,
  ) {}

  @Get('me')
  async getMe(@CurrentUser() user: User) {
    return toMeResponse(user);
  }

  /** Balance = totalDeposited + totalAddsPayment - totalReserved - totalSpentOnAds - totalWithdrawn. */
  @Get('me/balance')
  async getBalance(@CurrentUser() user: User) {
    const deposited = BigInt(user.totalDeposited ?? '0');
    const addsPayment = BigInt(user.totalAddsPayment ?? '0');
    const reserved = BigInt(user.totalReserved ?? '0');
    const spentOnAds = BigInt(user.totalSpentOnAds ?? '0');
    const withdrawn = BigInt(user.totalWithdrawn ?? '0');
    const balance = deposited + addsPayment - reserved - spentOnAds - withdrawn;
    return { balance: (balance < 0n ? 0n : balance).toString() };
  }

  /** Merged balance transactions (reserved, reserved_refund, adds_payment, spent_on_ad, withdraw). */
  @Get('me/transactions')
  async getTransactions(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = limit != null ? Math.min(100, Math.max(1, parseInt(limit, 10) || 20)) : 50;
    const skip = offset != null ? Math.max(0, parseInt(offset, 10) || 0) : 0;
    return this.balanceTransactionService.getByUserId(user.id, take, skip);
  }

  /** Stored deposits; optional ?refresh=true to fetch from Depositron. Only fetches if last update was more than 10 minutes ago. */
  @Get('me/deposits')
  async getDeposits(
    @CurrentUser() user: User,
    @Query('refresh') refresh?: string,
  ) {
    const deposits = await this.depositService.getByUserId(user.id);
    const u = await this.userService.findOne(user.id);
    const lastUpdated = u?.depositsLastFetchedAt ?? null;

    const doRefresh = refresh === 'true' || refresh === '1';
    if (doRefresh && lastUpdated) {
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
      if (lastUpdated > tenMinutesAgo) {
        return { deposits, lastUpdated: lastUpdated.toISOString() };
      }
    }
    if (doRefresh) {
      const result = await this.depositService.fetchAndSaveDeposits(user.id);
      return {
        deposits: result.deposits,
        lastUpdated: result.lastUpdated?.toISOString() ?? null,
      };
    }
    return {
      deposits,
      lastUpdated: lastUpdated?.toISOString() ?? null,
    };
  }

  @Post('me/deposit-address')
  async ensureDepositAddress(@CurrentUser() user: User) {
    return this.userService.ensureDepositAddress(user);
  }

  @Post('me/refresh-balance')
  async refreshBalance(@CurrentUser() user: User) {
    const updated = await this.userService.refreshBalanceFromDepositron(user);
    return toMeResponse(updated);
  }

  @Get('me/withdraws')
  async getWithdraws(@CurrentUser() user: User) {
    return this.withdrawService.getWithdrawsByUserId(user.id);
  }

  @Post('me/withdraw')
  async createWithdraw(@CurrentUser() user: User, @Body() dto: CreateWithdrawDto) {
    return this.withdrawService.createWithdraw(user, dto);
  }

  @Get('me/channels')
  async getMyChannels(@CurrentUser() user: User) {
    return this.userChannelService.getChannelsByUserId(user.id);
  }

  /** Channels from other users (for ad requests). Must be before me/channels/:id so "available" is not matched as id. */
  @Get('me/channels/available')
  async getAvailableChannels(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = limit != null ? Math.min(50, Math.max(1, parseInt(limit, 10) || 20)) : 20;
    const skip = offset != null ? Math.max(0, parseInt(offset, 10) || 0) : 0;
    return this.userChannelService.getAvailableChannelsForUser(user.id, take, skip);
  }

  /** Single available channel detail (picture, subs). Refreshes stats from Telegram if last fetch > 10 mins. */
  @Get('me/channels/available/:channelId')
  async getAvailableChannelDetail(
    @CurrentUser() user: User,
    @Param('channelId') channelId: string,
  ) {
    return this.userChannelService.getAvailableChannelDetail(channelId, user.id);
  }

  /** Incoming ad requests for channels I own (for home). Must be before me/channels/:id. */
  @Get('me/channels/requests')
  async getIncomingAdRequests(@CurrentUser() user: User) {
    return this.adRequestService.getIncomingForMyChannels(user.id);
  }

  @Post('me/channels')
  async addChannel(@CurrentUser() user: User, @Body() dto: AddChannelDto) {
    return this.userChannelService.addChannel(user, dto.channelUsername, dto.postPrice);
  }

  @Delete('me/channels/:id')
  async deleteChannel(@CurrentUser() user: User, @Param('id') id: string) {
    await this.userChannelService.deleteChannel(user.id, id);
    return { ok: true };
  }

  @Patch('me/channels/:id')
  async updateChannel(@CurrentUser() user: User, @Param('id') id: string, @Body() dto: UpdateChannelDto) {
    return this.userChannelService.updateChannel(user.id, id, {
      postPrice: dto.postPrice,
      adTimeHours: dto.adTimeHours,
    });
  }

  @Post('me/channels/:id/refresh-stats')
  async refreshChannelStats(@CurrentUser() user: User, @Param('id') id: string) {
    return this.userChannelService.refreshChannelStats(user.id, id);
  }

  @Get('me/ad-requests')
  async getMyAdRequests(@CurrentUser() user: User) {
    return this.adRequestService.getMySent(user.id);
  }

  @Post('me/ad-requests')
  async createAdRequest(
    @CurrentUser() user: User,
    @Body() body: { channelId: string; postId: string },
  ) {
    return this.adRequestService.create(body.channelId, body.postId, user.id);
  }

  @Patch('me/ad-requests/:id/approve')
  async approveAdRequest(@CurrentUser() user: User, @Param('id') id: string) {
    return this.adRequestService.approve(id, user.id);
  }

  @Patch('me/ad-requests/:id/disapprove')
  async disapproveAdRequest(@CurrentUser() user: User, @Param('id') id: string) {
    return this.adRequestService.disapprove(id, user.id);
  }

  @Patch('me/ad-requests/:id/cancel')
  async cancelAdRequest(@CurrentUser() user: User, @Param('id') id: string) {
    return this.adRequestService.cancelAdRequest(id, user.id);
  }

  @Delete('me/ad-requests/:id')
  async deleteAdRequest(@CurrentUser() user: User, @Param('id') id: string) {
    await this.adRequestService.deleteRequest(id, user.id);
    return { ok: true };
  }

  @Get('me/posts')
  async getMyPosts(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const take = limit != null ? Math.min(100, Math.max(1, parseInt(limit, 10) || 20)) : 20;
    const skip = offset != null ? Math.max(0, parseInt(offset, 10) || 0) : 0;
    return this.postService.getByUserIdWithTotal(user.id, take, skip);
  }

  @Get('me/posts/:id')
  async getMyPost(@CurrentUser() user: User, @Param('id') id: string) {
    const post = await this.postService.findOneByUser(id, user.id);
    if (!post) throw new NotFoundException('Post not found.');
    return post;
  }

  @Patch('me/posts/:id')
  async updateMyPost(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
  ) {
    if (dto.scheduledPublishAt === undefined) {
      const post = await this.postService.findOneByUser(id, user.id);
      if (!post) throw new NotFoundException('Post not found.');
      return post;
    }
    const scheduledPublishAt = dto.scheduledPublishAt == null ? null : new Date(dto.scheduledPublishAt);
    return this.postService.updateScheduledPublishAt(id, user.id, scheduledPublishAt);
  }

  @Delete('me/posts/:id')
  async deleteMyPost(@CurrentUser() user: User, @Param('id') id: string) {
    await this.postService.deleteByUser(id, user.id);
    return { ok: true };
  }
}
