import { Injectable, OnModuleInit } from '@nestjs/common';
import { TelegramService } from '../telegram/telegram.service';

interface PendingPost {
  userId: number;
  chatId: number;
  messagePayload: Record<string, unknown>;
}

@Injectable()
export class WebhookService implements OnModuleInit {
  /** Pending "add post?" decisions: key = uniqueId (in callback_data), value = message + user. */
  private readonly pending = new Map<string, PendingPost>();

  constructor(private readonly telegram: TelegramService) {}

  async onModuleInit() {
    await this.telegram.setWebhookIfConfigured();
  }

  /** Ask user whether to add this message as a post; store pending and send Yes/No keyboard. */
  async askAddPost(
    chatId: number,
    userId: number,
    messagePayload: Record<string, unknown>,
  ): Promise<void> {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    this.pending.set(id, { userId, chatId, messagePayload });
    const sent = await this.telegram.sendMessageWithInlineKeyboard(
      chatId,
      'Add this post to your posts?',
      [
        [
          { text: 'Yes', callback_data: `ay_${id}` },
          { text: 'No', callback_data: `an_${id}` },
        ],
      ],
    );
    if (!sent.ok) {
      this.pending.delete(id);
      console.warn('Failed to send add-post question:', sent.error);
    }
  }

  /** Handle Yes: add post via telegad-back, edit message, answer callback. */
  async handleAddPostYes(
    id: string,
    callbackQueryId: string,
    chatId: number,
    messageId: number,
  ): Promise<void> {
    const pending = this.pending.get(id);
    this.pending.delete(id);
    if (!pending) {
      await this.telegram.answerCallbackQuery(callbackQueryId, 'Expired. Send the message again.');
      return;
    }
    try {
      await this.forwardIncomingPost(pending.userId, pending.messagePayload);
      await this.telegram.editMessageText(chatId, messageId, 'Post added.');
      await this.telegram.answerCallbackQuery(callbackQueryId, 'Post added.');
    } catch (e) {
      console.error('Add post failed:', e);
      const msg = e instanceof Error ? e.message : 'Failed to add post';
      await this.telegram.editMessageText(chatId, messageId, msg);
      await this.telegram.answerCallbackQuery(callbackQueryId, msg);
    }
  }

  /** Handle No: edit message and answer callback. */
  async handleAddPostNo(
    id: string,
    callbackQueryId: string,
    chatId: number,
    messageId: number,
  ): Promise<void> {
    this.pending.delete(id);
    await this.telegram.editMessageText(chatId, messageId, 'Cancelled.');
    await this.telegram.answerCallbackQuery(callbackQueryId, 'Cancelled.');
  }

  async forwardIncomingPost(telegramUserId: number, content: Record<string, unknown>): Promise<void> {
    const baseUrl = process.env.TELEGAD_API_URL;
    const secret = process.env.TELEGAD_WEBHOOK_SECRET;
    if (!baseUrl || !secret) {
      console.warn('TELEGAD_API_URL or TELEGAD_WEBHOOK_SECRET not set – skipping forward');
      return;
    }
    const url = baseUrl.replace(/\/$/, '') + '/webhook/incoming-post';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Webhook-Secret': secret,
      },
      body: JSON.stringify({ telegramUserId, content }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error('Telegad incoming-post failed:', res.status, text);
      throw new Error(`Telegad returned ${res.status}: ${text}`);
    }
  }
}
