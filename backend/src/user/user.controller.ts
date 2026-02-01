import { Controller, Get, Post, UseGuards } from '@nestjs/common';
import { TelegramAuthGuard } from '../auth/guards/telegram-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { UserService } from './user.service';
import { User } from './entities/user.entity';

function toMeResponse(user: User) {
  const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.telegramUsername || user.telegramId;
  return {
    ...user,
    name,
    evmAddress: user.evmAddress ?? null,
    depositWalletId: user.depositWalletId ?? null,
    totalDeposited: user.totalDeposited ?? '0',
  };
}

@Controller('users')
@UseGuards(TelegramAuthGuard)
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Get('me')
  async getMe(@CurrentUser() user: User) {
    return toMeResponse(user);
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
}
