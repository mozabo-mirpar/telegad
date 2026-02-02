import { IsNumber, IsObject, IsString } from 'class-validator';

export class IncomingPostDto {
  @IsNumber()
  telegramUserId: number;

  /** Telegram Message object (or forwarded message payload). */
  @IsObject()
  content: Record<string, unknown>;
}
