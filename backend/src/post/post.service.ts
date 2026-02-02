import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Post } from './entities/post.entity';
import { UserService } from '../user/user.service';

@Injectable()
export class PostService {
  constructor(
    @InjectRepository(Post)
    private readonly repo: Repository<Post>,
    private readonly userService: UserService,
  ) {}

  async getByUserIdWithTotal(
    userId: string,
    limit: number = 20,
    offset: number = 0,
  ): Promise<{ posts: Post[]; total: number }> {
    const [posts, total] = await this.repo.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      take: limit,
      skip: offset,
    });
    return { posts, total };
  }

  async findOneByUser(postId: string, userId: string): Promise<Post | null> {
    return this.repo.findOne({ where: { id: postId, userId } });
  }

  async deleteByUser(postId: string, userId: string): Promise<void> {
    const post = await this.findOneByUser(postId, userId);
    if (!post) throw new BadRequestException('Post not found or access denied.');
    await this.repo.remove(post);
  }

  async updateScheduledPublishAt(
    postId: string,
    userId: string,
    scheduledPublishAt: Date | null,
  ): Promise<Post> {
    const post = await this.findOneByUser(postId, userId);
    if (!post) throw new BadRequestException('Post not found or access denied.');
    await this.repo.update(postId, { scheduledPublishAt });
    return this.repo.findOne({ where: { id: postId } }) as Promise<Post>;
  }

  /**
   * Create a post from webhook (telegbot forwards message). Find user by telegramUserId;
   * if not found, throw. Save content as JSON and link to user.
   */
  async createFromWebhook(telegramUserId: number, content: Record<string, unknown>): Promise<Post> {
    const user = await this.userService.findByTelegramId(String(telegramUserId));
    if (!user) {
      throw new BadRequestException('User not found. Use the Mini App first to register.');
    }
    const messageId = content?.message_id != null ? String(content.message_id) : null;
    const post = this.repo.create({
      userId: user.id,
      telegramMessageId: messageId,
      content,
    });
    return this.repo.save(post);
  }
}
