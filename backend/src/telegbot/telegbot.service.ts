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
  error?: string;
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
      const data = (await res.json()) as { ok?: boolean; channelName?: string; membersCount?: number; description?: string; error?: string };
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
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return { ok: false, error: message };
    }
  }
}
