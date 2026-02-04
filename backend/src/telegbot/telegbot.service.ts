import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface GetChatMemberResult {
  ok: boolean;
  status?: string;
  error?: string;
}

export interface GetChannelInfoResult {
  ok: boolean;
  channelName?: string;
  membersCount?: number;
  description?: string;
  /** Telegram file_id for channel photo (from telegbot). */
  photoFileId?: string;
  error?: string;
}

export interface PostContentResult {
  ok: boolean;
  messageId?: number;
  error?: string;
}

export interface NotifyUserResult {
  ok: boolean;
  error?: string;
}

export interface GetChannelMessageResult {
  ok: boolean;
  error?: string;
  /** Message text or caption (for ad verification). */
  text?: string;
  /** True if message has photo media (for ad verification). */
  hasPhoto?: boolean;
}

@Injectable()
export class TelegbotService {
  constructor(private readonly config: ConfigService) {}

  private get baseUrl(): string {
    const url = this.config.get<string>('TELEGBOT_API_URL');
    if (!url) throw new Error('TELEGBOT_API_URL must be set');
    return url.replace(/\/$/, '');
  }

  /** Call telegbot GET /channel/:username/member/:userId. Returns status (creator | administrator | member | ...) or error. */
  async getChatMember(channelUsername: string, telegramUserId: string): Promise<GetChatMemberResult> {
    const username = encodeURIComponent(channelUsername.replace(/^@/, '').trim());
    const userId = encodeURIComponent(telegramUserId);
    const url = `${this.baseUrl}/channel/${username}/member/${userId}`;
    try {
      const res = await fetch(url);
      const data = (await res.json()) as { ok?: boolean; status?: string; error?: string };
      if (!res.ok) {
        return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
      }
      if (!data.ok || !data.status) {
        return { ok: false, error: data?.error ?? 'Invalid response' };
      }
      return { ok: true, status: data.status };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }

  isAdminOrOwner(status: string): boolean {
    return status === 'creator' || status === 'administrator';
  }

  /** Call telegbot GET /channel/:username. Returns channel info including membersCount (subscribers). */
  async getChannelInfo(channelUsername: string): Promise<GetChannelInfoResult> {
    const username = encodeURIComponent(channelUsername.replace(/^@/, '').trim());
    const url = `${this.baseUrl}/channel/${username}`;
    try {
      const res = await fetch(url);
      const data = (await res.json()) as { ok?: boolean; channelName?: string; membersCount?: number; description?: string; photoFileId?: string; error?: string };
      if (!res.ok) {
        return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
      }
      if (!data.ok) {
        return { ok: false, error: data?.error ?? 'Invalid response' };
      }
      return {
        ok: true,
        channelName: data.channelName,
        membersCount: data.membersCount,
        description: data.description,
        photoFileId: data.photoFileId,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }

  /** Post rich content (text/photo/caption) to channel. Used for scheduled ads. */
  async postContentToChannel(
    channelUsername: string,
    content: { text?: string; caption?: string; photo?: string },
  ): Promise<PostContentResult> {
    const username = encodeURIComponent(channelUsername.replace(/^@/, '').trim());
    const url = `${this.baseUrl}/channel/${username}/post-content`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json()) as { ok?: boolean; messageId?: number; error?: string };
      if (!res.ok) {
        return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
      }
      if (!data.ok) {
        return { ok: false, error: data?.error ?? 'Invalid response' };
      }
      return { ok: true, messageId: data.messageId };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }

  /**
   * Call telegbot POST /channel/send-message/:username with a Telegram message payload.
   * Body shape: { chat?, from?, photo?: [{ file_id }], caption?, text?, message_id? }.
   * Used for scheduled ads so posting uses the same endpoint that works in curl.
   */
  async sendMessageToChannel(
    channelUsername: string,
    messagePayload: Record<string, unknown>,
  ): Promise<PostContentResult> {
    const username = encodeURIComponent(channelUsername.replace(/^@/, '').trim());
    const url = `${this.baseUrl}/channel/send-message/${username}`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(messagePayload),
      });
      const data = (await res.json()) as { ok?: boolean; messageId?: number; error?: string };
      if (!res.ok) {
        return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
      }
      if (!data.ok) {
        return { ok: false, error: data?.error ?? 'Invalid response' };
      }
      return { ok: true, messageId: data.messageId };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }

  /** GET /channel/:username/message/:messageId - check if message still exists and return content (for ad payment verification). */
  async getChannelMessage(channelUsername: string, messageId: number): Promise<GetChannelMessageResult> {
    const username = encodeURIComponent(channelUsername.replace(/^@/, '').trim());
    const url = `${this.baseUrl}/channel/${username}/message/${messageId}`;
    try {
      const res = await fetch(url);
      const data = (await res.json()) as { ok?: boolean; error?: string; text?: string; hasPhoto?: boolean };
      if (!res.ok) {
        return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
      }
      if (!data.ok) {
        return { ok: false, error: data?.error };
      }
      return {
        ok: true,
        text: data.text,
        hasPhoto: data.hasPhoto,
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }

  /** Send a private message to a user (for ad notifications). */
  async notifyUser(telegramId: string, message: string): Promise<NotifyUserResult> {
    const url = `${this.baseUrl}/notify`;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ telegramId, message }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        return { ok: false, error: data?.error ?? `HTTP ${res.status}` };
      }
      if (!data.ok) {
        return { ok: false, error: data?.error ?? 'Invalid response' };
      }
      return { ok: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }
}
