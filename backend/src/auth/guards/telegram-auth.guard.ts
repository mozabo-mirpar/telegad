import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from '../auth.service';

@Injectable()
export class TelegramAuthGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const initData = this.extractInitData(request);

    if (!initData) {
      throw new UnauthorizedException('Missing Telegram authentication data');
    }

    const user = await this.authService.authenticateWithInitData(initData);
    request.user = user;

    return true;
  }

  private extractInitData(request: {
    headers?: Record<string, string | string[] | undefined>;
    body?: { telegramInitData?: string };
    query?: Record<string, string | undefined>;
  }): string | null {
    const headerValue =
      request.headers?.['x-telegram-init-data'] ??
      request.headers?.['x-telegram-webapp-init-data'];

    if (Array.isArray(headerValue)) {
      const first = headerValue[0];
      if (typeof first === 'string' && first.trim().length > 0) return first;
    } else if (typeof headerValue === 'string' && headerValue.trim().length > 0) {
      return headerValue;
    }

    const bodyValue = request.body?.telegramInitData;
    if (typeof bodyValue === 'string' && bodyValue.trim().length > 0) return bodyValue;

    const queryValue = request.query?.telegramInitData;
    if (typeof queryValue === 'string' && queryValue.trim().length > 0) return queryValue;

    return null;
  }
}
