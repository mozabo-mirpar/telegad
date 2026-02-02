import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { PostService } from './post.service';
import { IncomingPostDto } from './dto/incoming-post.dto';
import { WebhookSecretGuard } from './guards/webhook-secret.guard';

@Controller('webhook')
export class PostController {
  constructor(private readonly postService: PostService) {}

  @Post('incoming-post')
  @UseGuards(WebhookSecretGuard)
  async incomingPost(@Body() dto: IncomingPostDto) {
    return this.postService.createFromWebhook(dto.telegramUserId, dto.content);
  }
}
