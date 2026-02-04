import { Injectable, OnModuleInit } from '@nestjs/common';
import { Telegraf } from 'telegraf';
import type { Telegram } from 'telegraf';
import type {
  ChannelInfoResponse,
  ChannelErrorResponse,
  ChannelPost,
  GetChannelMessageResponse,
  GetChatMemberResult,
  ChatMemberStatus,
} from './telegram.types';

type GramJSClient = import('telegram').TelegramClient;

/** Telegram Bot API message payload (e.g. from webhook). Used by POST /channel/:username/forward-message. */
export interface TelegramMessagePayload {
  chat?: { id: number; type?: string; username?: string; first_name?: string };
  from?: { id: number; is_bot?: boolean; username?: string; first_name?: string; language_code?: string };
  date?: number;
  message_id?: number;
  text?: string;
  caption?: string;
  photo?: Array<{ width?: number; height?: number; file_id: string; file_size?: number; file_unique_id?: string }>;
  document?: { file_id: string; [k: string]: unknown };
  video?: { file_id: string; [k: string]: unknown };
  [key: string]: unknown;
}

function contentFromMessagePayload(msg: TelegramMessagePayload): { text?: string; caption?: string; photo?: string } {
  const text = typeof msg.text === 'string' ? msg.text : undefined;
  const caption = typeof msg.caption === 'string' ? msg.caption : undefined;
  const photoArr = msg.photo;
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

@Injectable()
export class TelegramService implements OnModuleInit {
  private bot: Telegraf | null = null;
  private telegram: Telegram | null = null;
  private botUserId: number | null = null;
  private gramjsClient: GramJSClient | null = null;

  async onModuleInit() {
    const token = process.env.BOT_TOKEN;
    if (!token) {
      console.warn('BOT_TOKEN not set - Telegram service will not connect');
      return;
    }
    this.bot = new Telegraf(token);
    this.telegram = this.bot.telegram;
    const me = await this.telegram.getMe();
    this.botUserId = me.id;

    const apiId = process.env.TELEGRAM_API_ID;
    const apiHash = process.env.TELEGRAM_API_HASH;
    const session = process.env.TELEGRAM_SESSION;
    if (apiId && apiHash && session) {
      try {
        const { TelegramClient } = await import('telegram');
        const sessions = require('telegram/sessions') as { StringSession: new (s: string) => InstanceType<typeof import('telegram/sessions').StringSession> };
        this.gramjsClient = new TelegramClient(
          new sessions.StringSession(session),
          parseInt(apiId, 10),
          apiHash,
          { connectionRetries: 3 },
        );
        await this.gramjsClient.connect();
    } catch (e) {
      console.warn('GramJS client failed to connect:', e);
      this.gramjsClient = null;
    }
    }
  }

  /** Register webhook with Telegram if WEBHOOK_BASE_URL is set (e.g. https://telegad-bot.paytopedia.top). */
  async setWebhookIfConfigured(): Promise<void> {
    const base = process.env.WEBHOOK_BASE_URL?.replace(/\/$/, '');
    if (!base || !this.telegram) return;
    try {
      await this.telegram.setWebhook(`${base}/webhook`, {
        allowed_updates: ['message', 'callback_query'],
      });
      console.log('Telegram webhook set to', `${base}/webhook`, '(message, callback_query)');
    } catch (e) {
      console.warn('Failed to set Telegram webhook:', e);
    }
  }

  private normalizeChannelUsername(username: string): string {
    const trimmed = username.trim();
    return trimmed.startsWith('@') ? trimmed : `@${trimmed}`;
  }

  async getChannelInfo(
    channelUsername: string,
  ): Promise<ChannelInfoResponse | ChannelErrorResponse> {
    const chatId = this.normalizeChannelUsername(channelUsername);

    if (this.telegram && this.botUserId != null) {
      try {
        const chat = await this.telegram.getChat(chatId);
        if (chat.type !== 'channel') {
          return {
            ok: false,
            error: 'Chat is not a channel. Only channels are supported.',
          };
        }

        let memberCount = 0;
        try {
          memberCount = await this.telegram.getChatMembersCount(chatId);
        } catch {
          memberCount = 0;
        }

        let description = '';
        try {
          if ('getChatFullInfo' in this.telegram && typeof this.telegram.getChatFullInfo === 'function') {
            const fullInfo = await (this.telegram as { getChatFullInfo: (id: string) => Promise<{ description?: string }> }).getChatFullInfo(chatId);
            if (fullInfo?.description) description = fullInfo.description;
          }
        } catch {
          description = '';
        }

        const posts = await this.getChannelPosts(chatId);
        const usedGramJS = !!this.gramjsClient;
        const chatPhoto = (chat as { photo?: { big_file_id?: string } })?.photo;
        const photoFileId = chatPhoto?.big_file_id;

        return {
          ok: true,
          channelName: chat.title ?? chat.username ?? chatId,
          description,
          membersCount: memberCount,
          ...(photoFileId ? { photoFileId } : {}),
          posts,
          ...(usedGramJS
            ? {}
            : {
                postsNote:
                  'Telegram Bot API does not support fetching channel message history. Set TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION for up to 1000 posts with views.',
              }),
        };
      } catch {
        if (!this.gramjsClient) {
          return {
            ok: false,
            error: 'Bot not connected or channel not found. Set BOT_TOKEN and add the bot to the channel, or set TELEGRAM_SESSION for user-based access.',
          };
        }
      }
    }

    if (this.gramjsClient) {
      return this.getChannelInfoViaGramJS(chatId);
    }

    return {
      ok: false,
      error: 'Bot not connected. Set BOT_TOKEN.',
    };
  }

  private async getChannelInfoViaGramJS(
    chatId: string,
  ): Promise<ChannelInfoResponse | ChannelErrorResponse> {
    if (!this.gramjsClient) {
      return { ok: false, error: 'GramJS client not configured.' };
    }
    try {
      const channelNorm = chatId.replace(/^@/, '').trim();
      const entity = await this.gramjsClient.getEntity(channelNorm) as { title?: string; username?: string; participantsCount?: number } | null;
      const channelName = entity?.title ?? entity?.username ? `@${entity.username}` : channelNorm;
      const participantsCount = entity?.participantsCount ?? 0;
      let description = '';
      try {
        const { Api } = await import('telegram');
        const full = await this.gramjsClient.invoke(
          new Api.channels.GetFullChannel({
            channel: await this.gramjsClient.getInputEntity(channelNorm),
          }),
        );
        const fc = (full as { fullChat?: { about?: string } })?.fullChat;
        if (fc?.about) description = fc.about;
      } catch {
        description = '';
      }
      const posts = await this.getChannelPostsGramJS(chatId);
      return {
        ok: true,
        channelName,
        description,
        membersCount: participantsCount,
        posts,
      };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  }

  /**
   * Fetches recent channel posts. Uses GramJS (up to 1000 with views) when
   * TELEGRAM_* env is set; otherwise Bot API getUpdates (limited).
   */
  private async getChannelPosts(chatId: string): Promise<ChannelPost[]> {
    if (this.gramjsClient) {
      const fromGram = await this.getChannelPostsGramJS(chatId);
      if (fromGram.length > 0 || fromGram.length === 0) return fromGram;
    }
    return this.getChannelPostsFromUpdates(chatId);
  }

  private async getChannelPostsGramJS(chatId: string): Promise<ChannelPost[]> {
    if (!this.gramjsClient) return [];
    const limit = 1000;
    try {
      const channelNorm = chatId.replace(/^@/, '').trim();
      const messages = await this.gramjsClient.getMessages(channelNorm, {
        limit,
      });
      const posts: ChannelPost[] = [];
      for (const msg of messages) {
        if (!msg || !msg.id) continue;
        const date = msg.date
          ? Math.floor(
              typeof msg.date === 'number'
                ? msg.date
                : (msg.date as Date).getTime() / 1000,
            )
          : 0;
        const text =
          typeof (msg as { message?: string }).message === 'string'
            ? (msg as { message?: string }).message
            : '';
        const views =
          typeof (msg as { views?: number }).views === 'number'
            ? (msg as { views?: number }).views
            : undefined;
        posts.push({
          messageId: msg.id,
          date,
          text: text || undefined,
          views,
        });
      }
      posts.sort((a, b) => b.messageId - a.messageId);
      return posts.slice(0, limit);
    } catch {
      return [];
    }
  }

  private async getChannelPostsFromUpdates(chatId: string): Promise<ChannelPost[]> {
    if (!this.telegram) return [];
    const posts: ChannelPost[] = [];
    const limit = 1000;
    try {
      const updates = await this.telegram.getUpdates(
        0,
        100,
        0,
        ['channel_post'],
      );
      const channelNorm = chatId.replace(/^@/, '').toLowerCase();
      for (const u of updates) {
        const msg = 'channel_post' in u ? u.channel_post : undefined;
        if (!msg) continue;
        const msgChannel =
          'username' in msg.chat && msg.chat.username
            ? msg.chat.username.toLowerCase()
            : String(msg.chat.id);
        if (msgChannel !== channelNorm) continue;
        posts.push({
          messageId: msg.message_id,
          date: msg.date,
          text: 'text' in msg ? msg.text : undefined,
          views: 'views' in msg ? Number((msg as { views?: number }).views) : undefined,
        });
      }
      posts.sort((a, b) => b.messageId - a.messageId);
      return posts.slice(0, limit);
    } catch {
      return [];
    }
  }

  async getChannelMessage(
    channelUsername: string,
    messageId: number,
  ): Promise<GetChannelMessageResponse> {
    if (!this.gramjsClient) {
      return {
        ok: false,
        error: 'Getting a message by ID requires TELEGRAM_SESSION (GramJS). Set TELEGRAM_API_ID, TELEGRAM_API_HASH, TELEGRAM_SESSION.',
      };
    }
    const chatId = this.normalizeChannelUsername(channelUsername);
    const channelNorm = chatId.replace(/^@/, '').trim();
    try {
      const messages = await this.gramjsClient.getMessages(channelNorm, {
        ids: [messageId],
      });
      // console.log(JSON.stringify(messages[0].fwdFrom)===JSON.stringify(messages[1].fwdFrom));
      const msg = Array.isArray(messages) ? messages[0] : messages?.[0];
      if (!msg || !msg.id) {
        return {
          ok: false,
          error: 'Message not found.',
        };
      }
      const date = msg.date
        ? Math.floor(
            typeof msg.date === 'number'
              ? msg.date
              : (msg.date as Date).getTime() / 1000,
          )
        : 0;
      const views =
        typeof (msg as { views?: number }).views === 'number'
          ? (msg as { views?: number }).views
          : undefined;
      const text =
        typeof (msg as { message?: string }).message === 'string'
          ? (msg as { message?: string }).message
          : undefined;
      const media = (msg as { media?: { className?: string } }).media;
      const hasPhoto =
        !!media && (media as { className?: string }).className === 'MessageMediaPhoto';
      return {
        ok: true,
        messageId: msg.id,
        date,
        text,
        hasPhoto,
        views,
        msg,
      };
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  }

  /**
   * Check if a user is channel owner or admin. Uses Bot API getChatMember.
   * Bot must be in the channel. Status: creator = owner, administrator = admin.
   */
  async getChatMember(
    channelUsername: string,
    userId: number,
  ): Promise<GetChatMemberResult> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected. Set BOT_TOKEN.' };
    }

    const chatId = this.normalizeChannelUsername(channelUsername);

    try {
      const member = await this.telegram.getChatMember(chatId, userId);
      const status = (member as { status?: string }).status as ChatMemberStatus | undefined;
      if (!status) {
        return { ok: false, error: 'Invalid getChatMember response.' };
      }
      const user = member.user as { id: number; username?: string; first_name?: string; last_name?: string };
      return {
        ok: true,
        status,
        user: {
          id: user.id,
          username: user.username,
          firstName: user.first_name,
          lastName: user.last_name,
        },
      };
    } catch (err: unknown) {
      const raw =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      const lower = raw.toLowerCase();
      // Bot not in channel / no access: show clear instruction for the user (do not match "user not found")
      if (
        lower.includes('chat not found') ||
        lower.includes('chat_not_found') ||
        lower.includes('have no rights') ||
        lower.includes('bot was kicked') ||
        lower.includes('kicked from the channel')
      ) {
        return {
          ok: false,
          error:
            'The bot is not in this channel. Add the bot to the channel as an administrator first, then try again.',
        };
      }
      return { ok: false, error: raw };
    }
  }

  async postToChannel(
    channelUsername: string,
    message: string,
  ): Promise<{ ok: true; messageId: number } | { ok: false; error: string }> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected. Set BOT_TOKEN.' };
    }

    const chatId = this.normalizeChannelUsername(channelUsername);

    try {
      const sent = await this.telegram.sendMessage(chatId, message);
      return { ok: true, messageId: sent.message_id };
    } catch (err: unknown) {
      const message =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      return { ok: false, error: message };
    }
  }

  /**
   * Post rich content (text, photo, caption) to channel. Used by telegad-back for scheduled ads.
   * content: { text?, caption?, photo? } - photo is Telegram file_id (largest size from message.photo).
   */
  async postContentToChannel(
    channelUsername: string,
    content: { text?: string; caption?: string; photo?: string },
  ): Promise<{ ok: true; messageId: number } | { ok: false; error: string }> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected. Set BOT_TOKEN.' };
    }

    const chatId = this.normalizeChannelUsername(channelUsername);
    const caption = (content.caption ?? content.text ?? '').trim().slice(0, 1024);
    const text = (content.text ?? content.caption ?? '').trim();

    try {
      if (content.photo && content.photo.trim()) {
        const sent = await this.telegram.sendPhoto(chatId, content.photo.trim(), {
          caption: caption || undefined,
        });
        return { ok: true, messageId: sent.message_id };
      }
      if (text) {
        const sent = await this.telegram.sendMessage(chatId, text);
        return { ok: true, messageId: sent.message_id };
      }
      return { ok: false, error: 'Content must include text or photo.' };
    } catch (err: unknown) {
      const raw =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      const msg =
        raw === 'Not Found' || raw.toLowerCase().includes('not found')
          ? `Channel ${chatId} not found. Ensure the channel exists, is public (or bot is in it), and the bot is added as administrator.`
          : raw;
      console.error('[postContentToChannel] Telegram error:', raw, 'chatId=', chatId);
      return { ok: false, error: msg };
    }
  }

  /**
   * Accept a Telegram Bot API message payload and post it to a channel (photo + caption or text).
   * POST /channel/:username/forward-message with body = { chat, from, photo?, caption?, text?, message_id, ... }.
   */
  async forwardMessageToChannel(
    channelUsername: string,
    message: TelegramMessagePayload,
  ): Promise<{ ok: true; messageId: number } | { ok: false; error: string }> {
    const content = contentFromMessagePayload(message);
    return this.postContentToChannel(channelUsername, content);
  }

  /** Send a private message to a user (for ad notifications). telegramId is the user's Telegram user id. */
  async sendMessageToUser(
    telegramId: string,
    message: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected. Set BOT_TOKEN.' };
    }
    const chatId = parseInt(telegramId, 10);
    if (!Number.isFinite(chatId)) {
      return { ok: false, error: 'Invalid telegramId.' };
    }
    try {
      await this.telegram.sendMessage(chatId, message.slice(0, 4096));
      return { ok: true };
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      return { ok: false, error: msg };
    }
  }

  /** Send a message with inline keyboard (e.g. Yes/No). chatId can be number or string. */
  async sendMessageWithInlineKeyboard(
    chatId: number | string,
    text: string,
    inlineKeyboard: { text: string; callback_data: string }[][],
  ): Promise<{ ok: true; messageId: number } | { ok: false; error: string }> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected. Set BOT_TOKEN.' };
    }
    try {
      const sent = await this.telegram.sendMessage(chatId, text, {
        reply_markup: { inline_keyboard: inlineKeyboard },
      });
      return { ok: true, messageId: sent.message_id };
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      return { ok: false, error: msg };
    }
  }

  /** Answer a callback query (e.g. after user taps inline button). */
  async answerCallbackQuery(
    callbackQueryId: string,
    text?: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected.' };
    }
    try {
      await this.telegram.answerCbQuery(callbackQueryId, text);
      return { ok: true };
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      return { ok: false, error: msg };
    }
  }

  /** Edit message text (e.g. after user chose Yes/No). */
  async editMessageText(
    chatId: number | string,
    messageId: number,
    text: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    if (!this.telegram) {
      return { ok: false, error: 'Bot not connected.' };
    }
    try {
      await this.telegram.editMessageText(chatId, messageId, undefined, text);
      return { ok: true };
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'description' in err
          ? String((err as { description?: string }).description)
          : err instanceof Error
            ? err.message
            : 'Unknown error';
      return { ok: false, error: msg };
    }
  }

  /** Get Telegram file URL for streaming (server-side only – URL contains token). */
  async getFileLink(fileId: string): Promise<URL | null> {
    if (!this.telegram) return null;
    try {
      return await this.telegram.getFileLink(fileId);
    } catch {
      return null;
    }
  }
}
