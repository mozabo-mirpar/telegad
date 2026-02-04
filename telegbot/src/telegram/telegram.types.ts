import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Api } from 'telegram/tl/api';

export interface ChannelInfoResponse {
  ok: true;
  channelName: string;
  description: string;
  membersCount: number;
  /** Telegram file_id for channel photo (big size). Use with /file/:fileId. */
  photoFileId?: string;
  posts: ChannelPost[];
  /** Note: Bot API cannot fetch channel message history; posts are only from recent updates when available. */
  postsNote?: string;
}

export interface ChannelPost {
  messageId: number;
  date: number;
  text?: string;
  views?: number;
}

export interface ChannelErrorResponse {
  ok: false;
  error: string;
}

export interface ChannelMessageResponse {
  ok: true;
  messageId: number;
  date: number;
  /** Message text or caption (for verification against posted ad snapshot). */
  text?: string;
  /** True if message has photo media (for verification). */
  hasPhoto?: boolean;
  views?: number;
  msg?: Api.Message;
}

export type GetChannelMessageResponse =
  | ChannelMessageResponse
  | ChannelErrorResponse;

export interface PostMessageDto {
  message: string;
}

export class PostMessageDtoClass {
  @ApiProperty({ example: 'Hello from the API', description: 'Text to post to the channel' })
  message: string;
}

export interface PostMessageResponse {
  ok: true;
  messageId: number;
}

export interface PostMessageErrorResponse {
  ok: false;
  error: string;
}

/** Bot API getChatMember status: creator = channel owner, administrator = admin. */
export type ChatMemberStatus =
  | 'creator'
  | 'administrator'
  | 'member'
  | 'restricted'
  | 'left'
  | 'kicked';

export interface GetChatMemberResponse {
  ok: true;
  status: ChatMemberStatus;
  user: { id: number; username?: string; firstName?: string; lastName?: string };
}

export type GetChatMemberResult = GetChatMemberResponse | ChannelErrorResponse;

/** Telegram Bot API message payload for POST /channel/:username/forward-message */
export class ForwardMessageDtoClass {
  @ApiPropertyOptional({ description: 'Chat object' })
  chat?: { id: number; type?: string; username?: string; first_name?: string };

  @ApiPropertyOptional({ description: 'Sender object' })
  from?: { id: number; is_bot?: boolean; username?: string; first_name?: string; language_code?: string };

  @ApiPropertyOptional({ description: 'Unix date' })
  date?: number;

  @ApiPropertyOptional({ description: 'Message ID' })
  message_id?: number;

  @ApiPropertyOptional({ description: 'Text (for text messages)' })
  text?: string;

  @ApiPropertyOptional({ description: 'Caption (for photo/document/etc.)' })
  caption?: string;

  @ApiPropertyOptional({
    description: 'Photo sizes (use largest = last element). Each has file_id.',
    isArray: true,
    example: [{ file_id: 'AgACAgQAAxkB...', width: 960, height: 1280 }],
  })
  photo?: Array<{ file_id: string; width?: number; height?: number }>;
}
