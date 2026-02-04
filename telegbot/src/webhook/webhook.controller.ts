import { Body, Controller, Get, Post } from '@nestjs/common';
import { WebhookService } from './webhook.service';

/** Minimal Telegram Update shape for incoming webhook. */
interface TelegramUpdate {
  update_id?: number;
  message?: {
    message_id: number;
    from?: { id: number; [k: string]: unknown };
    chat?: { id: number; [k: string]: unknown };
    date?: number;
    text?: string;
    [k: string]: unknown;
  };
  callback_query?: {
    id: string;
    from?: { id: number };
    message?: { message_id: number; chat?: { id: number } };
    data?: string;
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

@Controller()
export class WebhookController {
  constructor(private readonly webhookService: WebhookService) {}

  @Post('webhook')
  async handleWebhook(@Body() body: TelegramUpdate) {
    if (body.message?.from?.id != null && body.message?.chat?.id != null) {
      const chatId = body.message.chat.id;
      const userId = body.message.from.id;
      const messagePayload = body.message as unknown as Record<string, unknown>;
      await this.webhookService.askAddPost(chatId, userId, messagePayload);
    } else if (body.callback_query?.data != null && body.callback_query?.message != null) {
      const data = body.callback_query.data as string;
      const callbackQueryId = body.callback_query.id;
      const msg = body.callback_query.message;
      const chatId = msg.chat?.id;
      const messageId = msg.message_id;
      if (chatId != null && messageId != null) {
        if (data.startsWith('ay_')) {
          const id = data.slice(3);
          await this.webhookService.handleAddPostYes(id, callbackQueryId, chatId, messageId);
        } else if (data.startsWith('an_')) {
          const id = data.slice(3);
          await this.webhookService.handleAddPostNo(id, callbackQueryId, chatId, messageId);
        }
      }
    }
    return { ok: true };
  }
}
