import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class WebhookSecretGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ headers?: Record<string, string | string[] | undefined> }>();
    const secret = this.config.get<string>('TELEGAD_WEBHOOK_SECRET');
    if (!secret) {
      throw new UnauthorizedException('Webhook secret not configured');
    }
    const header = request.headers?.['x-webhook-secret'];
    const headerValue = Array.isArray(header) ? header[0] : header;
    if (headerValue !== secret) {
      throw new UnauthorizedException('Invalid webhook secret');
    }
    return true;
  }
}
