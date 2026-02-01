import { Injectable, UnauthorizedException } from '@nestjs/common';
import { UserService } from '../user/user.service';
import { createHmac } from 'crypto';
import { ConfigService } from '@nestjs/config';
import { User } from '../user/entities/user.entity';

interface TelegramWebAppUser {
  id: number;
  username?: string;
  first_name?: string;
  last_name?: string;
  photo_url?: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly userService: UserService,
    private readonly configService: ConfigService,
  ) {}

  async authenticateWithInitData(initData: string): Promise<User> {
    const botToken = this.configService.get<string>('TELEGRAM_BOT_TOKEN');

    if (!botToken) {
      throw new UnauthorizedException('Bot token not configured');
    }

    const userData = this.verifyTelegramAuth(initData, botToken);
    if (!userData) {
      throw new UnauthorizedException('Invalid authentication data');
    }

    const telegramId = userData.id.toString();
    const updatePayload = {
      telegramUsername: userData.username ?? undefined,
      firstName: userData.first_name ?? undefined,
      lastName: userData.last_name ?? undefined,
      photoUrl: userData.photo_url ?? undefined,
    };

    let user = await this.userService.findByTelegramId(telegramId);
    if (!user) {
      try {
        user = await this.userService.create({
          telegramId,
          ...updatePayload,
        });
        try {
          await this.userService.ensureDepositAddress(user);
          user = (await this.userService.findByTelegramId(telegramId)) ?? user;
        } catch (depositErr) {
          console.warn('Could not create deposit address for new user:', depositErr);
        }
      } catch (err: unknown) {
        const code = (err as { code?: string; driverError?: { code?: string } })?.code
          ?? (err as { driverError?: { code?: string } })?.driverError?.code;
        if (code === '23505') {
          user = await this.userService.findByTelegramId(telegramId);
          if (user) {
            user = await this.userService.update(user.id, updatePayload);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }
    } else {
      user = await this.userService.update(user.id, updatePayload);
    }

    return user;
  }

  private verifyTelegramAuth(initData: string, botToken: string): TelegramWebAppUser | null {
    try {
      const params = new URLSearchParams(initData);
      const hash = params.get('hash');

      if (!hash) return null;

      params.delete('hash');

      const dataCheckString = Array.from(params.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => `${key}=${value}`)
        .join('\n');

      const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
      const expectedHash = createHmac('sha256', secretKey)
        .update(dataCheckString)
        .digest('hex');

      if (expectedHash !== hash) return null;

      const authDate = parseInt(params.get('auth_date') || '0', 10);
      if (Math.abs(Date.now() / 1000 - authDate) > 86400) return null;

      const userParam = params.get('user');
      if (!userParam) return null;

      const parsed = JSON.parse(userParam) as unknown;
      if (typeof parsed !== 'object' || parsed === null || !('id' in parsed)) return null;
      return parsed as TelegramWebAppUser;
    } catch {
      return null;
    }
  }
}
