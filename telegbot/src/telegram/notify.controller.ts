import { Body, Controller, Post, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBody, ApiResponse } from '@nestjs/swagger';
import { TelegramService } from './telegram.service';

@ApiTags('notify')
@Controller('notify')
export class NotifyController {
  constructor(private readonly telegram: TelegramService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send private message to user',
    description: 'Sends a text message to the user in a private chat. Used by telegad-back for ad notifications (approved, disapproved, posted, etc.). User must have started the bot.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['telegramId', 'message'],
      properties: {
        telegramId: { type: 'string', description: 'Telegram user ID' },
        message: { type: 'string', description: 'Message text (max 4096)' },
      },
    },
  })
  @ApiResponse({ status: 200, description: 'Message sent or error' })
  async notify(
    @Body() body: { telegramId?: string; message?: string },
  ) {
    const telegramId = body?.telegramId;
    const message = body?.message;
    if (telegramId == null || typeof telegramId !== 'string' || !telegramId.trim()) {
      return { ok: false, error: 'Body must include a non-empty "telegramId" string.' };
    }
    if (message == null || typeof message !== 'string') {
      return { ok: false, error: 'Body must include "message" string.' };
    }
    return this.telegram.sendMessageToUser(telegramId.trim(), message);
  }
}
