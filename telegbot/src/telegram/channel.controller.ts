import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiParam,
  ApiBody,
  ApiResponse,
} from '@nestjs/swagger';
import { TelegramService, type TelegramMessagePayload } from './telegram.service';
import type { PostMessageDto } from './telegram.types';
import { PostMessageDtoClass, ForwardMessageDtoClass } from './telegram.types';

@ApiTags('channel')
@Controller('channel')
export class ChannelController {
  constructor(private readonly telegram: TelegramService) {}

  // Declare POST routes with path segments first so they are matched before :username
  @Post(':username/post')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Post message to channel',
    description: 'Sends a text message to the channel. Bot must be in the channel as admin.',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiBody({ type: PostMessageDtoClass })
  @ApiResponse({ status: 200, description: 'Message sent successfully' })
  @ApiResponse({ status: 200, description: 'Error (e.g. bot not admin, invalid channel)' })
  async postToChannel(
    @Param('username') username: string,
    @Body() body: PostMessageDto,
  ) {
    const message = body?.message;
    if (message == null || typeof message !== 'string' || message.trim() === '') {
      return {
        ok: false,
        error: 'Body must include a non-empty "message" string.',
      };
    }
    return this.telegram.postToChannel(username, message.trim());
  }

  @Post(':username/post-content')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Post rich content to channel',
    description: 'Sends photo (with optional caption) or text to the channel. Used by telegad-back for scheduled ads. Bot must be in the channel as admin.',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiResponse({ status: 200, description: 'Message sent successfully' })
  @ApiResponse({ status: 200, description: 'Error' })
  async postContentToChannel(
    @Param('username') username: string,
    @Body() body: { content?: { text?: string; caption?: string; photo?: string } },
  ) {
    const content = body?.content;
    if (!content || (typeof content !== 'object')) {
      return { ok: false, error: 'Body must include "content" with text and/or photo.' };
    }
    return this.telegram.postContentToChannel(username, content);
  }

  /** Path: POST /channel/forward-message/:username (static segment first so route is always registered) */
  @Post('forward-message/:username')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Forward message to channel',
    operationId: 'forwardMessageToChannel',
    description:
      'Accepts a Telegram Bot API message payload (chat, from, photo?, caption?, text?, message_id) and posts it to the channel. Uses largest photo file_id and caption/text. Bot must be in the channel as admin.',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiBody({
    type: ForwardMessageDtoClass,
    description: 'Telegram message object (e.g. from webhook). Must include text and/or photo.',
  })
  @ApiResponse({ status: 200, description: 'Message sent (ok: true, messageId) or error (ok: false, error)' })
  async forwardMessageToChannel(
    @Param('username') username: string,
    @Body() body: TelegramMessagePayload,
  ) {
    if (!body || typeof body !== 'object') {
      return { ok: false, error: 'Body must be a Telegram message object.' };
    }
    return this.telegram.forwardMessageToChannel(username, body);
  }

  /** Path: POST /channel/send-message/:username (static segment first so route is always registered) */
  @Post('send-message/:username')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Send message to channel (post as new message)',
    operationId: 'sendMessageToChannel',
    description:
      'Same as forward-message: accepts a Telegram Bot API message payload and sends its content (photo + caption or text) to the channel as a new message. Does not use Telegram forward (no "forwarded from" label).',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiBody({
    type: ForwardMessageDtoClass,
    description: 'Telegram message object (e.g. from webhook). Must include text and/or photo.',
  })
  @ApiResponse({ status: 200, description: 'Message sent (ok: true, messageId) or error (ok: false, error)' })
  async sendMessageToChannel(
    @Param('username') username: string,
    @Body() body: TelegramMessagePayload,
  ) {
    if (!body || typeof body !== 'object') {
      return { ok: false, error: 'Body must be a Telegram message object.' };
    }
    return this.telegram.forwardMessageToChannel(username, body);
  }

  @Get(':username/message/:messageId')
  @ApiOperation({
    summary: 'Get message by ID',
    description:
      'Returns a single message from the channel by its ID. Requires TELEGRAM_SESSION (GramJS).',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiParam({ name: 'messageId', example: '12345', description: 'Message ID in the channel' })
  @ApiResponse({ status: 200, description: 'Message content (id, channelUsername, date, text, views)' })
  @ApiResponse({ status: 200, description: 'Error (e.g. message not found, GramJS not configured)' })
  async getChannelMessage(
    @Param('username') username: string,
    @Param('messageId') messageId: string,
  ) {
    const id = parseInt(messageId, 10);
    if (Number.isNaN(id) || id < 1) {
      return { ok: false, error: 'Invalid message ID.' };
    }
    return this.telegram.getChannelMessage(username, id);
  }

  @Get(':username/member/:userId')
  @ApiOperation({
    summary: 'Get channel member status',
    description:
      'Returns whether a user is channel owner (creator), admin (administrator), or member. Bot must be in the channel. Use status: "creator" = owner, "administrator" = admin.',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiParam({ name: 'userId', example: '123456789', description: 'Telegram user ID' })
  @ApiResponse({ status: 200, description: 'Member status (creator | administrator | member | restricted | left | kicked)' })
  @ApiResponse({ status: 200, description: 'Error (e.g. bot not in channel, user not found)' })
  async getChannelMember(
    @Param('username') username: string,
    @Param('userId') userId: string,
  ) {
    const id = parseInt(userId, 10);
    if (Number.isNaN(id)) {
      return { ok: false, error: 'Invalid userId.' };
    }
    return this.telegram.getChatMember(username, id);
  }

  @Get(':username')
  @ApiOperation({
    summary: 'Get channel info',
    description:
      'Returns channel name, description, members count, and up to 1000 posts (with views). Bot does not need to be admin; with TELEGRAM_SESSION you can read public channels without the bot being in the channel.',
  })
  @ApiParam({ name: 'username', example: 'durov', description: 'Channel username (with or without @)' })
  @ApiResponse({ status: 200, description: 'Channel info' })
  @ApiResponse({ status: 200, description: 'Error when channel not found' })
  async getChannel(@Param('username') username: string) {
    return this.telegram.getChannelInfo(username);
  }
}
